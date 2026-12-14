using Denttag.Domain.Common;

namespace Denttag.Domain.Entities;

public enum GraceRequestStatus
{
    Pending = 0,
    Approved = 1,
    Rejected = 2,
}

/// <summary>
/// A Denttag SaaS package. The lab pays <see cref="PriceEgp"/> (base price after the package discount)
/// for <see cref="PaidMonths"/> and gets <see cref="FreeMonths"/> on top.
/// </summary>
public sealed record SubscriptionPlanDefinition(
    string Code,
    string NameAr,
    string NameEn,
    int PaidMonths,
    int FreeMonths,
    int DurationDays,
    decimal BasePriceEgp,
    decimal PriceEgp,
    string BadgeAr,
    string BadgeEn)
{
    /// <summary>Total months of access (paid + free).</summary>
    public int Months => PaidMonths + FreeMonths;

    public decimal SavingsEgp => BasePriceEgp - PriceEgp;

    public int DiscountPercent => BasePriceEgp <= 0 ? 0 : (int)Math.Round((1 - PriceEgp / BasePriceEgp) * 100m, MidpointRounding.AwayFromZero);
}

/// <summary>Single source of truth for Denttag SaaS subscription packages.</summary>
public static class SubscriptionPlanCatalog
{
    public const string TrialCode = "TRIAL";
    public const string QuarterlyCode = "QUARTERLY";
    public const string SemiAnnualCode = "SEMIANNUAL";
    public const string AnnualCode = "ANNUAL";

    /// <summary>Retired: no longer sold, kept so labs already on it (and admin manual top-ups) still resolve.</summary>
    public const string MonthlyCode = "MONTHLY";

    private const decimal LegacyMonthlyPriceEgp = 2_000m;

    /// <summary>
    /// The launch flash sale (25% off + free months) ends at midnight Cairo time, 31 Dec 2026
    /// (Cairo is UTC+2 in winter). The web app counts down to it.
    /// Owner decision (Dec 2026): prices stay discounted after the deadline; only the countdown banner disappears.
    /// </summary>
    public static readonly DateTimeOffset FlashSaleEndsAtUtc = new(2026, 12, 31, 22, 0, 0, TimeSpan.Zero);

    public static bool IsFlashSaleActive(DateTimeOffset nowUtc) => nowUtc < FlashSaleEndsAtUtc;

    /// <summary>The deadline to show, or null once the sale is over.</summary>
    public static DateTimeOffset? FlashSaleEndsAt(DateTimeOffset nowUtc) =>
        IsFlashSaleActive(nowUtc) ? FlashSaleEndsAtUtc : null;

    /// <summary>The packages a lab can buy (Dec 2026 pricing: 25% off + free months).</summary>
    public static readonly IReadOnlyList<SubscriptionPlanDefinition> PaidPlans =
    [
        new(QuarterlyCode, "باقة 3 شهور", "3-Month Plan", 3, 1, 120, 6_250m, 4_700m,
            "خصم 25% + شهر مجاناً", "25% off + 1 month free"),
        new(SemiAnnualCode, "باقة 6 شهور", "6-Month Plan", 6, 2, 240, 12_000m, 9_000m,
            "خصم 25% + شهرين مجاناً", "25% off + 2 months free"),
        new(AnnualCode, "الباقة السنوية", "Annual Plan", 12, 3, 455, 25_000m, 18_750m,
            "الأكثر توفيراً · خصم 25% + 3 شهور مجاناً", "Best value · 25% off + 3 months free"),
    ];

    private static readonly IReadOnlyList<SubscriptionPlanDefinition> LegacyPlans =
    [
        new(MonthlyCode, "الباقة الشهرية", "Monthly Plan", 1, 0, 30, LegacyMonthlyPriceEgp, LegacyMonthlyPriceEgp,
            "باقة قديمة", "Legacy plan"),
    ];

    /// <summary>A package the lab may buy now.</summary>
    public static SubscriptionPlanDefinition? FindPaidPlan(string? code) =>
        PaidPlans.FirstOrDefault(p => Matches(p, code));

    /// <summary>Any known package, including retired ones (for display, reports and admin top-ups).</summary>
    public static SubscriptionPlanDefinition? FindAnyPlan(string? code) =>
        FindPaidPlan(code) ?? LegacyPlans.FirstOrDefault(p => Matches(p, code));

    public static (string NameAr, string NameEn, decimal PriceEgp) DescribePlan(string? code, decimal fallbackPrice)
    {
        var plan = FindAnyPlan(code);
        if (plan is not null)
            return (plan.NameAr, plan.NameEn, plan.PriceEgp);

        if (string.Equals(code, TrialCode, StringComparison.OrdinalIgnoreCase))
            return ("فترة تجريبية مجانية (30 يوم)", "30-Day Free Trial", 0m);

        var price = fallbackPrice > 0 ? fallbackPrice : LegacyMonthlyPriceEgp;
        return ("الباقة الشهرية", "Monthly Plan", price);
    }

    /// <summary>Revenue per month of access, for MRR. Unknown codes fall back to the lab's monthly price.</summary>
    public static decimal MonthlyEquivalentEgp(string? code, decimal labMonthlyPrice)
    {
        var plan = FindAnyPlan(code);
        if (plan is not null && plan.Months > 0)
            return Math.Round(plan.PriceEgp / plan.Months, 2);
        return labMonthlyPrice > 0 ? labMonthlyPrice : LegacyMonthlyPriceEgp;
    }

    /// <summary>The package that best matches a number of months, for admin manual top-ups.</summary>
    public static SubscriptionPlanDefinition PlanForMonths(int months) =>
        PaidPlans.Where(p => p.PaidMonths <= months).MaxBy(p => p.PaidMonths) ?? LegacyPlans[0];

    private static bool Matches(SubscriptionPlanDefinition plan, string? code) =>
        string.Equals(plan.Code, code?.Trim(), StringComparison.OrdinalIgnoreCase);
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
    public string PaymentMethod { get; set; } = ManualPaymentMethods.InstaPay;
    public string ReferenceNumber { get; set; } = string.Empty;
    public bool WasEarlyRenewal { get; set; }
    public DateTimeOffset PeriodStartsAtUtc { get; set; }
    public DateTimeOffset PeriodEndsAtUtc { get; set; }
    public string PaidByName { get; set; } = string.Empty;
    public DateTimeOffset PaidAtUtc { get; set; } = DateTimeOffset.UtcNow;
}
