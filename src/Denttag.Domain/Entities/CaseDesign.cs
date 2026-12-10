using Denttag.Domain.Common;
using Denttag.Domain.Exceptions;

namespace Denttag.Domain.Entities;

public enum DesignDirection
{
    /// <summary>The lab sends its design to the doctor for approval.</summary>
    LabToDoctor = 0,

    /// <summary>The doctor sends a file to the lab (no approval needed).</summary>
    DoctorToLab = 1,
}

public enum DesignReviewStatus
{
    PendingReview = 0,
    Approved = 1,
    Rejected = 2,

    /// <summary>A file the doctor shared with the lab.</summary>
    Shared = 3,

    /// <summary>Uploaded by designer but not yet sent to the doctor for approval.</summary>
    Draft = 4,

    /// <summary>Doctor explicitly requested design modifications with mandatory reason.</summary>
    ModificationRequested = 5,
}

/// <summary>Versioned design file (STL, OBJ, PLY, PDF, PNG, JPG, WEBP, HTML) exchanged between the lab and doctor.</summary>
public sealed class CaseDesign : BaseEntity, ITenantEntity
{
    public const long MaxSizeBytes = 50L * 1024 * 1024;
    public const int MinRejectionReasonLength = 3;

    private static readonly HashSet<string> AllowedExtensions = new(StringComparer.OrdinalIgnoreCase)
    {
        ".html", ".htm", ".stl", ".obj", ".ply", ".pdf", ".png", ".jpg", ".jpeg", ".webp",
    };

    public Guid TenantId { get; set; }
    public Guid CaseId { get; set; }
    public DentalCase? Case { get; set; }

    public int Version { get; set; }
    public DesignDirection Direction { get; set; }
    public string FileName { get; set; } = string.Empty;
    public string Extension { get; set; } = ".html";
    public string ContentType { get; set; } = "text/html";
    public string StorageKey { get; set; } = string.Empty;
    public long SizeBytes { get; set; }
    public string? Message { get; set; }

    public Guid? UploadedByUserId { get; set; }
    public string UploadedByName { get; set; } = string.Empty;

    public bool IsSentToDoctor { get; set; } = true;
    public DateTimeOffset? SentToDoctorAtUtc { get; set; }
    /// <summary>Links a new revision (e.g. v2) back to the previous design version that required modification.</summary>
    public Guid? RevisionOfDesignId { get; set; }

    public DesignReviewStatus Status { get; set; }
    public string? RejectionReason { get; set; }
    public Guid? ReviewedByDoctorId { get; set; }
    public string? ReviewedByName { get; set; }
    public DateTimeOffset? ReviewedAtUtc { get; set; }

    public string? ReferenceAttachmentStorageKey { get; set; }
    public string? ReferenceAttachmentFileName { get; set; }
    public string? ReferenceAttachmentContentType { get; set; }

    public List<DesignComment> Comments { get; set; } = [];

    /// <summary>Validates supported design file formats (HTML, STL, OBJ, PLY, PDF, PNG, JPG, WEBP).</summary>
    public static string ValidateFileName(string? fileName)
    {
        var name = Path.GetFileName(fileName ?? string.Empty).Trim();
        var ext = Path.GetExtension(name).ToLowerInvariant();
        if (string.IsNullOrWhiteSpace(name) || !AllowedExtensions.Contains(ext))
            throw new DomainRuleException(
                "صيغة ملف التصميم غير مدعومة. الصيغ المسموحة: STL, OBJ, PLY, PDF, PNG, JPG, HTML.",
                "design_unsupported_format");
        return name;
    }

    public void SendForApproval(DateTimeOffset nowUtc)
    {
        if (Direction != DesignDirection.LabToDoctor)
            throw new DomainRuleException("لا يمكن إرسال ملف الدكتور للموافقة.", "design_not_sendable");
        if (Status == DesignReviewStatus.Approved)
            throw new DomainRuleException("هذا الإصدار تم اعتماده بالفعل.", "design_already_approved");
        IsSentToDoctor = true;
        SentToDoctorAtUtc = nowUtc;
        Status = DesignReviewStatus.PendingReview;
    }

    public void Approve(string reviewerName, DateTimeOffset nowUtc, Guid? doctorId = null)
    {
        EnsureReviewable();
        Status = DesignReviewStatus.Approved;
        RejectionReason = null;
        ReviewedByDoctorId = doctorId;
        ReviewedByName = reviewerName;
        ReviewedAtUtc = nowUtc;
    }

    public void Reject(string? reason, string reviewerName, DateTimeOffset nowUtc, Guid? doctorId = null, bool asModificationRequest = false)
    {
        var trimmed = reason?.Trim() ?? string.Empty;
        if (trimmed.Length < MinRejectionReasonLength)
            throw new DomainRuleException("لازم تكتب سبب التعديل أو الرفض.", "rejection_reason_required");

        EnsureReviewable();
        Status = asModificationRequest ? DesignReviewStatus.ModificationRequested : DesignReviewStatus.Rejected;
        RejectionReason = trimmed;
        ReviewedByDoctorId = doctorId;
        ReviewedByName = reviewerName;
        ReviewedAtUtc = nowUtc;
    }

    private void EnsureReviewable()
    {
        if (Direction != DesignDirection.LabToDoctor)
            throw new DomainRuleException("الملف ده مش تصميم مطلوب مراجعته.", "design_not_reviewable");
        if (Status != DesignReviewStatus.PendingReview)
            throw new DomainRuleException("التصميم ده اتراجع قبل كده.", "design_already_reviewed");
    }
}
