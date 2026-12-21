using Denttag.Application.Pricing;
using Denttag.Domain.Rules;

namespace Denttag.Infrastructure.Pricing;

/// <summary>Per-request holder of the visitor's country; DEFAULT until the location middleware sets it.</summary>
public sealed class UserLocationContext : IUserLocationContext
{
    public string CountryCode { get; private set; } = PlanPriceResolver.DefaultCountry;
    public string Source { get; private set; } = CountrySources.Unknown;

    public void Set(string countryCode, string source)
    {
        CountryCode = PlanPriceResolver.NormalizeCountry(countryCode);
        Source = CountryCode == PlanPriceResolver.DefaultCountry ? CountrySources.Unknown : source;
    }
}
