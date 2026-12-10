using Denttag.Domain.Common;

namespace Denttag.Domain.Entities;

public enum OutsourcingStatus
{
    Draft = 0,
    Prepared = 1,
    SentToSupplier = 2,
    SupplierAcknowledged = 3,
    InProgress = 4,
    PartiallyReceived = 5,
    Received = 6,
    UnderQualityInspection = 7,
    QualityApproved = 8,
    QualityRejected = 9,
    ReturnedForRework = 10,
    Completed = 11,
    Cancelled = 12,
}

public enum OutsourcingQcResult
{
    Approved = 0,
    Rejected = 1,
    ReworkRequested = 2,
}

public enum OutsourcingRejectionAction
{
    None = 0,
    ReturnToSupplier = 1,
    RemakeInHouse = 2,
}

/// <summary>External manufacturing / outsourcing request sending specific case items/teeth to an external supplier or partner lab.</summary>
public sealed class OutsourcingRequest : BaseEntity, ITenantEntity, ISoftDeletable
{
    public Guid TenantId { get; set; }
    public string RequestNumber { get; set; } = string.Empty;

    public Guid CaseId { get; set; }
    public DentalCase? Case { get; set; }
    public string CaseNumberSnapshot { get; set; } = string.Empty;

    public Guid SupplierId { get; set; }
    public Supplier? Supplier { get; set; }
    public string SupplierNameSnapshot { get; set; } = string.Empty;

    public string TechnicalInstructions { get; set; } = string.Empty;
    public string? Notes { get; set; }
    public DateTimeOffset ExpectedDeliveryDateUtc { get; set; }

    public decimal EstimatedCost { get; set; }
    public decimal AgreedCost { get; set; }
    public decimal ActualCost { get; set; }
    public string? SupplierInvoiceNumber { get; set; }
    public decimal PaidAmount { get; set; }
    public decimal RemainingAmount { get; set; }
    public PurchasePaymentStatus PaymentStatus { get; set; } = PurchasePaymentStatus.Unpaid;

    public OutsourcingStatus Status { get; set; } = OutsourcingStatus.Draft;
    public bool AccountingPosted { get; set; }
    public Guid? JournalEntryId { get; set; }
    public Guid? ResumeStageId { get; set; }

    // Secure Supplier Share Link (only exposes selected request files & technical instructions — never patient/lab secrets)
    public string? ShareTokenHash { get; set; }
    public string? ProtectedShareToken { get; set; }
    public DateTimeOffset? ShareExpiresAtUtc { get; set; }
    public bool ShareRevoked { get; set; }

    public Guid CreatedByUserId { get; set; }
    public string CreatedByName { get; set; } = string.Empty;

    public bool IsDeleted { get; set; }
    public DateTimeOffset? DeletedAtUtc { get; set; }

    public List<OutsourcingItem> Items { get; set; } = [];
    public List<OutsourcingFile> Files { get; set; } = [];
    public List<OutsourcingReceipt> Receipts { get; set; } = [];
    public List<OutsourcingQualityInspection> Inspections { get; set; } = [];
    public List<OutsourcingStatusHistory> History { get; set; } = [];
    public List<OutsourcingPayment> Payments { get; set; } = [];

    public bool IsShareLinkUsableAt(DateTimeOffset nowUtc) =>
        !ShareRevoked && !string.IsNullOrWhiteSpace(ShareTokenHash) && (ShareExpiresAtUtc is null || ShareExpiresAtUtc > nowUtc);
}

public sealed class OutsourcingItem : BaseEntity, ITenantEntity
{
    public Guid TenantId { get; set; }
    public Guid OutsourcingRequestId { get; set; }
    public OutsourcingRequest? OutsourcingRequest { get; set; }

    public Guid? CaseItemId { get; set; }
    public string ToothNumbersCsv { get; set; } = string.Empty;
    public string ServiceName { get; set; } = string.Empty;
    public string Material { get; set; } = string.Empty;
    public string Shade { get; set; } = "A2";

