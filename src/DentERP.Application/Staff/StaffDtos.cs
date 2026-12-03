using DentERP.Application.Common;

namespace DentERP.Application.Staff;

public sealed record UserPermissionsDto(
    bool CanViewAllCases = true,
    bool CanCreateCases = true,
    bool CanAssignTechnicians = false,
    bool CanManageCatalog = false,
    bool CanManageDoctors = false,
    bool CanManageInvoices = false,
    bool CanManageInventory = false,
    bool CanViewFinance = false,
    bool CanViewPrices = false,
    bool OnlyAssignedCases = false);

public sealed record StaffMemberDto(
    Guid Id,
    string FullName,
    string Email,
    string Phone,
    string Role,
    bool CanViewPrices,
    bool IsActive,
    string SpecialtyLabel,
    string AllowedStagesCsv,
    string AllowedCategoriesCsv,
    UserPermissionsDto Permissions,
    DateTimeOffset CreatedAtUtc);

public sealed record CreateStaffMemberRequest(
    string FullName,
    string Email,
    string Phone,
    string Password,
    string Role,
    bool CanViewPrices = false,
    string? SpecialtyLabel = null,
    string? AllowedStagesCsv = null,
    string? AllowedCategoriesCsv = null,
    UserPermissionsDto? Permissions = null);

public sealed record UpdateStaffMemberRequest(
    string FullName,
    string Phone,
    string Role,
    bool CanViewPrices,
    bool IsActive,
    string? SpecialtyLabel = null,
    string? AllowedStagesCsv = null,
    string? AllowedCategoriesCsv = null,
    UserPermissionsDto? Permissions = null);

public sealed record TechnicianSummaryDto(
    Guid Id,
    string FullName,
    string Role,
    string SpecialtyLabel,
    string AllowedStagesCsv,
    string AllowedCategoriesCsv,
    int ActiveAssignedStagesCount,
    int CompletedStagesCount,
    int RemakesAttributedCount);

public interface IStaffService
{
    Task<PagedResult<StaffMemberDto>> ListAsync(PagedQuery query, CancellationToken ct = default);
    Task<IReadOnlyList<TechnicianSummaryDto>> ListTechniciansAsync(CancellationToken ct = default);
    Task<StaffMemberDto> CreateAsync(CreateStaffMemberRequest request, CancellationToken ct = default);
    Task<StaffMemberDto> UpdateAsync(Guid staffUserId, UpdateStaffMemberRequest request, CancellationToken ct = default);
    Task DeleteAsync(Guid staffUserId, CancellationToken ct = default);
}

public sealed record AuditLogDto(
    Guid Id,
    Guid? TenantId,
    string ActorName,
    string ActorRole,
    string Action,
    string EntityType,
    string EntityId,
    string DetailsJson,
    string? IpAddress,
    DateTimeOffset CreatedAtUtc);

public interface IAuditLogQueryService
{
    Task<PagedResult<AuditLogDto>> ListAsync(PagedQuery query, string? entityType, string? action, CancellationToken ct = default);
}
