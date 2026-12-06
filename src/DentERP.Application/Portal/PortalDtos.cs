using DentERP.Application.Common;
using DentERP.Domain.Entities;
using DentERP.Domain.Enums;

namespace DentERP.Application.Portal;

/// <summary>Lab Owner turns on doctor portal access: the doctor signs in with this mobile number and password.</summary>
public sealed record EnableDoctorPortalRequest(string Phone, string Password);

public sealed record DoctorPortalAccessDto(bool Enabled, string? Phone, Guid? UserId, bool MustChangePassword);

public sealed record RejectDesignRequest(string Reason);

public sealed record CaseDesignDto(
    Guid Id,
    Guid CaseId,
    int Version,
    DesignDirection Direction,
    string FileName,
    long SizeBytes,
    string? Message,
    string UploadedByName,
    DateTimeOffset UploadedAtUtc,
    DesignReviewStatus Status,
    string? RejectionReason,
    string? ReviewedByName,
    DateTimeOffset? ReviewedAtUtc);

public sealed record PortalCaseDto(
    Guid Id,
    string CaseNumber,
    string PatientName,
    CaseStatus Status,
    DateTimeOffset ReceivedAtUtc,
    DateTimeOffset? DueDateUtc,
    int PendingDesigns,
    DesignReviewStatus? LatestDesignStatus);

public sealed record DesignFile(Stream Content, string FileName);

/// <summary>Lab side: enable doctor logins and exchange design files on a case.</summary>
public interface ICaseDesignService
{
    Task<DoctorPortalAccessDto> GetPortalAccessAsync(Guid doctorId, CancellationToken ct = default);
    Task<DoctorPortalAccessDto> EnablePortalAccessAsync(Guid doctorId, EnableDoctorPortalRequest request, CancellationToken ct = default);
    Task DisablePortalAccessAsync(Guid doctorId, CancellationToken ct = default);

    Task<CaseDesignDto> UploadFromLabAsync(Guid caseId, string fileName, Stream content, long length, string? message, CancellationToken ct = default);
    Task<IReadOnlyList<CaseDesignDto>> ListForLabAsync(Guid caseId, CancellationToken ct = default);
    Task<DesignFile> DownloadForLabAsync(Guid caseId, Guid designId, CancellationToken ct = default);
}

/// <summary>Doctor side: only the signed-in doctor's own cases are visible.</summary>
public interface IDoctorPortalService
{
    Task<PagedResult<PortalCaseDto>> ListMyCasesAsync(PagedQuery query, CancellationToken ct = default);
    Task<IReadOnlyList<CaseDesignDto>> ListDesignsAsync(Guid caseId, CancellationToken ct = default);
    Task<DesignFile> DownloadAsync(Guid designId, CancellationToken ct = default);
    Task<CaseDesignDto> ApproveAsync(Guid designId, CancellationToken ct = default);
    Task<CaseDesignDto> RejectAsync(Guid designId, RejectDesignRequest request, CancellationToken ct = default);
    Task<CaseDesignDto> UploadToLabAsync(Guid caseId, string fileName, Stream content, long length, string? message, CancellationToken ct = default);
}
