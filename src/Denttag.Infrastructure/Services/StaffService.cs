using System.Text.Json;
using Denttag.Application.Abstractions;
using Denttag.Application.Common;
using Denttag.Application.Staff;
using Denttag.Domain.Entities;
using Denttag.Domain.Enums;
using Denttag.Domain.Exceptions;
using Denttag.Infrastructure.Identity;
using Denttag.Infrastructure.Persistence;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace Denttag.Infrastructure.Services;

public sealed class StaffService(
    AppDbContext db,
    UserManager<AppUser> userManager,
    ITenantContext tenantContext,
    ICurrentUser currentUser,
    IUserAccessResolver accessResolver) : IStaffService
{
    private static readonly JsonSerializerOptions JsonOpts = new(JsonSerializerDefaults.Web);

    public async Task<PagedResult<StaffMemberDto>> ListAsync(PagedQuery query, CancellationToken ct = default)
    {
        var tenantId = tenantContext.GetRequiredTenantId();
        // A branch has no accounts of its own for the owner: they are linked through LabOwnerships.
        var ownerIds = await db.LabOwnerships.AsNoTracking().Where(o => o.TenantId == tenantId).Select(o => o.UserId).ToListAsync(ct);
        var q = userManager.Users.AsNoTracking().Where(u => u.TenantId == tenantId || ownerIds.Contains(u.Id));
        var total = await q.CountAsync(ct);

        var users = await q
            .OrderByDescending(u => u.CreatedAtUtc)
            .Skip(query.Skip)
            .Take(query.NormalizedPageSize)
            .ToListAsync(ct);

        var items = users.Select(MapDto).ToList();
        return PagedResult<StaffMemberDto>.Create(items, query.NormalizedPage, query.NormalizedPageSize, total);
    }

    public async Task<IReadOnlyList<TechnicianSummaryDto>> ListTechniciansAsync(CancellationToken ct = default)
    {
        var tenantId = tenantContext.GetRequiredTenantId();
        var staff = await userManager.Users.AsNoTracking()
            .Where(u => u.TenantId == tenantId && u.IsActive &&
                        (u.Role == AppRoles.Technician || u.Role == AppRoles.Supervisor || u.Role == AppRoles.LabManager || u.Role == AppRoles.LabOwner))
            .OrderBy(u => u.Role == AppRoles.Technician ? 0 : 1)
            .ThenBy(u => u.FullName)
            .ToListAsync(ct);

        // Counted in SQL: the stage history grows every day and never needs to leave the database.
        var stageCounts = await db.CaseStages.AsNoTracking()
            .Where(s => s.AssignedTechnicianId != null)
            .GroupBy(s => s.AssignedTechnicianId!.Value)
            .Select(g => new
            {
                TechId = g.Key,
                Active = g.Count(s => s.Status == StageStatus.NotStarted || s.Status == StageStatus.InProgress || s.Status == StageStatus.RevisionRequired),
                Completed = g.Count(s => s.Status == StageStatus.Completed),
            })
            .ToDictionaryAsync(x => x.TechId, ct);

        var remakes = await db.DentalCases.AsNoTracking()
            .Where(c => c.OriginalResponsibleTechnicianId != null)
            .GroupBy(c => c.OriginalResponsibleTechnicianId!.Value)
            .Select(g => new { TechId = g.Key, Count = g.Count() })
            .ToDictionaryAsync(x => x.TechId, x => x.Count, ct);

        return staff.Select(u =>
        {
            stageCounts.TryGetValue(u.Id, out var counts);
            var activeCount = counts?.Active ?? 0;
            var completedCount = counts?.Completed ?? 0;
            remakes.TryGetValue(u.Id, out var remakeCount);

            return new TechnicianSummaryDto(
                u.Id,
                u.FullName,
                u.Role,
                u.SpecialtyLabel,
                u.AllowedStagesCsv,
                u.AllowedCategoriesCsv,
                activeCount,
                completedCount,
                remakeCount);
        }).ToList();
    }

    public async Task<StaffMemberDto> CreateAsync(CreateStaffMemberRequest request, CancellationToken ct = default)
    {
        var tenantId = tenantContext.GetRequiredTenantId();
        if (!AppRoles.IsValidLabRole(request.Role))
            throw new DomainRuleException($"Invalid laboratory role '{request.Role}'.");
        if (request.Role == AppRoles.LabOwner)
            throw new DomainRuleException("لا يمكن إضافة صاحب معمل ثانٍ. كل معمل له صاحب واحد.", "single_lab_owner");

        var normalizedEmail = request.Email.Trim().ToUpperInvariant();
        if (await userManager.Users.AnyAsync(u => u.NormalizedEmail == normalizedEmail, ct))
            throw new ConflictException($"Email '{request.Email}' is already in use.", "duplicate_email");

        var perms = request.Permissions ?? AppUser.DefaultPermissionsForRole(request.Role, request.CanViewPrices);
        var effectiveCanViewPrices = request.Role is AppRoles.LabOwner or AppRoles.LabManager or AppRoles.Accountant
                                     || perms.CanViewPrices || request.CanViewPrices;
        perms = perms with { CanViewPrices = effectiveCanViewPrices };

        var user = new AppUser
        {
            TenantId = tenantId,
            UserName = request.Email.Trim(),
            Email = request.Email.Trim(),
            PhoneNumber = request.Phone.Trim(),
            FullName = request.FullName.Trim(),
            Role = request.Role,
            CanViewPrices = effectiveCanViewPrices,
            SpecialtyLabel = request.SpecialtyLabel?.Trim() ?? string.Empty,
            AllowedStagesCsv = request.AllowedStagesCsv?.Trim() ?? string.Empty,
            AllowedCategoriesCsv = request.AllowedCategoriesCsv?.Trim() ?? string.Empty,
            PermissionsJson = JsonSerializer.Serialize(perms, JsonOpts),
            EmailConfirmed = true,
            IsActive = true,
        };

        var result = await userManager.CreateAsync(user, request.Password);
        if (!result.Succeeded)
            throw new DomainRuleException(string.Join("; ", result.Errors.Select(e => e.Description)));

        return MapDto(user);
    }

    public async Task<StaffMemberDto> UpdateAsync(Guid staffUserId, UpdateStaffMemberRequest request, CancellationToken ct = default)
    {
        var tenantId = tenantContext.GetRequiredTenantId();
        if (!AppRoles.IsValidLabRole(request.Role))
            throw new DomainRuleException($"Invalid laboratory role '{request.Role}'.");

        var user = await userManager.Users.FirstOrDefaultAsync(
                       u => u.Id == staffUserId && u.TenantId == tenantId, ct)
                   ?? throw new NotFoundException("StaffMember", staffUserId);

        if (user.Id == currentUser.UserId && !request.IsActive)
            throw new DomainRuleException("You cannot deactivate your own account.");
        if ((user.Role == AppRoles.LabOwner) != (request.Role == AppRoles.LabOwner))
            throw new DomainRuleException("لا يمكن تغيير دور صاحب المعمل أو منح دور صاحب المعمل لمستخدم آخر.", "single_lab_owner");

        var perms = request.Permissions ?? AppUser.DefaultPermissionsForRole(request.Role, request.CanViewPrices);
        var effectiveCanViewPrices = request.Role is AppRoles.LabOwner or AppRoles.LabManager or AppRoles.Accountant
                                     || perms.CanViewPrices || request.CanViewPrices;
        perms = perms with { CanViewPrices = effectiveCanViewPrices };

        user.FullName = request.FullName.Trim();
        user.PhoneNumber = request.Phone.Trim();
        user.Role = request.Role;
        user.CanViewPrices = effectiveCanViewPrices;
        user.IsActive = request.IsActive;
        if (request.SpecialtyLabel is not null) user.SpecialtyLabel = request.SpecialtyLabel.Trim();
        if (request.AllowedStagesCsv is not null) user.AllowedStagesCsv = request.AllowedStagesCsv.Trim();
        if (request.AllowedCategoriesCsv is not null) user.AllowedCategoriesCsv = request.AllowedCategoriesCsv.Trim();
        user.PermissionsJson = JsonSerializer.Serialize(perms, JsonOpts);

        var result = await userManager.UpdateAsync(user);
        if (!result.Succeeded)
            throw new DomainRuleException(string.Join("; ", result.Errors.Select(e => e.Description)));

        accessResolver.Invalidate(user.Id);
        if (!user.IsActive)
            await RevokeSessionsAsync(user.Id, ct);
        return MapDto(user);
    }

    public async Task DeleteAsync(Guid staffUserId, CancellationToken ct = default)
    {
        var tenantId = tenantContext.GetRequiredTenantId();
        var user = await userManager.Users.FirstOrDefaultAsync(
                       u => u.Id == staffUserId && u.TenantId == tenantId, ct)
                   ?? throw new NotFoundException("StaffMember", staffUserId);

        if (user.Id == currentUser.UserId)
            throw new DomainRuleException("You cannot remove your own account.");

        user.IsActive = false;
        await userManager.UpdateAsync(user);
        accessResolver.Invalidate(user.Id);
        await RevokeSessionsAsync(user.Id, ct);
    }

    public async Task ResetPasswordAsync(Guid staffUserId, ResetStaffPasswordRequest request, CancellationToken ct = default)
    {
        var tenantId = tenantContext.GetRequiredTenantId();
        var user = await userManager.Users.FirstOrDefaultAsync(
                       u => u.Id == staffUserId && u.TenantId == tenantId, ct)
                   ?? throw new NotFoundException("StaffMember", staffUserId);

        var token = await userManager.GeneratePasswordResetTokenAsync(user);
        var result = await userManager.ResetPasswordAsync(user, token, request.NewPassword);
        if (!result.Succeeded)
            throw new DomainRuleException(string.Join("; ", result.Errors.Select(e => e.Description)));

        accessResolver.Invalidate(user.Id);
        await RevokeSessionsAsync(user.Id, ct);
    }

    private Task<int> RevokeSessionsAsync(Guid userId, CancellationToken ct)
    {
        var now = DateTimeOffset.UtcNow;
        return db.RefreshTokens
            .Where(t => t.UserId == userId && t.RevokedAtUtc == null)
            .ExecuteUpdateAsync(s => s.SetProperty(t => t.RevokedAtUtc, now), ct);
    }

    private static StaffMemberDto MapDto(AppUser u) => new(
        u.Id,
        u.FullName,
        u.Email ?? string.Empty,
        u.PhoneNumber ?? string.Empty,
        u.Role,
        u.CanViewPrices,
        u.IsActive,
        u.SpecialtyLabel,
        u.AllowedStagesCsv,
        u.AllowedCategoriesCsv,
        u.ResolvePermissions(),
        u.CreatedAtUtc);
}

