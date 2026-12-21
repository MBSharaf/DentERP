namespace Denttag.Application.System;

/// <summary>Thresholds above which a request or a SQL command is logged as slow.</summary>
public sealed class PerformanceMonitoringOptions
{
    public const string SectionName = "Performance";

    /// <summary>A whole HTTP request taking longer than this is logged as a warning.</summary>
    public int SlowRequestMs { get; set; } = 500;

    /// <summary>A single SQL command taking longer than this is logged as a warning.</summary>
    public int SlowQueryMs { get; set; } = 300;
}
