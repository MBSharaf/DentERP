using Denttag.Domain.Enums;
using Microsoft.AspNetCore.Authorization;

namespace Denttag.Api.Authorization;

public static class PermissionPolicies
{
    public const string PlatformAdminOnly = "PlatformAdminOnly";
    public const string PlatformTeam = "PlatformTeam";
    public const string LabOwnerOnly = "LabOwnerOnly";
    public const string LabManagement = "LabManagement";
    public const string StageAssignment = "StageAssignment";
    public const string CaseIntake = "CaseIntake";
    public const string CaseEdit = "CaseEdit";
    public const string CaseDelete = "CaseDelete";
    public const string ProductionAccess = "ProductionAccess";
    public const string FinanceAccess = "FinanceAccess";
    public const string InventoryAccess = "InventoryAccess";
    public const string AuditAccess = "AuditAccess";
    public const string SubscriptionVisibility = "SubscriptionVisibility";
    public const string UserManagement = "UserManagement";
    public const string BlockManagement = "BlockManagement";
    public const string BlockLinking = "BlockLinking";
    public const string DoctorPortal = "DoctorPortal";

    public static AuthorizationBuilder AddDenttagPolicies(this AuthorizationBuilder builder)
    {
        builder.AddPolicy(PlatformAdminOnly, p => p.RequireRole(AppRoles.PlatformAdmin));
        builder.AddPolicy(PlatformTeam, p => p.RequireRole(
            AppRoles.PlatformAdmin, AppRoles.PlatformOps, AppRoles.PlatformBilling, AppRoles.PlatformSupport));
        builder.AddPolicy(LabOwnerOnly, p => p.RequireRole(AppRoles.LabOwner));
        builder.AddPolicy(LabManagement, p => p.RequireRole(AppRoles.LabOwner, AppRoles.LabManager));
        // Only the Lab Owner adds, edits, disables users and changes their permissions.
        builder.AddPolicy(UserManagement, p => p.RequireRole(AppRoles.LabOwner));
        builder.AddPolicy(DoctorPortal, p => p.RequireRole(AppRoles.Doctor));

        // Capability policies follow the per-user permissions the Lab Owner sets (role defaults apply until changed).
        builder.AddPolicy(StageAssignment, p => p.AddRequirements(new LabPermissionRequirement(StageAssignment, x => x.CanAssignTechnicians)));
        builder.AddPolicy(CaseIntake, p => p.AddRequirements(new LabPermissionRequirement(CaseIntake, x => x.CanCreateCases)));
        builder.AddPolicy(CaseEdit, p => p.AddRequirements(new LabPermissionRequirement(CaseEdit, x => x.CanEditCases)));
        builder.AddPolicy(CaseDelete, p => p.AddRequirements(new LabPermissionRequirement(CaseDelete, x => x.CanDeleteCases)));
        builder.AddPolicy(BlockManagement, p => p.AddRequirements(new LabPermissionRequirement(BlockManagement, x => x.CanManageBlocks)));
        builder.AddPolicy(BlockLinking, p => p.AddRequirements(new LabPermissionRequirement(BlockLinking, x => x.CanLinkCaseBlocks)));
        builder.AddPolicy(ProductionAccess, p => p.RequireRole(
            AppRoles.LabOwner, AppRoles.LabManager, AppRoles.Supervisor, AppRoles.Receptionist, AppRoles.Technician, AppRoles.Courier,
            AppRoles.DataEntry, AppRoles.Milling));
        builder.AddPolicy(FinanceAccess, p => p.AddRequirements(new LabPermissionRequirement(FinanceAccess, x => x.CanViewFinance)));
        builder.AddPolicy(InventoryAccess, p => p.AddRequirements(new LabPermissionRequirement(InventoryAccess, x => x.CanManageInventory)));
        builder.AddPolicy(AuditAccess, p => p.RequireRole(
            AppRoles.PlatformAdmin, AppRoles.LabOwner, AppRoles.LabManager, AppRoles.Accountant));
        builder.AddPolicy(SubscriptionVisibility, p => p.RequireRole(
            AppRoles.PlatformAdmin, AppRoles.LabOwner, AppRoles.LabManager));
        return builder;
    }
}
