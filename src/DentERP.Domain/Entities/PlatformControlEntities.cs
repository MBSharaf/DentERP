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

/// <summary>Company payment destination numbers (InstaPay, Vodafone Cash, Bank) shown to labs when renewing.</summary>
public sealed class PlatformPaymentConfig
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public string CompanyNameAr { get; set; } = "شركة Dent ERP للحلول الطبية";
    public string InstaPayHandle { get; set; } = "denterp@instapay";
    public string InstaPayAccountName { get; set; } = "Dent ERP Egypt";
    public string VodafoneCashNumber { get; set; } = "01099002000";
    public string BankName { get; set; } = "CIB — البنك التجاري الدولي";
    public string BankAccountNumber { get; set; } = "1000-5588-2211";
    public string BankIban { get; set; } = "EG380010000010005588221100001";
    public string ConfirmationSlaAr { get; set; } = "يتم مراجعة إيصال التحويل وتأكيد عملية الدفع وتفعيل الباقة خلال 5 إلى 10 دقائق بحد أقصى.";
    public string SupportWhatsApp { get; set; } = "01099002000";
    public DateTimeOffset UpdatedAtUtc { get; set; } = DateTimeOffset.UtcNow;
}

public enum SupportTicketStatus
{
    Open = 0,
    InProgress = 1,
    Resolved = 2,
    Closed = 3,
}

public enum SupportTicketPriority
{
    Normal = 0,
    High = 1,
    Urgent = 2,
}

/// <summary>Support ticket submitted by a dental lab to the Platform Admin / CEO Support Desk.</summary>
public sealed class SupportTicket
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public string TicketNumber { get; set; } = string.Empty;
    public Guid TenantId { get; set; }
    public string LabNameAr { get; set; } = string.Empty;
    public Guid CreatedByUserId { get; set; }
    public string CreatedByName { get; set; } = string.Empty;
    public string CreatedByPhone { get; set; } = string.Empty;
    public string Category { get; set; } = "General"; // Technical | Billing | Operation | Feature
    public SupportTicketPriority Priority { get; set; } = SupportTicketPriority.Normal;
    public string Subject { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;
    public string? AttachmentStorageKey { get; set; }
    public string? AttachmentFileName { get; set; }
    public string? AttachmentContentType { get; set; }
    public SupportTicketStatus Status { get; set; } = SupportTicketStatus.Open;
    public string? AssignedToName { get; set; }
    public DateTimeOffset? ResolvedAtUtc { get; set; }
    public DateTimeOffset CreatedAtUtc { get; set; } = DateTimeOffset.UtcNow;
    public DateTimeOffset UpdatedAtUtc { get; set; } = DateTimeOffset.UtcNow;

    public ICollection<SupportTicketReply> Replies { get; set; } = [];
}

public sealed class SupportTicketReply
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TicketId { get; set; }
    public Guid AuthorUserId { get; set; }
    public string AuthorName { get; set; } = string.Empty;
    public string AuthorRole { get; set; } = string.Empty;
    public bool IsFromPlatform { get; set; }
    public string Message { get; set; } = string.Empty;
    public DateTimeOffset CreatedAtUtc { get; set; } = DateTimeOffset.UtcNow;

    public SupportTicket? Ticket { get; set; }
}

/// <summary>Universal persistent in-app notification for both Platform Control Center and Laboratory users.</summary>
public sealed class AppNotification
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid? TenantId { get; set; }           // null = platform notification; non-null = lab notification
    public Guid? TargetUserId { get; set; }       // specific user (e.g. technician assigned a case)
    public string? TargetRole { get; set; }       // or role broadcast (e.g. PlatformTeam, LabOwner, Supervisor)
    public string Category { get; set; } = "System"; // Case | Remake | Billing | Grace | Support | System
    public string Severity { get; set; } = "Info";   // Info | Success | Warning | Urgent
    public string TitleAr { get; set; } = string.Empty;
    public string BodyAr { get; set; } = string.Empty;
    public string ActionRoute { get; set; } = string.Empty; // nav key in React UI
    public string? EntityId { get; set; }
    public bool IsRead { get; set; }
    public DateTimeOffset CreatedAtUtc { get; set; } = DateTimeOffset.UtcNow;
}
