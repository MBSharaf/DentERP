using Denttag.Domain.Common;

namespace Denttag.Domain.Entities;

/// <summary>Per-user notification preferences (enabled categories + delivery channels).</summary>
public sealed class UserNotificationPreference : BaseEntity, ITenantEntity
{
    public Guid TenantId { get; set; }
    public Guid UserId { get; set; }

    /// <summary>JSON array of enabled category keys (empty or ["*"] means all permitted categories).</summary>
    public string EnabledCategoriesJson { get; set; } = "[\"*\"]";
    public bool InAppEnabled { get; set; } = true;
    public bool BrowserPushEnabled { get; set; } = false;
    public bool EmailEnabled { get; set; } = false;
    public bool WhatsAppEnabled { get; set; } = false;
}

/// <summary>Per-tenant smart reminder intervals controlling automated non-duplicated reminders.</summary>
public sealed class SmartReminderRule : BaseEntity, ITenantEntity
{
    public Guid TenantId { get; set; }

    public int DesignApprovalFirstHours { get; set; } = 24;
    public int DesignApprovalSecondHours { get; set; } = 48;
    public int CaseOverdueReminderHours { get; set; } = 24;
    public int SupplierOverdueReminderHours { get; set; } = 24;
    public int LowStockReminderHours { get; set; } = 24;
    public int ReceivablesOverdueDays { get; set; } = 30;
    public bool IsEnabled { get; set; } = true;
}
