using System.Text.Json;
using Denttag.Application.Abstractions;
using Denttag.Application.Common;
using Denttag.Application.Payments;
using Denttag.Application.Platform;
using Denttag.Domain.Entities;
using Denttag.Domain.Enums;
using Denttag.Domain.Exceptions;
using Denttag.Infrastructure.Identity;
using Denttag.Infrastructure.Persistence;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace Denttag.Infrastructure.Payments;

/// <summary>
/// Subscription payments by InstaPay or mobile wallet: the lab transfers the amount to the platform's number
/// and reports the transaction number here; platform staff check their phone and approve or reject it.
/// Only an approval activates the package.
/// </summary>
public sealed class SubscriptionCheckoutService(
    AppDbContext db,
    ICurrentUser currentUser,
    UserManager<AppUser> userManager,
    IPlatformControlService platform,
    INotificationService notifications,
    Denttag.Application.Pricing.IPlanPricingService pricing) : ISubscriptionCheckoutService
{
    private const string AllStatuses = "All";

    public async Task<CheckoutStatusDto> SubmitAsync(SubmitPaymentRequest request, CancellationToken ct = default)
    {
        if (!AppRoles.CanViewSubscription(currentUser.Role))
            throw new TenantViolationException("فقط صاحب المعمل أو المسئول يقدر يدفع الاشتراك.");

        var plan = SubscriptionPlanCatalog.FindPaidPlan(request.PlanCode)
                   ?? throw new DomainRuleException("كود الباقة غير صحيح. اختر QUARTERLY أو SEMIANNUAL أو ANNUAL.", "invalid_plan");

        var tenantId = currentUser.TenantId ?? throw new TenantViolationException("Laboratory context required.");
        var lab = await db.Laboratories.AsNoTracking().FirstOrDefaultAsync(l => l.Id == tenantId, ct)
                  ?? throw new NotFoundException(nameof(Laboratory), tenantId);

        if (await db.SubscriptionCheckouts.AnyAsync(c => c.TenantId == tenantId && c.Status == CheckoutStatus.Pending, ct))
            throw new DomainRuleException("عندك دفعة لسه بنراجعها. استنى تأكيدها قبل ما تبعت دفعة تانية.", "payment_already_pending");

        // The price follows the lab's registered country, never the visitor's IP, so a VPN cannot lower it.
        plan = plan with { PriceEgp = await LabPriceEgpAsync(plan.Code, lab.CountryCode, ct) };

        decimal discount = 0m;
        string? promoCode = null;
        if (!string.IsNullOrWhiteSpace(request.PromoCode))
        {
            var promo = await platform.ValidatePromoForLabAsync(request.PromoCode, plan.Code, ct, plan.PriceEgp);
            if (!promo.IsValid)
                throw new DomainRuleException(promo.ErrorAr ?? "كود الخصم غير صالح.", "invalid_promo");
            discount = promo.DiscountAmountEgp;
            promoCode = promo.Code;
        }

        var checkout = SubscriptionCheckout.Submit(
            tenantId, plan, promoCode, discount, request.Method, request.TransferReference, request.SenderPhone,
            currentUser.UserId ?? Guid.Empty, currentUser.FullName, DateTimeOffset.UtcNow);
        db.SubscriptionCheckouts.Add(checkout);
        db.AuditLogs.Add(Audit(checkout, "SubscriptionPaymentSubmitted", checkout.CreatedByUserId, checkout.CreatedByName, AppRoles.LabOwner, null));
        await db.SaveChangesAsync(ct);

        await notifications.NotifyPlatformTeamAsync(
            "Billing", "Info",
            $"دفعة جديدة للمراجعة — {lab.NameAr}",
            $"معمل «{lab.NameAr}» بيقول إنه حوّل {checkout.AmountEgp:0} ج.م ({MethodNameAr(checkout.PaymentMethod)}) لـ «{plan.NameAr}». رقم العملية: {checkout.TransferReference}.",
            "platform-finance", checkout.Id.ToString(), ct);

        return MapStatus(checkout, null);
    }

    /// <summary>Payments are taken by InstaPay and Egyptian wallets, so only an EGP price can be paid here.</summary>
    private async Task<decimal> LabPriceEgpAsync(string planCode, string labCountry, CancellationToken ct)
    {
        var quote = await pricing.ResolveAsync(planCode, labCountry, ct)
                    ?? throw new DomainRuleException("الباقة دي مش متاحة لدولة المعمل حالياً.", "plan_not_priced");
        if (!string.Equals(quote.Currency, PlanPrice.DefaultCurrency, StringComparison.OrdinalIgnoreCase))
            throw new DomainRuleException($"الدفع بعملة {quote.Currency} لسه مش متاح. تواصل مع فريق دنت تاج.", "payment_currency_unsupported");
        return quote.Amount;
    }

    public async Task<CheckoutStatusDto> GetMyCheckoutAsync(Guid checkoutId, CancellationToken ct = default)
    {
        var tenantId = RequireLabViewer();
        var checkout = await db.SubscriptionCheckouts.AsNoTracking()
                           .FirstOrDefaultAsync(c => c.Id == checkoutId && c.TenantId == tenantId, ct)
                       ?? throw new NotFoundException(nameof(SubscriptionCheckout), checkoutId);

        DateTimeOffset? endsAt = null;
        if (checkout.Status == CheckoutStatus.Paid)
            endsAt = await db.Laboratories.AsNoTracking().Where(l => l.Id == tenantId)
                .Select(l => (DateTimeOffset?)l.SubscriptionEndsAtUtc).FirstOrDefaultAsync(ct);

        return MapStatus(checkout, endsAt);
    }

    public async Task<PagedResult<CheckoutStatusDto>> ListMineAsync(PagedQuery query, CancellationToken ct = default)
    {
        var tenantId = RequireLabViewer();
        var source = db.SubscriptionCheckouts.AsNoTracking().Where(c => c.TenantId == tenantId);
        var total = await source.CountAsync(ct);
        var rows = await source
            .OrderByDescending(c => c.CreatedAtUtc)
            .Skip(query.Skip)
            .Take(query.NormalizedPageSize)
            .ToListAsync(ct);

        return PagedResult<CheckoutStatusDto>.Create(
            rows.Select(c => MapStatus(c, null)).ToList(), query.NormalizedPage, query.NormalizedPageSize, total);
    }

    public async Task<PagedResult<PaymentReviewDto>> ListForReviewAsync(PaymentReviewQuery query, CancellationToken ct = default)
    {
        await RequirePaymentApproverAsync(ct);

        var source = db.SubscriptionCheckouts.AsNoTracking();
        var status = string.IsNullOrWhiteSpace(query.Status) ? nameof(CheckoutStatus.Pending) : query.Status.Trim();
        if (!string.Equals(status, AllStatuses, StringComparison.OrdinalIgnoreCase))
        {
            if (!Enum.TryParse<CheckoutStatus>(status, ignoreCase: true, out var parsed))
                throw new DomainRuleException("حالة غير معروفة. استخدم Pending أو Paid أو Failed أو All.", "invalid_status");
            source = source.Where(c => c.Status == parsed);
        }

        var total = await source.CountAsync(ct);
        var rows = await source
            .OrderBy(c => c.Status == CheckoutStatus.Pending ? 0 : 1)
            .ThenByDescending(c => c.CreatedAtUtc)
            .Skip(query.Skip)
            .Take(query.NormalizedPageSize)
            .Join(db.Laboratories.AsNoTracking(), c => c.TenantId, l => l.Id, (c, l) => new { Checkout = c, l.NameAr })
            .ToListAsync(ct);

        return PagedResult<PaymentReviewDto>.Create(
            rows.Select(r => MapReview(r.Checkout, r.NameAr)).ToList(), query.NormalizedPage, query.NormalizedPageSize, total);
    }

    public async Task<PaymentReviewDto> ApproveAsync(Guid checkoutId, CancellationToken ct = default)
    {
        await RequirePaymentApproverAsync(ct);

        var checkout = await db.SubscriptionCheckouts.FirstOrDefaultAsync(c => c.Id == checkoutId, ct)
                       ?? throw new NotFoundException(nameof(SubscriptionCheckout), checkoutId);
        var lab = await db.Laboratories.FirstOrDefaultAsync(l => l.Id == checkout.TenantId, ct)
                  ?? throw new NotFoundException(nameof(Laboratory), checkout.TenantId);

        var now = DateTimeOffset.UtcNow;
        if (!checkout.Approve(currentUser.FullName, now))
            return MapReview(checkout, lab.NameAr);

        var plan = SubscriptionPlanCatalog.FindAnyPlan(checkout.PlanCode)
                   ?? throw new DomainRuleException("Unknown plan on a paid checkout.", "invalid_plan");
        var (wasEarly, starts, ends) = lab.ActivatePaidPlan(
            plan, $"{plan.NameAr} · {checkout.PaymentMethod} ({checkout.TransferReference}) — {checkout.AmountEgp:0} EGP", now);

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
            PaymentMethod = checkout.PaymentMethod,
            ReferenceNumber = checkout.TransferReference,
            WasEarlyRenewal = wasEarly,
            PeriodStartsAtUtc = starts,
            PeriodEndsAtUtc = ends,
            PaidByName = checkout.CreatedByName,
            PaidAtUtc = now,
        });
        db.AuditLogs.Add(Audit(checkout, "SubscriptionPaid", currentUser.UserId, currentUser.FullName, currentUser.Role,
            new { wasEarly, endsAtUtc = ends }));

        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateConcurrencyException ex) when (ex.Entries.Any(e => e.Entity is SubscriptionCheckout))
        {
            // Two staff members approved at the same moment; the other one already activated the package.
            throw new DomainRuleException("الدفعة دي اتراجعت من حد تاني في نفس اللحظة. حدّث الصفحة.", "payment_review_conflict");
        }

        await notifications.NotifyRoleAsync(
            lab.Id, AppRoles.LabOwner, "Billing", "Success",
            $"وصلتنا دفعتك واتفعّلت {plan.NameAr}",
            $"اتأكدنا من تحويل {checkout.AmountEgp:0} ج.م واتفعّلت «{plan.NameAr}» لحد {ends:yyyy-MM-dd}. شكراً ليك.",
            "lab-billing", checkout.Id.ToString(), ct);

        return MapReview(checkout, lab.NameAr);
    }

    public async Task<PaymentReviewDto> RejectAsync(Guid checkoutId, RejectPaymentRequest request, CancellationToken ct = default)
    {
        await RequirePaymentApproverAsync(ct);

        var checkout = await db.SubscriptionCheckouts.FirstOrDefaultAsync(c => c.Id == checkoutId, ct)
                       ?? throw new NotFoundException(nameof(SubscriptionCheckout), checkoutId);
        var labName = await db.Laboratories.AsNoTracking().Where(l => l.Id == checkout.TenantId)
            .Select(l => l.NameAr).FirstOrDefaultAsync(ct) ?? string.Empty;

        var wasPending = checkout.Status == CheckoutStatus.Pending;
        checkout.Reject(currentUser.FullName, request.Reason, DateTimeOffset.UtcNow);
        if (!wasPending)
            return MapReview(checkout, labName);

        db.AuditLogs.Add(Audit(checkout, "SubscriptionPaymentRejected", currentUser.UserId, currentUser.FullName, currentUser.Role,
            new { reason = checkout.FailureReason }));
        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateConcurrencyException ex) when (ex.Entries.Any(e => e.Entity is SubscriptionCheckout))
        {
            throw new DomainRuleException("الدفعة دي اتراجعت من حد تاني في نفس اللحظة. حدّث الصفحة.", "payment_review_conflict");
        }

        await notifications.NotifyRoleAsync(
            checkout.TenantId, AppRoles.LabOwner, "Billing", "Warning",
            "مقدرناش نأكد دفعتك",
            $"دفعة {checkout.AmountEgp:0} ج.م (رقم العملية {checkout.TransferReference}) مقدرناش نلاقيها: {checkout.FailureReason}. راجع البيانات وابعتها تاني أو كلمنا.",
            "lab-billing", checkout.Id.ToString(), ct);

        return MapReview(checkout, labName);
    }

    internal static CheckoutStatusDto MapStatus(SubscriptionCheckout c, DateTimeOffset? subscriptionEndsAt) => new(
        c.Id, c.Status.ToString(), c.PlanCode, c.PlanNameAr, c.AmountEgp, c.PaymentMethod, c.TransferReference, c.SenderPhone,
        c.FailureReason, c.CreatedAtUtc, c.PaidAtUtc, c.ReviewedAtUtc, subscriptionEndsAt);

    private static PaymentReviewDto MapReview(SubscriptionCheckout c, string labName) => new(
        c.Id, c.TenantId, labName, c.Status.ToString(), c.PlanCode, c.PlanNameAr, c.OriginalPriceEgp, c.DiscountEgp, c.AmountEgp,
        c.PromoCode, c.PaymentMethod, c.TransferReference, c.SenderPhone, c.CreatedByName, c.CreatedAtUtc,
        c.FailureReason, c.ReviewedByName, c.ReviewedAtUtc);

    private static string MethodNameAr(string method) =>
        method == ManualPaymentMethods.Wallet ? "محفظة" : "إنستا باي";

    private Guid RequireLabViewer()
    {
        if (!AppRoles.CanViewSubscription(currentUser.Role))
            throw new TenantViolationException("Access restricted to Lab Owner or Supervisor.");
        return currentUser.TenantId ?? throw new TenantViolationException("Laboratory context required.");
    }

    private async Task RequirePaymentApproverAsync(CancellationToken ct)
    {
        const string denied = "ليست لديك صلاحية مراجعة مدفوعات الاشتراكات.";
        if (!AppRoles.IsPlatformRole(currentUser.Role))
            throw new TenantViolationException(denied);
        if (currentUser.Role == AppRoles.PlatformAdmin)
            return;

        var uid = currentUser.UserId ?? throw new UnauthorizedAccessException("Not authenticated.");
        var user = await userManager.FindByIdAsync(uid.ToString())
                   ?? throw new UnauthorizedAccessException("User not found.");
        if (!user.IsActive || !user.ResolvePlatformPermissions().CanApprovePayments)
            throw new TenantViolationException(denied);
    }

    private static AuditLog Audit(SubscriptionCheckout c, string action, Guid? actorId, string actorName, string? actorRole, object? extra) => new()
    {
        TenantId = c.TenantId,
        ActorUserId = actorId,
        ActorName = actorName,
        ActorRole = actorRole ?? string.Empty,
        Action = action,
        EntityType = nameof(SubscriptionCheckout),
        EntityId = c.Id.ToString(),
        DetailsJson = JsonSerializer.Serialize(new
        {
            plan = c.PlanCode,
            amountEgp = c.AmountEgp,
            method = c.PaymentMethod,
            reference = c.TransferReference,
            extra,
        }),
    };
}
