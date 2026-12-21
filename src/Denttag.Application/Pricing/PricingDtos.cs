using Denttag.Domain.Rules;

namespace Denttag.Application.Pricing;

/// <summary>One plan's price for the visitor's country.</summary>
/// <param name="PricedFor">The country whose row was used: the visitor's, or DEFAULT.</param>
public sealed record PlanPriceItemDto(
    string PlanCode,
    string NameAr,
    string NameEn,
    int PaidMonths,
    int FreeMonths,
    decimal Amount,
    string Currency,
    string PricedFor);

/// <summary>Public price list for the visitor, with the country detected and how.</summary>
public sealed record PlanPricingDto(
    string DetectedCountry,
    string DetectionSource,
    IReadOnlyList<PlanPriceItemDto> Plans);

/// <summary>A stored price row, for the platform admin.</summary>
public sealed record PlanPriceAdminDto(
    Guid Id,
    string PlanCode,
    string CountryCode,
    string Currency,
    decimal Amount,
    bool IsActive);

public sealed record UpsertPlanPriceRequest(
    string PlanCode,
    string CountryCode,
    string Currency,
    decimal Amount,
    bool IsActive = true);

/// <summary>Where a visitor's country came from.</summary>
public static class CountrySources
{
    public const string CdnHeader = "cdn-header";
    public const string TestHeader = "test-header";
    public const string GeoIp = "geo-ip";
    public const string Unknown = "unknown";
}

/// <summary>The visitor's country for this request, worked out once by the location middleware.</summary>
public interface IUserLocationContext
{
    /// <summary>Two-letter code, or DEFAULT when unknown.</summary>
    string CountryCode { get; }
    string Source { get; }
    void Set(string countryCode, string source);
}

/// <summary>Looks a public IP up in a Geo-IP service; null when unknown or not configured.</summary>
public interface IGeoIpLookup
{
    Task<string?> LookupCountryAsync(string ipAddress, CancellationToken ct = default);
}

public interface IPlanPricingService
{
    /// <summary>Every paid plan priced for the visitor's country (DEFAULT when it has no prices).</summary>
    Task<PlanPricingDto> GetPublicPricingAsync(CancellationToken ct = default);

    /// <summary>The price a country pays for a plan; checkout passes the lab's registered country, never the IP.</summary>
    Task<PlanPriceQuote?> ResolveAsync(string planCode, string countryCode, CancellationToken ct = default);

    Task<IReadOnlyList<PlanPriceAdminDto>> ListAllAsync(CancellationToken ct = default);
    Task<PlanPriceAdminDto> UpsertAsync(UpsertPlanPriceRequest request, CancellationToken ct = default);
}
