using Denttag.Application.Common;
using Denttag.Domain.Entities;

namespace Denttag.Application.Cases;

public sealed record CaseItemInput(
    Guid LabServiceId,
    string ToothNumbersCsv,
    string Shade = "A2",
    string? ShadeNotes = null,
    int? ExplicitUnits = null,
    decimal? ManualUnitPriceOverride = null,
    string? OdontogramJson = null);

public sealed record CreateCaseRequest(
    Guid DoctorId,
    Guid? ClinicId,
    string PatientName,
    ImpressionMode ImpressionMode,
    DeliveryMethod DeliveryMethod,
    string PickupAddress,
    DateTimeOffset DueDateUtc,
    bool IsUrgent,
    bool IsMockup,
    string Notes,
    decimal DiscountAmount,
    decimal AdvanceDepositAmount,
    IReadOnlyList<CaseItemInput> Items,
    IReadOnlyList<ProductionStage>? Stages = null,
    string? ShadeDiagramImageBase64 = null,
    string? ShadeDiagramNotesJson = null,
    Guid? InitialTechnicianId = null,
    Guid? WorkflowTemplateId = null,
    IReadOnlyList<string>? StageCodes = null);

public sealed record UpdateCaseRequest(
    Guid? ClinicId,
    string PatientName,
    ImpressionMode ImpressionMode,
    DeliveryMethod DeliveryMethod,
    string PickupAddress,
    DateTimeOffset DueDateUtc,
    bool IsUrgent,
    string Notes,
    decimal DiscountAmount,
    CaseStatus? Status = null,
    string? ShadeDiagramImageBase64 = null,
    string? ShadeDiagramNotesJson = null,
    Guid? DoctorId = null,
    decimal? AdvanceDepositAmount = null,
    bool? IsMockup = null,
    IReadOnlyList<CaseItemInput>? Items = null);

public sealed record UpdateCaseStageRequest(
    StageStatus Status,
    Guid? AssignedTechnicianId = null,
    string? Notes = null);

public sealed record AssignStageRequest(
    Guid? TechnicianId,
    string? Notes = null);

/// <summary>Moves a case via Kanban Drag-and-Drop to any production stage (1..5), custom stage code, or 99 / "ready" for ReadyForDelivery.</summary>
public sealed record MoveCaseStageRequest(int TargetStage = 0, string? Notes = null, string? TargetStageCode = null);

public sealed record LabProductionStageDto(
    Guid Id,
    string Code,
    string NameAr,
    string NameEn,
    string? NameFr,
    string ColorHex,
    int SortOrder,
    ProductionStage MappedLegacyStage,
    bool IsBuiltIn,
    bool IsActive);

public sealed record CreateLabProductionStageRequest(
    string NameAr,
    string? NameEn = null,
    string? NameFr = null,
    string? ColorHex = null,
    int? SortOrder = null);

public sealed record UpdateShadeDiagramRequest(
    string? ShadeDiagramImageBase64,
    string? ShadeDiagramNotesJson,
    string? Notes = null);

public sealed record CreateRemakeRequest(
    string Reason,
    RemakeFaultParty FaultParty,
    DateTimeOffset DueDateUtc,
    string? Notes = null,
    Guid? ResponsibleTechnicianId = null,
    Guid? ReassignToTechnicianId = null);

public sealed class CaseFilterQuery : PagedQuery
{
    public string? Q { get; set; }
    public Guid? DoctorId { get; set; }
    public CaseStatus? Status { get; set; }
    public ProductionStage? Stage { get; set; }
    public string? Shade { get; set; }
    public DateTimeOffset? FromDate { get; set; }
    public DateTimeOffset? ToDate { get; set; }
    public bool OverdueOnly { get; set; }
    public bool UrgentOnly { get; set; }
    public Guid? AssignedTechnicianId { get; set; }
    /// <summary>all | uninvoiced | invoiced</summary>
    public string? BillingState { get; set; }
    /// <summary>Only cases still in the lab: received, in production, ready for delivery or remake.</summary>
    public bool ActiveOnly { get; set; }
}

