using Denttag.Domain.Exceptions;

namespace Denttag.Domain.Entities;

public enum CheckoutStatus
{
    /// <summary>The lab says it transferred the money; waiting for the platform to confirm it arrived.</summary>
    Pending = 0,
    /// <summary>The platform confirmed the transfer and the package is active.</summary>
    Paid = 1,
    /// <summary>The platform could not find the transfer (or it was the wrong amount) and rejected it.</summary>
    Failed = 2,
}

/// <summary>How a lab can send a subscription payment. Both go to the platform's mobile number.</summary>
public static class ManualPaymentMethods
{
    public const string InstaPay = "InstaPay";
    public const string Wallet = "Wallet";

    public static readonly IReadOnlyList<string> All = [InstaPay, Wallet];

    public static string? Normalize(string? method) =>
        All.FirstOrDefault(m => string.Equals(m, method?.Trim(), StringComparison.OrdinalIgnoreCase));
}

/// <summary>
/// A subscription payment the lab made by InstaPay or mobile wallet and reported in the app.
/// The package activates only when a platform staff member confirms the money arrived.
/// Not an <c>ITenantEntity</c>: the platform's review queue reads across labs. Lab-facing reads filter by TenantId explicitly.
/// </summary>
public sealed class SubscriptionCheckout
{
    public const int ReferenceMaxLength = 60;
    public const int PhoneMaxLength = 30;
    private const int ReferenceMinLength = 3;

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
    public string PaymentMethod { get; set; } = ManualPaymentMethods.InstaPay;
    /// <summary>The transaction number from the InstaPay or wallet receipt.</summary>
    public string TransferReference { get; set; } = string.Empty;
    /// <summary>The number or InstaPay address the money was sent from, to match it on our side.</summary>
    public string? SenderPhone { get; set; }
    /// <summary>Why the platform rejected the payment.</summary>
    public string? FailureReason { get; set; }
    public Guid CreatedByUserId { get; set; }
    public string CreatedByName { get; set; } = string.Empty;
    public DateTimeOffset CreatedAtUtc { get; set; }
    public DateTimeOffset? PaidAtUtc { get; set; }
    public string? ReviewedByName { get; set; }
    public DateTimeOffset? ReviewedAtUtc { get; set; }

    public static SubscriptionCheckout Submit(
        Guid tenantId,
        SubscriptionPlanDefinition plan,
        string? promoCode,
        decimal discountEgp,
        string? method,
        string? transferReference,
        string? senderPhone,
        Guid userId,
        string userName,
        DateTimeOffset nowUtc)
    {
        var normalizedMethod = ManualPaymentMethods.Normalize(method)
                               ?? throw new DomainRuleException("اختار طريقة التحويل: إنستا باي أو محفظة.", "invalid_payment_method");

        var reference = transferReference?.Trim() ?? string.Empty;
        if (reference.Length is < ReferenceMinLength or > ReferenceMaxLength)
            throw new DomainRuleException("اكتب رقم العملية اللي في رسالة التحويل.", "transfer_reference_required");

        var phone = string.IsNullOrWhiteSpace(senderPhone) ? null : senderPhone.Trim();
        if (phone is { Length: > PhoneMaxLength })
            throw new DomainRuleException("رقم المحوِّل أطول من اللازم.", "sender_phone_too_long");

        var discount = Math.Max(0m, discountEgp);
        var amount = Math.Max(0m, plan.PriceEgp - discount);
        if (amount <= 0m)
            throw new DomainRuleException("قيمة الباقة بعد الخصم صفر، تواصل مع الدعم لتفعيلها.", "zero_amount_checkout");

        return new SubscriptionCheckout
        {
            TenantId = tenantId,
            PlanCode = plan.Code,
            PlanNameAr = plan.NameAr,
            DurationDays = plan.DurationDays,
            OriginalPriceEgp = plan.PriceEgp,
            PromoCode = string.IsNullOrWhiteSpace(promoCode) ? null : promoCode.Trim().ToUpperInvariant(),
            DiscountEgp = discount,
            AmountEgp = amount,
            PaymentMethod = normalizedMethod,
            TransferReference = reference,
            SenderPhone = phone,
            CreatedByUserId = userId,
            CreatedByName = userName,
            CreatedAtUtc = nowUtc,
        };
    }

    /// <summary>
    /// The platform confirms the money arrived. Returns false when it was already confirmed,
    /// so a double click never activates the package twice.
    /// </summary>
    public bool Approve(string reviewerName, DateTimeOffset nowUtc)
    {
        if (Status == CheckoutStatus.Paid)
            return false;
        if (Status == CheckoutStatus.Failed)
            throw new DomainRuleException("الدفعة دي اترفضت قبل كده. اطلب من المعمل يبعتها تاني.", "payment_already_rejected");

        Status = CheckoutStatus.Paid;
        PaidAtUtc = nowUtc;
        ReviewedByName = reviewerName;
        ReviewedAtUtc = nowUtc;
        FailureReason = null;
        return true;
    }

    /// <summary>The platform could not find the transfer. A confirmed payment can never be rejected afterwards.</summary>
    public void Reject(string reviewerName, string? reason, DateTimeOffset nowUtc)
    {
        if (Status == CheckoutStatus.Paid)
            throw new DomainRuleException("الدفعة دي اتأكدت والباقة اتفعّلت، مينفعش ترفضها.", "payment_already_approved");
        if (Status == CheckoutStatus.Failed)
            return;

        var text = reason?.Trim();
        if (string.IsNullOrEmpty(text))
            throw new DomainRuleException("اكتب سبب الرفض عشان المعمل يعرف يصلّح إيه.", "rejection_reason_required");

        Status = CheckoutStatus.Failed;
        FailureReason = text;
        ReviewedByName = reviewerName;
        ReviewedAtUtc = nowUtc;
    }
}
