using Denttag.Application.Common;

namespace Denttag.Domain.Tests.Common;

public sealed class LabClockTests
{
    [Fact]
    public void StartOfMonthUtc_UsesTheCairoMonth_NotTheUtcOne()
    {
        // 23:30 UTC on 31 October is already 1 November in Cairo (UTC+2 or +3).
        var now = new DateTimeOffset(2026, 10, 31, 23, 30, 0, TimeSpan.Zero);

        var start = LabClock.StartOfMonthUtc(now);

        Assert.Equal(new DateOnly(2026, 11, 1), LabClock.ToLocalDate(start));
        Assert.True(start <= now);
        Assert.Equal(new DateOnly(2026, 10, 31), LabClock.ToLocalDate(start.AddTicks(-1)));
    }
}
