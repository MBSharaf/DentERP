using DentERP.Application.Common;
using DentERP.Domain.Enums;

namespace DentERP.Application.Tenants;

/// <summary>A lab sign-up as the platform team sees it, with what they need to contact the lab.</summary>
public sealed record LabApprovalRequestDto(
    Guid LabId,
    string LabNameAr,
    string LabNameEn,
    string OwnerName,
    string OwnerEmail,
    string Phone,
    string Governorate,
    string City,
    DateTimeOffset RegisteredAtUtc,
    LabApprovalStatus Status,
    string? RejectionReason,
    string? Notes,
    string? ReviewedByName,
    DateTimeOffset? ReviewedAtUtc);

public sealed record ApproveLabRequest(string? Notes);

public sealed record RejectLabRequest(string Reason);

public sealed class LabApprovalQuery : PagedQuery
{
    /// <summary>PendingApproval (default), Approved or Rejected.</summary>
    public LabApprovalStatus? Status { get; set; }
}

/// <summary>Platform review of self-registered labs.</summary>
public interface ILabApprovalService
{
    Task<PagedResult<LabApprovalRequestDto>> ListAsync(LabApprovalQuery query, CancellationToken ct = default);
    Task<LabApprovalRequestDto> ApproveAsync(Guid labId, ApproveLabRequest request, CancellationToken ct = default);
    Task<LabApprovalRequestDto> RejectAsync(Guid labId, RejectLabRequest request, CancellationToken ct = default);
}
