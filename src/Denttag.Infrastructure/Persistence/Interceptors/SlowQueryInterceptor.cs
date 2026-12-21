using System.Data.Common;
using Denttag.Application.System;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace Denttag.Infrastructure.Persistence.Interceptors;

/// <summary>
/// Logs every SQL command slower than <see cref="PerformanceMonitoringOptions.SlowQueryMs"/> with its SQL text.
/// The text holds parameter placeholders (@p0), not values, so patient and doctor data stay out of the log.
/// </summary>
public sealed partial class SlowQueryInterceptor(IOptions<PerformanceMonitoringOptions> options, ILogger<SlowQueryInterceptor> logger)
    : DbCommandInterceptor
{
    private const int MaxLoggedSqlLength = 2000;

    public override DbDataReader ReaderExecuted(DbCommand command, CommandExecutedEventData eventData, DbDataReader result)
    {
        Check(command, eventData);
        return result;
    }

    public override ValueTask<DbDataReader> ReaderExecutedAsync(DbCommand command, CommandExecutedEventData eventData, DbDataReader result, CancellationToken cancellationToken = default)
    {
        Check(command, eventData);
        return ValueTask.FromResult(result);
    }

    public override object? ScalarExecuted(DbCommand command, CommandExecutedEventData eventData, object? result)
    {
        Check(command, eventData);
        return result;
    }

    public override ValueTask<object?> ScalarExecutedAsync(DbCommand command, CommandExecutedEventData eventData, object? result, CancellationToken cancellationToken = default)
    {
        Check(command, eventData);
        return ValueTask.FromResult(result);
    }

    public override int NonQueryExecuted(DbCommand command, CommandExecutedEventData eventData, int result)
    {
        Check(command, eventData);
        return result;
    }

    public override ValueTask<int> NonQueryExecutedAsync(DbCommand command, CommandExecutedEventData eventData, int result, CancellationToken cancellationToken = default)
    {
        Check(command, eventData);
        return ValueTask.FromResult(result);
    }

    private void Check(DbCommand command, CommandExecutedEventData eventData)
    {
        var elapsedMs = (long)eventData.Duration.TotalMilliseconds;
        if (elapsedMs < options.Value.SlowQueryMs) return;

        var sql = command.CommandText.Length > MaxLoggedSqlLength ? command.CommandText[..MaxLoggedSqlLength] + " …" : command.CommandText;
        LogSlowQuery(logger, elapsedMs, sql);
    }

    [LoggerMessage(Level = LogLevel.Warning, Message = "Slow SQL took {ElapsedMs} ms: {Sql}")]
    private static partial void LogSlowQuery(ILogger logger, long elapsedMs, string sql);
}
