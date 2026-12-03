using DentERP.Domain.Common;

namespace DentERP.Domain.Entities;

public enum GraceRequestStatus
{
    Pending = 0,
    Approved = 1,
    Rejected = 2,
}

/// <summary>Single source of truth for Dent ERP SaaS subscription packages.</summary>
public sealed record SubscriptionPlanDefinition(
    string Code,
    string NameAr,
    string NameEn,
    int DurationDays,
    int Months,
    decimal PriceEgp,
    decimal SavingsEgp,
    string BadgeAr,
    string BadgeEn);

public static class SubscriptionPlanCatalog
{
    public const string TrialCode = "TRIAL";
    public const string MonthlyCode = "MONTHLY";
    public const string SemiAnnualCode = "SEMIANNUAL";
    public const string AnnualCode = "ANNUAL";

    public static readonly IReadOnlyList<SubscriptionPlanDefinition> PaidPlans =
    [
        new(MonthlyCode, "الباقة الشهرية", "Monthly Plan", 30, 1, 2_000m, 0m, "دفع شهري مرن", "Flexible Monthly"),
        new(SemiAnnualCode, "باقة 6 شهور", "6-Month Plan", 180, 6, 10_000m, 2_000m, "وفّر 2,000 ج.م (شهر مجاناً)", "Save 2,000 EGP (1 Mo Free)"),
        new(AnnualCode, "الباقة السنوية", "Annual Plan", 365, 12, 20_000m, 4_000m, "الأكثر توفيراً · وفّر 4,000 ج.م", "Best Value · Save 4,000 EGP"),
    ];

    public static SubscriptionPlanDefinition? FindPaidPlan(string? code) =>
        PaidPlans.FirstOrDefault(p => string.Equals(p.Code, code?.Trim(), StringComparison.OrdinalIgnoreCase));

    public static (string NameAr, string NameEn, decimal PriceEgp) DescribePlan(string? code, decimal fallbackPrice)
    {
        var paid = FindPaidPlan(code);
        if (paid is not null)
            return (paid.NameAr, paid.NameEn, paid.PriceEgp);

        if (string.Equals(code, TrialCode, StringComparison.OrdinalIgnoreCase))
            return ("فترة تجريبية مجانية (شهر)", "1-Month Free Trial", fallbackPrice > 0 ? fallbackPrice : 2_000m);

        return ("الباقة الشهرية", "Monthly Plan", fallbackPrice > 0 ? fallbackPrice : 2_000m);
    }
}

/// <summary>Support grace-period request submitted by a Lab Owner/Supervisor (1 to 7 days max, once per billing cycle).</summary>
public sealed class SubscriptionGraceRequest
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public string LabNameAr { get; set; } = string.Empty;
    public Guid RequestedByUserId { get; set; }
    public string RequestedByName { get; set; } = string.Empty;
    public int BillingCycleNumber { get; set; }
    public int RequestedDays { get; set; }
    public string Reason { get; set; } = string.Empty;
    public GraceRequestStatus Status { get; set; } = GraceRequestStatus.Pending;
    public int? ApprovedDays { get; set; }
    public string? AdminNotes { get; set; }
    public string? ReviewedByName { get; set; }
    public DateTimeOffset? ReviewedAtUtc { get; set; }
    public DateTimeOffset CreatedAtUtc { get; set; } = DateTimeOffset.UtcNow;
}

/// <summary>Immutable payment ledger record for SaaS subscription package activations and early stacked renewals.</summary>
public sealed class SubscriptionPayment
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public string PlanCode { get; set; } = SubscriptionPlanCatalog.MonthlyCode;
    public string PlanNameAr { get; set; } = string.Empty;
    public int DurationDays { get; set; }
    public decimal AmountEgp { get; set; }
    public string PaymentMethod { get; set; } = "InstaPay";
    public string ReferenceNumber { get; set; } = string.Empty;
    public bool WasEarlyRenewal { get; set; }
    public DateTimeOffset PeriodStartsAtUtc { get; set; }
    public DateTimeOffset PeriodEndsAtUtc { get; set; }
    public string PaidByName { get; set; } = string.Empty;
    public DateTimeOffset PaidAtUtc { get; set; } = DateTimeOffset.UtcNow;
}
