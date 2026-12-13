using Denttag.Domain.Enums;
using Denttag.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace Denttag.Infrastructure.Identity;

/// <summary>Which labs an owner may open: the home lab plus every branch recorded in <see cref="LabOwnership"/>.</summary>
internal static class LabOwnershipRules
{
    public static async Task<bool> OwnsAsync(AppDbContext db, AppUser user, Guid tenantId, CancellationToken ct) =>
        user.Role == AppRoles.LabOwner && user.IsActive &&
        (user.TenantId == tenantId ||
         await db.LabOwnerships.AnyAsync(o => o.UserId == user.Id && o.TenantId == tenantId, ct));

    public static async Task<List<Guid>> OwnedLabIdsAsync(AppDbContext db, AppUser user, CancellationToken ct)
    {
        var ids = new List<Guid>();
        if (user.TenantId is { } home) ids.Add(home);
        if (user.Role != AppRoles.LabOwner) return ids;
        var branches = await db.LabOwnerships.AsNoTracking()
            .Where(o => o.UserId == user.Id)
            .OrderBy(o => o.CreatedAtUtc)
            .Select(o => o.TenantId)
            .ToListAsync(ct);
        ids.AddRange(branches.Where(b => !ids.Contains(b)));
        return ids;
    }
}
