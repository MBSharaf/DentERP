using Denttag.Application.Common;
using Denttag.Domain.Entities;

namespace Denttag.Application.Portal;

/// <summary>Lab Owner turns on doctor portal access: the doctor signs in with this mobile number and password.</summary>
public sealed record EnableDoctorPortalRequest(string Phone, string Password);

public sealed record DoctorPortalAccessDto(bool Enabled, string? Phone, Guid? UserId, bool MustChangePassword);

public sealed record GeneratePortalLinkRequest(int? ExpiresInDays = 30, DateTimeOffset? ExpiresAtUtc = null);

public sealed record DoctorPortalLinkDto(
    Guid? Id,
    Guid DoctorId,
    bool HasActiveLink,
    string? Token,
    DateTimeOffset? ExpiresAtUtc,
    bool IsRevoked,
    DateTimeOffset? LastAccessedAtUtc,
    int AccessCount,
    DateTimeOffset? CreatedAtUtc,
    string? CreatedByName);

public sealed record DoctorPortalSettingsDto(
    bool ShowProductionTimeline = true,
    bool ShowPatientInformation = true,
    bool ShowDesigns = true,
    bool AllowFileDownloads = true,
    bool AllowComments = true,
    bool AllowModificationRequests = true,
    bool AllowDesignApproval = true,
    bool ShowDeliveredCases = true);

public sealed record PortalLinkSessionDto(
    string AccessToken,
    DateTimeOffset ExpiresAtUtc,
    Guid DoctorId,
    string DoctorNameAr,
    string DoctorNameEn,
    string LabNameAr,
    string LabNameEn,
    bool HasLabLogo,
    DoctorPortalSettingsDto Settings);

public sealed record PortalDashboardDto(
    string LabNameAr,
    string LabNameEn,
    string? LabPhone,
    string? LabWhatsApp,
    bool HasLabLogo,
    Guid DoctorId,
    string DoctorCode,
    string DoctorNameAr,
    string DoctorNameEn,
    string DoctorPhone,
    DoctorPortalSettingsDto Settings,
    int TotalCases,
    int NewCases,
    int InProductionCases,
    int OverdueCases,
    int WaitingApprovalCases,
    int ReadyForDeliveryCases,
    int DeliveredCases);

public sealed record RejectDesignRequest(string Reason);

public sealed record DesignCommentDto(
    Guid Id,
    Guid CaseDesignId,
    MessageSenderType AuthorType,
    string AuthorName,
    string Comment,
    bool HasReferenceImage,
    string? ReferenceFileName,
    DateTimeOffset CreatedAtUtc);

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
    DateTimeOffset? ReviewedAtUtc,
    string Extension = ".html",
    string ContentType = "text/html",
    bool IsSentToDoctor = true,
    DateTimeOffset? SentToDoctorAtUtc = null,
    Guid? RevisionOfDesignId = null,
    bool HasReferenceAttachment = false,
    string? ReferenceAttachmentFileName = null,
    IReadOnlyList<DesignCommentDto>? Comments = null);

public sealed record PortalCaseDto(
    Guid Id,
    string CaseNumber,
    string PatientName,
    CaseStatus Status,
    DateTimeOffset ReceivedAtUtc,
    DateTimeOffset? DueDateUtc,
    int PendingDesigns,
    DesignReviewStatus? LatestDesignStatus,
    string? ServiceNameAr = null,
    string? ServiceNameEn = null,
    string? ToothNumbersCsv = null,
    string? Shade = null,
    string? Material = null,
    string? CurrentStageNameAr = null,
    string? CurrentStageNameEn = null,
    bool IsUrgent = false,
    bool IsOverdue = false,
    int ProgressPercent = 0,
    int UnreadMessagesCount = 0);

public sealed class PortalCaseFilterQuery : PagedQuery
{
    public string? Q { get; set; }
    public CaseStatus? Status { get; set; }
    public string? Service { get; set; }
    public string? Bucket { get; set; } // all | new | in_production | overdue | waiting_approval | ready | delivered
    public DateTimeOffset? FromDate { get; set; }
    public DateTimeOffset? ToDate { get; set; }
}

public sealed record PortalStageTimelineDto(
    Guid Id,
    int SortOrder,
    string StageCode,
    string StageNameAr,
    string StageNameEn,
    string? StageNameFr,
    string? DepartmentName,
    StageStatus Status,
    DateTimeOffset? StartedAtUtc,
    DateTimeOffset? CompletedAtUtc);

public sealed record PortalCaseItemDto(
    Guid Id,
    string ServiceNameAr,
    string ServiceNameEn,
    string ToothNumbersCsv,
    int UnitCount,
    string Shade,
    string? Material);

public sealed record PortalCaseAttachmentDto(
    Guid Id,
    string FileName,
    string Extension,
    string ContentType,
    long SizeBytes,
    string? Caption,
    DateTimeOffset UploadedAtUtc);

public sealed record PortalCaseHistoryDto(
    Guid Id,
    string Action,
    string? Details,
    DateTimeOffset CreatedAtUtc);

public sealed record CaseMessageDto(
    Guid Id,
    Guid CaseId,
    MessageSenderType SenderType,
    string SenderName,
    string Body,
    bool IsInternalLabNote,
    bool HasAttachment,
    string? AttachmentFileName,
    string? AttachmentContentType,
    long? AttachmentSizeBytes,
    DateTimeOffset CreatedAtUtc);

