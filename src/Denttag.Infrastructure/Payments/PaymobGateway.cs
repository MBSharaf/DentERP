using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Serialization;
using Denttag.Application.Payments;
using Denttag.Domain.Exceptions;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace Denttag.Infrastructure.Payments;

/// <summary>
/// Paymob Intention API client.
/// See https://developers.paymob.com/paymob-docs/developers/intention-apis/overview
/// </summary>
public sealed class PaymobGateway(HttpClient http, IOptions<PaymobOptions> options, ILogger<PaymobGateway> logger) : IPaymobGateway
{
    private const string NotApplicable = "NA";
    private const string Currency = "EGP";
    private const int MaxLoggedBodyLength = 500;

    private readonly PaymobOptions _options = options.Value;

    public bool IsConfigured => _options.IsConfigured;

    public async Task<PaymobIntention> CreateIntentionAsync(PaymobIntentionRequest request, CancellationToken ct = default)
    {
        var body = new IntentionBody(
            request.AmountCents,
            Currency,
            _options.IntegrationIdList,
            [new IntentionItem(request.ItemName, request.AmountCents, request.ItemName, 1)],
            new BillingData(
                request.BillingFirstName,
                request.BillingLastName,
                request.BillingEmail,
                request.BillingPhone,
                NotApplicable, NotApplicable, NotApplicable, NotApplicable, "Cairo", "EG", NotApplicable),
            request.CheckoutId.ToString(),
            _options.NotificationUrl,
            _options.RedirectionUrl(request.CheckoutId));

        using var message = new HttpRequestMessage(HttpMethod.Post, $"{_options.ApiBaseUrl.TrimEnd('/')}/v1/intention/")
        {
            Content = JsonContent.Create(body),
        };
        message.Headers.Authorization = new AuthenticationHeaderValue("Token", _options.SecretKey);

        using var response = await http.SendAsync(message, ct);
        var raw = await response.Content.ReadAsStringAsync(ct);
        if (!response.IsSuccessStatusCode)
        {
            logger.LogError("Paymob intention failed: {Status} {Body}", (int)response.StatusCode,
                raw.Length > MaxLoggedBodyLength ? raw[..MaxLoggedBodyLength] : raw);
            throw new DomainRuleException("بوابة الدفع مش متاحة دلوقتي، جرّب تاني بعد شوية.", "payment_gateway_error");
        }

        using var doc = JsonDocument.Parse(raw);
        var root = doc.RootElement;
        var clientSecret = root.TryGetProperty("client_secret", out var cs) ? cs.GetString() : null;
        if (string.IsNullOrWhiteSpace(clientSecret))
            throw new DomainRuleException("بوابة الدفع رجّعت رد غير متوقع.", "payment_gateway_error");

        var id = root.TryGetProperty("id", out var idProp) ? idProp.ToString() : string.Empty;
        var orderId = root.TryGetProperty("intention_order_id", out var order) ? order.ToString() : null;
        return new PaymobIntention(id, clientSecret, orderId);
    }

    public string BuildCheckoutUrl(string clientSecret) =>
        $"{_options.CheckoutUrl}?publicKey={Uri.EscapeDataString(_options.PublicKey)}&clientSecret={Uri.EscapeDataString(clientSecret)}";

    private sealed record IntentionBody(
        [property: JsonPropertyName("amount")] long Amount,
        [property: JsonPropertyName("currency")] string Currency,
        [property: JsonPropertyName("payment_methods")] int[] PaymentMethods,
        [property: JsonPropertyName("items")] IntentionItem[] Items,
        [property: JsonPropertyName("billing_data")] BillingData BillingData,
        [property: JsonPropertyName("special_reference")] string SpecialReference,
        [property: JsonPropertyName("notification_url")] string NotificationUrl,
        [property: JsonPropertyName("redirection_url")] string RedirectionUrl);

    private sealed record IntentionItem(
        [property: JsonPropertyName("name")] string Name,
        [property: JsonPropertyName("amount")] long Amount,
        [property: JsonPropertyName("description")] string Description,
        [property: JsonPropertyName("quantity")] int Quantity);

    private sealed record BillingData(
        [property: JsonPropertyName("first_name")] string FirstName,
        [property: JsonPropertyName("last_name")] string LastName,
        [property: JsonPropertyName("email")] string Email,
        [property: JsonPropertyName("phone_number")] string PhoneNumber,
        [property: JsonPropertyName("apartment")] string Apartment,
        [property: JsonPropertyName("street")] string Street,
        [property: JsonPropertyName("building")] string Building,
        [property: JsonPropertyName("floor")] string Floor,
        [property: JsonPropertyName("city")] string City,
        [property: JsonPropertyName("country")] string Country,
        [property: JsonPropertyName("state")] string State);
}
