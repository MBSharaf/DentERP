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
}

/// <summary>An HTML design file exchanged between the lab and the case's doctor.</summary>
public sealed class CaseDesign : BaseEntity, ITenantEntity
{
    public const long MaxSizeBytes = 20L * 1024 * 1024;
    public const int MinRejectionReasonLength = 3;

    public Guid TenantId { get; set; }
    public Guid CaseId { get; set; }
    public DentalCase? Case { get; set; }

    public int Version { get; set; }
    public DesignDirection Direction { get; set; }
    public string FileName { get; set; } = string.Empty;
    public string StorageKey { get; set; } = string.Empty;
    public long SizeBytes { get; set; }
    public string? Message { get; set; }

    public Guid? UploadedByUserId { get; set; }
    public string UploadedByName { get; set; } = string.Empty;

    public DesignReviewStatus Status { get; set; }
    public string? RejectionReason { get; set; }
    public string? ReviewedByName { get; set; }
    public DateTimeOffset? ReviewedAtUtc { get; set; }

    /// <summary>Only .html/.htm design exports are accepted.</summary>
    public static string ValidateFileName(string? fileName)
    {
        var name = Path.GetFileName(fileName ?? string.Empty).Trim();
        var ext = Path.GetExtension(name).ToLowerInvariant();
        if (ext is not (".html" or ".htm"))
            throw new DomainRuleException("ملف التصميم لازم يكون HTML فقط (.html).", "design_must_be_html");
        return name;
    }

    public void Approve(string reviewerName, DateTimeOffset nowUtc)
    {
        EnsureReviewable();
        Status = DesignReviewStatus.Approved;
        RejectionReason = null;
        ReviewedByName = reviewerName;
        ReviewedAtUtc = nowUtc;
    }

    public void Reject(string? reason, string reviewerName, DateTimeOffset nowUtc)
    {
        var trimmed = reason?.Trim() ?? string.Empty;
        if (trimmed.Length < MinRejectionReasonLength)
            throw new DomainRuleException("لازم تكتب سبب الرفض.", "rejection_reason_required");

        EnsureReviewable();
        Status = DesignReviewStatus.Rejected;
        RejectionReason = trimmed;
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