public sealed record CaseItemDto(
    Guid Id,
    Guid LabServiceId,
    string Category,
    string ServiceNameAr,
    string ServiceNameEn,
    string ToothNumbersCsv,
    int UnitCount,
    string Shade,
    string? ShadeNotes,
    decimal? UnitPrice,
    PriceSource PriceSource,
    decimal? LineTotal,
    string? OdontogramJson = null);

public sealed record CaseStageDto(
    Guid Id,
    ProductionStage Stage,
    int SortOrder,
    StageStatus Status,
    Guid? AssignedTechnicianId,
    string? AssignedTechnicianName,
    string? CompletedByUserName,
    string Notes,
    DateTimeOffset? StartedAtUtc,
    DateTimeOffset? CompletedAtUtc,
    string? StageCode = null,
    string? StageNameAr = null,
    string? StageNameEn = null,
    string? StageNameFr = null,
    Guid? DepartmentId = null,
    string? DepartmentName = null,
    decimal EstimatedHours = 4m,
    bool IsMandatory = true,
    bool RequiresManagerApproval = false,
    bool RequiresDoctorApproval = false,
    bool AllowReturnToPrevious = true,
    IReadOnlyList<string>? AllowedNextStageCodes = null,
    bool IsPaused = false,
    bool IsOnHold = false,
    string? HoldReason = null,
    string? ApprovedByManagerName = null,
    DateTimeOffset? ApprovedAtUtc = null,
    bool ProblemReported = false,
    string? ProblemDescription = null);

public sealed record CaseAttachmentDto(
    Guid Id,
    Guid CaseId,
    ProductionStage? Stage,
    AttachmentCategory Category,
    string OriginalFileName,
    string ContentType,
    string Extension,
    long SizeBytes,
    string Sha256Hex,
    string? Caption,
    string UploadedByName,
    DateTimeOffset UploadedAtUtc);

public sealed record CaseHistoryDto(
    Guid Id,
    string ActorName,
    string Action,
    string? Details,
    DateTimeOffset CreatedAtUtc);

public sealed record CaseTryInLogDto(
    Guid Id,
    int AttemptNumber,
    DateTimeOffset SentAtUtc,
    DateTimeOffset? ReturnedAtUtc,
    bool ApprovedAfterTryIn,
    string SentByName,
    string? ReturnedByName,
    string? DoctorFeedback,
    string? Notes);

public sealed record SendCaseForTryInRequest(
    DateTimeOffset? SentAtUtc = null,
    string? Notes = null);

public sealed record ReturnCaseFromTryInRequest(
    DateTimeOffset? ReturnedAtUtc = null,
    bool ApprovedAfterTryIn = false,
    string? DoctorFeedback = null,
    string? Notes = null);

public sealed class TryInFilterQuery : PagedQuery
{
    public string? Q { get; set; }
    public TryInStatus? Status { get; set; }
    public DateTimeOffset? FromDate { get; set; }
    public DateTimeOffset? ToDate { get; set; }
}

public sealed record CaseTryInRowDto(
    Guid CaseId,
    string CaseNumber,
    Guid DoctorId,
    string DoctorCode,
    string DoctorNameAr,
    string DoctorNameEn,
    string DoctorPhone,
    string? ClinicName,
    string? ClinicAddress,
    string PatientName,
    string PrimaryServiceAr,
    string PrimaryServiceEn,
    string ToothNumbersSummary,
    int TotalUnits,
    string PrimaryShade,
    CaseStatus CaseStatus,
    TryInStatus TryInStatus,
    DateTimeOffset? TryInSentAtUtc,
    DateTimeOffset? TryInReturnedAtUtc,
    int TryInCount,
    string? TryInNotes,
    DateTimeOffset DueDateUtc,
    IReadOnlyList<CaseTryInLogDto> Logs);

