using Denttag.Domain.Common;
using Denttag.Domain.Enums;
using Denttag.Domain.Exceptions;

namespace Denttag.Domain.Entities;

/// <summary>Root SaaS tenant representing an independent Egyptian dental laboratory.</summary>
public sealed class Laboratory : BaseEntity
{
    public string Slug { get; set; } = string.Empty;
    public string NameAr { get; set; } = string.Empty;
    public string NameEn { get; set; } = string.Empty;
    public string? TaglineAr { get; set; }
    public string? TaglineEn { get; set; }

    public string? LogoStorageKey { get; set; }
    public string? StampStorageKey { get; set; }

    /// <summary>
    /// The lab's country (ISO alpha-2). Subscription prices at checkout follow this, never the visitor's IP,
    /// so a VPN cannot change what a lab pays.
    /// </summary>
    public string CountryCode { get; set; } = "EG";

    public string Governorate { get; set; } = string.Empty;
    public string City { get; set; } = string.Empty;
    public string Address { get; set; } = string.Empty;
    public string PhonePrimary { get; set; } = string.Empty;
    /// <summary>Normalized E.164 Egyptian mobile (+201XXXXXXXXX) with unique index to block duplicate free-trial abuse.</summary>
    public string? NormalizedPhonePrimary { get; set; }
    public bool IsPhoneVerified { get; set; }
    public bool IsEmailVerified { get; set; }
    public DateTimeOffset? TermsAcceptedAtUtc { get; set; }
    public string? TermsVersion { get; set; }
    public string? PhoneSecondary { get; set; }
    public string? WhatsApp { get; set; }
    public string? Email { get; set; }
    public string? Website { get; set; }

    // Tax & registration details printed on lab invoices
    public string? CommercialRegister { get; set; }
    public string CurrencyCode { get; set; } = "EGP";

    // Numbering sequences (atomically incremented per lab)
    public string InvoicePrefix { get; set; } = "INV";
    public int NextInvoiceNumber { get; set; } = 1;
    public string CasePrefix { get; set; } = "CASE";
    public int NextCaseNumber { get; set; } = 1;
    public int NextReceiptNumber { get; set; } = 1;
    public int NextJournalNumber { get; set; } = 1;
    public int NextPurchaseNumber { get; set; } = 1;
    public int NextBlockNumber { get; set; } = 1;
    public int NextOutsourcingNumber { get; set; } = 1;

    // Customizable Lab Invoice Branding (serialized JSON arrays/objects — freely editable/deletable by lab owner)
    public string? InvoiceFooterAr { get; set; }
    public string? InvoiceFooterEn { get; set; }
    public string PaymentInstructionsJson { get; set; } = "[]";
    public string CustomInvoiceFieldsJson { get; set; } = "[]";
    public string InvoiceDisplayOptionsJson { get; set; } =
        """{"showPatientName":true,"showTeethFdi":true,"showShade":true,"showStamp":true,"showPaymentInstructions":true,"showQrCode":true}""";

    // Period lock: no journal entry may be dated on or before this lab-local day.
    public DateOnly? BooksLockedThroughDate { get; set; }
    public DateTimeOffset? BooksLockedAtUtc { get; set; }
    public string? BooksLockedByName { get; set; }

    // Optional Finance Lock PIN (PBKDF2 hashed)
    public string? FinancePinHash { get; set; }
    public DateTimeOffset? FinancePinSetAtUtc { get; set; }

    // SaaS Subscription (30-day free trial from platform approval, then the packages in SubscriptionPlanCatalog)
    public string SubscriptionPlanCode { get; set; } = SubscriptionPlanCatalog.TrialCode;
    public string SubscriptionPlan { get; set; } = "فترة تجريبية مجانية (شهر)";
    public decimal MonthlySubscriptionPrice { get; set; } = 2000m;
    public SubscriptionStatus SubscriptionStatus { get; set; } = SubscriptionStatus.Trial;
    public DateTimeOffset TrialStartedAtUtc { get; set; } = DateTimeOffset.UtcNow;
    public DateTimeOffset SubscriptionEndsAtUtc { get; set; } = DateTimeOffset.UtcNow.AddDays(30);
    public DateTimeOffset? QueuedPlanStartsAtUtc { get; set; }
    public int BillingCycleNumber { get; set; } = 0;
    public bool IsInGracePeriod { get; set; } = false;
    public int GraceDaysGranted { get; set; } = 0;
    public bool GraceUsedInCurrentCycle { get; set; } = false;
    public string? LastRenewalReference { get; set; }
    public bool IsActive { get; set; } = true;

