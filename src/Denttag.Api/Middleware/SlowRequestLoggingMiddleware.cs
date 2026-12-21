using System.Diagnostics;
using System.Globalization;
using Denttag.Application.System;
using Microsoft.Extensions.Options;

namespace Denttag.Api.Middleware;

/// <summary>
/// Times every request: adds a Server-Timing header, and logs a warning for requests slower than
/// <see cref="PerformanceMonitoringOptions.SlowRequestMs"/>. Requests are named by their route template
/// (e.g. <c>GET /api/v1/cases/{id:guid}</c>), never by query string, so no search text or personal data is logged.
/// </summary>
public sealed partial class SlowRequestLoggingMiddleware(
    RequestDelegate next,
    IOptions<PerformanceMonitoringOptions> options,
    ILogger<SlowRequestLoggingMiddleware> logger)
{
    public async Task InvokeAsync(HttpContext context)
    {
        var started = Stopwatch.GetTimestamp();
        context.Response.OnStarting(() =>
        {
            var elapsedMs = Stopwatch.GetElapsedTime(started).TotalMilliseconds;
            context.Response.Headers["Server-Timing"] = string.Create(CultureInfo.InvariantCulture, $"app;dur={elapsedMs:F0}");
            return Task.CompletedTask;
        });

        await next(context);

        var totalMs = (long)Stopwatch.GetElapsedTime(started).TotalMilliseconds;
        if (totalMs <= options.Value.SlowRequestMs) return;

        LogSlowRequest(logger, context.Request.Method, RouteName(context), context.Response.StatusCode, totalMs, context.TraceIdentifier);
    }

    private static string RouteName(HttpContext context) =>
        context.GetEndpoint() is RouteEndpoint route && route.RoutePattern.RawText is { } template
            ? "/" + template.TrimStart('/')
            : context.Request.Path.Value ?? "/";

    [LoggerMessage(Level = LogLevel.Warning, Message = "Slow request {Method} {Route} returned {StatusCode} in {ElapsedMs} ms (correlation {CorrelationId})")]
    private static partial void LogSlowRequest(ILogger logger, string method, string route, int statusCode, long elapsedMs, string correlationId);
}