public sealed class AuditLogQueryService(
    AppDbContext db,
    ITenantContext tenantContext) : IAuditLogQueryService
{
    public async Task<PagedResult<AuditLogDto>> ListAsync(
        PagedQuery query,
        AuditLogFilter filter,
        CancellationToken ct = default)
    {
        var (entityType, action) = (filter.EntityType, filter.Action);
        var q = db.AuditLogs.AsNoTracking();
        if (!tenantContext.IsPlatformAdmin)
        {
            var tenantId = tenantContext.GetRequiredTenantId();
            q = q.Where(a => a.TenantId == tenantId);
        }

        if (!string.IsNullOrWhiteSpace(entityType))
            q = q.Where(a => a.EntityType == entityType);

        if (!string.IsNullOrWhiteSpace(action))
            q = q.Where(a => a.Action == action);

        if (!string.IsNullOrWhiteSpace(filter.EntityTypes))
        {
            var types = filter.EntityTypes.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
            q = q.Where(a => types.Contains(a.EntityType));
        }

        if (!string.IsNullOrWhiteSpace(filter.EntityId))
            q = q.Where(a => a.EntityId == filter.EntityId);

        if (filter.From is { } from)
        {
            var fromUtc = LabClock.StartOfDayUtc(from);
            q = q.Where(a => a.CreatedAtUtc >= fromUtc);
        }

        if (filter.To is { } to)
        {
            var toUtc = LabClock.StartOfDayUtc(to.AddDays(1));
            q = q.Where(a => a.CreatedAtUtc < toUtc);
        }

        var total = await q.CountAsync(ct);
        var items = await q
            .OrderByDescending(a => a.CreatedAtUtc)
            .Skip(query.Skip)
            .Take(query.NormalizedPageSize)
            .Select(a => new AuditLogDto(
                a.Id,
                a.TenantId,
                a.ActorName,
                a.ActorRole,
                a.Action,
                a.EntityType,
                a.EntityId,
                a.DetailsJson,
                a.IpAddress,
                a.CreatedAtUtc))
            .ToListAsync(ct);

        return PagedResult<AuditLogDto>.Create(items, query.NormalizedPage, query.NormalizedPageSize, total);
    }
}
