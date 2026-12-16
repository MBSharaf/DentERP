using Denttag.Domain.Common;

namespace Denttag.Domain.Entities;

public enum CaseStatus
{
    Received = 0,
    InProduction = 1,
    ReadyForDelivery = 2,
    Delivered = 3,
    Completed = 4,
    OnHold = 5,
    Remake = 6,
    Cancelled = 7,
}

public enum ProductionStage
{
    Design = 1,
    Milling = 2,
    Layering = 3,
    Glazing = 4,
    QC = 5,
}

public enum StageStatus
{
    NotStarted = 0,
    InProgress = 1,
    Completed = 2,
    RevisionRequired = 3,
    Skipped = 4,
    Paused = 5,
    OnHold = 6,
    WaitingApproval = 7,
}

public enum ImpressionMode
{
    IntraoralDigitalScan = 0,
    GypsumCast = 1,
    DualArchWithBite = 2,
    SiliconeImpression = 3,
}

public enum DeliveryMethod
{
    LabCourier = 0,
    Pickup = 1,
}

public enum RemakeFaultParty
{
    None = 0,
    LabFault = 1,
    ClinicFault = 2,
    SupplierFault = 3,
    PatientRelated = 4,
    CommercialDecision = 5,
    Other = 6,
}

public enum PriceSource
{
    LabDefault = 0,
    DoctorCustom = 1,
    ManualOverride = 2,
}

public enum AttachmentCategory
{
    IntraoralScan = 0,
    ClinicalPhoto = 1,
    RxPrescription = 2,
    DesignPreview = 3,
    DeliveryProof = 4,
    Other = 5,
}

public enum TryInStatus
{
    None = 0,
    SentForTryIn = 1,
    ReturnedFromTryIn = 2,
    ApprovedAfterTryIn = 3,
}

public sealed class DentalCase : BaseEntity, ITenantEntity, ISoftDeletable
{
    public Guid TenantId { get; set; }
    public string CaseNumber { get; set; } = string.Empty;
    public Guid DoctorId { get; set; }
    public Doctor? Doctor { get; set; }
    public Guid? ClinicId { get; set; }
    public DoctorClinic? Clinic { get; set; }
    public string PatientName { get; set; } = string.Empty;
    public ImpressionMode ImpressionMode { get; set; } = ImpressionMode.IntraoralDigitalScan;
    public DeliveryMethod DeliveryMethod { get; set; } = DeliveryMethod.LabCourier;
    public string PickupAddress { get; set; } = string.Empty;
    public DateTimeOffset DueDateUtc { get; set; }
    public bool IsUrgent { get; set; }
    public bool IsMockup { get; set; }
    public string Notes { get; set; } = string.Empty;
    /// <summary>Base64 PNG data URL of the annotated central incisor shade/zone diagram drawn in Technical Notes.</summary>
    public string? ShadeDiagramImageBase64 { get; set; }
    /// <summary>JSON text annotations written on top of the central incisor diagram.</summary>
    public string? ShadeDiagramNotesJson { get; set; }
    public CaseStatus Status { get; set; } = CaseStatus.Received;

    public decimal Subtotal { get; set; }
    public decimal DiscountAmount { get; set; }
    public decimal TotalAmount { get; set; }
    public decimal AdvanceDepositAmount { get; set; }
    public Guid? PriceOverriddenByUserId { get; set; }

    /// <summary>Non-null while linked to a non-voided invoice — prevents double billing.</summary>
    public Guid? InvoiceId { get; set; }
    public Invoice? Invoice { get; set; }

    public Guid? ParentCaseId { get; set; }
    public string? RemakeReason { get; set; }
    public Guid? RemakeReasonId { get; set; }
    public RemakeFaultParty RemakeFaultParty { get; set; } = RemakeFaultParty.None;
    public RemakeScope RemakeScope { get; set; } = RemakeScope.FullCase;
    public RemakePaymentType RemakePaymentType { get; set; } = RemakePaymentType.Free;
    public decimal RemakeCost { get; set; }
    public Guid? RemakeDepartmentId { get; set; }
    public string? RemakeDepartmentName { get; set; }
    public Guid? RemakeSupplierId { get; set; }
    public string? RemakeSupplierName { get; set; }
    public string? RemakeParentItemsJson { get; set; }
    /// <summary>Tracks exact technician(s) who produced the original case so lab managers can audit Remake fault attribution.</summary>
    public Guid? OriginalResponsibleTechnicianId { get; set; }
    public string? OriginalResponsibleTechnicianName { get; set; }
    public string? OriginalStageAttributionJson { get; set; }

