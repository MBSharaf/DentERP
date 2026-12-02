using DentERP.Application.Abstractions;
using DentERP.Application.Common;
using DentERP.Application.Staff;
using DentERP.Domain.Enums;
using DentERP.Domain.Exceptions;
using DentERP.Infrastructure.Identity;
using DentERP.Infrastructure.Persistence;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace DentERP.Infrastructure.Services;

public sealed class StaffService(
    UserManager<AppUser> userManager,
    ITenantContext tenantContext,
    ICurrentUser currentUser) : IStaffService
{
    public async Task<PagedResult<StaffMemberDto>> ListAsync(PagedQuery query, CancellationToken ct = default)
    {
        var tenantId = tenantContext.GetRequiredTenantId();
        var q = userManager.Users.AsNoTracking().Where(u => u.TenantId == tenantId);
        var total = await q.CountAsync(ct);

        var items = await q
            .OrderByDescending(u => u.CreatedAtUtc)
            .Skip(query.Skip)
            .Take(query.NormalizedPageSize)
            .Select(u => new StaffMemberDto(
                u.Id,
                u.FullName,
                u.Email ?? string.Empty,
                u.PhoneNumber ?? string.Empty,
                u.Role,
                u.CanViewPrices,
                u.IsActive,
                u.CreatedAtUtc))
            .ToListAsync(ct);

        return PagedResult<StaffMemberDto>.Create(items, query.NormalizedPage, query.NormalizedPageSize, total);
    }

    public async Task<StaffMemberDto> CreateAsync(CreateStaffMemberRequest request, CancellationToken ct = default)
    {
        var tenantId = tenantContext.GetRequiredTenantId();
        if (!AppRoles.IsValidLabRole(request.Role))
            throw new DomainRuleException($"Invalid laboratory role '{request.Role}'.");

        var normalizedEmail = request.Email.Trim().ToUpperInvariant();
        if (await userManager.Users.AnyAsync(u => u.NormalizedEmail == normalizedEmail, ct))
            throw new ConflictException($"Email '{request.Email}' is already in use.", "duplicate_email");

        var canViewPrices = request.Role is AppRoles.LabOwner or AppRoles.LabManager or AppRoles.Accountant
                            || (request.Role == AppRoles.Receptionist && request.CanViewPrices);

        var user = new AppUser
        {
            TenantId = tenantId,
            UserName = request.Email.Trim(),
            Email = request.Email.Trim(),
            PhoneNumber = request.Phone.Trim(),
            FullName = request.FullName.Trim(),
            Role = request.Role,
            CanViewPrices = canViewPrices,
            EmailConfirmed = true,
            IsActive = true,
        };

        var result = await userManager.CreateAsync(user, request.Password);
        if (!result.Succeeded)
            throw new DomainRuleException(string.Join("; ", result.Errors.Select(e => e.Description)));

        return new StaffMemberDto(
            user.Id,
            user.FullName,
            user.Email ?? string.Empty,
            user.PhoneNumber ?? string.Empty,
            user.Role,
            user.CanViewPrices,
            user.IsActive,
            user.CreatedAtUtc);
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

        user.FullName = request.FullName.Trim();
        user.PhoneNumber = request.Phone.Trim();
        user.Role = request.Role;
        user.CanViewPrices = request.Role is AppRoles.LabOwner or AppRoles.LabManager or AppRoles.Accountant
                             || (request.Role == AppRoles.Receptionist && request.CanViewPrices);
        user.IsActive = request.IsActive;

        var result = await userManager.UpdateAsync(user);
        if (!result.Succeeded)
            throw new DomainRuleException(string.Join("; ", result.Errors.Select(e => e.Description)));

        return new StaffMemberDto(
            user.Id,
            user.FullName,
            user.Email ?? string.Empty,
            user.PhoneNumber ?? string.Empty,
            user.Role,
            user.CanViewPrices,
            user.IsActive,
            user.CreatedAtUtc);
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
    }
}

public sealed class AuditLogQueryService(
    AppDbContext db,
    ITenantContext tenantContext) : IAuditLogQueryService
{
    public async Task<PagedResult<AuditLogDto>> ListAsync(
        PagedQuery query,
        string? entityType,
        string? action,
        CancellationToken ct = default)
    {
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
