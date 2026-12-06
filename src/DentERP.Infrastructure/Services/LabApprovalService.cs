using DentERP.Application.Abstractions;
using DentERP.Application.Common;
using DentERP.Application.Platform;
using DentERP.Application.Tenants;
using DentERP.Domain.Entities;
using DentERP.Domain.Enums;
using DentERP.Domain.Exceptions;
using DentERP.Infrastructure.Identity;
using DentERP.Infrastructure.Persistence;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace DentERP.Infrastructure.Services;

/// <summary>Platform team reviews self-registered labs: contact them, then approve (trial starts) or reject.</summary>
public sealed class LabApprovalService(
    AppDbContext db,
    UserManager<AppUser> userManager,
    ICurrentUser currentUser,
    INotificationService notifications) : ILabApprovalService
{
    public async Task<PagedResult<LabApprovalRequestDto>> ListAsync(LabApprovalQuery query, CancellationToken ct = default)
    {
        await EnsureCanReviewAsync(ct);
        var status = query.Status ?? LabApprovalStatus.PendingApproval;

        var labs = db.Laboratories.AsNoTracking().Where(l => l.ApprovalStatus == status);
        var total = await labs.CountAsync(ct);
        var page = await labs
            .OrderByDescending(l => l.CreatedAtUtc)
            .Skip(query.Skip)
            .Take(query.NormalizedPageSize)
            .ToListAsync(ct);

        var owners = await OwnersAsync(page.Select(l => l.Id).ToList(), ct);
        var items = page.Select(l => ToDto(l, owners.GetValueOrDefault(l.Id))).ToList();
        return PagedResult<LabApprovalRequestDto>.Create(items, query.NormalizedPage, query.NormalizedPageSize, total);
    }

    public async Task<LabApprovalRequestDto> ApproveAsync(Guid labId, ApproveLabRequest request, CancellationToken ct = default)
    {
        await EnsureCanReviewAsync(ct);
        var lab = await FindLabAsync(labId, ct);

        lab.Approve(currentUser.FullName, request.Notes, DateTimeOffset.UtcNow);
        Audit(lab, "LabApproved", request.Notes);
        await db.SaveChangesAsync(ct);

        await notifications.NotifyRoleAsync(
            lab.Id, AppRoles.LabOwner, "Subscription", "Success",
            "تم تفعيل معملك",
            $"تمت الموافقة على {lab.NameAr}. الفترة التجريبية المجانية ({Laboratory.TrialDays} يوم) بدأت من النهارده.",
            "dashboard", lab.Id.ToString(), ct);

        return ToDto(lab, (await OwnersAsync([lab.Id], ct)).GetValueOrDefault(lab.Id));
    }

    public async Task<LabApprovalRequestDto> RejectAsync(Guid labId, RejectLabRequest request, CancellationToken ct = default)
    {
        await EnsureCanReviewAsync(ct);
        var lab = await FindLabAsync(labId, ct);

        lab.Reject(request.Reason, currentUser.FullName, DateTimeOffset.UtcNow);
        Audit(lab, "LabRejected", request.Reason);
        await db.SaveChangesAsync(ct);

        return ToDto(lab, (await OwnersAsync([lab.Id], ct)).GetValueOrDefault(lab.Id));
    }

    private async Task EnsureCanReviewAsync(CancellationToken ct)
    {
        if (!AppRoles.IsPlatformRole(currentUser.Role))
            throw new TenantViolationException("Platform staff authorization is required.");
        if (currentUser.Role == AppRoles.PlatformAdmin)
            return;

        var uid = currentUser.UserId ?? throw new UnauthorizedAccessException("Not authenticated.");
        var user = await userManager.FindByIdAsync(uid.ToString())
                   ?? throw new UnauthorizedAccessException("User not found.");
        if (!user.IsActive || !user.ResolvePlatformPermissions().CanManageTenants)
            throw new TenantViolationException("مراجعة طلبات المعامل الجديدة تتطلب صلاحية إدارة المعامل.");
    }

    private async Task<Laboratory> FindLabAsync(Guid labId, CancellationToken ct) =>
        await db.Laboratories.FirstOrDefaultAsync(l => l.Id == labId, ct)
        ?? throw new NotFoundException(nameof(Laboratory), labId);

    private async Task<Dictionary<Guid, AppUser>> OwnersAsync(IReadOnlyCollection<Guid> labIds, CancellationToken ct)
    {
        var owners = await userManager.Users.AsNoTracking()
            .Where(u => u.TenantId != null && labIds.Contains(u.TenantId.Value) && u.Role == AppRoles.LabOwner)
            .ToListAsync(ct);
        return owners.GroupBy(u => u.TenantId!.Value).ToDictionary(g => g.Key, g => g.First());
    }

    private void Audit(Laboratory lab, string action, string? details) =>
        db.AuditLogs.Add(new AuditLog
        {
            TenantId = lab.Id,
            ActorUserId = currentUser.UserId,
            ActorName = currentUser.FullName,
            ActorRole = currentUser.Role,
            Action = action,
            EntityType = nameof(Laboratory),
            EntityId = lab.Id.ToString(),
            DetailsJson = System.Text.Json.JsonSerializer.Serialize(new { details }),
        });

    private static LabApprovalRequestDto ToDto(Laboratory l, AppUser? owner) => new(
        l.Id, l.NameAr, l.NameEn,
        owner?.FullName ?? string.Empty,
        owner?.Email ?? l.Email ?? string.Empty,
        l.PhonePrimary, l.Governorate, l.City,
        l.CreatedAtUtc, l.ApprovalStatus, l.ApprovalRejectionReason, l.ApprovalNotes,
        l.ApprovalReviewedByName, l.ApprovalReviewedAtUtc);
}
