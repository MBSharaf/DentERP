using System.Text.Json;
using Denttag.Application.Platform;
using Denttag.Application.Staff;
using Denttag.Domain.Enums;
using Microsoft.AspNetCore.Identity;

namespace Denttag.Infrastructure.Identity;

public sealed class AppUser : IdentityUser<Guid>
{
    private static readonly JsonSerializerOptions JsonOpts = new(JsonSerializerDefaults.Web);

    public Guid? TenantId { get; set; }
    public string FullName { get; set; } = string.Empty;
    public string Role { get; set; } = AppRoles.LabOwner;
    public bool CanViewPrices { get; set; } = true;
    public string PreferredLang { get; set; } = "ar";
    public string PreferredTheme { get; set; } = "light";
    public bool IsActive { get; set; } = true;
    public DateTimeOffset CreatedAtUtc { get; set; } = DateTimeOffset.UtcNow;

    /// <summary>Human-readable specialty label, e.g. "فني بورسلين", "فني زيركون CAD", "فني إيماكس".</summary>
    public string SpecialtyLabel { get; set; } = string.Empty;

    /// <summary>Optional CSV of allowed ProductionStage names (e.g. "Layering,Glazing"). Empty means all stages.</summary>
    public string AllowedStagesCsv { get; set; } = string.Empty;

    /// <summary>Optional CSV of allowed restoration categories/keywords (e.g. "بورسلين,PFM,E.max"). Empty means all categories.</summary>
    public string AllowedCategoriesCsv { get; set; } = string.Empty;

    /// <summary>Serialized UserPermissionsDto set by LabOwner/LabManager.</summary>
    public string PermissionsJson { get; set; } = string.Empty;

    /// <summary>For doctor-portal users: the Doctor record (in this lab) whose cases they can see.</summary>
    public Guid? DoctorId { get; set; }

    /// <summary>Set when someone else chose the password (e.g. the lab created a doctor login); cleared on change.</summary>
    public bool MustChangePassword { get; set; }

    public UserPermissionsDto ResolvePermissions()
    {
        if (!string.IsNullOrWhiteSpace(PermissionsJson))
        {
            try
            {
                var parsed = JsonSerializer.Deserialize<UserPermissionsDto>(PermissionsJson, JsonOpts);
                if (parsed is not null)
                {
                    // Legacy LabManager records saved before CanEditCases/CanDeleteCases existed default to true unless explicitly revoked.
                    if (Role == AppRoles.LabManager)
                    {
                        var hasEditKey = PermissionsJson.Contains("canEditCases", StringComparison.OrdinalIgnoreCase);
                        var hasDelKey = PermissionsJson.Contains("canDeleteCases", StringComparison.OrdinalIgnoreCase);
                        if (!hasEditKey || !hasDelKey)
                        {
                            parsed = parsed with
                            {
                                CanEditCases = hasEditKey ? parsed.CanEditCases : true,
                                CanDeleteCases = hasDelKey ? parsed.CanDeleteCases : true,
                            };
                        }
                    }
                    return parsed;
                }
            }
            catch (JsonException) { /* unreadable saved permissions: fall back to role defaults */ }
        }

        return DefaultPermissionsForRole(Role, CanViewPrices);
    }

    public static UserPermissionsDto DefaultPermissionsForRole(string role, bool canViewPrices = false) => role switch
    {
        AppRoles.PlatformAdmin or AppRoles.LabOwner => new UserPermissionsDto(
            CanViewAllCases: true, CanCreateCases: true, CanAssignTechnicians: true,
            CanManageCatalog: true, CanManageDoctors: true, CanManageInvoices: true,
            CanManageInventory: true, CanViewFinance: true, CanViewPrices: true, OnlyAssignedCases: false,
            CanManageBlocks: true, CanLinkCaseBlocks: true, CanEditCases: true, CanDeleteCases: true),

        AppRoles.LabManager => new UserPermissionsDto(
            CanViewAllCases: true, CanCreateCases: true, CanAssignTechnicians: true,
            CanManageCatalog: true, CanManageDoctors: true, CanManageInvoices: true,
            CanManageInventory: true, CanViewFinance: true, CanViewPrices: true, OnlyAssignedCases: false,
            CanManageBlocks: true, CanLinkCaseBlocks: true, CanEditCases: true, CanDeleteCases: true),

        AppRoles.Supervisor => new UserPermissionsDto(
            CanViewAllCases: true, CanCreateCases: true, CanAssignTechnicians: true,
            CanManageCatalog: true, CanManageDoctors: true, CanManageInvoices: false,
            CanManageInventory: true, CanViewFinance: false, CanViewPrices: canViewPrices, OnlyAssignedCases: false,
            CanManageBlocks: false, CanLinkCaseBlocks: true),

        AppRoles.DataEntry => new UserPermissionsDto(
            CanViewAllCases: true, CanCreateCases: true, CanAssignTechnicians: false,
            CanManageCatalog: false, CanManageDoctors: true, CanManageInvoices: false,
            CanManageInventory: false, CanViewFinance: false, CanViewPrices: canViewPrices, OnlyAssignedCases: false),

        AppRoles.Milling => new UserPermissionsDto(
            CanViewAllCases: true, CanCreateCases: false, CanAssignTechnicians: false,
            CanManageCatalog: false, CanManageDoctors: false, CanManageInvoices: false,
            CanManageInventory: false, CanViewFinance: false, CanViewPrices: false, OnlyAssignedCases: false,
            CanManageBlocks: true, CanLinkCaseBlocks: true),

        AppRoles.Accountant => new UserPermissionsDto(
            CanViewAllCases: true, CanCreateCases: false, CanAssignTechnicians: false,
            CanManageCatalog: false, CanManageDoctors: true, CanManageInvoices: true,
            CanManageInventory: true, CanViewFinance: true, CanViewPrices: true, OnlyAssignedCases: false),

        AppRoles.Receptionist => new UserPermissionsDto(
            CanViewAllCases: true, CanCreateCases: true, CanAssignTechnicians: false,
            CanManageCatalog: false, CanManageDoctors: true, CanManageInvoices: false,
            CanManageInventory: false, CanViewFinance: false, CanViewPrices: canViewPrices, OnlyAssignedCases: false),

        AppRoles.Technician => new UserPermissionsDto(
            CanViewAllCases: false, CanCreateCases: false, CanAssignTechnicians: false,
            CanManageCatalog: false, CanManageDoctors: false, CanManageInvoices: false,
            CanManageInventory: false, CanViewFinance: false, CanViewPrices: false, OnlyAssignedCases: true),

        _ => new UserPermissionsDto(
            CanViewAllCases: false, CanCreateCases: false, CanAssignTechnicians: false,
            CanManageCatalog: false, CanManageDoctors: false, CanManageInvoices: false,
            CanManageInventory: false, CanViewFinance: false, CanViewPrices: false, OnlyAssignedCases: true),
    };

