using DentERP.Domain.Entities;

namespace DentERP.Application.Services;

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
    int SortOrder);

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
    int SortOrder = 0);

public interface ILabServiceCatalog
{
    Task<IReadOnlyList<LabServiceDto>> ListAsync(bool includeInactive = false, CancellationToken ct = default);
    Task<LabServiceDto> CreateAsync(UpsertLabServiceRequest request, CancellationToken ct = default);
    Task<LabServiceDto> UpdateAsync(Guid id, UpsertLabServiceRequest request, CancellationToken ct = default);
    Task DeleteAsync(Guid id, CancellationToken ct = default);
}
