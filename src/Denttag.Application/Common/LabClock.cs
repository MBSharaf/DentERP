namespace Denttag.Application.Common;

/// <summary>
/// Converts between UTC and the lab's local calendar day. Labs are in Egypt, which observes summer
/// time, so a fixed +2 offset would put evening cash on the wrong day for half the year.
/// </summary>
public static class LabClock
{
    public static readonly TimeZoneInfo Zone = ResolveZone();

    private static TimeZoneInfo ResolveZone()
    {
        foreach (var id in new[] { "Africa/Cairo", "Egypt Standard Time" })
        {
            try { return TimeZoneInfo.FindSystemTimeZoneById(id); }
            catch (TimeZoneNotFoundException) { }
            catch (InvalidTimeZoneException) { }
        }
        return TimeZoneInfo.CreateCustomTimeZone("Cairo", TimeSpan.FromHours(2), "Cairo", "Cairo");
    }

    public static DateOnly Today() => ToLocalDate(DateTimeOffset.UtcNow);

    public static DateOnly ToLocalDate(DateTimeOffset utc) => DateOnly.FromDateTime(TimeZoneInfo.ConvertTime(utc, Zone).DateTime);

    /// <summary>The UTC instant at which the given local day starts.</summary>
    public static DateTimeOffset StartOfDayUtc(DateOnly day)
    {
        var local = day.ToDateTime(TimeOnly.MinValue, DateTimeKind.Unspecified);
        var offset = Zone.GetUtcOffset(local);
        return new DateTimeOffset(local, offset).ToUniversalTime();
    }

    /// <summary>The UTC instant at which the lab's (Cairo) calendar month containing <paramref name="now"/> starts.</summary>
    public static DateTimeOffset StartOfMonthUtc(DateTimeOffset now)
    {
        var today = ToLocalDate(now);
        return StartOfDayUtc(new DateOnly(today.Year, today.Month, 1));
    }
}