    // Dynamic Workflow snapshot & current department/stage state (immutable workflow snapshot per case)
    public Guid? WorkflowTemplateId { get; set; }
    public string? WorkflowTemplateNameSnapshot { get; set; }
    public string? WorkflowSnapshotJson { get; set; }
    public Guid? CurrentDepartmentId { get; set; }
    public string? CurrentDepartmentName { get; set; }
    public string? CurrentStageCode { get; set; }
    public string? CurrentStageNameAr { get; set; }
    public string? CurrentStageNameEn { get; set; }
    public bool IsOnHold { get; set; }
    public string? HoldReason { get; set; }

    public Guid CreatedByUserId { get; set; }
    public DateTimeOffset? CompletedAtUtc { get; set; }
    public DateTimeOffset? DeliveredAtUtc { get; set; }

    // Try-In (البروفة) lifecycle tracking
    public bool HasTryIn { get; set; }
    public TryInStatus TryInStatus { get; set; } = TryInStatus.None;
    public DateTimeOffset? TryInSentAtUtc { get; set; }
    public DateTimeOffset? TryInReturnedAtUtc { get; set; }
    public int TryInCount { get; set; }
    public string? TryInNotes { get; set; }

    public bool IsDeleted { get; set; }
    public DateTimeOffset? DeletedAtUtc { get; set; }

    public List<CaseItem> Items { get; set; } = [];
    public List<CaseStage> Stages { get; set; } = [];
    public List<CaseAttachment> Attachments { get; set; } = [];
    public List<CaseHistory> History { get; set; } = [];
    public List<CaseStageActionLog> StageActionLogs { get; set; } = [];
    public List<CaseTryInLog> TryInLogs { get; set; } = [];
}

public sealed class CaseItem : BaseEntity, ITenantEntity
{
    public Guid TenantId { get; set; }
    public Guid CaseId { get; set; }
    public DentalCase? Case { get; set; }
    public Guid LabServiceId { get; set; }
    public LabService? LabService { get; set; }
    public string ServiceNameSnapshotAr { get; set; } = string.Empty;
    public string ServiceNameSnapshotEn { get; set; } = string.Empty;
    public string ToothNumbersCsv { get; set; } = string.Empty;
    public int UnitCount { get; set; }
    public string Shade { get; set; } = "A2";
    public string? ShadeNotes { get; set; }
    public decimal UnitPrice { get; set; }
    public PriceSource PriceSource { get; set; } = PriceSource.LabDefault;
    public decimal LineTotal { get; set; }
    public string CategorySnapshot { get; set; } = string.Empty;
    public string? MaterialSnapshot { get; set; }
    public Guid? OriginalCaseItemId { get; set; }
    /// <summary>Serialized Exocad-style odontogram configuration (separate/connected/bridge, pontic/cantilever, tooth roles).</summary>
    public string? OdontogramJson { get; set; }
}