public sealed record PortalCaseDetailDto(
    Guid Id,
    string CaseNumber,
    string PatientDisplay,
    CaseStatus Status,
    DateTimeOffset CreatedAtUtc,
    DateTimeOffset DueDateUtc,
    bool IsUrgent,
    bool IsOverdue,
    string Notes,
    int ProgressPercent,
    DoctorPortalSettingsDto Settings,
    IReadOnlyList<PortalCaseItemDto> Items,
    IReadOnlyList<PortalStageTimelineDto> Timeline,
    IReadOnlyList<PortalCaseAttachmentDto> Attachments,
    IReadOnlyList<CaseDesignDto> Designs,
    IReadOnlyList<PortalCaseHistoryDto> History,
    IReadOnlyList<CaseMessageDto> Messages);

public sealed record DesignFile(Stream Content, string FileName, string ContentType = "text/html");

/// <summary>Lab side: manage doctor logins, secure portal links, settings, case messages, and design versions.</summary>
public interface ICaseDesignService
{
    Task<DoctorPortalAccessDto> GetPortalAccessAsync(Guid doctorId, CancellationToken ct = default);
    Task<DoctorPortalAccessDto> EnablePortalAccessAsync(Guid doctorId, EnableDoctorPortalRequest request, CancellationToken ct = default);
    Task DisablePortalAccessAsync(Guid doctorId, CancellationToken ct = default);

    Task<DoctorPortalLinkDto> GetPortalLinkAsync(Guid doctorId, CancellationToken ct = default);
    Task<DoctorPortalLinkDto> GeneratePortalLinkAsync(Guid doctorId, GeneratePortalLinkRequest request, CancellationToken ct = default);
    Task RevokePortalLinkAsync(Guid doctorId, CancellationToken ct = default);

    Task<DoctorPortalSettingsDto> GetPortalSettingsAsync(Guid? doctorId = null, CancellationToken ct = default);
    Task<DoctorPortalSettingsDto> UpdatePortalSettingsAsync(DoctorPortalSettingsDto settings, Guid? doctorId = null, CancellationToken ct = default);

    Task<CaseDesignDto> UploadFromLabAsync(
        Guid caseId, string fileName, Stream content, long length, string? message,
        CancellationToken ct = default, bool sendForApproval = true, Guid? revisionOfDesignId = null);
    Task<CaseDesignDto> SendDesignForApprovalAsync(Guid caseId, Guid designId, CancellationToken ct = default);
    Task<IReadOnlyList<CaseDesignDto>> ListForLabAsync(Guid caseId, CancellationToken ct = default);
    Task<DesignFile> DownloadForLabAsync(Guid caseId, Guid designId, CancellationToken ct = default);
    Task<DesignFile> DownloadDesignReferenceForLabAsync(Guid caseId, Guid designId, CancellationToken ct = default);
    Task<DesignCommentDto> AddDesignCommentFromLabAsync(Guid caseId, Guid designId, string comment, Stream? refStream, string? refName, long? refLen, CancellationToken ct = default);
    Task<DesignFile> DownloadDesignCommentAttachmentForLabAsync(Guid caseId, Guid designId, Guid commentId, CancellationToken ct = default);

    // Lab side Case Messages (separated into Doctor Conversation vs Internal Lab Notes)
    Task<IReadOnlyList<CaseMessageDto>> ListCaseMessagesForLabAsync(Guid caseId, bool? internalOnly = null, CancellationToken ct = default);
    Task<CaseMessageDto> SendCaseMessageFromLabAsync(Guid caseId, string body, bool isInternalLabNote, Stream? attStream, string? attName, long? attLen, CancellationToken ct = default);
    Task<DesignFile> DownloadCaseMessageAttachmentForLabAsync(Guid caseId, Guid messageId, CancellationToken ct = default);
}

/// <summary>Doctor side: only the authenticated doctor's own cases are visible, respecting lab portal settings.</summary>
public interface IDoctorPortalService
{
    Task<PortalLinkSessionDto> ExchangePortalLinkAsync(string rawToken, CancellationToken ct = default);
    Task<PortalDashboardDto> GetDashboardAsync(CancellationToken ct = default);
    Task<(Stream Content, string ContentType)?> OpenLabLogoAsync(CancellationToken ct = default);
    Task<PagedResult<PortalCaseDto>> ListMyCasesAsync(PortalCaseFilterQuery query, CancellationToken ct = default);
    Task<PortalCaseDetailDto> GetCaseDetailAsync(Guid caseId, CancellationToken ct = default);
    Task<DesignFile> DownloadCaseAttachmentAsync(Guid caseId, Guid attachmentId, CancellationToken ct = default);

    Task<IReadOnlyList<CaseDesignDto>> ListDesignsAsync(Guid caseId, CancellationToken ct = default);
    Task<DesignFile> DownloadAsync(Guid designId, CancellationToken ct = default);
    Task<CaseDesignDto> ApproveAsync(Guid designId, CancellationToken ct = default);
    Task<CaseDesignDto> RejectAsync(Guid designId, RejectDesignRequest request, CancellationToken ct = default);
    Task<CaseDesignDto> RequestModificationAsync(Guid designId, string reason, Stream? refStream, string? refName, long? refLen, CancellationToken ct = default);
    Task<CaseDesignDto> UploadToLabAsync(Guid caseId, string fileName, Stream content, long length, string? message, CancellationToken ct = default);
    Task<DesignCommentDto> AddDesignCommentAsync(Guid designId, string comment, Stream? refStream, string? refName, long? refLen, CancellationToken ct = default);
    Task<DesignFile> DownloadDesignCommentAttachmentAsync(Guid designId, Guid commentId, CancellationToken ct = default);

    Task<IReadOnlyList<CaseMessageDto>> ListMessagesAsync(Guid caseId, CancellationToken ct = default);
    Task<CaseMessageDto> SendMessageAsync(Guid caseId, string body, Stream? attStream, string? attName, long? attLen, CancellationToken ct = default);
    Task<DesignFile> DownloadMessageAttachmentAsync(Guid caseId, Guid messageId, CancellationToken ct = default);
}
