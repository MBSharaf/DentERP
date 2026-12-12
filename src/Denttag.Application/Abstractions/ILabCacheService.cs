namespace Denttag.Application.Abstractions;

/// <summary>
/// Tenant-isolated distributed cache backed by Redis in production (when ConnectionStrings:Redis is configured)
/// with automatic in-memory distributed cache fallback in single-node/dev environments.
/// </summary>
public interface ILabCacheService
{
    Task<T> GetOrCreateAsync<T>(
        Guid tenantId,
        string segment,
        TimeSpan ttl,
        Func<CancellationToken, Task<T>> factory,
        CancellationToken ct = default);

    Task RemoveAsync(Guid tenantId, string segment, CancellationToken ct = default);

    Task RemoveManyAsync(Guid tenantId, IEnumerable<string> segments, CancellationToken ct = default);

    Task InvalidateDashboardAsync(Guid tenantId, CancellationToken ct = default);
}

public static class LabCacheKeys
{
    public const string LabProfile = "lab:profile";
    public const string ServicesActive = "catalog:services:active";
    public const string ServicesAll = "catalog:services:all";
    public const string DepartmentsActive = "workflow:depts:active";
    public const string DepartmentsAll = "workflow:depts:all";
    public const string WorkflowsActive = "workflow:templates:active";
    public const string WorkflowsAll = "workflow:templates:all";
    public const string RemakeReasonsActive = "remake:reasons:active";
    public const string RemakeReasonsAll = "remake:reasons:all";

    public static string ExecutiveDashboard(string period) =>
        $"dashboard:exec:{(string.IsNullOrWhiteSpace(period) ? "monthly" : period.Trim().ToLowerInvariant())}";

    public static readonly string[] AllDashboardPeriods =
    [
        "dashboard:exec:monthly",
        "dashboard:exec:quarterly",
        "dashboard:exec:yearly",
    ];
}
