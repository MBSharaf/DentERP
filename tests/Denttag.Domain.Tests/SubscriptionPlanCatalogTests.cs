using Denttag.Domain.Entities;

namespace Denttag.Domain.Tests;

public sealed class SubscriptionPlanCatalogTests
{
    [Theory]
    [InlineData("QUARTERLY", 3, 1, 6_250, 4_700, 120)]
    [InlineData("SEMIANNUAL", 6, 2, 12_000, 9_000, 240)]
    [InlineData("ANNUAL", 12, 3, 25_000, 18_750, 455)]
    public void Plans_HaveTheAgreedPrices_FreeMonths_AndAccessLength(
        string code, int paidMonths, int freeMonths, int basePrice, int finalPrice, int days)
    {
        var plan = SubscriptionPlanCatalog.FindPaidPlan(code)!;

        Assert.Equal(paidMonths, plan.PaidMonths);
        Assert.Equal(freeMonths, plan.FreeMonths);
        Assert.Equal(paidMonths + freeMonths, plan.Months);
        Assert.Equal(basePrice, plan.BasePriceEgp);
        Assert.Equal(finalPrice, plan.PriceEgp);
        Assert.Equal(basePrice - finalPrice, plan.SavingsEgp);
        Assert.Equal(25, plan.DiscountPercent);
        Assert.Equal(days, plan.DurationDays);
    }

    [Fact]
    public void OnlyTheThreeNewPlans_CanBeBought()
    {
        Assert.Equal(["QUARTERLY", "SEMIANNUAL", "ANNUAL"], SubscriptionPlanCatalog.PaidPlans.Select(p => p.Code));
        Assert.Null(SubscriptionPlanCatalog.FindPaidPlan(SubscriptionPlanCatalog.MonthlyCode));
    }

    [Fact]
    public void LegacyMonthly_IsStillDescribed_ForLabsAlreadyOnIt()
    {
        var legacy = SubscriptionPlanCatalog.FindAnyPlan(SubscriptionPlanCatalog.MonthlyCode)!;
        Assert.Equal(30, legacy.DurationDays);
        Assert.Equal("الباقة الشهرية", SubscriptionPlanCatalog.DescribePlan("MONTHLY", 0m).NameAr);
    }

    [Fact]
    public void Trial_IsFree_NotPricedAsTheOldMonthlyPlan()
    {
        var (_, _, price) = SubscriptionPlanCatalog.DescribePlan(SubscriptionPlanCatalog.TrialCode, 2_000m);
        Assert.Equal(0m, price);
    }

    [Theory]
    [InlineData("ANNUAL", 1_250)] // 18,750 / 15 months of access
    [InlineData("SEMIANNUAL", 1_125)]
    public void MonthlyEquivalent_SpreadsThePriceOverTheWholeAccessPeriod(string code, decimal expected)
    {
        Assert.Equal(expected, SubscriptionPlanCatalog.MonthlyEquivalentEgp(code, 0m));
    }

    [Fact]
    public void FlashSale_IsActiveUntilItsDeadline_ThenEnds()
    {
        var ends = SubscriptionPlanCatalog.FlashSaleEndsAtUtc;

        Assert.True(SubscriptionPlanCatalog.IsFlashSaleActive(ends.AddMinutes(-1)));
        Assert.False(SubscriptionPlanCatalog.IsFlashSaleActive(ends));
        Assert.Equal(ends, SubscriptionPlanCatalog.FlashSaleEndsAt(ends.AddDays(-3)));
        Assert.Null(SubscriptionPlanCatalog.FlashSaleEndsAt(ends.AddSeconds(1)));
    }
}