    public PlatformPermissionsDto ResolvePlatformPermissions()
    {
        if (Role == AppRoles.PlatformAdmin)
            return DefaultPlatformPermissionsForRole(AppRoles.PlatformAdmin);

        if (!string.IsNullOrWhiteSpace(PermissionsJson))
        {
            try
            {
                var parsed = JsonSerializer.Deserialize<PlatformPermissionsDto>(PermissionsJson, JsonOpts);
                if (parsed is not null)
                    return parsed with { MaxGraceApprovalDays = Math.Clamp(parsed.MaxGraceApprovalDays, 1, 7) };
            }
            catch (JsonException) { /* unreadable saved permissions: fall back to role defaults */ }
        }

        return DefaultPlatformPermissionsForRole(Role);
    }

    public static PlatformPermissionsDto DefaultPlatformPermissionsForRole(string role) => role switch
    {
        AppRoles.PlatformAdmin => new PlatformPermissionsDto(
            CanViewCeoAnalytics: true,
            CanApprovePayments: true,
            CanApproveGraceRequests: true,
            MaxGraceApprovalDays: 365,
            CanManageTenants: true,
            CanManagePromoCodes: true,
            CanSendBroadcasts: true,
            CanManagePlatformStaff: true,
            CanViewAuditLogs: true,
            CanExportReports: true,
            CanViewFinance: true,
            CanManageSupportTickets: true),

        // Unified Platform Admin ("الأدمن"): combines Operations + Billing/Finance + Support Tickets + Grace (max 7d) + Broadcasts
        AppRoles.PlatformOps => new PlatformPermissionsDto(
            CanViewCeoAnalytics: false,
            CanApprovePayments: true,
            CanApproveGraceRequests: true,
            MaxGraceApprovalDays: 7,
            CanManageTenants: true,
            CanManagePromoCodes: false,
            CanSendBroadcasts: true,
            CanManagePlatformStaff: false,
            CanViewAuditLogs: true,
            CanExportReports: true,
            CanViewFinance: true,
            CanManageSupportTickets: true),

        AppRoles.PlatformBilling => new PlatformPermissionsDto(
            CanViewCeoAnalytics: false,
            CanApprovePayments: true,
            CanApproveGraceRequests: false,
            MaxGraceApprovalDays: 1,
            CanManageTenants: false,
            CanManagePromoCodes: false,
            CanSendBroadcasts: false,
            CanManagePlatformStaff: false,
            CanViewAuditLogs: false,
            CanExportReports: true,
            CanViewFinance: true,
            CanManageSupportTickets: false),

        AppRoles.PlatformSupport => new PlatformPermissionsDto(
            CanViewCeoAnalytics: false,
            CanApprovePayments: false,
            CanApproveGraceRequests: true,
            MaxGraceApprovalDays: 3,
            CanManageTenants: false,
            CanManagePromoCodes: false,
            CanSendBroadcasts: false,
            CanManagePlatformStaff: false,
            CanViewAuditLogs: false,
            CanExportReports: false,
            CanViewFinance: false,
            CanManageSupportTickets: true),

        _ => new PlatformPermissionsDto(),
    };
}

public sealed class RefreshToken
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid UserId { get; set; }
    public Guid? TenantId { get; set; }
    public string TokenHash { get; set; } = string.Empty;
    public string? DeviceInfo { get; set; }
    public DateTimeOffset CreatedAtUtc { get; set; } = DateTimeOffset.UtcNow;
    public DateTimeOffset ExpiresAtUtc { get; set; }
    public DateTimeOffset? RevokedAtUtc { get; set; }
    public Guid? ReplacedByTokenId { get; set; }

    public bool IsActive => RevokedAtUtc is null && ExpiresAtUtc > DateTimeOffset.UtcNow;
}

/// <summary>
/// A lab an owner runs besides their home lab (<see cref="AppUser.TenantId"/>).
/// The owner signs in to the home lab and can switch the session to any lab listed here.
/// </summary>
public sealed class LabOwnership
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid UserId { get; set; }
    public Guid TenantId { get; set; }
    public DateTimeOffset CreatedAtUtc { get; set; } = DateTimeOffset.UtcNow;
}
