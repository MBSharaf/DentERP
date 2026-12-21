using Denttag.Application.System;
using Denttag.Domain.Entities;
using Denttag.Infrastructure.Persistence;

namespace Denttag.Infrastructure.Services;

public sealed class SystemErrorLogWriter(AppDbContext db) : ISystemErrorLog
{
    private const int CorrelationIdLength = 64;
    private const int PathLength = 320;
    private const int MessageLength = 1000;
    private const int StackTraceLength = 4000;

    public async Task WriteAsync(SystemErrorEntry entry, CancellationToken ct = default)
    {
        db.SystemErrorLogs.Add(new SystemErrorLog
        {
            CorrelationId = Clip(entry.CorrelationId, CorrelationIdLength)!,
            Path = Clip(entry.Path, PathLength)!,
            Method = entry.Method,
            StatusCode = entry.StatusCode,
            TenantId = entry.TenantId,
            UserId = entry.UserId,
            UserEmail = entry.UserEmail,
            ExceptionType = entry.ExceptionType,
            Message = Clip(entry.Message, MessageLength)!,
            StackTrace = Clip(entry.StackTrace, StackTraceLength),
            IpAddress = entry.IpAddress,
            CreatedAtUtc = DateTimeOffset.UtcNow,
        });
        await db.SaveChangesAsync(ct);
    }

    private static string? Clip(string? value, int max) =>
        value is { Length: > 0 } && value.Length > max ? value[..max] : value;
}