    // Platform approval of self-registered labs. Labs the platform creates itself are approved from the start.
    public const int TrialDays = 30;
    public const int MinRejectionReasonLength = 3;

    public LabApprovalStatus ApprovalStatus { get; set; } = LabApprovalStatus.Approved;
    public DateTimeOffset? ApprovalReviewedAtUtc { get; set; }
    public string? ApprovalReviewedByName { get; set; }
    public string? ApprovalNotes { get; set; }
    public string? ApprovalRejectionReason { get; set; }

    /// <summary>A lab that signed up on its own waits for the platform to contact and approve it.</summary>
    public void MarkPendingApproval()
    {
        ApprovalStatus = LabApprovalStatus.PendingApproval;
        ApprovalReviewedAtUtc = null;
        ApprovalReviewedByName = null;
        ApprovalRejectionReason = null;
    }

    /// <summary>Approves the lab; the free trial starts now, not at registration.</summary>
    public void Approve(string reviewerName, string? notes, DateTimeOffset nowUtc)
    {
        if (ApprovalStatus == LabApprovalStatus.Approved)
            throw new DomainRuleException("المعمل ده متوافق عليه بالفعل.", "lab_already_approved");

        ApprovalStatus = LabApprovalStatus.Approved;
        ApprovalReviewedAtUtc = nowUtc;
        ApprovalReviewedByName = reviewerName;
        ApprovalNotes = string.IsNullOrWhiteSpace(notes) ? null : notes.Trim();
        ApprovalRejectionReason = null;

        SubscriptionPlanCode = SubscriptionPlanCatalog.TrialCode;
        SubscriptionStatus = SubscriptionStatus.Trial;
        TrialStartedAtUtc = nowUtc;
        SubscriptionEndsAtUtc = nowUtc.AddDays(TrialDays);
        IsActive = true;
    }

    /// <summary>
    /// Activates a paid package. Paying before the current period ends stacks the new period after it
    /// (nothing already paid for is lost); otherwise the new period starts now.
    /// </summary>
    public (bool WasEarly, DateTimeOffset PeriodStarts, DateTimeOffset PeriodEnds) ActivatePaidPlan(
        SubscriptionPlanDefinition plan, string renewalReference, DateTimeOffset nowUtc)
    {
        var wasEarly = !IsInGracePeriod
                       && SubscriptionEndsAtUtc > nowUtc
                       && IsActive
                       && SubscriptionStatus != SubscriptionStatus.Suspended;
        var periodStarts = wasEarly ? SubscriptionEndsAtUtc : nowUtc;
        var periodEnds = periodStarts.AddDays(plan.DurationDays);

        SubscriptionPlanCode = plan.Code;
        SubscriptionPlan = plan.NameAr;
        SubscriptionStatus = SubscriptionStatus.Active;
        IsActive = true;
        SubscriptionEndsAtUtc = periodEnds;
        QueuedPlanStartsAtUtc = wasEarly ? periodStarts : null;
        BillingCycleNumber += 1;
        IsInGracePeriod = false;
        GraceDaysGranted = 0;
        GraceUsedInCurrentCycle = false;
        LastRenewalReference = renewalReference;

        return (wasEarly, periodStarts, periodEnds);
    }

    public void Reject(string? reason, string reviewerName, DateTimeOffset nowUtc)
    {
        var trimmed = reason?.Trim() ?? string.Empty;
        if (trimmed.Length < MinRejectionReasonLength)
            throw new DomainRuleException("لازم تكتب سبب الرفض.", "rejection_reason_required");
        if (ApprovalStatus != LabApprovalStatus.PendingApproval)
            throw new DomainRuleException("الطلب ده اتراجع قبل كده.", "lab_not_pending");

        ApprovalStatus = LabApprovalStatus.Rejected;
        ApprovalReviewedAtUtc = nowUtc;
        ApprovalReviewedByName = reviewerName;
        ApprovalRejectionReason = trimmed;
    }
}

public sealed class AuditLog
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid? TenantId { get; set; }
    public Guid? ActorUserId { get; set; }
    public string ActorName { get; set; } = "System";
    public string ActorRole { get; set; } = "System";
    public string Action { get; set; } = string.Empty;
    public string EntityType { get; set; } = string.Empty;
    public string EntityId { get; set; } = string.Empty;
    public string DetailsJson { get; set; } = "{}";
    public string? IpAddress { get; set; }
    public DateTimeOffset CreatedAtUtc { get; set; } = DateTimeOffset.UtcNow;
}
