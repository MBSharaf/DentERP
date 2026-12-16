using Denttag.Application.Common;
using Denttag.Domain.Entities;

namespace Denttag.Application.Milling;

public sealed record CreateMillingBlockRequest(
    string BlockName,
    BlockTranslucency Translucency,
    decimal ScaleFactor,
    string VitaShade,
    Guid? SupplierId = null,
    string? LotNumber = null,
    string? Notes = null);

public sealed record UpdateMillingBlockStatusRequest(MillingBlockStatus Status);

public sealed record MillingBlockDto(
    Guid Id,
    string Code,
    string BlockName,
    BlockTranslucency Translucency,
    decimal ScaleFactor,
    string VitaShade,
    Guid? SupplierId,
    string SupplierName,
    string? LotNumber,
    string? Notes,
    MillingBlockStatus Status,
    string CreatedByName,
    DateTimeOffset CreatedAtUtc,
    int CasesCount,
    int TotalUnitsMilled = 0);

public sealed record LinkCaseToBlockRequest(Guid CaseId, string? TeethFdi = null, string? Notes = null);

public sealed record CaseBlockUsageDto(
    Guid Id,
    Guid CaseId,
    string CaseNumber,
    string PatientName,
    string DoctorName,
    Guid BlockId,
    string BlockCode,
    string BlockName,
    BlockTranslucency Translucency,
    string VitaShade,
    decimal ScaleFactor,
    string SupplierName,
    string? LotNumber,
    string? TeethFdi,
    string? Notes,
    string LinkedByName,
    DateTimeOffset LinkedAtUtc,
    int UnitsCount = 0,
    string PrimaryServiceAr = "",
    string PrimaryServiceEn = "");

public sealed class MillingBlockQuery : PagedQuery
{
    /// <summary>Matches block code, block name, shade or lot number.</summary>
    public string? Search { get; set; }
    public MillingBlockStatus? Status { get; set; }
}

public interface IMillingService
{
    Task<PagedResult<MillingBlockDto>> ListBlocksAsync(MillingBlockQuery query, CancellationToken ct = default);
    Task<MillingBlockDto> GetBlockAsync(Guid blockId, CancellationToken ct = default);
    Task<MillingBlockDto> CreateBlockAsync(CreateMillingBlockRequest request, CancellationToken ct = default);
    Task<MillingBlockDto> UpdateStatusAsync(Guid blockId, UpdateMillingBlockStatusRequest request, CancellationToken ct = default);
    Task<CaseBlockUsageDto> LinkCaseAsync(Guid blockId, LinkCaseToBlockRequest request, CancellationToken ct = default);
    Task UnlinkAsync(Guid usageId, CancellationToken ct = default);
    Task<PagedResult<CaseBlockUsageDto>> ListBlockCasesAsync(Guid blockId, PagedQuery query, CancellationToken ct = default);
    Task<IReadOnlyList<CaseBlockUsageDto>> ListCaseBlocksAsync(Guid caseId, CancellationToken ct = default);
}
