using System.Net;
using System.Net.Sockets;
using Denttag.Application.Pricing;
using Denttag.Domain.Rules;
using Microsoft.Extensions.Caching.Memory;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace Denttag.Infrastructure.Pricing;

/// <summary>
/// Geo-IP over HTTP with a per-IP cache, so each address is looked up at most once per cache period.
/// Private, loopback and malformed addresses are never sent out.
/// </summary>
public sealed class HttpGeoIpLookup(
    HttpClient http,
    IMemoryCache cache,
    IOptions<GeoIpOptions> options,
    ILogger<HttpGeoIpLookup> logger) : IGeoIpLookup
{
    private static readonly TimeSpan FailureCacheTime = TimeSpan.FromMinutes(30);

    public async Task<string?> LookupCountryAsync(string ipAddress, CancellationToken ct = default)
    {
        var template = options.Value.LookupUrlTemplate;
        if (string.IsNullOrWhiteSpace(template) || !IsPublicAddress(ipAddress, out var ip))
            return null;

        var cacheKey = $"geoip:{ip}";
        if (cache.TryGetValue(cacheKey, out string? cached))
            return cached;

        var country = await FetchAsync(template.Replace("{ip}", ip.ToString(), StringComparison.Ordinal), ct);
        cache.Set(cacheKey, country, country is null ? FailureCacheTime : TimeSpan.FromHours(options.Value.CacheHours));
        return country;
    }

    private async Task<string?> FetchAsync(string url, CancellationToken ct)
    {
        using var timeout = CancellationTokenSource.CreateLinkedTokenSource(ct);
        timeout.CancelAfter(options.Value.TimeoutMs);
        try
        {
            var body = await http.GetStringAsync(url, timeout.Token);
            var country = PlanPriceResolver.NormalizeCountry(body);
            return country == PlanPriceResolver.DefaultCountry ? null : country;
        }
        catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException && !ct.IsCancellationRequested)
        {
            logger.LogWarning(ex, "Geo-IP lookup failed; the visitor gets DEFAULT prices");
            return null;
        }
    }

    private static bool IsPublicAddress(string raw, out IPAddress ip)
    {
        if (!IPAddress.TryParse(raw, out ip!)) return false;
        if (ip.IsIPv4MappedToIPv6) ip = ip.MapToIPv4();
        if (IPAddress.IsLoopback(ip) || ip.IsIPv6LinkLocal || ip.IsIPv6SiteLocal || ip.IsIPv6UniqueLocal) return false;
        if (ip.AddressFamily != AddressFamily.InterNetwork) return true;

        var b = ip.GetAddressBytes();
        var isPrivate = b[0] == 10 || (b[0] == 172 && b[1] is >= 16 and <= 31) || (b[0] == 192 && b[1] == 168) || (b[0] == 169 && b[1] == 254);
        return !isPrivate;
    }
}
