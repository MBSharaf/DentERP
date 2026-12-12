using Denttag.Domain.Entities;

namespace Denttag.Application.Remakes;

public sealed record RemakeReasonOptionDto(
    Guid Id,
    string Code,
    string NameAr,
    string NameEn,
    string NameFr,
    bool IsDefault,
    bool IsActive,
    int SortOrder);

public sealed record UpsertRemakeReasonRequest(
    string? Code,
    string NameAr,
    string? NameEn,
    string? NameFr,
    bool IsActive = true);

public sealed record PartialRemakeItemInput(
    Guid CaseItemId,
    string SelectedToothNumbersCsv,
    string? MaterialOverride = null,
    string? ShadeOverride = null);

public sealed record AdvancedCreateRemakeRequest(
    RemakeScope Scope,
    IReadOnlyList<PartialRemakeItemInput>? SelectedItems,
    Guid? ReasonId,
    string Reason,
    RemakeFaultParty FaultParty,
    RemakePaymentType PaymentType,
    decimal RemakeCost,
    decimal? ChargeToDoctorAmount,
    Guid? AssignedDepartmentId,
    Guid? ResponsibleTechnicianId,
    Guid? ReassignToTechnicianId,
    Guid? SupplierId,
    DateTimeOffset DueDateUtc,
    string? Notes = null);

public sealed record RemakeListItemDto(
    Guid Id,
    string CaseNumber,
    Guid? ParentCaseId,
    string? ParentCaseNumber,
    Guid DoctorId,
    string DoctorNameAr,
    string DoctorNameEn,
    string PatientName,
    RemakeScope Scope,
    string TeethSummary,
    int TotalUnits,
    string Reason,
    RemakeFaultParty FaultParty,
    RemakePaymentType PaymentType,
    decimal RemakeCost,
    decimal? ChargeToDoctor,
    string? DepartmentName,
    Guid? ResponsibleTechnicianId,
    string? ResponsibleTechnicianName,
    Guid? AssignedTechnicianId,
    string? AssignedTechnicianName,
    string? SupplierName,
    CaseStatus Status,
    DateTimeOffset CreatedAtUtc,
    DateTimeOffset DueDateUtc,
    DateTimeOffset? CompletedAtUtc);

public sealed record RemakeBreakdownRowDto(
    string Key,
    string Label,
    int Count,
    int Units,
    decimal TotalCost,
    decimal TotalCharged);

public sealed record RemakeReportDto(
    DateTimeOffset FromUtc,
    DateTimeOffset ToUtc,
    int TotalCasesInPeriod,
    int TotalRemakes,
    int FullCaseRemakes,
    int PartialItemRemakes,
    decimal RemakePercentage,
    double AverageTurnaroundHours,
    int FreeCount,
    int PaidCount,
    int PartiallyPaidCount,
    decimal TotalRemakeCost,
    decimal TotalChargedToDoctors,
    IReadOnlyList<RemakeBreakdownRowDto> ByTechnician,
    IReadOnlyList<RemakeBreakdownRowDto> ByDepartment,
    IReadOnlyList<RemakeBreakdownRowDto> ByDoctor,
    IReadOnlyList<RemakeBreakdownRowDto> BySupplier,
    IReadOnlyList<RemakeBreakdownRowDto> ByReason,
    IReadOnlyList<RemakeBreakdownRowDto> ByFaultParty);

public interface IRemakeService
{
    Task<IReadOnlyList<RemakeReasonOptionDto>> ListReasonsAsync(bool includeInactive = false, CancellationToken ct = default);
    Task<RemakeReasonOptionDto> UpsertReasonAsync(Guid? id, UpsertRemakeReasonRequest request, CancellationToken ct = default);
    Task DeleteReasonAsync(Guid id, CancellationToken ct = default);
    Task<Cases.CaseDetailDto> CreateAdvancedRemakeAsync(Guid originalCaseId, AdvancedCreateRemakeRequest request, CancellationToken ct = default);
    Task<IReadOnlyList<RemakeListItemDto>> ListRemakesAsync(
        DateTimeOffset? fromUtc = null,
        DateTimeOffset? toUtc = null,
        Guid? technicianId = null,
        Guid? departmentId = null,
        Guid? doctorId = null,
        RemakeFaultParty? faultParty = null,
        RemakePaymentType? paymentType = null,
        CancellationToken ct = default);
    Task<Common.PagedResult<RemakeListItemDto>> ListRemakesPagedAsync(
        int page,
        int pageSize,
        DateTimeOffset? fromUtc = null,
        DateTimeOffset? toUtc = null,
        Guid? technicianId = null,
        Guid? departmentId = null,
        Guid? doctorId = null,
        RemakeFaultParty? faultParty = null,
        RemakePaymentType? paymentType = null,
        CancellationToken ct = default);
    Task<RemakeReportDto> GetReportAsync(DateTimeOffset? fromUtc = null, DateTimeOffset? toUtc = null, CancellationToken ct = default);
}
