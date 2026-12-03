using DentERP.Domain.Enums;
using Microsoft.AspNetCore.Authorization;

namespace DentERP.Api.Authorization;

public static class PermissionPolicies
{
    public const string PlatformAdminOnly = "PlatformAdminOnly";
    public const string PlatformTeam = "PlatformTeam";
    public const string LabOwnerOnly = "LabOwnerOnly";
    public const string LabManagement = "LabManagement";
    public const string StageAssignment = "StageAssignment";
    public const string CaseIntake = "CaseIntake";
    public const string ProductionAccess = "ProductionAccess";
    public const string FinanceAccess = "FinanceAccess";
    public const string InventoryAccess = "InventoryAccess";
    public const string AuditAccess = "AuditAccess";
    public const string SubscriptionVisibility = "SubscriptionVisibility";

    public static AuthorizationBuilder AddDentErpPolicies(this AuthorizationBuilder builder)
    {
        builder.AddPolicy(PlatformAdminOnly, p => p.RequireRole(AppRoles.PlatformAdmin));
        builder.AddPolicy(PlatformTeam, p => p.RequireRole(
            AppRoles.PlatformAdmin, AppRoles.PlatformOps, AppRoles.PlatformBilling, AppRoles.PlatformSupport));
        builder.AddPolicy(LabOwnerOnly, p => p.RequireRole(AppRoles.LabOwner));
        builder.AddPolicy(LabManagement, p => p.RequireRole(AppRoles.LabOwner, AppRoles.LabManager));
        builder.AddPolicy(StageAssignment, p => p.RequireRole(AppRoles.LabOwner, AppRoles.LabManager, AppRoles.Supervisor));
        builder.AddPolicy(CaseIntake, p => p.RequireRole(AppRoles.LabOwner, AppRoles.LabManager, AppRoles.Supervisor, AppRoles.Receptionist));
        builder.AddPolicy(ProductionAccess, p => p.RequireRole(
            AppRoles.LabOwner, AppRoles.LabManager, AppRoles.Supervisor, AppRoles.Receptionist, AppRoles.Technician, AppRoles.Courier));
        builder.AddPolicy(FinanceAccess, p => p.RequireRole(AppRoles.LabOwner, AppRoles.LabManager, AppRoles.Accountant));
        builder.AddPolicy(InventoryAccess, p => p.RequireRole(AppRoles.LabOwner, AppRoles.LabManager, AppRoles.Supervisor, AppRoles.Accountant));
        builder.AddPolicy(AuditAccess, p => p.RequireRole(
            AppRoles.PlatformAdmin, AppRoles.LabOwner, AppRoles.LabManager, AppRoles.Accountant));
        builder.AddPolicy(SubscriptionVisibility, p => p.RequireRole(
            AppRoles.PlatformAdmin, AppRoles.LabOwner, AppRoles.LabManager, AppRoles.Supervisor));
        return builder;
    }
}
