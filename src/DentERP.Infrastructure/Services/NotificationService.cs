using DentERP.Application.Abstractions;
using DentERP.Application.Platform;
using DentERP.Domain.Entities;
using DentERP.Domain.Enums;
using DentERP.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace DentERP.Infrastructure.Services;

public sealed class NotificationService(
    AppDbContext db,
    ICurrentUser currentUser) : INotificationService
{
    public async Task NotifyUserAsync(
        Guid? tenantId,
        Guid targetUserId,
        string category,
        string severity,
        string titleAr,
        string bodyAr,
        string actionRoute,
        string? entityId = null,
        CancellationToken ct = default)
    {
        db.AppNotifications.Add(new AppNotification
        {
            TenantId = tenantId,
            TargetUserId = targetUserId,
            TargetRole = null,
            Category = category,
            Severity = severity,
            TitleAr = titleAr.Length > 195 ? titleAr[..195] : titleAr,
            BodyAr = bodyAr.Length > 590 ? bodyAr[..590] : bodyAr,
            ActionRoute = actionRoute,
            EntityId = entityId,
        });
        await db.SaveChangesAsync(ct);
    }

    public async Task NotifyRoleAsync(
        Guid? tenantId,
        string targetRole,
        string category,
        string severity,
        string titleAr,
        string bodyAr,
        string actionRoute,
        string? entityId = null,
        CancellationToken ct = default)
    {
        db.AppNotifications.Add(new AppNotification
        {
            TenantId = tenantId,
            TargetUserId = null,
            TargetRole = targetRole,
            Category = category,
            Severity = severity,
            TitleAr = titleAr.Length > 195 ? titleAr[..195] : titleAr,
            BodyAr = bodyAr.Length > 590 ? bodyAr[..590] : bodyAr,
            ActionRoute = actionRoute,
            EntityId = entityId,
        });
        await db.SaveChangesAsync(ct);
    }

    public Task NotifyPlatformTeamAsync(
        string category,
        string severity,
        string titleAr,
        string bodyAr,
        string actionRoute,
        string? entityId = null,
        CancellationToken ct = default) =>
        NotifyRoleAsync(null, "PlatformTeam", category, severity, titleAr, bodyAr, actionRoute, entityId, ct);

    public async Task<NotificationsFeedDto> GetMyNotificationsAsync(int take = 30, CancellationToken ct = default)
    {
        var uid = currentUser.UserId;
        var role = currentUser.Role;
        var isPlatform = AppRoles.IsPlatformRole(role);
        var tenantId = currentUser.TenantId;

        var q = db.AppNotifications.AsNoTracking();
        if (isPlatform)
        {
            q = q.Where(n =>
                n.TenantId == null &&
                (n.TargetUserId == uid || n.TargetRole == "PlatformTeam" || n.TargetRole == role));
        }
        else
        {
            q = q.Where(n =>
                n.TenantId == tenantId &&
                (n.TargetUserId == uid ||
                 n.TargetRole == role ||
                 (n.TargetRole == "LabLeadership" && (role == AppRoles.LabOwner || role == AppRoles.LabManager || role == AppRoles.Supervisor))));
        }

        var unread = await q.CountAsync(n => !n.IsRead, ct);
        var rows = await q
            .OrderByDescending(n => n.CreatedAtUtc)
            .Take(Math.Clamp(take, 5, 60))
            .Select(n => new AppNotificationDto(
                n.Id,
                n.Category,
                n.Severity,
                n.TitleAr,
                n.BodyAr,
                n.ActionRoute,
                n.EntityId,
                n.IsRead,
                n.CreatedAtUtc))
            .ToListAsync(ct);

        return new NotificationsFeedDto(unread, rows);
    }

    public async Task MarkReadAsync(Guid id, CancellationToken ct = default)
    {
        var item = await db.AppNotifications.FirstOrDefaultAsync(n => n.Id == id, ct);
        if (item is null) return;

        var isPlatform = AppRoles.IsPlatformRole(currentUser.Role);
        if (!isPlatform && item.TenantId != currentUser.TenantId) return;

        if (!item.IsRead)
        {
            item.IsRead = true;
            await db.SaveChangesAsync(ct);
        }
    }

    public async Task MarkAllReadAsync(CancellationToken ct = default)
    {
        var uid = currentUser.UserId;
        var role = currentUser.Role;
        var isPlatform = AppRoles.IsPlatformRole(role);
        var tenantId = currentUser.TenantId;

        var q = db.AppNotifications.Where(n => !n.IsRead);
        if (isPlatform)
        {
            q = q.Where(n =>
                n.TenantId == null &&
                (n.TargetUserId == uid || n.TargetRole == "PlatformTeam" || n.TargetRole == role));
        }
        else
        {
            q = q.Where(n =>
                n.TenantId == tenantId &&
                (n.TargetUserId == uid ||
                 n.TargetRole == role ||
                 (n.TargetRole == "LabLeadership" && (role == AppRoles.LabOwner || role == AppRoles.LabManager || role == AppRoles.Supervisor))));
        }

        var unreadList = await q.ToListAsync(ct);
        if (unreadList.Count == 0) return;
        foreach (var n in unreadList) n.IsRead = true;
        await db.SaveChangesAsync(ct);
    }
}
