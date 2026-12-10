namespace Denttag.Domain.Entities;

public enum PromoDiscountType
{
    FixedEgp = 0,
    Percentage = 1,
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
    public string? TitleEn { get; set; }
    public string? BodyEn { get; set; }
    public string? TitleFr { get; set; }
    public string? BodyFr { get; set; }
    public string? EventType { get; set; }
    public string? DedupeKey { get; set; }
    public string? RequiresPermission { get; set; }
    public string ActionRoute { get; set; } = string.Empty; // nav key in React UI
    public string? EntityId { get; set; }
    public bool IsRead { get; set; }
    public DateTimeOffset CreatedAtUtc { get; set; } = DateTimeOffset.UtcNow;
}
