using System.Text.Json;
using DentERP.Application.Abstractions;
using DentERP.Domain.Common;
using DentERP.Domain.Entities;
using DentERP.Domain.Exceptions;
using DentERP.Infrastructure.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;

namespace DentERP.Infrastructure.Persistence.Interceptors;

public sealed class TenantAndAuditSaveChangesInterceptor(
    ITenantContext tenantContext,
    ICurrentUser currentUser) : SaveChangesInterceptor
{
    private static readonly HashSet<Type> AuditIgnoredTypes =
    [
        typeof(AuditLog),
        typeof(RefreshToken),
    ];

    public override InterceptionResult<int> SavingChanges(
        DbContextEventData eventData,
        InterceptionResult<int> result)
    {
        EnforceTenancyAndCaptureAudit(eventData.Context);
        return base.SavingChanges(eventData, result);
    }

    public override ValueTask<InterceptionResult<int>> SavingChangesAsync(
        DbContextEventData eventData,
        InterceptionResult<int> result,
        CancellationToken cancellationToken = default)
    {
        EnforceTenancyAndCaptureAudit(eventData.Context);
        return base.SavingChangesAsync(eventData, result, cancellationToken);
    }

    private void EnforceTenancyAndCaptureAudit(DbContext? context)
    {
        if (context is null) return;

        var activeTenantId = tenantContext.TenantId;
        var isAdmin = tenantContext.IsPlatformAdmin;
        var auditEntries = new List<AuditLog>();

        foreach (var entry in context.ChangeTracker.Entries().ToList())
        {
            if (entry.State is EntityState.Unchanged or EntityState.Detached)
                continue;

            // 1. Strict multi-tenant isolation enforcement
            if (entry.Entity is ITenantEntity tenantEntity)
            {
                if (entry.State == EntityState.Added)
                {
                    if (tenantEntity.TenantId == Guid.Empty)
                    {
                        if (!activeTenantId.HasValue)
                            throw new TenantViolationException(
                                $"Cannot save {entry.Entity.GetType().Name} without an active TenantId.");
                        tenantEntity.TenantId = activeTenantId.Value;
                    }
                    else if (!isAdmin && activeTenantId.HasValue && tenantEntity.TenantId != activeTenantId.Value)
                    {
                        throw new TenantViolationException(
                            $"Cross-tenant insert blocked for {entry.Entity.GetType().Name}.");
                    }
                }
                else if (entry.State is EntityState.Modified or EntityState.Deleted)
                {
                    var originalTenantId = entry.OriginalValues.GetValue<Guid>(nameof(ITenantEntity.TenantId));
                    if (!isAdmin && activeTenantId.HasValue &&
                        (originalTenantId != activeTenantId.Value || tenantEntity.TenantId != activeTenantId.Value))
                    {
                        throw new TenantViolationException(
                            $"Cross-tenant mutation blocked for {entry.Entity.GetType().Name}.");
                    }
                }
            }

            // 2. Capture immutable audit log for business entities
            var entityType = entry.Entity.GetType();
            if (AuditIgnoredTypes.Contains(entityType) || entityType.Namespace?.StartsWith("Microsoft.AspNetCore.Identity") == true)
                continue;

            var entityId = entry.Properties.FirstOrDefault(p => p.Metadata.IsPrimaryKey())?.CurrentValue?.ToString()
                           ?? string.Empty;

            var changedProps = entry.State switch
            {
                EntityState.Added => entry.Properties
                    .Where(p => !IsSensitiveProperty(p.Metadata.Name))
                    .ToDictionary(p => p.Metadata.Name, p => p.CurrentValue),
                EntityState.Modified => entry.Properties
                    .Where(p => p.IsModified && !IsSensitiveProperty(p.Metadata.Name))
                    .ToDictionary(p => p.Metadata.Name, p => (object?)new { From = p.OriginalValue, To = p.CurrentValue }),
                EntityState.Deleted => new Dictionary<string, object?> { ["Deleted"] = true },
                _ => new Dictionary<string, object?>(),
            };

            if (entry.State == EntityState.Modified && changedProps.Count == 0)
                continue;

            var resolvedTenantId = entry.Entity is ITenantEntity te
                ? te.TenantId
                : entry.Entity is Laboratory lab
                    ? lab.Id
                    : activeTenantId;

            auditEntries.Add(new AuditLog
            {
                TenantId = resolvedTenantId,
                ActorUserId = currentUser.UserId,
                ActorName = currentUser.FullName,
                ActorRole = currentUser.Role,
                Action = entry.State.ToString(),
                EntityType = entityType.Name,
                EntityId = entityId,
                DetailsJson = JsonSerializer.Serialize(changedProps),
                IpAddress = currentUser.IpAddress,
                CreatedAtUtc = DateTimeOffset.UtcNow,
            });
        }

        if (auditEntries.Count > 0)
        {
            context.Set<AuditLog>().AddRange(auditEntries);
        }
    }

    private static bool IsSensitiveProperty(string name) =>
        name.Contains("Password", StringComparison.OrdinalIgnoreCase)
        || name.Contains("Secret", StringComparison.OrdinalIgnoreCase)
        || name.Contains("Hash", StringComparison.OrdinalIgnoreCase)
        || name.Contains("Pin", StringComparison.OrdinalIgnoreCase)
        || name.Contains("Token", StringComparison.OrdinalIgnoreCase)
        || name.Equals("RowVersion", StringComparison.OrdinalIgnoreCase);
}
