using Denttag.Domain.Entities;
using Denttag.Domain.Exceptions;

namespace Denttag.Domain.Tests;

public sealed class SubscriptionCheckoutTests
{
    private static readonly DateTimeOffset Now = new(2026, 12, 14, 10, 0, 0, TimeSpan.Zero);
    private static readonly Guid Tenant = Guid.NewGuid();

    private static SubscriptionPlanDefinition Quarterly => SubscriptionPlanCatalog.FindPaidPlan("QUARTERLY")!;

    private static SubscriptionCheckout Submit(decimal discount = 0m, string method = "InstaPay", string reference = "IPN-123456") =>
        SubscriptionCheckout.Submit(Tenant, Quarterly, null, discount, method, reference, "01000000000", Guid.NewGuid(), "Owner", Now);

    [Fact]
    public void Submit_ChargesThePlanPriceMinusDiscount_AndWaitsForReview()
    {
        var checkout = SubscriptionCheckout.Submit(Tenant, Quarterly, "save500", 500m, "instapay", " IPN-1 ", null, Guid.NewGuid(), "Owner", Now);

        Assert.Equal(CheckoutStatus.Pending, checkout.Status);
        Assert.Equal(4_700m, checkout.OriginalPriceEgp);
        Assert.Equal(4_200m, checkout.AmountEgp);
        Assert.Equal("SAVE500", checkout.PromoCode);
        Assert.Equal(ManualPaymentMethods.InstaPay, checkout.PaymentMethod);
        Assert.Equal("IPN-1", checkout.TransferReference);
        Assert.Null(checkout.PaidAtUtc);
    }

    [Theory]
    [InlineData("Paymob")]
    [InlineData("")]
    public void Submit_RejectsUnknownMethods(string method)
    {
        var ex = Assert.Throws<DomainRuleException>(() => Submit(method: method));
        Assert.Equal("invalid_payment_method", ex.Code);
    }

    [Theory]
    [InlineData("")]
    [InlineData("  ")]
    [InlineData("12")]
    public void Submit_RequiresTheTransactionNumber(string reference)
    {
        var ex = Assert.Throws<DomainRuleException>(() => Submit(reference: reference));
        Assert.Equal("transfer_reference_required", ex.Code);
    }

    [Fact]
    public void Submit_RefusesAZeroAmount()
    {
        var ex = Assert.Throws<DomainRuleException>(() => Submit(discount: 99_999m));
        Assert.Equal("zero_amount_checkout", ex.Code);
    }

    [Fact]
    public void Approve_ActivatesOnce()
    {
        var checkout = Submit();

        Assert.True(checkout.Approve("Billing", Now));
        Assert.False(checkout.Approve("Billing", Now.AddMinutes(1)));
        Assert.Equal(CheckoutStatus.Paid, checkout.Status);
        Assert.Equal(Now, checkout.PaidAtUtc);
        Assert.Equal("Billing", checkout.ReviewedByName);
    }

    [Fact]
    public void Reject_NeedsAReason_AndCannotUndoAnApproval()
    {
        var checkout = Submit();
        Assert.Equal("rejection_reason_required",
            Assert.Throws<DomainRuleException>(() => checkout.Reject("Billing", " ", Now)).Code);

        checkout.Approve("Billing", Now);
        Assert.Equal("payment_already_approved",
            Assert.Throws<DomainRuleException>(() => checkout.Reject("Billing", "not found", Now)).Code);
        Assert.Equal(CheckoutStatus.Paid, checkout.Status);
    }

    [Fact]
    public void RejectedPayment_CannotBeApprovedLater()
    {
        var checkout = Submit();
        checkout.Reject("Billing", "No transfer with this number", Now);

        Assert.Equal(CheckoutStatus.Failed, checkout.Status);
        Assert.Equal("No transfer with this number", checkout.FailureReason);
        Assert.Equal("payment_already_rejected",
            Assert.Throws<DomainRuleException>(() => checkout.Approve("Billing", Now)).Code);
    }
}
