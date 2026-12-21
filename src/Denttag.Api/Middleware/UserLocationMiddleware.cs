using Denttag.Application.Pricing;
using Denttag.Domain.Rules;
using Denttag.Infrastructure.Pricing;
using Microsoft.Extensions.Options;

namespace Denttag.Api.Middleware;

/// <summary>
/// Works out the visitor's country for the pricing endpoints, in this order: the CDN's country header,
/// a test header (Development only), a cached Geo-IP lookup of the real client IP, then DEFAULT.
/// UseForwardedHeaders runs first, so the IP is the client's and not the reverse proxy's.
/// </summary>
public sealed class UserLocationMiddleware(RequestDelegate next, IHostEnvironment environment, IOptions<GeoIpOptions> options)
{
    public const string CdnCountryHeader = "CF-IPCountry";
    public const string TestCountryHeader = "X-Test-Country";

    public async Task InvokeAsync(HttpContext context, IUserLocationContext location, IGeoIpLookup geoIp)
    {
        var (country, source) = await DetectAsync(context, geoIp);
        location.Set(country, source);
        await next(context);
    }

    private async Task<(string Country, string Source)> DetectAsync(HttpContext context, IGeoIpLookup geoIp)
    {
        if (options.Value.TrustCdnCountryHeader && Known(context.Request.Headers[CdnCountryHeader]) is { } cdn)
            return (cdn, CountrySources.CdnHeader);

        if (environment.IsDevelopment() && Known(context.Request.Headers[TestCountryHeader]) is { } test)
            return (test, CountrySources.TestHeader);

        var ip = context.Connection.RemoteIpAddress?.ToString();
        if (ip is not null && await geoIp.LookupCountryAsync(ip, context.RequestAborted) is { } found)
            return (found, CountrySources.GeoIp);

        return (PlanPriceResolver.DefaultCountry, CountrySources.Unknown);
    }

    private static string? Known(string? header)
    {
        var country = PlanPriceResolver.NormalizeCountry(header);
        return country == PlanPriceResolver.DefaultCountry ? null : country;
    }
}
