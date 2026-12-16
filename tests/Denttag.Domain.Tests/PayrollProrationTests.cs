using Denttag.Domain.Rules;

namespace Denttag.Domain.Tests;

public sealed class PayrollProrationTests
{
    [Theory]
    [InlineData("2026-12-01", "2026-12-31", 3100)]  // a whole month pays the whole salary
    [InlineData("2026-02-01", "2026-02-28", 3100)]
    [InlineData("2026-12-01", "2026-12-07", 700)]   // one week never pays a month
    [InlineData("2026-12-16", "2026-12-16", 100)]
    [InlineData("2026-11-01", "2026-12-31", 6200)]  // two whole months
    [InlineData("2026-12-31", "2027-01-01", 200)]   // each month by its own length
    public void MonthlySalary_IsProratedByCalendarDays(string from, string to, decimal expected) =>
        Assert.Equal(expected, PayrollProration.MonthlySalaryFor(3100m, DateOnly.Parse(from), DateOnly.Parse(to)));
}
