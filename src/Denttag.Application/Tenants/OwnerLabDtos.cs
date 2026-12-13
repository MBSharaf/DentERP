using Denttag.Application.Common;
using Denttag.Domain.Enums;

namespace Denttag.Application.Tenants;

/// <summary>One lab of an owner who runs several, with the figures the owner compares them by.</summary>
public sealed record OwnedLabDto(
    Guid TenantId,
    string NameAr,
    string NameEn,
    string Governorate,
    string City,
    bool IsCurrent,
    bool IsHome,
    LabApprovalStatus ApprovalStatus,
    SubscriptionStatus SubscriptionStatus,
    DateTimeOffset SubscriptionEndsAtUtc,
    int OpenCases,
    decimal MonthInvoiced,
    decimal Receivables);

/// <summary>A new branch lab under the signed-in owner. It waits for platform approval like any new lab.</summary>
public sealed record CreateBranchLabRequest(
    string NameAr,
    string? NameEn,
    string Governorate,
    string City,
    string PhonePrimary,
    string? Address = null);

/// <summary>Moves the owner's session to another lab they own. The old refresh token is revoked.</summary>
public sealed record SwitchLabRequest(Guid TenantId, string? RefreshToken = null, string? DeviceInfo = null);

public interface IOwnerLabService
{
    /// <summary>Every lab the signed-in owner owns, the home lab first.</summary>
    Task<PagedResult<OwnedLabDto>> ListMyLabsAsync(CancellationToken ct = default);

    Task<OwnedLabDto> AddBranchAsync(CreateBranchLabRequest request, CancellationToken ct = default);
}
