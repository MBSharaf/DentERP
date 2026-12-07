using Denttag.Domain.Exceptions;

namespace Denttag.Domain.Entities;

public enum CheckoutStatus
{
    Pending = 0,
    Paid = 1,
    Failed = 2,
}

/// <summary>
/// One online payment attempt for a subscription package through Paymob.
/// Not an <c>ITenantEntity</c> on purpose: Paymob's server-to-server callback is anonymous,
/// so it must find the checkout without a tenant claim. Lab-facing reads filter by TenantId explicitly.
/// </summary>
public sealed class SubscriptionCheckout
{
    private const int PiastresPerPound = 100;

    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public string PlanCode { get; set; } = string.Empty;
    public string PlanNameAr { get; set; } = string.Empty;
    public int DurationDays { get; set; }
    public decimal OriginalPriceEgp { get; set; }
    public string? PromoCode { get; set; }
    public decimal DiscountEgp { get; set; }
    public decimal AmountEgp { get; set; }
    public CheckoutStatus Status { get; set; } = CheckoutStatus.Pending;
    public string? PaymobIntentionId { get; set; }
    public string? PaymobOrderId { get; set; }
    public string? PaymobTransactionId { get; set; }
    public string? FailureReason { get; set; }
    public Guid CreatedByUserId { get; set; }
    public string CreatedByName { get; set; } = string.Empty;
    public DateTimeOffset CreatedAtUtc { get; set; }
    public DateTimeOffset? PaidAtUtc { get; set; }

    /// <summary>Paymob amounts are integers in piastres.</summary>
    public long AmountCents => (long)decimal.Round(AmountEgp * PiastresPerPound, MidpointRounding.AwayFromZero);

    public static SubscriptionCheckout Start(
        Guid tenantId,
        SubscriptionPlanDefinition plan,
        string? promoCode,
        decimal discountEgp,
        Guid userId,
        string userName,
        DateTimeOffset nowUtc)
    {
        var discount = Math.Max(0m, discountEgp);
        return new SubscriptionCheckout
        {
            TenantId = tenantId,
            PlanCode = plan.Code,
            PlanNameAr = plan.NameAr,
            DurationDays = plan.DurationDays,
            OriginalPriceEgp = plan.PriceEgp,
            PromoCode = string.IsNullOrWhiteSpace(promoCode) ? null : promoCode.Trim().ToUpperInvariant(),
            DiscountEgp = discount,
            AmountEgp = Math.Max(0m, plan.PriceEgp - discount),
            CreatedByUserId = userId,
            CreatedByName = userName,
            CreatedAtUtc = nowUtc,
        };
    }

    /// <summary>
    /// Records a successful Paymob transaction. Returns false when the checkout was already paid,
    /// because Paymob retries callbacks and the plan must be activated only once.
    /// </summary>
    public bool MarkPaid(string transactionId, long paidAmountCents, DateTimeOffset nowUtc)
    {
        if (Status == CheckoutStatus.Paid)
            return false;
        if (paidAmountCents != AmountCents)
            throw new DomainRuleException("المبلغ المدفوع لا يطابق قيمة الباقة.", "checkout_amount_mismatch");

        Status = CheckoutStatus.Paid;
        PaymobTransactionId = transactionId;
        PaidAtUtc = nowUtc;
        FailureReason = null;
        return true;
    }

    /// <summary>A failed attempt. A later failed retry never undoes a payment that already went through.</summary>
    public void MarkFailed(string? transactionId, string? reason)
    {
        if (Status == CheckoutStatus.Paid)
            return;

        Status = CheckoutStatus.Failed;
        PaymobTransactionId = transactionId;
        FailureReason = string.IsNullOrWhiteSpace(reason) ? "Payment declined" : reason.Trim();
    }
}
