using Denttag.Application.Staff;
using Denttag.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.Memory;

namespace Denttag.Infrastructure.Identity;

/// <summary>
/// Reads a user's active flag, role and permissions from the database so that changes the Lab Owner makes
/// (grant, revoke, deactivate) apply on the very next request instead of when the access token expires.
/// A short cache keeps the per-request cost low; writers call <see cref="Invalidate"/>.
/// </summary>
public sealed class UserAccessResolver(AppDbContext db, IMemoryCache cache) : IUserAccessResolver
{
    private static readonly TimeSpan CacheDuration = TimeSpan.FromSeconds(30);

    private static string Key(Guid userId) => $"user-access:{userId:N}";

    public async Task<UserAccessSnapshot?> GetAsync(Guid userId, CancellationToken ct = default)
    {
        if (cache.TryGetValue(Key(userId), out UserAccessSnapshot? cached))
            return cached;

        var user = await db.Users.AsNoTracking().IgnoreQueryFilters()
            .FirstOrDefaultAsync(u => u.Id == userId, ct);
        var snapshot = user is null
            ? null
            : new UserAccessSnapshot(user.IsActive, user.Role, user.TenantId, user.ResolvePermissions());

        cache.Set(Key(userId), snapshot, CacheDuration);
        return snapshot;
    }

    public void Invalidate(Guid userId) => cache.Remove(Key(userId));
}