public sealed class CaseStage : BaseEntity, ITenantEntity
{
    public Guid TenantId { get; set; }
    public Guid CaseId { get; set; }
    public DentalCase? Case { get; set; }
    public ProductionStage Stage { get; set; }
    public string StageCode { get; set; } = string.Empty;
    public string StageNameAr { get; set; } = string.Empty;
    public string StageNameEn { get; set; } = string.Empty;
    public string? StageNameFr { get; set; }
    public Guid? DepartmentId { get; set; }
    public string? DepartmentName { get; set; }
    public int SortOrder { get; set; }
    public StageStatus Status { get; set; } = StageStatus.NotStarted;
    public decimal EstimatedHours { get; set; } = 4m;
    public bool IsMandatory { get; set; } = true;
    public bool RequiresManagerApproval { get; set; }
    public bool RequiresDoctorApproval { get; set; }
    public bool AllowReturnToPrevious { get; set; } = true;
    public string AllowedNextStageCodesJson { get; set; } = "[]";
    public bool IsPaused { get; set; }
    public DateTimeOffset? PausedAtUtc { get; set; }
    public bool IsOnHold { get; set; }
    public string? HoldReason { get; set; }
    public Guid? ApprovedByManagerId { get; set; }
    public string? ApprovedByManagerName { get; set; }
    public DateTimeOffset? ApprovedAtUtc { get; set; }
    public bool ProblemReported { get; set; }
    public string? ProblemDescription { get; set; }
    public Guid? AssignedTechnicianId { get; set; }
    public string? AssignedTechnicianName { get; set; }
    public Guid? CompletedByUserId { get; set; }
    public string? CompletedByUserName { get; set; }
    public string Notes { get; set; } = string.Empty;
    public DateTimeOffset? StartedAtUtc { get; set; }
    public DateTimeOffset? CompletedAtUtc { get; set; }
    public List<CaseStageActionLog> ActionLogs { get; set; } = [];
}

/// <summary>Per-lab configurable production stage shown in New Case intake and automatically on the Production Board.</summary>
public sealed class LabProductionStage : BaseEntity, ITenantEntity
{
    public Guid TenantId { get; set; }
    public string Code { get; set; } = string.Empty;
    public string NameAr { get; set; } = string.Empty;
    public string NameEn { get; set; } = string.Empty;
    public string? NameFr { get; set; }
    public string ColorHex { get; set; } = "#76ABAE";
    public int SortOrder { get; set; }
    public ProductionStage MappedLegacyStage { get; set; } = ProductionStage.Design;
    public bool IsBuiltIn { get; set; }
    public bool IsActive { get; set; } = true;
}

public sealed class CaseHistory
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid CaseId { get; set; }
    public Guid ActorUserId { get; set; }
    public string ActorName { get; set; } = string.Empty;
    public string Action { get; set; } = string.Empty;
    public string? Details { get; set; }
    public DateTimeOffset CreatedAtUtc { get; set; } = DateTimeOffset.UtcNow;
}

public sealed class CaseAttachment : BaseEntity, ITenantEntity, ISoftDeletable
{
    public Guid TenantId { get; set; }
    public Guid CaseId { get; set; }
    public DentalCase? Case { get; set; }
    public ProductionStage? Stage { get; set; }
    public AttachmentCategory Category { get; set; } = AttachmentCategory.IntraoralScan;
    public string OriginalFileName { get; set; } = string.Empty;
    public string StorageKey { get; set; } = string.Empty;
    public string ContentType { get; set; } = string.Empty;
    public string Extension { get; set; } = string.Empty;
    public long SizeBytes { get; set; }
    public string Sha256Hex { get; set; } = string.Empty;
    public string? Caption { get; set; }
    public Guid UploadedByUserId { get; set; }
    public string UploadedByName { get; set; } = string.Empty;

    public bool IsDeleted { get; set; }
    public DateTimeOffset? DeletedAtUtc { get; set; }
}

/// <summary>Tracks every Try-In (البروفة) cycle for a case: send-out date, return-to-lab date, and doctor feedback.</summary>
public sealed class CaseTryInLog : BaseEntity, ITenantEntity
{
    public Guid TenantId { get; set; }
    public Guid CaseId { get; set; }
    public DentalCase? Case { get; set; }
    public int AttemptNumber { get; set; } = 1;
    public DateTimeOffset SentAtUtc { get; set; } = DateTimeOffset.UtcNow;
    public DateTimeOffset? ReturnedAtUtc { get; set; }
    public bool ApprovedAfterTryIn { get; set; }
    public string SentByName { get; set; } = string.Empty;
    public string? ReturnedByName { get; set; }
    public string? DoctorFeedback { get; set; }
    public string? Notes { get; set; }
}
