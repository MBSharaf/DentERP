using System.Net;
using System.Net.Http.Json;
using Denttag.Application.Auth;
using Denttag.Application.Payments;
using Denttag.Application.Pricing;
using Denttag.Domain.Entities;
using Denttag.Infrastructure.Persistence;
using Denttag.Infrastructure.Pricing;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace Denttag.Integration.Tests;

/// <summary>
/// Prices follow the visitor's country for display and the lab's registered country at checkout.
/// Tests use made-up country codes (ZZ, QQ, YY) so real EG prices other tests rely on stay untouched.
/// </summary>
public sealed class GeoPricingTests : IClassFixture<WebApplicationFactory<Program>>
{
    private static readonly string[] TestCountries = ["ZZ", "QQ", "YY"];
    private readonly WebApplicationFactory<Program> factory;

    /// <summary>The test database outlives a run, so prices for the made-up countries are cleared before each test.</summary>
    public GeoPricingTests(WebApplicationFactory<Program> factory)
    {
        this.factory = factory;
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        db.PlanPrices.Where(p => TestCountries.Contains(p.CountryCode)).ExecuteDelete();
        scope.ServiceProvider.GetRequiredService<PlanPriceCacheSignal>().Invalidate();
    }

    private const string Plans = "/api/v1/pricing/plans";
    private const string AdminPrices = "/api/v1/platform/plan-prices";

    [Fact]
    public async Task NoCountryHeader_GetsTheDefaultPrices()
    {
        using var client = factory.CreateClient();
        var pricing = (await client.GetFromJsonAsync<PlanPricingDto>(Plans))!;

        Assert.Equal("DEFAULT", pricing.DetectedCountry);
        Assert.Equal(CountrySources.Unknown, pricing.DetectionSource);
        Assert.Equal(3, pricing.Plans.Count);
        Assert.All(pricing.Plans, p => Assert.Equal("DEFAULT", p.PricedFor));
        Assert.Equal(SubscriptionPlanCatalog.FindPaidPlan("ANNUAL")!.PriceEgp, pricing.Plans.Single(p => p.PlanCode == "ANNUAL").Amount);
    }

    [Fact]
    public async Task ACountryWithoutPrices_FallsBackToDefault_ButIsStillDetected()
    {
        using var client = factory.CreateClient();
        var pricing = await GetPlansAsync(client, "X-Test-Country", "YY");

        Assert.Equal("YY", pricing.DetectedCountry);
        Assert.Equal(CountrySources.TestHeader, pricing.DetectionSource);
        Assert.All(pricing.Plans, p => Assert.Equal("DEFAULT", p.PricedFor));
    }

    [Fact]
    public async Task AdminPrice_ShowsForThatCountry_RightAfterSaving()
    {
        using var client = factory.CreateClient();
        Assert.Equal("DEFAULT", (await GetPlansAsync(client, "CF-IPCountry", "QQ")).Plans.Single(p => p.PlanCode == "ANNUAL").PricedFor);

        await UpsertAsync(client, new UpsertPlanPriceRequest("ANNUAL", "QQ", "sar", 2250m));

        var pricing = await GetPlansAsync(client, "CF-IPCountry", "QQ");
        Assert.Equal(CountrySources.CdnHeader, pricing.DetectionSource);
        var annual = pricing.Plans.Single(p => p.PlanCode == "ANNUAL");
        Assert.Equal(("QQ", "SAR", 2250m), (annual.PricedFor, annual.Currency, annual.Amount));
        Assert.Equal("DEFAULT", pricing.Plans.Single(p => p.PlanCode == "QUARTERLY").PricedFor);
    }

    [Fact]
    public async Task Checkout_UsesTheLabsCountry_NotTheVisitorsIp()
    {
        using var lab = factory.CreateClient();
        var auth = await ApiTestHelpers.RegisterAndAuthenticateLabAsync(lab, "geopay");
        await SetLabCountryAsync(auth.User.TenantId!.Value, "ZZ");
        await UpsertAsync(lab, new UpsertPlanPriceRequest("QUARTERLY", "ZZ", "EGP", 3333m));
        await UpsertAsync(lab, new UpsertPlanPriceRequest("QUARTERLY", "QQ", "EGP", 1m));

        var me = (await lab.GetFromJsonAsync<CurrentUserDto>("/api/v1/auth/me"))!;
        Assert.Equal(3333m, me.Subscription!.AvailablePlans!.Single(p => p.Code == "QUARTERLY").PriceEgp);

        // Claiming another country in the headers changes nothing about what the lab pays.
        using var req = new HttpRequestMessage(HttpMethod.Post, "/api/v1/lab/subscription/payments")
        {
            Content = JsonContent.Create(new SubmitPaymentRequest("QUARTERLY", null, "InstaPay", $"IPN-{Guid.NewGuid():N}"[..20], null)),
        };
        req.Headers.Add("CF-IPCountry", "QQ");
        req.Headers.Add("X-Test-Country", "QQ");
        var res = await lab.SendAsync(req);
        Assert.True(res.IsSuccessStatusCode, await res.Content.ReadAsStringAsync());
        Assert.Equal(3333m, (await res.Content.ReadFromJsonAsync<CheckoutStatusDto>())!.AmountEgp);
    }

    [Fact]
    public async Task OnlyThePlatformAdmin_EditsPrices_AndDefaultStaysOn()
    {
        using var lab = factory.CreateClient();
        await ApiTestHelpers.RegisterAndAuthenticateLabAsync(lab, "geoperm");
        var asLab = await lab.PutAsJsonAsync(AdminPrices, new UpsertPlanPriceRequest("ANNUAL", "QQ", "EGP", 1m));
        Assert.Equal(HttpStatusCode.Forbidden, asLab.StatusCode);

        var offDefault = await ApiTestHelpers.PlatformAdminSendAsync(lab, HttpMethod.Put, AdminPrices,
            new UpsertPlanPriceRequest("ANNUAL", "DEFAULT", "EGP", 18750m, IsActive: false));
        Assert.Equal(HttpStatusCode.BadRequest, offDefault.StatusCode);

        var badCurrency = await ApiTestHelpers.PlatformAdminSendAsync(lab, HttpMethod.Put, AdminPrices,
            new UpsertPlanPriceRequest("ANNUAL", "QQ", "EURO", 1m));
        Assert.Equal(HttpStatusCode.BadRequest, badCurrency.StatusCode);
    }

    private static async Task<PlanPricingDto> GetPlansAsync(HttpClient client, string header, string country)
    {
        using var req = new HttpRequestMessage(HttpMethod.Get, Plans);
        req.Headers.Add(header, country);
        var res = await client.SendAsync(req);
        res.EnsureSuccessStatusCode();
        return (await res.Content.ReadFromJsonAsync<PlanPricingDto>())!;
    }

    private static async Task UpsertAsync(HttpClient client, UpsertPlanPriceRequest request)
    {
        var res = await ApiTestHelpers.PlatformAdminSendAsync(client, HttpMethod.Put, AdminPrices, request);
        Assert.True(res.IsSuccessStatusCode, await res.Content.ReadAsStringAsync());
    }

    private async Task SetLabCountryAsync(Guid labId, string country)
    {
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        await db.Laboratories.IgnoreQueryFilters().Where(l => l.Id == labId)
            .ExecuteUpdateAsync(s => s.SetProperty(l => l.CountryCode, country));
    }
}
