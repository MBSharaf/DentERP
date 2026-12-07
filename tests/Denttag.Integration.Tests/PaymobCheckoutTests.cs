using System.Net;
using System.Net.Http.Json;
using Denttag.Application.Payments;
using Denttag.Application.Auth;
using Denttag.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace Denttag.Integration.Tests;

public sealed class PaymobCheckoutTests(PaymobTestFactory factory) : IClassFixture<PaymobTestFactory>
{
    [Fact]
    public async Task StartingACheckout_DoesNotActivateAnything_UntilPaymobConfirms()
    {
        using var owner = factory.CreateClient();
        await ApiTestHelpers.RegisterAndAuthenticateLabAsync(owner, "paymob");

        var started = await owner.PostAsJsonAsync("/api/v1/lab/subscription/checkout", new StartCheckoutRequest("QUARTERLY", null));
        Assert.Equal(HttpStatusCode.OK, started.StatusCode);
        var session = (await started.Content.ReadFromJsonAsync<CheckoutSessionDto>())!;
        Assert.Equal(4_700m, session.AmountEgp);
        Assert.StartsWith("https://paymob.test/checkout", session.CheckoutUrl);

        var pending = await owner.GetFromJsonAsync<CheckoutStatusDto>($"/api/v1/lab/subscription/checkouts/{session.CheckoutId}");
        Assert.Equal("Pending", pending!.Status);
        var sub = await owner.GetFromJsonAsync<TenantSubscriptionDto>("/api/v1/lab/subscription");
        Assert.Equal("TRIAL", sub!.PlanCode);

        var callback = await factory.SendCallbackAsync(session.CheckoutId, PaymobTestFactory.ToCents(session.AmountEgp));
        Assert.Equal(HttpStatusCode.OK, callback.StatusCode);

        var paid = await owner.GetFromJsonAsync<CheckoutStatusDto>($"/api/v1/lab/subscription/checkouts/{session.CheckoutId}");
        Assert.Equal("Paid", paid!.Status);
        Assert.NotNull(paid.SubscriptionEndsAtUtc);
        var active = await owner.GetFromJsonAsync<TenantSubscriptionDto>("/api/v1/lab/subscription");
        Assert.Equal("QUARTERLY", active!.PlanCode);
        Assert.InRange(active.DaysRemaining, 148, 151); // 30-day trial left + 120 days stacked after it
    }

    [Fact]
    public async Task ForgedCallback_IsRejected_AndActivatesNothing()
    {
        using var owner = factory.CreateClient();
        await ApiTestHelpers.RegisterAndAuthenticateLabAsync(owner, "forged");
        var session = await StartAsync(owner, "ANNUAL");

        var forged = await factory.SendCallbackAsync(session.CheckoutId, PaymobTestFactory.ToCents(session.AmountEgp), hmac: new string('a', 128));

        Assert.Equal(HttpStatusCode.Unauthorized, forged.StatusCode);
        var status = await owner.GetFromJsonAsync<CheckoutStatusDto>($"/api/v1/lab/subscription/checkouts/{session.CheckoutId}");
        Assert.Equal("Pending", status!.Status);
    }

    [Fact]
    public async Task UnderpaidCallback_FailsTheCheckout()
    {
        using var owner = factory.CreateClient();
        await ApiTestHelpers.RegisterAndAuthenticateLabAsync(owner, "underpaid");
        var session = await StartAsync(owner, "SEMIANNUAL");

        var res = await factory.SendCallbackAsync(session.CheckoutId, amountCents: 100);

        Assert.Equal(HttpStatusCode.OK, res.StatusCode);
        var status = await owner.GetFromJsonAsync<CheckoutStatusDto>($"/api/v1/lab/subscription/checkouts/{session.CheckoutId}");
        Assert.Equal("Failed", status!.Status);
        var sub = await owner.GetFromJsonAsync<TenantSubscriptionDto>("/api/v1/lab/subscription");
        Assert.Equal("TRIAL", sub!.PlanCode);
    }

    [Fact]
    public async Task DeclinedCard_MarksTheCheckoutFailed_WithPaymobsReason()
    {
        using var owner = factory.CreateClient();
        await ApiTestHelpers.RegisterAndAuthenticateLabAsync(owner, "declined");
        var session = await StartAsync(owner, "QUARTERLY");

        await factory.SendCallbackAsync(session.CheckoutId, PaymobTestFactory.ToCents(session.AmountEgp), success: false);

        var status = await owner.GetFromJsonAsync<CheckoutStatusDto>($"/api/v1/lab/subscription/checkouts/{session.CheckoutId}");
        Assert.Equal("Failed", status!.Status);
        Assert.Equal("Insufficient funds", status.FailureReason);
    }

    [Fact]
    public async Task RetriedCallback_ActivatesThePlanOnlyOnce()
    {
        using var owner = factory.CreateClient();
        var auth = await ApiTestHelpers.RegisterAndAuthenticateLabAsync(owner, "retry");
        var session = await StartAsync(owner, "QUARTERLY");
        var cents = PaymobTestFactory.ToCents(session.AmountEgp);

        Assert.Equal(HttpStatusCode.OK, (await factory.SendCallbackAsync(session.CheckoutId, cents, transactionId: "555001")).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await factory.SendCallbackAsync(session.CheckoutId, cents, transactionId: "555001")).StatusCode);

        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var tenantId = auth.User.TenantId!.Value;
        Assert.Equal(1, await db.SubscriptionPayments.CountAsync(p => p.TenantId == tenantId));
        var lab = await db.Laboratories.AsNoTracking().FirstAsync(l => l.Id == tenantId);
        Assert.Equal(1, lab.BillingCycleNumber);
    }

    [Fact]
    public async Task OtherLab_CannotReadSomeoneElsesCheckout()
    {
        using var owner = factory.CreateClient();
        await ApiTestHelpers.RegisterAndAuthenticateLabAsync(owner, "mine");
        var session = await StartAsync(owner, "QUARTERLY");

        using var stranger = factory.CreateClient();
        await ApiTestHelpers.RegisterAndAuthenticateLabAsync(stranger, "stranger");

        var res = await stranger.GetAsync($"/api/v1/lab/subscription/checkouts/{session.CheckoutId}");
        Assert.Equal(HttpStatusCode.NotFound, res.StatusCode);
    }

    [Fact]
    public async Task RetiredMonthlyPackage_CannotBeCheckedOut()
    {
        using var owner = factory.CreateClient();
        await ApiTestHelpers.RegisterAndAuthenticateLabAsync(owner, "nomonthly");

        var res = await owner.PostAsJsonAsync("/api/v1/lab/subscription/checkout", new StartCheckoutRequest("MONTHLY", null));

        Assert.Equal(HttpStatusCode.BadRequest, res.StatusCode);
        Assert.Contains("invalid_plan", await res.Content.ReadAsStringAsync());
    }

    private static async Task<CheckoutSessionDto> StartAsync(HttpClient owner, string planCode)
    {
        var started = await owner.PostAsJsonAsync("/api/v1/lab/subscription/checkout", new StartCheckoutRequest(planCode, null));
        started.EnsureSuccessStatusCode();
        return (await started.Content.ReadFromJsonAsync<CheckoutSessionDto>())!;
    }
}
