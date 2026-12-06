using System.Net;
using System.Net.Http.Json;
using Denttag.Application.Auth;
using Denttag.Application.Tenants;
using Microsoft.AspNetCore.Mvc.Testing;

namespace Denttag.Integration.Tests;

/// <summary>Dec 2026 packages: 3 / 6 / 12 months, 25% off, with free months on top.</summary>
public sealed class SubscriptionPlansTests(WebApplicationFactory<Program> factory)
    : IClassFixture<WebApplicationFactory<Program>>
{
    [Fact]
    public async Task Lab_SeesTheThreeNewPackages_WithBasePrice_Discount_AndFreeMonths()
    {
        using var owner = factory.CreateClient();
        await ApiTestHelpers.RegisterAndAuthenticateLabAsync(owner, "plans");

        var sub = (await owner.GetFromJsonAsync<TenantSubscriptionDto>("/api/v1/lab/subscription"))!;
        var plans = sub.AvailablePlans!;

        Assert.Equal(["QUARTERLY", "SEMIANNUAL", "ANNUAL"], plans.Select(p => p.Code));
        var quarterly = plans[0];
        Assert.Equal((6_250m, 4_700m, 1, 4), (quarterly.BasePriceEgp, quarterly.PriceEgp, quarterly.FreeMonths, quarterly.Months));
        var semi = plans[1];
        Assert.Equal((12_000m, 9_000m, 2, 8), (semi.BasePriceEgp, semi.PriceEgp, semi.FreeMonths, semi.Months));
        var annual = plans[2];
        Assert.Equal((25_000m, 18_750m, 3, 15), (annual.BasePriceEgp, annual.PriceEgp, annual.FreeMonths, annual.Months));
        Assert.All(plans, p => Assert.Equal(25, p.DiscountPercent));

        var expectedOfferEnd = Domain.Entities.SubscriptionPlanCatalog.FlashSaleEndsAt(DateTimeOffset.UtcNow);
        Assert.All(plans, p => Assert.Equal(expectedOfferEnd, p.OfferEndsAtUtc));
    }

    [Fact]
    public async Task RetiredMonthlyPackage_CannotBeBought()
    {
        using var owner = factory.CreateClient();
        await ApiTestHelpers.RegisterAndAuthenticateLabAsync(owner, "nomonthly");

        var res = await owner.PostAsJsonAsync("/api/v1/lab/subscription/pay", new PaySubscriptionPackageRequest("MONTHLY", "InstaPay", "IPN-1"));
        Assert.Equal(HttpStatusCode.BadRequest, res.StatusCode);

        var quarterly = await owner.PostAsJsonAsync("/api/v1/lab/subscription/pay", new PaySubscriptionPackageRequest("QUARTERLY", "InstaPay", "IPN-2"));
        Assert.Equal(HttpStatusCode.OK, quarterly.StatusCode);
        var sub = (await quarterly.Content.ReadFromJsonAsync<TenantSubscriptionDto>())!;
        Assert.Equal(4_700m, sub.CurrentPlanPriceEgp);
    }
}
