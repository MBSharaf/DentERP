namespace Denttag.Domain.Rules;

/// <summary>Splits a monthly salary over any range of days.</summary>
public static class PayrollProration
{
    /// <summary>
    /// The share of a monthly salary earned between two dates, both included. Every calendar month is
    /// counted by its own length, so a whole month pays the whole salary and back-to-back periods add up to it.
    /// </summary>
    public static decimal MonthlySalaryFor(decimal monthlySalary, DateOnly from, DateOnly to)
    {
        var total = 0m;
        for (var day = from; day <= to;)
        {
            var daysInMonth = DateTime.DaysInMonth(day.Year, day.Month);
            var monthEnd = new DateOnly(day.Year, day.Month, daysInMonth);
            var last = to < monthEnd ? to : monthEnd;
            total += monthlySalary * (last.DayNumber - day.DayNumber + 1) / daysInMonth;
            day = last.AddDays(1);
        }
        return decimal.Round(total, 2, MidpointRounding.AwayFromZero);
    }
}
