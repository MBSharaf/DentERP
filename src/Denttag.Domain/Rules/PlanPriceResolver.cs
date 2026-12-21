namespace Denttag.Domain.Rules;

/// <summary>One active or inactive price row, as the resolver needs it.</summary>
public sealed record PlanPriceQuote(string PlanCode, string CountryCode, string Currency, decimal Amount, bool IsActive);

/// <summary>Picks the price a country pays, falling back to the DEFAULT row.</summary>
public static class PlanPriceResolver
{
    public const string DefaultCountry = Entities.PlanPrice.DefaultCountry;

    /// <summary>Cloudflare's codes for "unknown" (XX) and Tor (T1) say nothing about the visitor's country.</summary>
    private static readonly HashSet<string> UnknownCountryCodes = new(StringComparer.OrdinalIgnoreCase) { "XX", "T1" };

    /// <summary>A two-letter country code in upper case, or DEFAULT for anything else.</summary>
    public static string NormalizeCountry(string? raw)
    {
        var code = raw?.Trim().ToUpperInvariant();
        if (string.IsNullOrEmpty(code) || code.Length != 2 || !code.All(char.IsAsciiLetterUpper) || UnknownCountryCodes.Contains(code))
            return DefaultCountry;
        return code;
    }

    /// <summary>The country's active price for the plan, else the active DEFAULT price, else null.</summary>
    public static PlanPriceQuote? Resolve(IEnumerable<PlanPriceQuote> prices, string planCode, string countryCode)
    {
        var country = NormalizeCountry(countryCode);
        var forPlan = prices.Where(p => p.IsActive && string.Equals(p.PlanCode, planCode, StringComparison.OrdinalIgnoreCase)).ToList();
        return forPlan.FirstOrDefault(p => string.Equals(p.CountryCode, country, StringComparison.OrdinalIgnoreCase))
               ?? forPlan.FirstOrDefault(p => string.Equals(p.CountryCode, DefaultCountry, StringComparison.OrdinalIgnoreCase));
    }
}
