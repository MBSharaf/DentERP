using Denttag.Application.Abstractions;
using Denttag.Application.Accounting;
using Denttag.Application.Common;
using Denttag.Domain.Entities;
using Denttag.Domain.Exceptions;
using Denttag.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace Denttag.Infrastructure.Services;

/// <summary>
/// Closes the books through a day so nothing can be posted on or before it. The accounting engine
/// enforces the lock on every journal entry; changes to the lock land in the audit log through the
/// save interceptor.
/// </summary>
public sealed class PeriodLockService(
    AppDbContext db,
    ITenantContext tenantContext,
    ICurrentUser currentUser) : IPeriodLockService
{
    public async Task<PeriodLockDto> GetAsync(CancellationToken ct = default)
    {
        var lab = await LoadAsync(ct);
        return Map(lab);
    }

    public async Task<PeriodLockDto> SetAsync(SetPeriodLockRequest request, CancellationToken ct = default)
    {
        if (request.LockedThrough is { } day && day >= LabClock.Today())
            throw new DomainRuleException("Only days that have ended can be locked.", "future_date");

        var lab = await LoadAsync(ct);
        lab.BooksLockedThroughDate = request.LockedThrough;
        lab.BooksLockedAtUtc = request.LockedThrough is null ? null : DateTimeOffset.UtcNow;
        lab.BooksLockedByName = request.LockedThrough is null ? null : currentUser.FullName;
        await db.SaveChangesAsync(ct);
        return Map(lab);
    }

    private async Task<Laboratory> LoadAsync(CancellationToken ct)
    {
        var tenantId = tenantContext.GetRequiredTenantId();
        return await db.Laboratories.FirstOrDefaultAsync(l => l.Id == tenantId, ct)
               ?? throw new NotFoundException(nameof(Laboratory), tenantId);
    }

    private static PeriodLockDto Map(Laboratory lab) =>
        new(lab.BooksLockedThroughDate, lab.BooksLockedAtUtc, lab.BooksLockedByName);
}
