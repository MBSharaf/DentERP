using Denttag.Domain.Common;

namespace Denttag.Domain.Entities;

public enum PurchasePaymentStatus
{
    Unpaid = 0,
    PartiallyPaid = 1,
    Paid = 2,
}

public enum StockMovementType
{
    PurchaseIn = 0,
    LabConsumptionOut = 1,
    Adjustment = 2,
}

/// <summary>Material supplier / dental company from which the laboratory buys consumables & discs.</summary>
public sealed class Supplier : BaseEntity, ITenantEntity, ISoftDeletable
{
    public Guid TenantId { get; set; }
    public string Name { get; set; } = string.Empty;
    public string? Phone { get; set; }
    public string? Address { get; set; }
    public string? Notes { get; set; }
    public decimal OpeningBalance { get; set; }
    public bool IsActive { get; set; } = true;

    public bool IsDeleted { get; set; }
    public DateTimeOffset? DeletedAtUtc { get; set; }

    public List<InventoryItem> Items { get; set; } = [];
    public List<MaterialPurchase> Purchases { get; set; } = [];
    public List<SupplierPayment> Payments { get; set; } = [];
}

/// <summary>A lab material/product tracked in the laboratory warehouse.</summary>
public sealed class InventoryItem : BaseEntity, ITenantEntity, ISoftDeletable
{
    public Guid TenantId { get; set; }
    public string Name { get; set; } = string.Empty;
    public string Category { get; set; } = "خامات زيركون";
    public string? Sku { get; set; }
    public string Unit { get; set; } = "قطعة";
    public Guid? SupplierId { get; set; }
    public Supplier? Supplier { get; set; }
    public string SupplierNameSnapshot { get; set; } = string.Empty;
    public decimal UnitCost { get; set; }
    public decimal QuantityOnHand { get; set; }
    public decimal ReorderLevel { get; set; } = 2m;
    public string? ShadeOrSpec { get; set; }
    public string? BatchNumber { get; set; }
    public DateTimeOffset? ExpiryDateUtc { get; set; }
    public string? Notes { get; set; }
    public bool IsActive { get; set; } = true;

    public bool IsDeleted { get; set; }
    public DateTimeOffset? DeletedAtUtc { get; set; }

    public List<StockMovement> Movements { get; set; } = [];
}

/// <summary>Material purchase invoice from a supplier company — automatically posts Materials Expense (5100) and Cash/Accounts Payable (2300).</summary>
public sealed class MaterialPurchase : BaseEntity, ITenantEntity
{
    public Guid TenantId { get; set; }
    public string PurchaseNumber { get; set; } = string.Empty;
    public Guid SupplierId { get; set; }
    public Supplier? Supplier { get; set; }
    public string SupplierNameSnapshot { get; set; } = string.Empty;
    public DateTimeOffset PurchaseDateUtc { get; set; } = DateTimeOffset.UtcNow;
    public string? SupplierInvoiceRef { get; set; }
    public decimal TotalAmount { get; set; }
    public decimal PaidAmount { get; set; }
    public decimal BalanceDue { get; set; }
    public PaymentMethod PaymentMethod { get; set; } = PaymentMethod.Cash;
    public PurchasePaymentStatus PaymentStatus { get; set; } = PurchasePaymentStatus.Unpaid;
    public string? Notes { get; set; }
    public Guid CreatedByUserId { get; set; }

    public List<MaterialPurchaseLine> Lines { get; set; } = [];
}

public sealed class MaterialPurchaseLine : BaseEntity, ITenantEntity
{
    public Guid TenantId { get; set; }
    public Guid MaterialPurchaseId { get; set; }
    public MaterialPurchase? MaterialPurchase { get; set; }
    public Guid InventoryItemId { get; set; }
    public InventoryItem? InventoryItem { get; set; }
    public string ProductNameSnapshot { get; set; } = string.Empty;
    public string UnitSnapshot { get; set; } = string.Empty;
    public decimal Quantity { get; set; }
    public decimal UnitPrice { get; set; }
    public decimal LineTotal { get; set; }
}

/// <summary>Payment made to a supplier company reducing Accounts Payable (2300).</summary>
public sealed class SupplierPayment : BaseEntity, ITenantEntity
{
    public Guid TenantId { get; set; }
    public string ReceiptNumber { get; set; } = string.Empty;
    public Guid SupplierId { get; set; }
    public Supplier? Supplier { get; set; }
    public Guid? MaterialPurchaseId { get; set; }
    public MaterialPurchase? MaterialPurchase { get; set; }
    public DateTimeOffset PaymentDateUtc { get; set; } = DateTimeOffset.UtcNow;
    public PaymentMethod Method { get; set; } = PaymentMethod.Cash;
    public decimal Amount { get; set; }

    /// <summary>
    /// The part of <see cref="Amount"/> that no open purchase absorbed (an advance or a payment against the
    /// opening balance). The rest is already counted in the purchases' <c>PaidAmount</c>.
    /// </summary>
    public decimal UnappliedAmount { get; set; }
    public string? ReferenceNumber { get; set; }
    public string? Notes { get; set; }
    public Guid PaidByUserId { get; set; }
}

public sealed class StockMovement : BaseEntity, ITenantEntity
{
    public Guid TenantId { get; set; }
    public Guid InventoryItemId { get; set; }
    public InventoryItem? InventoryItem { get; set; }
    public StockMovementType MovementType { get; set; }
    public decimal QuantityDelta { get; set; }
    public decimal UnitCost { get; set; }
    public string? Reference { get; set; }
    public string? Notes { get; set; }
    public string ActorName { get; set; } = "System";
}
