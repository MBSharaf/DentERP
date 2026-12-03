namespace DentERP.Domain.Entities;

public enum PaymentReceiptStatus
{
    Pending = 0,
    Approved = 1,
    Rejected = 2,
}

public enum PromoDiscountType
{
    FixedEgp = 0,
    Percentage = 1,
}

/// <summary>Manual bank/InstaPay/Vodafone Cash transfer receipt submitted by a lab awaiting Billing/CEO verification.</summary>
public sealed class SubscriptionPaymentReceipt
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public string LabNameAr { get; set; } = string.Empty;
    public Guid SubmittedByUserId { get; set; }
    public string SubmittedByName { get; set; } = string.Empty;
    public string PlanCode { get; set; } = SubscriptionPlanCatalog.MonthlyCode;
    public string PlanNameAr { get; set; } = string.Empty;
    public int DurationDays { get; set; }
    public decimal OriginalPriceEgp { get; set; }
    public string? PromoCode { get; set; }
    public decimal DiscountAmountEgp { get; set; }
    public decimal FinalAmountEgp { get; set; }
    public string PaymentMethod { get; set; } = "InstaPay";
    public string TransferReference { get; set; } = string.Empty;
    public string? ReceiptStorageKey { get; set; }
    public string? ReceiptFileName { get; set; }
    public string? ReceiptContentType { get; set; }
    public string? Notes { get; set; }
    public PaymentReceiptStatus Status { get; set; } = PaymentReceiptStatus.Pending;
    public string? ReviewNotes { get; set; }
    public string? ReviewedByName { get; set; }
    public DateTimeOffset? ReviewedAtUtc { get; set; }
    public DateTimeOffset CreatedAtUtc { get; set; } = DateTimeOffset.UtcNow;
}

/// <summary>Platform discount coupon managed by the CEO or authorized Admin (no sales commissions).</summary>
public sealed class PromoCode
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public string Code { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;
    public PromoDiscountType DiscountType { get; set; } = PromoDiscountType.FixedEgp;
    public decimal DiscountValue { get; set; }
    public string? ApplicablePlanCode { get; set; } // null = all paid plans
    public int? MaxRedemptions { get; set; }
    public int UsedCount { get; set; }
    public DateTimeOffset? ExpiresAtUtc { get; set; }
    public bool IsActive { get; set; } = true;
    public string CreatedByName { get; set; } = "CEO";
    public DateTimeOffset CreatedAtUtc { get; set; } = DateTimeOffset.UtcNow;
}

/// <summary>Broadcast banner/announcement sent from the CEO/Operations Control Center to all labs or a targeted lab.</summary>
public sealed class PlatformAnnouncement
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public string Title { get; set; } = string.Empty;
    public string Message { get; set; } = string.Empty;
    public string Severity { get; set; } = "Info"; // Info | Success | Warning
    public Guid? TargetTenantId { get; set; } // null = all laboratories
    public string? TargetLabNameAr { get; set; }
    public bool IsActive { get; set; } = true;
    public DateTimeOffset? ExpiresAtUtc { get; set; }
    public string CreatedByName { get; set; } = "CEO";
    public DateTimeOffset CreatedAtUtc { get; set; } = DateTimeOffset.UtcNow;
}