public sealed record TryInDashboardDto(
    int TotalTryInCases,
    int OutAtClinicCount,
    int ReturnedToLabCount,
    int ApprovedCount,
    PagedResult<CaseTryInRowDto> Items);

public sealed record CaseSummaryDto(
    Guid Id,
    string CaseNumber,
    Guid DoctorId,
    string DoctorNameAr,
    string DoctorNameEn,
    string? ClinicName,
    string PatientName,
    string PrimaryCategory,
    string PrimaryServiceAr,
    string PrimaryServiceEn,
    string ToothNumbersSummary,
    int TotalUnits,
    string PrimaryShade,
    CaseStatus Status,
    ProductionStage? CurrentStage,
    Guid? CurrentStageId,
    Guid? AssignedTechnicianId,
    string? AssignedTechnicianName,
    int ProgressPercent,
    bool IsUrgent,
    bool IsMockup,
    bool IsRemake,
    string? OriginalResponsibleTechnicianName,
    DateTimeOffset DueDateUtc,
    DateTimeOffset CreatedAtUtc,
    decimal? TotalAmount,
    Guid? InvoiceId,
    string? InvoiceNumber,
    int AttachmentCount,
    Guid? CurrentDepartmentId = null,
    string? CurrentDepartmentName = null,
    string? CurrentStageNameAr = null,
    string? CurrentStageNameEn = null,
    bool IsOnHold = false,
    string? CurrentStageCode = null,
    string? DoctorCode = null,
    bool HasTryIn = false,
    TryInStatus TryInStatus = TryInStatus.None,
    DateTimeOffset? TryInSentAtUtc = null,
    DateTimeOffset? TryInReturnedAtUtc = null);

public sealed record CaseDetailDto(
    Guid Id,
    string CaseNumber,
    Guid DoctorId,
    string DoctorNameAr,
    string DoctorNameEn,
    string DoctorPhone,
    Guid? ClinicId,
    string? ClinicName,
    string PatientName,
    ImpressionMode ImpressionMode,
    DeliveryMethod DeliveryMethod,
    string PickupAddress,
    DateTimeOffset DueDateUtc,
    bool IsUrgent,
    bool IsMockup,
    string Notes,
    string? ShadeDiagramImageBase64,
    string? ShadeDiagramNotesJson,
    CaseStatus Status,
    decimal? Subtotal,
    decimal? DiscountAmount,
    decimal? TotalAmount,
    decimal? AdvanceDepositAmount,
    Guid? InvoiceId,
    string? InvoiceNumber,
    Guid? ParentCaseId,
    string? RemakeReason,
    RemakeFaultParty RemakeFaultParty,
    Guid? OriginalResponsibleTechnicianId,
    string? OriginalResponsibleTechnicianName,
    string? OriginalStageAttributionJson,
    DateTimeOffset CreatedAtUtc,
    DateTimeOffset? CompletedAtUtc,
    DateTimeOffset? DeliveredAtUtc,
    IReadOnlyList<CaseItemDto> Items,
    IReadOnlyList<CaseStageDto> Stages,
    IReadOnlyList<CaseAttachmentDto> Attachments,
    IReadOnlyList<CaseHistoryDto> History,
    Guid? WorkflowTemplateId = null,
    string? WorkflowTemplateName = null,
    Guid? CurrentDepartmentId = null,
    string? CurrentDepartmentName = null,
    bool IsOnHold = false,
    string? HoldReason = null,
    string? DoctorCode = null,
    string? ClinicGovernorate = null,
    string? ClinicCity = null,
    string? ParentCaseNumber = null,
    string? ClinicAddress = null,
    string? DoctorWhatsApp = null,
    bool HasTryIn = false,
    TryInStatus TryInStatus = TryInStatus.None,
    DateTimeOffset? TryInSentAtUtc = null,
    DateTimeOffset? TryInReturnedAtUtc = null,
    int TryInCount = 0,
    string? TryInNotes = null,
    IReadOnlyList<CaseTryInLogDto>? TryInLogs = null);

