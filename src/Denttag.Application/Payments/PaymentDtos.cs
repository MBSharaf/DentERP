namespace Denttag.Application.Payments;

/// <summary>Lab Owner/Supervisor starts paying for a package online.</summary>
public sealed record StartCheckoutRequest(string PlanCode, string? PromoCode);

/// <summary>Where to send the browser to pay: Paymob's hosted Unified Checkout.</summary>
public sealed record CheckoutSessionDto(
    Guid CheckoutId,
    string CheckoutUrl,
    string PlanCode,
    string PlanNameAr,
    decimal AmountEgp);

public sealed record CheckoutStatusDto(
    Guid CheckoutId,
    string Status,
    string PlanCode,
    string PlanNameAr,
    decimal AmountEgp,
    string? FailureReason,
    DateTimeOffset CreatedAtUtc,
    DateTimeOffset? PaidAtUtc,
    DateTimeOffset? SubscriptionEndsAtUtc);

/// <summary>What the gateway needs to open a Paymob payment intention.</summary>
public sealed record PaymobIntentionRequest(
    Guid CheckoutId,
    long AmountCents,
    string ItemName,
    string BillingFirstName,
    string BillingLastName,
    string BillingEmail,
    string BillingPhone);

public sealed record PaymobIntention(string IntentionId, string ClientSecret, string? OrderId);

/// <summary>Talks to Paymob's Intention API. Implemented in Infrastructure; faked in tests.</summary>
public interface IPaymobGateway
{
    /// <summary>False until the Paymob keys are set (user-secrets or environment).</summary>
    bool IsConfigured { get; }

    Task<PaymobIntention> CreateIntentionAsync(PaymobIntentionRequest request, CancellationToken ct = default);

    string BuildCheckoutUrl(string clientSecret);
}

public enum PaymobWebhookOutcome
{
    /// <summary>Signature failed: the request did not come from Paymob.</summary>
    InvalidSignature = 0,
    /// <summary>Not a transaction callback, or no checkout of ours matches it.</summary>
    Ignored = 1,
    Activated = 2,
    AlreadyProcessed = 3,
    Failed = 4,
}

public interface ISubscriptionCheckoutService
{
    Task<CheckoutSessionDto> StartAsync(StartCheckoutRequest request, CancellationToken ct = default);

    Task<CheckoutStatusDto> GetMyCheckoutAsync(Guid checkoutId, CancellationToken ct = default);

    /// <summary>Paymob's "Transaction Processed" callback: raw JSON body plus the hmac query value.</summary>
    Task<PaymobWebhookOutcome> HandlePaymobWebhookAsync(string rawJson, string? hmac, CancellationToken ct = default);
}
