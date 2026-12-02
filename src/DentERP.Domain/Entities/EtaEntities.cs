using DentERP.Domain.Common;

namespace DentERP.Domain.Entities;

public enum EtaEnvironment
{
    PreProd = 0,
    Production = 1,
}

public enum EtaDocumentStatus
{
    Draft = 0,
    Signed = 1,
    Submitted = 2,
    Valid = 3,
    Invalid = 4,
    Cancelled = 5,
    Rejected = 6,
}

public sealed class EtaConfiguration : BaseEntity, ITenantEntity
{
    public Guid TenantId { get; set; }
    public EtaEnvironment Environment { get; set; } = EtaEnvironment.PreProd;
    public string ClientIdEncrypted { get; set; } = string.Empty;
    public string ClientSecretEncrypted { get; set; } = string.Empty;
    public string? PosSerial { get; set; }
    public string? PosOsVersion { get; set; } = "Windows 11";
    /// <summary>"I" (B2B Invoice v1.0) or "R" (B2C Receipt v1.2).</summary>
    public string DefaultDocumentType { get; set; } = "I";
    public bool IsEnabled { get; set; }
    public DateTimeOffset UpdatedAtUtc { get; set; } = DateTimeOffset.UtcNow;
}

public sealed class EtaDocument : BaseEntity, ITenantEntity
{
    public Guid TenantId { get; set; }
    public Guid InvoiceId { get; set; }
    public Invoice? Invoice { get; set; }
    public string InternalId { get; set; } = string.Empty;
    public string DocumentType { get; set; } = "I"; // I | C | D | R
    public EtaDocumentStatus Status { get; set; } = EtaDocumentStatus.Draft;

    public string? SubmissionUuid { get; set; }
    public string? DocumentUuid { get; set; }
    public string? LongId { get; set; }
    public string? PreviousReceiptUuid { get; set; }

    // Raw tax-audit evidence
    public string RequestJson { get; set; } = "{}";
    public string CanonicalSerializedString { get; set; } = string.Empty;
    public string CanonicalSha256Hex { get; set; } = string.Empty;
    public string? SignatureBase64 { get; set; }
    public string? ErrorsJson { get; set; }
    public string? QrPayload { get; set; }

    public DateTimeOffset? SubmittedAtUtc { get; set; }
    public DateTimeOffset? LastPolledAtUtc { get; set; }
    public DateTimeOffset? ValidatedAtUtc { get; set; }
}
