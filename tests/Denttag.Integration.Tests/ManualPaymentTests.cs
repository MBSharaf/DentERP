using System.Net;
using System.Net.Http.Json;
using Denttag.Application.Auth;
using Denttag.Application.Common;
using Denttag.Application.Payments;
using Microsoft.AspNetCore.Mvc.Testing;

namespace Denttag.Integration.Tests;

/// <summary>Subscription payments by InstaPay / wallet: the lab reports the transfer, the platform confirms it.</summary>
public sealed class ManualPaymentTests(WebApplicationFactory<Program> factory) : IClassFixture<WebApplicationFactory<Program>>
{
    private const string PaymentsUrl = "/api/v1/lab/subscription/payments";
    private const string ReviewUrl = "/api/v1/admin/subscription-payments";

    [Fact]
    public async Task ReportedTransfer_ActivatesNothing_UntilThePlatformApprovesIt()
    {
        using var owner = factory.CreateClient();
        await ApiTestHelpers.RegisterAndAuthenticateLabAsync(owner, "wallet");

        var payment = await SubmitAsync(owner, "QUARTERLY", "IPN-7781");
        Assert.Equal("Pending", payment.Status);
        Assert.Equal(4_700m, payment.AmountEgp);
        Assert.Equal("InstaPay", payment.PaymentMethod);
        var sub = await owner.GetFromJsonAsync<TenantSubscriptionDto>("/api/v1/lab/subscription");
        Assert.Equal("TRIAL", sub!.PlanCode);

        var queue = await ApiTestHelpers.PlatformAdminGetAsync<PagedResult<PaymentReviewDto>>(owner, $"{ReviewUrl}?pageSize=100");
        Assert.Contains(queue.Items, p => p.CheckoutId == payment.CheckoutId && p.TransferReference == "IPN-7781");

        using var approved = await ApiTestHelpers.PlatformAdminPostAsync(owner, $"{ReviewUrl}/{payment.CheckoutId}/approve", new { });
        Assert.Equal(HttpStatusCode.OK, approved.StatusCode);

        var paid = await owner.GetFromJsonAsync<CheckoutStatusDto>($"{PaymentsUrl}/{payment.CheckoutId}");
        Assert.Equal("Paid", paid!.Status);
        Assert.NotNull(paid.SubscriptionEndsAtUtc);
        var active = await owner.GetFromJsonAsync<TenantSubscriptionDto>("/api/v1/lab/subscription");
        Assert.Equal("QUARTERLY", active!.PlanCode);
        Assert.InRange(active.DaysRemaining, 148, 151); // 30-day trial left + 120 days stacked after it
    }

    [Fact]
    public async Task ApprovingTwice_ActivatesThePlanOnlyOnce()
    {
        using var owner = factory.CreateClient();
        await ApiTestHelpers.RegisterAndAuthenticateLabAsync(owner, "twice");
        var payment = await SubmitAsync(owner, "QUARTERLY", "IPN-2222");

        (await ApiTestHelpers.PlatformAdminPostAsync(owner, $"{ReviewUrl}/{payment.CheckoutId}/approve", new { })).Dispose();
        var once = await owner.GetFromJsonAsync<TenantSubscriptionDto>("/api/v1/lab/subscription");
        using var again = await ApiTestHelpers.PlatformAdminPostAsync(owner, $"{ReviewUrl}/{payment.CheckoutId}/approve", new { });

        Assert.Equal(HttpStatusCode.OK, again.StatusCode);
        var twice = await owner.GetFromJsonAsync<TenantSubscriptionDto>("/api/v1/lab/subscription");
        Assert.Equal(once!.DaysRemaining, twice!.DaysRemaining);
    }

