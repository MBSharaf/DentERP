using System.Net;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using Denttag.Application.Payments;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;

namespace Denttag.Integration.Tests;

/// <summary>
/// The API with Paymob swapped for a fake gateway, so tests can start checkouts and then play the part of
/// Paymob by posting signed "Transaction Processed" callbacks.
/// </summary>
public sealed class PaymobTestFactory : WebApplicationFactory<Program>
{
    public const string HmacSecret = "integration-test-hmac-secret";
    private const int PiastresPerPound = 100;

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.ConfigureAppConfiguration((_, config) => config.AddInMemoryCollection(new Dictionary<string, string?>
        {
            ["Paymob:HmacSecret"] = HmacSecret,
        }));
        builder.ConfigureTestServices(services =>
        {
            services.RemoveAll<IPaymobGateway>();
            services.AddSingleton<IPaymobGateway, FakePaymobGateway>();
        });
    }

    /// <summary>Starts a checkout as the lab, then delivers Paymob's successful callback for it.</summary>
    public async Task<CheckoutSessionDto> PayAsync(HttpClient lab, string planCode, string? promoCode = null)
    {
        var started = await lab.PostAsJsonAsync("/api/v1/lab/subscription/checkout", new StartCheckoutRequest(planCode, promoCode));
        started.EnsureSuccessStatusCode();
        var session = (await started.Content.ReadFromJsonAsync<CheckoutSessionDto>())!;

        var callback = await SendCallbackAsync(session.CheckoutId, ToCents(session.AmountEgp));
        Assert.Equal(HttpStatusCode.OK, callback.StatusCode);
        return session;
    }

    public static long ToCents(decimal egp) => (long)(egp * PiastresPerPound);

    /// <summary>Posts a Paymob transaction callback, signed with the test secret unless <paramref name="hmac"/> is given.</summary>
    public async Task<HttpResponseMessage> SendCallbackAsync(
        Guid checkoutId, long amountCents, bool success = true, string? transactionId = null, string? hmac = null)
    {
        var body = CallbackJson(checkoutId, amountCents, success, transactionId ?? Random.Shared.NextInt64(1, long.MaxValue).ToString());
        using var doc = JsonDocument.Parse(body);
        var signature = hmac ?? PaymobSignature.ComputeTransaction(doc.RootElement.GetProperty("obj"), HmacSecret);

        using var anonymous = CreateClient();
        return await anonymous.PostAsync(
            $"/api/v1/payments/paymob/webhook?hmac={signature}",
            new StringContent(body, Encoding.UTF8, "application/json"));
    }

    private static string CallbackJson(Guid checkoutId, long amountCents, bool success, string transactionId) =>
        JsonSerializer.Serialize(new
        {
            type = "TRANSACTION",
            obj = new
            {
                id = long.Parse(transactionId),
                pending = false,
                amount_cents = amountCents,
                success,
                is_auth = false,
                is_capture = false,
                is_standalone_payment = true,
                is_voided = false,
                is_refunded = false,
                is_3d_secure = true,
                integration_id = 4097558,
                has_parent_transaction = false,
                order = new { id = 217503754, merchant_order_id = checkoutId.ToString() },
                created_at = "2026-12-07T11:33:44.592345",
                currency = "EGP",
                source_data = new { pan = "2346", type = "card", sub_type = "MasterCard" },
                error_occured = !success,
                owner = 302852,
                data = new { message = success ? "Approved" : "Insufficient funds" },
            },
        });

    private sealed class FakePaymobGateway : IPaymobGateway
    {
        public bool IsConfigured => true;

        public Task<PaymobIntention> CreateIntentionAsync(PaymobIntentionRequest request, CancellationToken ct = default) =>
            Task.FromResult(new PaymobIntention($"pi_test_{request.CheckoutId:N}", $"csk_test_{request.CheckoutId:N}", null));

        public string BuildCheckoutUrl(string clientSecret) => $"https://paymob.test/checkout?clientSecret={clientSecret}";
    }
}
