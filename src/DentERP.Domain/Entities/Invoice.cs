using DentERP.Domain.Common;

namespace DentERP.Domain.Entities;

public enum InvoiceMode
{
    SingleCase = 0,
    Consolidated = 1,
}

public enum InvoiceDocumentType
{
    Invoice = 0,
    CreditNote = 1,
    DebitNote = 2,
}

public enum InvoiceStatus
{
    Draft = 0,
    Issued = 1,
    PartiallyPaid = 2,
    Paid = 3,
    Voided = 4,
}

public sealed class Invoice : BaseEntity, ITenantEntity
{
    public Guid TenantId { get; set; }
    public string InvoiceNumber { get; set; } = string.Empty;
    public InvoiceMode InvoiceMode { get; set; } = InvoiceMode.SingleCase;
    public InvoiceDocumentType DocumentType { get; set; } = InvoiceDocumentType.Invoice;
    public Guid? ReferencedInvoiceId { get; set; }
    public Guid DoctorId { get; set; }
    public Doctor? Doctor { get; set; }

    public DateTimeOffset IssueDateUtc { get; set; } = DateTimeOffset.UtcNow;
    public DateTimeOffset DueDateUtc { get; set; } = DateTimeOffset.UtcNow.AddDays(15);
    public InvoiceStatus Status { get; set; } = InvoiceStatus.Issued;

    public decimal Subtotal { get; set; }
    public decimal DiscountAmount { get; set; }
    public decimal VatRate { get; set; }
    public decimal VatAmount { get; set; }
    public decimal TotalAmount { get; set; }
    public decimal PaidAmount { get; set; }
    public decimal BalanceDue { get; set; }

    /// <summary>Frozen snapshot of lab branding/tax details at issuance time so historical invoices remain legally immutable.</summary>
    public string LabProfileSnapshotJson { get; set; } = "{}";
    public string DoctorSnapshotJson { get; set; } = "{}";

    public string? Notes { get; set; }
    public Guid CreatedByUserId { get; set; }
    public DateTimeOffset? IssuedAtUtc { get; set; } = DateTimeOffset.UtcNow;
    public DateTimeOffset? VoidedAtUtc { get; set; }
    public string? VoidReason { get; set; }

    public List<InvoiceLine> Lines { get; set; } = [];
    public List<PaymentAllocation> PaymentAllocations { get; set; } = [];
    public EtaDocument? EtaDocument { get; set; }
}

public sealed class InvoiceLine : BaseEntity, ITenantEntity
{
    public Guid TenantId { get; set; }
    public Guid InvoiceId { get; set; }
    public Invoice? Invoice { get; set; }
    public Guid? CaseId { get; set; }
    public Guid? CaseItemId { get; set; }
    public string CaseNumberSnapshot { get; set; } = string.Empty;
    public string PatientNameSnapshot { get; set; } = string.Empty;
    public string DescriptionAr { get; set; } = string.Empty;
    public string DescriptionEn { get; set; } = string.Empty;
    public string ToothNumbersSnapshot { get; set; } = string.Empty;
    public string ShadeSnapshot { get; set; } = string.Empty;
    public decimal Quantity { get; set; }
    public decimal UnitPrice { get; set; }
    public decimal DiscountAmount { get; set; }
    public decimal VatRate { get; set; }
    public decimal VatAmount { get; set; }
    public decimal LineTotal { get; set; }
    public string EtaItemCodeSnapshot { get; set; } = string.Empty;
}