    [Fact]
    public async Task RejectedTransfer_TellsTheLabWhy_AndLetsItSendAgain()
    {
        using var owner = factory.CreateClient();
        await ApiTestHelpers.RegisterAndAuthenticateLabAsync(owner, "rejected");
        var payment = await SubmitAsync(owner, "ANNUAL", "WRONG-1");

        using var rejected = await ApiTestHelpers.PlatformAdminPostAsync(
            owner, $"{ReviewUrl}/{payment.CheckoutId}/reject", new RejectPaymentRequest("مفيش تحويل بالرقم ده"));
        Assert.Equal(HttpStatusCode.OK, rejected.StatusCode);

        var status = await owner.GetFromJsonAsync<CheckoutStatusDto>($"{PaymentsUrl}/{payment.CheckoutId}");
        Assert.Equal("Failed", status!.Status);
        Assert.Equal("مفيش تحويل بالرقم ده", status.FailureReason);
        var sub = await owner.GetFromJsonAsync<TenantSubscriptionDto>("/api/v1/lab/subscription");
        Assert.Equal("TRIAL", sub!.PlanCode);

        var retry = await SubmitAsync(owner, "ANNUAL", "IPN-RIGHT-1");
        Assert.Equal("Pending", retry.Status);
        var mine = await owner.GetFromJsonAsync<PagedResult<CheckoutStatusDto>>(PaymentsUrl);
        Assert.Equal(2, mine!.TotalCount);
    }

    [Fact]
    public async Task SecondReport_WhileOneIsUnderReview_IsRefused()
    {
        using var owner = factory.CreateClient();
        await ApiTestHelpers.RegisterAndAuthenticateLabAsync(owner, "double");
        await SubmitAsync(owner, "QUARTERLY", "IPN-1111");

        var res = await owner.PostAsJsonAsync(PaymentsUrl, new SubmitPaymentRequest("QUARTERLY", null, "Wallet", "VC-1111", null));

        Assert.Equal(HttpStatusCode.BadRequest, res.StatusCode);
        Assert.Contains("payment_already_pending", await res.Content.ReadAsStringAsync());
    }

    [Fact]
    public async Task Lab_CannotApproveItsOwnPayment()
    {
        using var owner = factory.CreateClient();
        await ApiTestHelpers.RegisterAndAuthenticateLabAsync(owner, "selfapprove");
        var payment = await SubmitAsync(owner, "QUARTERLY", "IPN-3333");

        var res = await owner.PostAsync($"{ReviewUrl}/{payment.CheckoutId}/approve", null);

        Assert.Equal(HttpStatusCode.Forbidden, res.StatusCode);
        var status = await owner.GetFromJsonAsync<CheckoutStatusDto>($"{PaymentsUrl}/{payment.CheckoutId}");
        Assert.Equal("Pending", status!.Status);
    }

    [Fact]
    public async Task OtherLab_CannotReadSomeoneElsesPayment()
    {
        using var owner = factory.CreateClient();
        await ApiTestHelpers.RegisterAndAuthenticateLabAsync(owner, "mine");
        var payment = await SubmitAsync(owner, "QUARTERLY", "IPN-4444");

        using var stranger = factory.CreateClient();
        await ApiTestHelpers.RegisterAndAuthenticateLabAsync(stranger, "stranger");

        var res = await stranger.GetAsync($"{PaymentsUrl}/{payment.CheckoutId}");
        Assert.Equal(HttpStatusCode.NotFound, res.StatusCode);
        var theirs = await stranger.GetFromJsonAsync<PagedResult<CheckoutStatusDto>>(PaymentsUrl);
        Assert.Equal(0, theirs!.TotalCount);
    }

    [Theory]
    [InlineData("MONTHLY", "InstaPay", "IPN-5555", "invalid_plan")]
    [InlineData("QUARTERLY", "Paymob", "IPN-5555", "invalid_payment_method")]
    [InlineData("QUARTERLY", "InstaPay", "", "transfer_reference_required")]
    public async Task InvalidReports_AreRefused(string plan, string method, string reference, string code)
    {
        using var owner = factory.CreateClient();
        await ApiTestHelpers.RegisterAndAuthenticateLabAsync(owner, "invalid");

        var res = await owner.PostAsJsonAsync(PaymentsUrl, new SubmitPaymentRequest(plan, null, method, reference, null));

        Assert.Equal(HttpStatusCode.BadRequest, res.StatusCode);
        Assert.Contains(code, await res.Content.ReadAsStringAsync());
    }

    private static async Task<CheckoutStatusDto> SubmitAsync(HttpClient owner, string planCode, string reference)
    {
        var res = await owner.PostAsJsonAsync(PaymentsUrl, new SubmitPaymentRequest(planCode, null, "InstaPay", reference, "01012345678"));
        Assert.Equal(HttpStatusCode.OK, res.StatusCode);
        return (await res.Content.ReadFromJsonAsync<CheckoutStatusDto>())!;
    }
}
