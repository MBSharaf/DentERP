using Denttag.Application.Common;

namespace Denttag.Application.Payments;

/// <summary>
/// Lab Owner/Supervisor reports a subscription payment sent by InstaPay or mobile wallet.
/// <paramref name="Method"/> is "InstaPay" or "Wallet"; <paramref name="TransferReference"/> is the receipt's transaction number.
/// </summary>
public sealed record SubmitPaymentRequest(
    string PlanCode,
    string? PromoCode,
    string Method,
    string TransferReference,
    string? SenderPhone);

/// <summary>One subscription payment as the lab sees it. Status: Pending (under review), Paid, or Failed (rejected).</summary>
public sealed record CheckoutStatusDto(
    Guid CheckoutId,
    string Status,
    string PlanCode,
    string PlanNameAr,
    decimal AmountEgp,
    string PaymentMethod,
    string TransferReference,
    string? SenderPhone,
    string? FailureReason,
    DateTimeOffset CreatedAtUtc,
    DateTimeOffset? PaidAtUtc,
    DateTimeOffset? ReviewedAtUtc,
    DateTimeOffset? SubscriptionEndsAtUtc);

/// <summary>A payment in the platform's review queue.</summary>
public sealed record PaymentReviewDto(
    Guid CheckoutId,
    Guid TenantId,
    string LabNameAr,
    string Status,
    string PlanCode,
    string PlanNameAr,
    decimal OriginalPriceEgp,
    decimal DiscountEgp,
    decimal AmountEgp,
    string? PromoCode,
    string PaymentMethod,
    string TransferReference,
    string? SenderPhone,
    string CreatedByName,
    DateTimeOffset CreatedAtUtc,
    string? FailureReason,
    string? ReviewedByName,
    DateTimeOffset? ReviewedAtUtc);

/// <summary>Review queue filter. Status defaults to Pending; "All" lists everything.</summary>
public sealed class PaymentReviewQuery : PagedQuery
{
    public string? Status { get; set; }
}

public sealed record RejectPaymentRequest(string Reason);

public interface ISubscriptionCheckoutService
{
    Task<CheckoutStatusDto> SubmitAsync(SubmitPaymentRequest request, CancellationToken ct = default);

    Task<CheckoutStatusDto> GetMyCheckoutAsync(Guid checkoutId, CancellationToken ct = default);

    Task<PagedResult<CheckoutStatusDto>> ListMineAsync(PagedQuery query, CancellationToken ct = default);

    Task<PagedResult<PaymentReviewDto>> ListForReviewAsync(PaymentReviewQuery query, CancellationToken ct = default);

    Task<PaymentReviewDto> ApproveAsync(Guid checkoutId, CancellationToken ct = default);

    Task<PaymentReviewDto> RejectAsync(Guid checkoutId, RejectPaymentRequest request, CancellationToken ct = default);
}
