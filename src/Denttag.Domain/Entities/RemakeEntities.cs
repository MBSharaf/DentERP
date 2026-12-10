using Denttag.Domain.Common;

namespace Denttag.Domain.Entities;

public enum RemakeScope
{
    FullCase = 0,
    PartialItems = 1,
}

public enum RemakePaymentType
{
    Free = 0,
    Paid = 1,
    PartiallyPaid = 2,
}

/// <summary>Customizable remake reason catalog per dental lab (seeded with 12 standard dental reasons).</summary>
public sealed class RemakeReasonOption : BaseEntity, ITenantEntity
{
    public Guid TenantId { get; set; }
    public string Code { get; set; } = string.Empty;
    public string NameAr { get; set; } = string.Empty;
    public string NameEn { get; set; } = string.Empty;
    public string NameFr { get; set; } = string.Empty;
    public bool IsDefault { get; set; }
    public bool IsActive { get; set; } = true;
    public int SortOrder { get; set; }
}
