using Denttag.Domain.Entities;
using Denttag.Domain.Exceptions;

namespace Denttag.Domain.Tests;

public sealed class MillingBlockTests
{
    [Fact]
    public void BuildCode_CombinesDateShadeNameAndSequence()
    {
        var code = MillingBlock.BuildCode(new DateTimeOffset(2026, 12, 6, 22, 30, 0, TimeSpan.Zero), "a3.5", "Katana UTML 98mm", 42);
        Assert.Equal("261206-A3.5-KATANA-0042", code);
    }

    [Fact]
    public void BuildCode_UsesUtcDate()
    {
        // 01:00 in Cairo (+02:00) is still the previous day in UTC.
        var code = MillingBlock.BuildCode(new DateTimeOffset(2026, 12, 7, 1, 0, 0, TimeSpan.FromHours(2)), "B1", "Upcera", 7);
        Assert.Equal("261206-B1-UPCERA-0007", code);
    }

    [Fact]
    public void BuildCode_DifferentSequence_GivesDifferentCode_ForIdenticalBlocks()
    {
        var at = DateTimeOffset.UtcNow;
        Assert.NotEqual(MillingBlock.BuildCode(at, "A2", "Katana", 1), MillingBlock.BuildCode(at, "A2", "Katana", 2));
    }

    [Fact]
    public void BuildCode_NonLatinName_FallsBackToBLK()
    {
        Assert.EndsWith("-BLK-0003", MillingBlock.BuildCode(DateTimeOffset.UtcNow, "A1", "زيركون", 3));
    }

    [Theory]
    [InlineData("Z9")]
    [InlineData("")]
    public void InvalidShade_IsRejected(string shade) =>
        Assert.Throws<DomainRuleException>(() => MillingBlock.NormalizeShade(shade));

    [Theory]
    [InlineData("0M1")]
    [InlineData("2L1.5")]
    [InlineData("3M2")]
    [InlineData("4R2.5")]
    [InlineData("5M3")]
    public void Vita3DMasterShade_IsAccepted(string shade) =>
        Assert.Equal(shade, MillingBlock.NormalizeShade(shade));

    [Theory]
    [InlineData(0.9)]
    [InlineData(1.6)]
    public void ScaleFactorOutOfRange_IsRejected(double scale) =>
        Assert.Throws<DomainRuleException>(() => MillingBlock.ValidateScaleFactor((decimal)scale));
}
