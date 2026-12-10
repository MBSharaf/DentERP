using Denttag.Domain.Common;

namespace Denttag.Domain.Entities;

public enum MessageSenderType
{
    LabStaff = 0,
    Doctor = 1,
}

/// <summary>
/// Secure revocable, expiring unique access link for a specific doctor to open their own Doctor Portal.
/// Only the SHA-256 hash is indexed for validation; the URL token itself is stored DataProtection-encrypted.
/// </summary>
public sealed class DoctorPortalLink : BaseEntity, ITenantEntity
{
    public Guid TenantId { get; set; }
    public Guid DoctorId { get; set; }
    public Doctor? Doctor { get; set; }

    public string TokenHash { get; set; } = string.Empty;
    public string ProtectedToken { get; set; } = string.Empty;
    public DateTimeOffset? ExpiresAtUtc { get; set; }
    public bool IsRevoked { get; set; }
    public DateTimeOffset? RevokedAtUtc { get; set; }
    public DateTimeOffset? LastAccessedAtUtc { get; set; }
    public int AccessCount { get; set; }

    public Guid CreatedByUserId { get; set; }
    public string CreatedByName { get; set; } = string.Empty;

    public bool IsUsableAt(DateTimeOffset nowUtc) =>
        !IsRevoked && (ExpiresAtUtc is null || ExpiresAtUtc > nowUtc);
}

/// <summary>
/// Per-lab (DoctorId == null) or per-doctor (DoctorId != null) privacy and capability settings for the Doctor Portal.
/// </summary>
public sealed class DoctorPortalSettings : BaseEntity, ITenantEntity
{
    public Guid TenantId { get; set; }
    public Guid? DoctorId { get; set; }

    public bool ShowProductionTimeline { get; set; } = true;
    public bool ShowPatientInformation { get; set; } = true;
    public bool ShowDesigns { get; set; } = true;
    public bool AllowFileDownloads { get; set; } = true;
    public bool AllowComments { get; set; } = true;
    public bool AllowModificationRequests { get; set; } = true;
    public bool AllowDesignApproval { get; set; } = true;
    public bool ShowDeliveredCases { get; set; } = true;
}

/// <summary>
/// Case conversation message strictly partitioned between Doctor-Lab conversation (IsInternalLabNote = false)
/// and Internal Lab Staff Notes (IsInternalLabNote = true, NEVER returned to Doctor Portal).
/// </summary>
public sealed class CaseMessage : BaseEntity, ITenantEntity, ISoftDeletable
{
    public Guid TenantId { get; set; }
    public Guid CaseId { get; set; }
    public DentalCase? Case { get; set; }

    public MessageSenderType SenderType { get; set; } = MessageSenderType.LabStaff;
    public Guid? SenderUserId { get; set; }
    public Guid? SenderDoctorId { get; set; }
    public string SenderName { get; set; } = string.Empty;

    public string Body { get; set; } = string.Empty;
    /// <summary>TRUE = strictly internal lab staff note (never exposed to doctor portal).</summary>
    public bool IsInternalLabNote { get; set; }

    public string? AttachmentStorageKey { get; set; }
    public string? AttachmentFileName { get; set; }
    public string? AttachmentContentType { get; set; }
    public long? AttachmentSizeBytes { get; set; }

    public DateTimeOffset? ReadByLabAtUtc { get; set; }
    public DateTimeOffset? ReadByDoctorAtUtc { get; set; }

    public bool IsDeleted { get; set; }
    public DateTimeOffset? DeletedAtUtc { get; set; }
}

/// <summary>Comments & optional reference images attached to a specific design version during review.</summary>
public sealed class DesignComment : BaseEntity, ITenantEntity
{
    public Guid TenantId { get; set; }
    public Guid CaseDesignId { get; set; }
    public CaseDesign? CaseDesign { get; set; }

    public MessageSenderType AuthorType { get; set; } = MessageSenderType.Doctor;
    public Guid? AuthorUserId { get; set; }
    public Guid? AuthorDoctorId { get; set; }
    public string AuthorName { get; set; } = string.Empty;
    public string Comment { get; set; } = string.Empty;

    public string? ReferenceStorageKey { get; set; }
    public string? ReferenceFileName { get; set; }
    public string? ReferenceContentType { get; set; }
}
