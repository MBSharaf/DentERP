namespace Denttag.Domain.Entities;

public enum PasswordResetRequestStatus
{
    PendingApproval = 0,
    CodeIssued = 1,
    Completed = 2,
    Expired = 3,
    Cancelled = 4,
}

/// <summary>In-app supervised password reset request with hashed 6-digit single-use expiring OTP.</summary>
public sealed class PasswordResetRequest
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid UserId { get; set; }
    public Guid? TenantId { get; set; }
    public string UserFullName { get; set; } = string.Empty;
    public string UserRole { get; set; } = string.Empty;
    public string Email { get; set; } = string.Empty;
    public string RequestedPhone { get; set; } = string.Empty;
    public string? CodeHash { get; set; }
    public PasswordResetRequestStatus Status { get; set; } = PasswordResetRequestStatus.PendingApproval;
    public int FailedAttempts { get; set; }
    public Guid? IssuedByUserId { get; set; }
    public string? IssuedByName { get; set; }
    public DateTimeOffset? IssuedAtUtc { get; set; }
    public DateTimeOffset ExpiresAtUtc { get; set; } = DateTimeOffset.UtcNow.AddHours(2);
    public DateTimeOffset? CompletedAtUtc { get; set; }
    public string? RequestedIp { get; set; }
    public DateTimeOffset CreatedAtUtc { get; set; } = DateTimeOffset.UtcNow;
}

/// <summary>Persistent server-side unhandled error log visible to CEO for live production monitoring.</summary>
public sealed class SystemErrorLog
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public string CorrelationId { get; set; } = string.Empty;
    public string Path { get; set; } = string.Empty;
    public string Method { get; set; } = string.Empty;
    public int StatusCode { get; set; } = 500;
    public Guid? TenantId { get; set; }
    public Guid? UserId { get; set; }
    public string? UserEmail { get; set; }
    public string ExceptionType { get; set; } = string.Empty;
    public string Message { get; set; } = string.Empty;
    public string? StackTrace { get; set; }
    public string? IpAddress { get; set; }
    public DateTimeOffset CreatedAtUtc { get; set; } = DateTimeOffset.UtcNow;
}
