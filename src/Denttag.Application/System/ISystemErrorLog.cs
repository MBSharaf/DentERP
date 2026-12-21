namespace Denttag.Application.System;

/// <summary>One unhandled server error, kept for the platform's live error monitor.</summary>
public sealed record SystemErrorEntry(
    string CorrelationId,
    string Path,
    string Method,
    int StatusCode,
    Guid? TenantId,
    Guid? UserId,
    string? UserEmail,
    string ExceptionType,
    string Message,
    string? StackTrace,
    string? IpAddress);

public interface ISystemErrorLog
{
    Task WriteAsync(SystemErrorEntry entry, CancellationToken ct = default);
}
