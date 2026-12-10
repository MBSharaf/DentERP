using Denttag.Domain.Entities;

namespace Denttag.Application.Services;

public sealed record LabServiceDto(
    Guid Id,
    string Category,
    string NameAr,
    string NameEn,
    ServiceUnitType UnitType,
    decimal DefaultPrice,
    int EstimatedDays,
    string DefaultStagesCsv,
    bool IsMockupService,
    bool IsActive,
    int SortOrder,
    string? Code = null,
    string? NameFr = null,
    string? Description = null,
    string? Material = null,
    Guid? WorkflowTemplateId = null,
    string? WorkflowTemplateNameAr = null,
    string? WorkflowTemplateNameEn = null,
    string? RequiredDepartmentsCsv = null,
    bool RequiresDoctorApproval = false);

public sealed record UpsertLabServiceRequest(
    string Category,
    string NameAr,
    string? NameEn,
    ServiceUnitType UnitType,
    decimal DefaultPrice,
    int EstimatedDays,
    string DefaultStagesCsv,
    bool IsMockupService,
    bool IsActive = true,
    int SortOrder = 0,
    string? Code = null,
    string? NameFr = null,
    string? Description = null,
    string? Material = null,
    Guid? WorkflowTemplateId = null,
    string? RequiredDepartmentsCsv = null,
    bool RequiresDoctorApproval = false);

public interface ILabServiceCatalog
{
    Task<IReadOnlyList<LabServiceDto>> ListAsync(bool includeInactive = false, CancellationToken ct = default);
    Task<LabServiceDto> CreateAsync(UpsertLabServiceRequest request, CancellationToken ct = default);
    Task<LabServiceDto> UpdateAsync(Guid id, UpsertLabServiceRequest request, CancellationToken ct = default);
    Task DeleteAsync(Guid id, CancellationToken ct = default);
}
