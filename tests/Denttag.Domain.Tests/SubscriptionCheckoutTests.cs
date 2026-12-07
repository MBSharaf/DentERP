using Denttag.Domain.Entities;
using Denttag.Domain.Enums;
using Denttag.Domain.Exceptions;

namespace Denttag.Domain.Tests;

public sealed class SubscriptionCheckoutTests
{
    private static readonly DateTimeOffset Now = new(2026, 12, 7, 10, 0, 0, TimeSpan.Zero);
    private static readonly Guid Tenant = Guid.NewGuid();

    private static SubscriptionPlanDefinition Quarterly => SubscriptionPlanCatalog.FindPaidPlan("QUARTERLY")!;

    [Fact]
    public void Start_ChargesThePlanPriceMinusDiscount_InPiastres()
    {
        var checkout = SubscriptionCheckout.Start(Tenant, Quarterly, "SAVE500", 500m, Guid.NewGuid(), "Owner", Now);

        Assert.Equal(CheckoutStatus.Pending, checkout.Status);
        Assert.Equal(4_700m, checkout.OriginalPriceEgp);
        Assert.Equal(4_200m, checkout.AmountEgp);
        Assert.Equal(420_000, checkout.AmountCents);
        Assert.Equal("SAVE500", checkout.PromoCode);
    }

    [Fact]
    public void Start_NeverChargesBelowZero()
    {
        var checkout = SubscriptionCheckout.Start(Tenant, Quarterly, "ALL", 99_999m, Guid.NewGuid(), "Owner", Now);
        Assert.Equal(0m, checkout.AmountEgp);
    }

    [Fact]
    public void MarkPaid_RequiresTheExactAmount()
    {
        var checkout = SubscriptionCheckout.Start(Tenant, Quarterly, null, 0m, Guid.NewGuid(), "Owner", Now);

        var ex = Assert.Throws<DomainRuleException>(() => checkout.MarkPaid("txn-1", 100, Now));
        Assert.Equal("checkout_amount_mismatch", ex.Code);
        Assert.Equal(CheckoutStatus.Pending, checkout.Status);
    }

    [Fact]
    public void MarkPaid_RecordsTheTransaction_AndIsIdempotent()
    {
        var checkout = SubscriptionCheckout.Start(Tenant, Quarterly, null, 0m, Guid.NewGuid(), "Owner", Now);

        Assert.True(checkout.MarkPaid("txn-1", 470_000, Now));
        Assert.Equal(CheckoutStatus.Paid, checkout.Status);
        Assert.Equal("txn-1", checkout.PaymobTransactionId);
        Assert.Equal(Now, checkout.PaidAtUtc);

        // Paymob retries callbacks: a second success must not activate the plan twice.
        Assert.False(checkout.MarkPaid("txn-1", 470_000, Now.AddMinutes(1)));
    }

    [Fact]
    public void MarkFailed_KeepsAPaidCheckoutPaid()
    {
        var checkout = SubscriptionCheckout.Start(Tenant, Quarterly, null, 0m, Guid.NewGuid(), "Owner", Now);
        checkout.MarkPaid("txn-1", 470_000, Now);

        checkout.MarkFailed("txn-2", "declined");

        Assert.Equal(CheckoutStatus.Paid, checkout.Status);
    }

    [Fact]
    public void MarkFailed_StoresTheReason()
    {
        var checkout = SubscriptionCheckout.Start(Tenant, Quarterly, null, 0m, Guid.NewGuid(), "Owner", Now);

        checkout.MarkFailed("txn-9", "Insufficient funds");

        Assert.Equal(CheckoutStatus.Failed, checkout.Status);
        Assert.Equal("Insufficient funds", checkout.FailureReason);
    }

    [Fact]
    public void ActivatePaidPlan_AfterExpiry_StartsNow()
    {
        var lab = new Laboratory { SubscriptionEndsAtUtc = Now.AddDays(-3), SubscriptionStatus = SubscriptionStatus.PastDue, IsInGracePeriod = true, GraceUsedInCurrentCycle = true };

        var (wasEarly, starts, ends) = lab.ActivatePaidPlan(Quarterly, "ref", Now);

        Assert.False(wasEarly);
        Assert.Equal(Now, starts);
        Assert.Equal(Now.AddDays(Quarterly.DurationDays), ends);
        Assert.Equal(SubscriptionStatus.Active, lab.SubscriptionStatus);
        Assert.Equal("QUARTERLY", lab.SubscriptionPlanCode);
        Assert.False(lab.IsInGracePeriod);
        Assert.False(lab.GraceUsedInCurrentCycle);
        Assert.Equal(1, lab.BillingCycleNumber);
        Assert.Null(lab.QueuedPlanStartsAtUtc);
    }

    [Fact]
    public void ActivatePaidPlan_BeforeExpiry_StacksAfterTheCurrentPeriod()
    {
        var currentEnd = Now.AddDays(10);
        var lab = new Laboratory { SubscriptionEndsAtUtc = currentEnd, IsActive = true, SubscriptionStatus = SubscriptionStatus.Active };

        var (wasEarly, starts, ends) = lab.ActivatePaidPlan(Quarterly, "ref", Now);

        Assert.True(wasEarly);
        Assert.Equal(currentEnd, starts);
        Assert.Equal(currentEnd.AddDays(Quarterly.DurationDays), ends);
        Assert.Equal(currentEnd, lab.QueuedPlanStartsAtUtc);
    }
}
