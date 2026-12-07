using System.Text.Json;
using Denttag.Application.Abstractions;
using Denttag.Application.Common;
using Denttag.Application.Payments;
using Denttag.Application.Platform;
using Denttag.Domain.Entities;
using Denttag.Domain.Enums;
using Denttag.Domain.Exceptions;
using Denttag.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace Denttag.Infrastructure.Payments;

/// <summary>
/// Online subscription payments through Paymob: the lab starts a checkout, pays on Paymob's hosted page,
/// and Paymob's signed server callback activates the package. Nothing is activated from the browser redirect.
/// </summary>
public sealed class SubscriptionCheckoutService(
    AppDbContext db,
    ICurrentUser currentUser,
    IPaymobGateway gateway,
    IPlatformControlService platform,
    INotificationService notifications,
    IOptions<PaymobOptions> options,
    ILogger<SubscriptionCheckoutService> logger) : ISubscriptionCheckoutService
{
    public const string PaymentMethodName = "Paymob";
    private const string NotApplicable = "NA";

    public async Task<CheckoutSessionDto> StartAsync(StartCheckoutRequest request, CancellationToken ct = default)
    {
        if (!AppRoles.CanViewSubscription(currentUser.Role))
            throw new TenantViolationException("فقط صاحب المعمل أو المسئول يقدر يدفع الاشتراك.");

        var plan = SubscriptionPlanCatalog.FindPaidPlan(request.PlanCode)
                   ?? throw new DomainRuleException("كود الباقة غير صحيح. اختر QUARTERLY أو SEMIANNUAL أو ANNUAL.", "invalid_plan");

        if (!gateway.IsConfigured)
            throw new DomainRuleException("الدفع الأونلاين لسه مش متفعّل. تواصل مع الدعم الفني.", "payments_not_configured");

        var tenantId = currentUser.TenantId ?? throw new TenantViolationException("Laboratory context required.");
        var lab = await db.Laboratories.AsNoTracking().FirstOrDefaultAsync(l => l.Id == tenantId, ct)
                  ?? throw new NotFoundException(nameof(Laboratory), tenantId);

        decimal discount = 0m;
        string? promoCode = null;
        if (!string.IsNullOrWhiteSpace(request.PromoCode))
        {
            var promo = await platform.ValidatePromoForLabAsync(request.PromoCode, plan.Code, ct);
            if (!promo.IsValid)
                throw new DomainRuleException(promo.ErrorAr ?? "كود الخصم غير صالح.", "invalid_promo");
            discount = promo.DiscountAmountEgp;
            promoCode = promo.Code;
        }

        var checkout = SubscriptionCheckout.Start(
            tenantId, plan, promoCode, discount, currentUser.UserId ?? Guid.Empty, currentUser.FullName, DateTimeOffset.UtcNow);
        if (checkout.AmountCents <= 0)
            throw new DomainRuleException("قيمة الباقة بعد الخصم صفر، تواصل مع الدعم لتفعيلها.", "zero_amount_checkout");

        var user = currentUser.UserId is { } userId
            ? await db.Users.AsNoTracking().FirstOrDefaultAsync(u => u.Id == userId, ct)
            : null;
        var (firstName, lastName) = SplitName(user?.FullName ?? currentUser.FullName);

        var intention = await gateway.CreateIntentionAsync(new PaymobIntentionRequest(
            checkout.Id,
            checkout.AmountCents,
            $"Denttag {plan.NameEn}",
            firstName,
            lastName,
            FirstFilled(user?.Email, lab.Email),
            FirstFilled(user?.PhoneNumber, lab.PhonePrimary)), ct);

        checkout.PaymobIntentionId = intention.IntentionId;
        checkout.PaymobOrderId = intention.OrderId;
        db.SubscriptionCheckouts.Add(checkout);
        await db.SaveChangesAsync(ct);

        return new CheckoutSessionDto(
            checkout.Id, gateway.BuildCheckoutUrl(intention.ClientSecret), plan.Code, plan.NameAr, checkout.AmountEgp);
    }

    public async Task<CheckoutStatusDto> GetMyCheckoutAsync(Guid checkoutId, CancellationToken ct = default)
    {
        if (!AppRoles.CanViewSubscription(currentUser.Role))
            throw new TenantViolationException("Access restricted to Lab Owner or Supervisor.");

        var tenantId = currentUser.TenantId ?? throw new TenantViolationException("Laboratory context required.");
        var checkout = await db.SubscriptionCheckouts.AsNoTracking()
                           .FirstOrDefaultAsync(c => c.Id == checkoutId && c.TenantId == tenantId, ct)
                       ?? throw new NotFoundException(nameof(SubscriptionCheckout), checkoutId);

        DateTimeOffset? endsAt = null;
        if (checkout.Status == CheckoutStatus.Paid)
            endsAt = await db.Laboratories.AsNoTracking().Where(l => l.Id == tenantId)
                .Select(l => (DateTimeOffset?)l.SubscriptionEndsAtUtc).FirstOrDefaultAsync(ct);

        return MapStatus(checkout, endsAt);
    }

    public async Task<PaymobWebhookOutcome> HandlePaymobWebhookAsync(string rawJson, string? hmac, CancellationToken ct = default)
    {
        JsonDocument doc;
        try
        {
            doc = JsonDocument.Parse(rawJson);
        }
        catch (JsonException)
        {
            return PaymobWebhookOutcome.Ignored;
        }

        using (doc)
        {
            var root = doc.RootElement;
            if (root.ValueKind != JsonValueKind.Object
                || !root.TryGetProperty("obj", out var obj)
                || obj.ValueKind != JsonValueKind.Object
                || !string.Equals(StringAt(root, "type"), "TRANSACTION", StringComparison.OrdinalIgnoreCase))
                return PaymobWebhookOutcome.Ignored;

            if (!PaymobSignature.VerifyTransaction(obj, hmac, options.Value.HmacSecret))
            {
                logger.LogWarning("Rejected a Paymob callback with an invalid HMAC.");
                return PaymobWebhookOutcome.InvalidSignature;
            }

            var checkout = await FindCheckoutAsync(obj, ct);
            if (checkout is null)
                return PaymobWebhookOutcome.Ignored;

            var transactionId = StringAt(obj, "id");
            var succeeded = BoolAt(obj, "success") && !BoolAt(obj, "pending")
                            && !BoolAt(obj, "is_refunded") && !BoolAt(obj, "is_voided");
            if (!succeeded)
            {
                if (BoolAt(obj, "pending"))
                    return PaymobWebhookOutcome.Ignored;
                return await FailAsync(checkout, transactionId, FailureReasonOf(obj), ct);
            }

            var amountCents = obj.TryGetProperty("amount_cents", out var amount) && amount.TryGetInt64(out var cents) ? cents : -1;
            bool firstSuccess;
            try
            {
                firstSuccess = checkout.MarkPaid(transactionId, amountCents, DateTimeOffset.UtcNow);
            }
            catch (DomainRuleException ex) when (ex.Code == "checkout_amount_mismatch")
            {
                logger.LogError("Paymob paid {Paid} piastres for checkout {Checkout}, expected {Expected}.",
                    amountCents, checkout.Id, checkout.AmountCents);
                return await FailAsync(checkout, transactionId, $"Amount mismatch: paid {amountCents} piastres", ct);
            }

            if (!firstSuccess)
                return PaymobWebhookOutcome.AlreadyProcessed;

            return await ActivateAsync(checkout, ct);
        }
    }

    internal static CheckoutStatusDto MapStatus(SubscriptionCheckout c, DateTimeOffset? subscriptionEndsAt) => new(
        c.Id, c.Status.ToString(), c.PlanCode, c.PlanNameAr, c.AmountEgp, c.FailureReason,
        c.CreatedAtUtc, c.PaidAtUtc, subscriptionEndsAt);

    private async Task<SubscriptionCheckout?> FindCheckoutAsync(JsonElement obj, CancellationToken ct)
    {
        obj.TryGetProperty("order", out var order);
        // special_reference (our checkout id) comes back as the order's merchant_order_id.
        if (Guid.TryParse(StringAt(order, "merchant_order_id"), out var checkoutId))
        {
            var byId = await db.SubscriptionCheckouts.FirstOrDefaultAsync(c => c.Id == checkoutId, ct);
            if (byId is not null)
                return byId;
        }

        var orderId = StringAt(order, "id");
        return string.IsNullOrEmpty(orderId)
            ? null
            : await db.SubscriptionCheckouts.FirstOrDefaultAsync(c => c.PaymobOrderId == orderId, ct);
    }

    private async Task<PaymobWebhookOutcome> ActivateAsync(SubscriptionCheckout checkout, CancellationToken ct)
    {
        var plan = SubscriptionPlanCatalog.FindAnyPlan(checkout.PlanCode)
                   ?? throw new DomainRuleException("Unknown plan on a paid checkout.", "invalid_plan");
        var lab = await db.Laboratories.FirstOrDefaultAsync(l => l.Id == checkout.TenantId, ct)
                  ?? throw new NotFoundException(nameof(Laboratory), checkout.TenantId);

        var now = checkout.PaidAtUtc ?? DateTimeOffset.UtcNow;
        var (wasEarly, starts, ends) = lab.ActivatePaidPlan(
            plan, $"{plan.NameAr} · Paymob ({checkout.PaymobTransactionId}) — {checkout.AmountEgp:0} EGP", now);

        if (!string.IsNullOrWhiteSpace(checkout.PromoCode))
        {
            var promo = await db.PromoCodes.FirstOrDefaultAsync(p => p.Code == checkout.PromoCode, ct);
            if (promo is not null)
                promo.UsedCount += 1;
        }

        db.SubscriptionPayments.Add(new SubscriptionPayment
        {
            TenantId = lab.Id,
            PlanCode = plan.Code,
            PlanNameAr = plan.NameAr,
            DurationDays = plan.DurationDays,
            AmountEgp = checkout.AmountEgp,
            PaymentMethod = PaymentMethodName,
            ReferenceNumber = checkout.PaymobTransactionId ?? checkout.Id.ToString(),
            WasEarlyRenewal = wasEarly,
            PeriodStartsAtUtc = starts,
            PeriodEndsAtUtc = ends,
            PaidByName = checkout.CreatedByName,
            PaidAtUtc = now,
        });

        db.AuditLogs.Add(new AuditLog
        {
            TenantId = lab.Id,
            ActorUserId = checkout.CreatedByUserId,
            ActorName = checkout.CreatedByName,
            ActorRole = AppRoles.LabOwner,
            Action = "SubscriptionPaid",
            EntityType = nameof(SubscriptionCheckout),
            EntityId = checkout.Id.ToString(),
            DetailsJson = JsonSerializer.Serialize(new
            {
                plan = plan.Code,
                amountEgp = checkout.AmountEgp,
                method = PaymentMethodName,
                transactionId = checkout.PaymobTransactionId,
                wasEarly,
                endsAtUtc = ends,
            }),
        });

        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateConcurrencyException ex) when (ex.Entries.Any(e => e.Entity is SubscriptionCheckout))
        {
            // A parallel retry of the same callback won the race and already activated the package.
            return PaymobWebhookOutcome.AlreadyProcessed;
        }

        await notifications.NotifyRoleAsync(
            lab.Id, AppRoles.LabOwner, "Billing", "Success",
            $"تم الدفع وتفعيل {plan.NameAr}",
            $"وصلنا دفعتك ({checkout.AmountEgp:0} ج.م) واتفعّلت «{plan.NameAr}» لحد {ends:yyyy-MM-dd}.",
            "lab-billing", checkout.Id.ToString(), ct);
        await notifications.NotifyPlatformTeamAsync(
            "Billing", "Success",
            $"دفع أونلاين — {lab.NameAr}",
            $"معمل «{lab.NameAr}» دفع {checkout.AmountEgp:0} ج.م عن طريق Paymob لـ «{plan.NameAr}».",
            "platform-finance", lab.Id.ToString(), ct);

        return PaymobWebhookOutcome.Activated;
    }

    private async Task<PaymobWebhookOutcome> FailAsync(SubscriptionCheckout checkout, string transactionId, string reason, CancellationToken ct)
    {
        if (checkout.Status == CheckoutStatus.Paid)
            return PaymobWebhookOutcome.AlreadyProcessed;

        checkout.MarkFailed(transactionId, reason);
        db.AuditLogs.Add(new AuditLog
        {
            TenantId = checkout.TenantId,
            ActorUserId = checkout.CreatedByUserId,
            ActorName = checkout.CreatedByName,
            ActorRole = AppRoles.LabOwner,
            Action = "PaymobPaymentFailed",
            EntityType = nameof(SubscriptionCheckout),
            EntityId = checkout.Id.ToString(),
            DetailsJson = JsonSerializer.Serialize(new { plan = checkout.PlanCode, transactionId, reason }),
        });

        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateConcurrencyException ex) when (ex.Entries.Any(e => e.Entity is SubscriptionCheckout))
        {
            return PaymobWebhookOutcome.AlreadyProcessed;
        }

        return PaymobWebhookOutcome.Failed;
    }

    private static string FailureReasonOf(JsonElement obj)
    {
        if (obj.TryGetProperty("data", out var data))
        {
            var message = StringAt(data, "message");
            if (!string.IsNullOrWhiteSpace(message))
                return message;
        }

        return "Payment declined";
    }

    private static string StringAt(JsonElement element, string name)
    {
        if (element.ValueKind != JsonValueKind.Object || !element.TryGetProperty(name, out var value))
            return string.Empty;
        return value.ValueKind switch
        {
            JsonValueKind.String => value.GetString() ?? string.Empty,
            JsonValueKind.Null or JsonValueKind.Undefined => string.Empty,
            _ => value.GetRawText(),
        };
    }

    private static bool BoolAt(JsonElement element, string name) =>
        element.TryGetProperty(name, out var value) && value.ValueKind == JsonValueKind.True;

    private static (string First, string Last) SplitName(string? fullName)
    {
        var parts = (fullName ?? string.Empty).Split(' ', 2, StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
        return parts.Length switch
        {
            0 => (NotApplicable, NotApplicable),
            1 => (parts[0], parts[0]),
            _ => (parts[0], parts[1]),
        };
    }

    private static string FirstFilled(params string?[] values) =>
        values.FirstOrDefault(v => !string.IsNullOrWhiteSpace(v))?.Trim() ?? NotApplicable;
}
