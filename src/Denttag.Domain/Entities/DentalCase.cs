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
    public RemakeFaultParty RemakeFaultParty { get; set; } = RemakeFaultParty.None;
    /// <summary>Tracks exact technician(s) who produced the original case so lab managers can audit Remake fault attribution.</summary>
    public Guid? OriginalResponsibleTechnicianId { get; set; }
    public string? OriginalResponsibleTechnicianName { get; set; }
    public string? OriginalStageAttributionJson { get; set; }

    public Guid CreatedByUserId { get; set; }
    public DateTimeOffset? CompletedAtUtc { get; set; }
    public DateTimeOffset? DeliveredAtUtc { get; set; }

    public bool IsDeleted { get; set; }
    public DateTimeOffset? DeletedAtUtc { get; set; }

    public List<CaseItem> Items { get; set; } = [];
    public List<CaseStage> Stages { get; set; } = [];
    public List<CaseAttachment> Attachments { get; set; } = [];
    public List<CaseHistory> History { get; set; } = [];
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
}

public sealed class CaseStage : BaseEntity, ITenantEntity
{
    public Guid TenantId { get; set; }
    public Guid CaseId { get; set; }
    public DentalCase? Case { get; set; }
    public ProductionStage Stage { get; set; }
    public int SortOrder { get; set; }
    public StageStatus Status { get; set; } = StageStatus.NotStarted;
    public Guid? AssignedTechnicianId { get; set; }
    public string? AssignedTechnicianName { get; set; }
    public Guid? CompletedByUserId { get; set; }
    public string? CompletedByUserName { get; set; }
    public string Notes { get; set; } = string.Empty;
    public DateTimeOffset? StartedAtUtc { get; set; }
    public DateTimeOffset? CompletedAtUtc { get; set; }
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