    public int QuantitySent { get; set; }
    public int QuantityReceived { get; set; }
    public int QuantityApproved { get; set; }
    public int QuantityRejected { get; set; }

    public decimal UnitEstimatedCost { get; set; }
    public decimal UnitActualCost { get; set; }
}

public sealed class OutsourcingFile : BaseEntity, ITenantEntity
{
    public Guid TenantId { get; set; }
    public Guid OutsourcingRequestId { get; set; }
    public OutsourcingRequest? OutsourcingRequest { get; set; }

    public string FileKind { get; set; } = "DesignFile"; // DesignFile | ReferenceImage | ReceiptPhoto | InspectionPhoto
    public string FileName { get; set; } = string.Empty;
    public string StorageKey { get; set; } = string.Empty;
    public string ContentType { get; set; } = "application/octet-stream";
    public long SizeBytes { get; set; }
    public Guid? SourceAttachmentId { get; set; }
    public Guid? SourceDesignId { get; set; }
    public string UploadedByName { get; set; } = string.Empty;
}

public sealed class OutsourcingReceipt : BaseEntity, ITenantEntity
{
    public Guid TenantId { get; set; }
    public Guid OutsourcingRequestId { get; set; }
    public OutsourcingRequest? OutsourcingRequest { get; set; }

    public DateTimeOffset ReceivedAtUtc { get; set; } = DateTimeOffset.UtcNow;
    public Guid ReceivedByUserId { get; set; }
    public string ReceivedByName { get; set; } = string.Empty;
    public int TotalQuantityReceived { get; set; }
    public decimal ActualCost { get; set; }
    public string? Notes { get; set; }
    /// <summary>JSON array of { outsourcingItemId, quantityReceived }.</summary>
    public string ItemsJson { get; set; } = "[]";
    public string? PhotoStorageKey { get; set; }
    public string? PhotoFileName { get; set; }
    public string? PhotoContentType { get; set; }
}

public sealed class OutsourcingQualityInspection : BaseEntity, ITenantEntity
{
    public Guid TenantId { get; set; }
    public Guid OutsourcingRequestId { get; set; }
    public OutsourcingRequest? OutsourcingRequest { get; set; }

    public OutsourcingQcResult Result { get; set; }
    public OutsourcingRejectionAction RejectionAction { get; set; } = OutsourcingRejectionAction.None;
    public Guid InspectorUserId { get; set; }
    public string InspectorName { get; set; } = string.Empty;
    public string? Notes { get; set; }
    public string? PhotoStorageKey { get; set; }
    public string? PhotoFileName { get; set; }
    public string? PhotoContentType { get; set; }
    public DateTimeOffset InspectedAtUtc { get; set; } = DateTimeOffset.UtcNow;
}

public sealed class OutsourcingStatusHistory : BaseEntity, ITenantEntity
{
    public Guid TenantId { get; set; }
    public Guid OutsourcingRequestId { get; set; }
    public OutsourcingRequest? OutsourcingRequest { get; set; }

    public OutsourcingStatus FromStatus { get; set; }
    public OutsourcingStatus ToStatus { get; set; }
    public string ActorName { get; set; } = string.Empty;
    public string? Notes { get; set; }
}

public sealed class OutsourcingPayment : BaseEntity, ITenantEntity
{
    public Guid TenantId { get; set; }
    public Guid OutsourcingRequestId { get; set; }
    public OutsourcingRequest? OutsourcingRequest { get; set; }

    public Guid SupplierId { get; set; }
    public string ReceiptNumber { get; set; } = string.Empty;
    public decimal Amount { get; set; }
    public PaymentMethod Method { get; set; } = PaymentMethod.Cash;
    public string? ReferenceNumber { get; set; }
    public string? Notes { get; set; }
    public Guid PaidByUserId { get; set; }
    public string PaidByName { get; set; } = string.Empty;
    public DateTimeOffset PaymentDateUtc { get; set; } = DateTimeOffset.UtcNow;
    public Guid? JournalEntryId { get; set; }
}
