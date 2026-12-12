using System.Collections.Concurrent;
using System.Text.Json;
using Denttag.Application.Abstractions;
using Microsoft.Extensions.Caching.Distributed;
using Microsoft.Extensions.Logging;

namespace Denttag.Infrastructure.Caching;

/// <summary>
/// Distributed cache service using IDistributedCache (Redis via StackExchangeRedis in prod,
/// MemoryDistributedCache locally) with strict tenant key namespacing and single-flight
/// lock protection against thundering-herd cache stampedes.
/// </summary>
public sealed class DistributedLabCacheService(
    IDistributedCache cache,
    ILogger<DistributedLabCacheService> logger) : ILabCacheService
{
    private static readonly JsonSerializerOptions JsonOpts = new(JsonSerializerDefaults.Web);
    private readonly ConcurrentDictionary<string, SemaphoreSlim> _locks = new(StringComparer.Ordinal);

    private static string BuildKey(Guid tenantId, string segment) => $"t:{tenantId:N}:{segment}";

    public async Task<T> GetOrCreateAsync<T>(
        Guid tenantId,
        string segment,
        TimeSpan ttl,
        Func<CancellationToken, Task<T>> factory,
        CancellationToken ct = default)
    {
        var key = BuildKey(tenantId, segment);

        var hit = await TryGetAsync<T>(key, ct);
        if (hit.Found)
            return hit.Value!;

        var gate = _locks.GetOrAdd(key, static _ => new SemaphoreSlim(1, 1));
        await gate.WaitAsync(ct);
        try
        {
            // Double-check after entering single-flight lock
            var second = await TryGetAsync<T>(key, ct);
            if (second.Found)
                return second.Value!;

            var fresh = await factory(ct);
            await TrySetAsync(key, fresh, ttl, ct);
            return fresh;
        }
        finally
        {
            gate.Release();
        }
    }

    public async Task RemoveAsync(Guid tenantId, string segment, CancellationToken ct = default)
    {
        var key = BuildKey(tenantId, segment);
        try
        {
            await cache.RemoveAsync(key, ct);
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            logger.LogWarning(ex, "Cache eviction failed for key {CacheKey}; continuing.", key);
        }
    }

    public async Task RemoveManyAsync(Guid tenantId, IEnumerable<string> segments, CancellationToken ct = default)
    {
        foreach (var seg in segments)
            await RemoveAsync(tenantId, seg, ct);
    }

    public Task InvalidateDashboardAsync(Guid tenantId, CancellationToken ct = default) =>
        RemoveManyAsync(tenantId, LabCacheKeys.AllDashboardPeriods, ct);

    private async Task<(bool Found, T? Value)> TryGetAsync<T>(string key, CancellationToken ct)
    {
        try
        {
            var bytes = await cache.GetAsync(key, ct);
            if (bytes is null || bytes.Length == 0)
                return (false, default);
            var parsed = JsonSerializer.Deserialize<T>(bytes, JsonOpts);
            return parsed is not null ? (true, parsed) : (false, default);
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            logger.LogWarning(ex, "Distributed cache read failed for key {CacheKey}; falling back to database.", key);
            return (false, default);
        }
    }

    private async Task TrySetAsync<T>(string key, T value, TimeSpan ttl, CancellationToken ct)
    {
        try
        {
            var bytes = JsonSerializer.SerializeToUtf8Bytes(value, JsonOpts);
            await cache.SetAsync(
                key,
                bytes,
                new DistributedCacheEntryOptions { AbsoluteExpirationRelativeToNow = ttl },
                ct);
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            logger.LogWarning(ex, "Distributed cache write failed for key {CacheKey}; continuing.", key);
        }
    }
}
