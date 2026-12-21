using Denttag.Domain.Entities;
using Denttag.Infrastructure.Persistence;
using Denttag.Infrastructure.Pricing;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.Memory;
using Microsoft.Extensions.DependencyInjection;

namespace Denttag.Integration.Tests;

/// <summary>
/// The pricing service on its own: EG and SA rows are added inside a transaction that is rolled back,
/// and each test gets its own memory cache, so no other test ever sees these prices.
/// </summary>
public sealed class PlanPricingServiceTests(WebApplicationFactory<Program> factory) : IClassFixture<WebApplicationFactory<Program>>
{
    [Theory]
    [InlineData("EG", "EGP", 17500, "EG")]
    [InlineData("SA", "SAR", 2250, "SA")]
    [InlineData("FR", "EGP", 18750, "DEFAULT")] // country without prices
    [InlineData("", "EGP", 18750, "DEFAULT")]   // no country header at all
    public async Task AnnualPlan_IsPricedForTheVisitorsCountry_OrDefault(string country, string currency, decimal amount, string pricedFor)
    {
        await InRolledBackTransactionAsync(async db =>
        {
            db.PlanPrices.AddRange(
                new PlanPrice { PlanCode = "ANNUAL", CountryCode = "EG", Currency = "EGP", Amount = 17500m },
                new PlanPrice { PlanCode = "ANNUAL", CountryCode = "SA", Currency = "SAR", Amount = 2250m });
            await db.SaveChangesAsync();

            var location = new UserLocationContext();
            if (country.Length > 0) location.Set(country, "test");
            using var cache = new MemoryCache(new MemoryCacheOptions());
            var service = new PlanPricingService(db, location, cache, new PlanPriceCacheSignal());

            var pricing = await service.GetPublicPricingAsync();

            Assert.Equal(country.Length > 0 ? country : "DEFAULT", pricing.DetectedCountry);
            var annual = pricing.Plans.Single(p => p.PlanCode == "ANNUAL");
            Assert.Equal((currency, amount, pricedFor), (annual.Currency, annual.Amount, annual.PricedFor));
        });
    }

    [Fact]
    public async Task SavingAPrice_DropsTheCachedList()
    {
        await InRolledBackTransactionAsync(async db =>
        {
            var location = new UserLocationContext();
            location.Set("EG", "test");
            using var cache = new MemoryCache(new MemoryCacheOptions());
            var service = new PlanPricingService(db, location, cache, new PlanPriceCacheSignal());

            Assert.Equal("DEFAULT", (await service.GetPublicPricingAsync()).Plans.Single(p => p.PlanCode == "ANNUAL").PricedFor);
            await service.UpsertAsync(new Denttag.Application.Pricing.UpsertPlanPriceRequest("ANNUAL", "EG", "EGP", 17500m));

            Assert.Equal(17500m, (await service.GetPublicPricingAsync()).Plans.Single(p => p.PlanCode == "ANNUAL").Amount);
        });
    }

    /// <summary>The retrying execution strategy only allows a manual transaction inside its own unit of work.</summary>
    private async Task InRolledBackTransactionAsync(Func<AppDbContext, Task> body)
    {
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        await db.Database.CreateExecutionStrategy().ExecuteAsync(async () =>
        {
            await using var tx = await db.Database.BeginTransactionAsync();
            try { await body(db); }
            finally { await tx.RollbackAsync(); }
        });
    }
}
