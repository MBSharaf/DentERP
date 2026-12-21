namespace Denttag.Infrastructure.Pricing;

public sealed class GeoIpOptions
{
    public const string SectionName = "GeoIp";

    /// <summary>
    /// A lookup URL with an {ip} placeholder that answers with a two-letter country code as plain text,
    /// e.g. "https://ipapi.co/{ip}/country/". Empty turns the IP lookup off (visitors then get DEFAULT prices
    /// unless a CDN header names their country). The visitor's IP is sent to that service, so pick one whose
    /// privacy terms suit the business.
    /// </summary>
    public string? LookupUrlTemplate { get; set; }

    /// <summary>Trust a CDN country header (CF-IPCountry). It only affects the prices shown, never the checkout.</summary>
    public bool TrustCdnCountryHeader { get; set; } = true;

    public int TimeoutMs { get; set; } = 1500;
    public int CacheHours { get; set; } = 12;
}
