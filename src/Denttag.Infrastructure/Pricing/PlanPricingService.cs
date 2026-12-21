using Denttag.Application.Pricing;
using Denttag.Domain.Entities;
using Denttag.Domain.Exceptions;
using Denttag.Domain.Rules;
using Denttag.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.Memory;
using Microsoft.Extensions.Primitives;

namespace Denttag.Infrastructure.Pricing;

/// <summary>Lets every cached price list expire at once when the admin changes a price.</summary>
public sealed class PlanPriceCacheSignal
{
    private CancellationTokenSource _source = new();

    public IChangeToken Token => new CancellationChangeToken(_source.Token);

    public void Invalidate()
    {
        var old = Interlocked.Exchange(ref _source, new CancellationTokenSource());
        old.Cancel();
        old.Dispose();
    }
}

public sealed class PlanPricingService(
    AppDbContext db,
    IUserLocationContext location,
    IMemoryCache cache,
    PlanPriceCacheSignal cacheSignal) : IPlanPricingService
{
    private const string CacheKey = "plan-prices:all";
    private static readonly TimeSpan CacheTime = TimeSpan.FromMinutes(10);

    public async Task<PlanPricingDto> GetPublicPricingAsync(CancellationToken ct = default)
    {
        var prices = await LoadPricesAsync(ct);
        var country = location.CountryCode;
        var plans = SubscriptionPlanCatalog.PaidPlans
            .Select(plan => (plan, price: PlanPriceResolver.Resolve(prices, plan.Code, country)))
            .Where(x => x.price is not null)
            .Select(x => new PlanPriceItemDto(
                x.plan.Code, x.plan.NameAr, x.plan.NameEn, x.plan.PaidMonths, x.plan.FreeMonths,
                x.price!.Amount, x.price.Currency, x.price.CountryCode))
            .ToList();
        return new PlanPricingDto(country, location.Source, plans);
    }

    public async Task<PlanPriceQuote?> ResolveAsync(string planCode, string countryCode, CancellationToken ct = default) =>
        PlanPriceResolver.Resolve(await LoadPricesAsync(ct), planCode, countryCode);

    public async Task<IReadOnlyList<PlanPriceAdminDto>> ListAllAsync(CancellationToken ct = default) =>
        await db.PlanPrices.AsNoTracking()
            .OrderBy(p => p.PlanCode).ThenBy(p => p.CountryCode)
            .Select(p => new PlanPriceAdminDto(p.Id, p.PlanCode, p.CountryCode, p.Currency, p.Amount, p.IsActive))
            .ToListAsync(ct);

    /// <summary>Adds or changes one country's price for a plan. The DEFAULT price can change but never be switched off.</summary>
    public async Task<PlanPriceAdminDto> UpsertAsync(UpsertPlanPriceRequest request, CancellationToken ct = default)
    {
        var plan = SubscriptionPlanCatalog.FindPaidPlan(request.PlanCode)
                   ?? throw new DomainRuleException("كود الباقة غير صحيح.", "invalid_plan");
        var country = request.CountryCode.Trim().ToUpperInvariant() == PlanPrice.DefaultCountry
            ? PlanPrice.DefaultCountry
            : PlanPriceResolver.NormalizeCountry(request.CountryCode);
        if (country == PlanPrice.DefaultCountry && !request.IsActive)
            throw new DomainRuleException("سعر DEFAULT هو سعر أي دولة مالهاش سعر، فلازم يفضل مفعّل.", "default_price_required");

        var row = await db.PlanPrices.FirstOrDefaultAsync(p => p.PlanCode == plan.Code && p.CountryCode == country, ct);
        if (row is null)
        {
            row = new PlanPrice { PlanCode = plan.Code, CountryCode = country };
            db.PlanPrices.Add(row);
        }
        row.Currency = request.Currency.Trim().ToUpperInvariant();
        row.Amount = decimal.Round(request.Amount, 2, MidpointRounding.AwayFromZero);
        row.IsActive = request.IsActive;

        await db.SaveChangesAsync(ct);
        cacheSignal.Invalidate();
        return new PlanPriceAdminDto(row.Id, row.PlanCode, row.CountryCode, row.Currency, row.Amount, row.IsActive);
    }

    /// <summary>The whole price table is a few rows, so it is cached in one entry and dropped on every admin change.</summary>
    private async Task<IReadOnlyList<PlanPriceQuote>> LoadPricesAsync(CancellationToken ct)
    {
        if (cache.TryGetValue(CacheKey, out IReadOnlyList<PlanPriceQuote>? cached) && cached is not null)
            return cached;

        var prices = await db.PlanPrices.AsNoTracking()
            .Select(p => new PlanPriceQuote(p.PlanCode, p.CountryCode, p.Currency, p.Amount, p.IsActive))
            .ToListAsync(ct);
        cache.Set(CacheKey, (IReadOnlyList<PlanPriceQuote>)prices,
            new MemoryCacheEntryOptions().SetAbsoluteExpiration(CacheTime).AddExpirationToken(cacheSignal.Token));
        return prices;
    }
}
