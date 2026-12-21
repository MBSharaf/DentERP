using Denttag.Application.System;
using Denttag.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace Denttag.Infrastructure.Services;

public sealed class RequestGuardReader(AppDbContext db) : IRequestGuardReader
{
    public Task<LabGuardSnapshot?> GetLabSnapshotAsync(Guid tenantId, CancellationToken ct = default) =>
        db.Laboratories.AsNoTracking()
            .Where(l => l.Id == tenantId)
            .Select(l => new LabGuardSnapshot(
                l.ApprovalStatus,
                l.IsActive,
                l.SubscriptionStatus,
                l.SubscriptionEndsAtUtc,
                l.MonthlySubscriptionPrice))
            .FirstOrDefaultAsync(ct);

    public async Task<bool> IsPortalLinkUsableAsync(Guid linkId, CancellationToken ct = default)
    {
        var link = await db.DoctorPortalLinks.IgnoreQueryFilters().AsNoTracking()
            .Include(l => l.Doctor)
            .FirstOrDefaultAsync(l => l.Id == linkId, ct);
        return link is not null
               && link.IsUsableAt(DateTimeOffset.UtcNow)
               && link.Doctor is { IsDeleted: false, IsArchived: false };
    }
}
