using Denttag.Domain.Rules;

namespace Denttag.Domain.Tests;

public sealed class PlanPriceResolverTests
{
    private static readonly PlanPriceQuote[] Prices =
    [
        new("ANNUAL", "DEFAULT", "USD", 600m, true),
        new("ANNUAL", "EG", "EGP", 18_750m, true),
        new("ANNUAL", "SA", "SAR", 2_250m, true),
        new("ANNUAL", "AE", "AED", 2_200m, false),
        new("QUARTERLY", "DEFAULT", "USD", 150m, true),
    ];

    [Theory]
    [InlineData("EG", "EGP", 18_750)]
    [InlineData("SA", "SAR", 2_250)]
    [InlineData("sa", "SAR", 2_250)]
    public void ACountryWithItsOwnPrice_PaysIt(string country, string currency, decimal amount)
    {
        var price = PlanPriceResolver.Resolve(Prices, "ANNUAL", country)!;
        Assert.Equal(currency, price.Currency);
        Assert.Equal(amount, price.Amount);
    }

    [Theory]
    [InlineData("FR")]  // no row
    [InlineData("AE")]  // row switched off
    [InlineData("")]    // no header at all
    [InlineData(null)]
    [InlineData("XX")]  // Cloudflare: unknown
    [InlineData("T1")]  // Cloudflare: Tor
    [InlineData("EGY")] // not a two-letter code
    public void AnythingElse_FallsBackToDefault(string? country)
    {
        var price = PlanPriceResolver.Resolve(Prices, "ANNUAL", country!)!;
        Assert.Equal("DEFAULT", price.CountryCode);
        Assert.Equal(600m, price.Amount);
    }

    [Fact]
    public void APlanWithoutAnyActivePrice_HasNone() =>
        Assert.Null(PlanPriceResolver.Resolve(Prices, "SEMIANNUAL", "EG"));

    [Theory]
    [InlineData(" eg ", "EG")]
    [InlineData("xx", "DEFAULT")]
    [InlineData("1A", "DEFAULT")]
    public void CountryCodes_AreNormalized(string raw, string expected) =>
        Assert.Equal(expected, PlanPriceResolver.NormalizeCountry(raw));
}