public sealed record GlobalSearchHit(Guid Id, string Title, string Subtitle, string Kind, string? Badge = null);

public sealed record GlobalSearchResultDto(
    IReadOnlyList<GlobalSearchHit> Cases,
    IReadOnlyList<GlobalSearchHit> Doctors,
    IReadOnlyList<GlobalSearchHit> Invoices,
    IReadOnlyList<GlobalSearchHit>? Materials = null,
    IReadOnlyList<GlobalSearchHit>? Suppliers = null,
    IReadOnlyList<GlobalSearchHit>? Tickets = null);

public interface ICaseService
{
    Task<PagedResult<CaseSummaryDto>> ListAsync(CaseFilterQuery query, CancellationToken ct = default);
    Task<CaseDetailDto> GetByIdAsync(Guid id, CancellationToken ct = default);
    Task<CaseDetailDto> GetByNumberAsync(string caseNumber, CancellationToken ct = default);
    Task<CaseDetailDto> CreateAsync(CreateCaseRequest request, CancellationToken ct = default);
    Task<CaseDetailDto> UpdateAsync(Guid id, UpdateCaseRequest request, CancellationToken ct = default);
    Task<CaseDetailDto> UpdateShadeDiagramAsync(Guid id, UpdateShadeDiagramRequest request, CancellationToken ct = default);
    Task<CaseDetailDto> UpdateStageAsync(Guid caseId, Guid stageId, UpdateCaseStageRequest request, CancellationToken ct = default);
    Task<CaseDetailDto> AssignStageAsync(Guid caseId, Guid stageId, AssignStageRequest request, CancellationToken ct = default);
    Task<CaseDetailDto> MoveStageAsync(Guid caseId, MoveCaseStageRequest request, CancellationToken ct = default);
    Task<CaseDetailDto> CreateRemakeAsync(Guid caseId, CreateRemakeRequest request, CancellationToken ct = default);
    Task<CaseDetailDto> MarkDeliveredAsync(Guid caseId, string? note, CancellationToken ct = default);
    Task DeleteAsync(Guid id, CancellationToken ct = default);
    Task<GlobalSearchResultDto> GlobalSearchAsync(string query, CancellationToken ct = default);
    Task<IReadOnlyList<LabProductionStageDto>> ListLabStagesAsync(CancellationToken ct = default);
    Task<LabProductionStageDto> CreateLabStageAsync(CreateLabProductionStageRequest request, CancellationToken ct = default);
    Task DeleteLabStageAsync(Guid stageId, CancellationToken ct = default);
    Task<TryInDashboardDto> ListTryInsAsync(TryInFilterQuery query, CancellationToken ct = default);
    Task<CaseDetailDto> SendForTryInAsync(Guid caseId, SendCaseForTryInRequest request, CancellationToken ct = default);
    Task<CaseDetailDto> ReturnFromTryInAsync(Guid caseId, ReturnCaseFromTryInRequest request, CancellationToken ct = default);
}

public interface ICaseAttachmentService
{
    Task<IReadOnlyList<CaseAttachmentDto>> ListAsync(Guid caseId, CancellationToken ct = default);
    Task<CaseAttachmentDto> UploadAsync(
        Guid caseId,
        string fileName,
        Stream content,
        long sizeBytes,
        AttachmentCategory category,
        ProductionStage? stage,
        string? caption,
        CancellationToken ct = default);
    Task<(Stream Content, string ContentType, string FileName)> DownloadAsync(Guid caseId, Guid attachmentId, CancellationToken ct = default);
    Task DeleteAsync(Guid caseId, Guid attachmentId, CancellationToken ct = default);
}
