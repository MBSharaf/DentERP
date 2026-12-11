using Denttag.Application.Common;
using Denttag.Domain.Entities;

namespace Denttag.Application.Cases;

public sealed record CaseItemInput(
    Guid LabServiceId,
    string ToothNumbersCsv,
    string Shade = "A2",
    string? ShadeNotes = null,
    int? ExplicitUnits = null,
    decimal? ManualUnitPriceOverride = null);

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
    Guid? WorkflowTemplateId = null);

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
    string? ShadeDiagramNotesJson = null);

public sealed record UpdateCaseStageRequest(
    StageStatus Status,
    Guid? AssignedTechnicianId = null,
    string? Notes = null);

public sealed record AssignStageRequest(
    Guid? TechnicianId,
    string? Notes = null);

/// <summary>Moves a case via Kanban Drag-and-Drop to any production stage (1..5) or 99 for ReadyForDelivery.</summary>
public sealed record MoveCaseStageRequest(int TargetStage, string? Notes = null);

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
    decimal? LineTotal);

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
    bool IsOnHold = false);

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
    string? ParentCaseNumber = null);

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
