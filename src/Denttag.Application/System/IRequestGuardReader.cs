using Denttag.Domain.Enums;

namespace Denttag.Application.System;

/// <summary>The few lab facts every request is checked against (approval and subscription).</summary>
public sealed record LabGuardSnapshot(
    LabApprovalStatus ApprovalStatus,
    bool IsActive,
    SubscriptionStatus SubscriptionStatus,
    DateTimeOffset SubscriptionEndsAtUtc,
    decimal MonthlySubscriptionPrice);

/// <summary>Reads what the request guards need, so middleware never touches the data layer.</summary>
public interface IRequestGuardReader
{
    Task<LabGuardSnapshot?> GetLabSnapshotAsync(Guid tenantId, CancellationToken ct = default);

    /// <summary>True when the doctor-portal link exists, is still usable now, and its doctor is active.</summary>
    Task<bool> IsPortalLinkUsableAsync(Guid linkId, CancellationToken ct = default);
}
