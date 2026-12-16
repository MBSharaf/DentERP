using System.Globalization;
using System.Text;
using Denttag.Domain.Common;
using Denttag.Domain.Exceptions;

namespace Denttag.Domain.Entities;

/// <summary>Zirconia/PMMA block translucency grade as printed by the block manufacturer.</summary>
public enum BlockTranslucency
{
    HtWhite = 0,
    StWhite = 1,
    Stc = 2,
    Multilayer = 3,
    ThreeDPro = 4,
    FourDPro = 5,
}

public enum MillingBlockStatus
{
    InStock = 0,
    InUse = 1,
    Finished = 2,
}

/// <summary>
/// A physical milling block in the lab's stock. Every case milled from it is recorded in <see cref="CaseBlockUsage"/>,
/// so a fractured restoration can be traced back to its block, shade, lot and supplier.
/// </summary>
public sealed class MillingBlock : BaseEntity, ITenantEntity
{
    public Guid TenantId { get; set; }

    /// <summary>Unique per lab, generated from date + shade + block name + a never-repeating sequence.</summary>
    public string Code { get; set; } = string.Empty;
    public int SequenceNumber { get; set; }

    public string BlockName { get; set; } = string.Empty;
    public BlockTranslucency Translucency { get; set; }
    public decimal ScaleFactor { get; set; }
    public string VitaShade { get; set; } = string.Empty;

    public Guid? SupplierId { get; set; }
    public Supplier? Supplier { get; set; }
    public string SupplierNameSnapshot { get; set; } = string.Empty;
    public string? LotNumber { get; set; }
    public string? Notes { get; set; }

    public MillingBlockStatus Status { get; set; } = MillingBlockStatus.InStock;
    public Guid? CreatedByUserId { get; set; }
    public string CreatedByName { get; set; } = string.Empty;

    // Blocks are never deleted: traceability must survive. Mark them Finished instead.
    public List<CaseBlockUsage> Usages { get; set; } = [];

    /// <summary>VITA Classical, Bleach, and VITA System 3D-Master shades accepted for a block.</summary>
    public static readonly IReadOnlyList<string> VitaShades =
    [
        "A1", "A2", "A3", "A3.5", "A4",
        "B1", "B2", "B3", "B4",
        "C1", "C2", "C3", "C4",
        "D2", "D3", "D4",
        "BL1", "BL2", "BL3", "BL4",
        "0M1", "0M2", "0M3",
        "1M1", "1M2",
        "2L1.5", "2L2.5", "2M1", "2M2", "2M3", "2R1.5", "2R2.5",
        "3L1.5", "3L2.5", "3M1", "3M2", "3M3", "3R1.5", "3R2.5",
        "4L1.5", "4L2.5", "4M1", "4M2", "4M3", "4R1.5", "4R2.5",
        "5M1", "5M2", "5M3",
    ];

    public static string NormalizeShade(string? shade)
    {
        var s = (shade ?? string.Empty).Trim().ToUpperInvariant();
        return VitaShades.Contains(s)
            ? s
            : throw new DomainRuleException($"لون VITA غير صحيح: '{shade}'.", "invalid_vita_shade");
    }

    public static decimal ValidateScaleFactor(decimal scale) =>
        scale is >= 1m and <= 1.5m
            ? scale
            : throw new DomainRuleException("معامل الانكماش (Scale factor) لازم يكون بين 1.000 و 1.500.", "invalid_scale_factor");

    /// <summary>
    /// Builds the block code: <c>YYMMDD-SHADE-NAME-SEQ</c>, e.g. <c>261206-A3.5-KATANA-0042</c>.
    /// The sequence is unique per lab, so the code never repeats even for identical blocks on the same day.
    /// </summary>
    public static string BuildCode(DateTimeOffset createdAtUtc, string vitaShade, string blockName, int sequence)
    {
        if (sequence <= 0)
            throw new DomainRuleException("Block sequence must be positive.");

        var datePart = createdAtUtc.UtcDateTime.ToString("yyMMdd", CultureInfo.InvariantCulture);
        return $"{datePart}-{NormalizeShade(vitaShade)}-{NameToken(blockName)}-{sequence:D4}";
    }

    private static string NameToken(string blockName)
    {
        var sb = new StringBuilder();
        foreach (var ch in blockName.Trim().ToUpperInvariant())
        {
            if (ch is >= 'A' and <= 'Z' or >= '0' and <= '9')
                sb.Append(ch);
            if (sb.Length == 6)
                break;
        }

        return sb.Length > 0 ? sb.ToString() : "BLK";
    }
}

/// <summary>Records that a case (or some of its units) was milled from a given block.</summary>
public sealed class CaseBlockUsage : BaseEntity, ITenantEntity
{
    public Guid TenantId { get; set; }
    public Guid CaseId { get; set; }
    public DentalCase? Case { get; set; }
    public Guid BlockId { get; set; }
    public MillingBlock? Block { get; set; }

    /// <summary>Optional FDI tooth numbers milled from this block, comma separated (e.g. "11,21").</summary>
    public string? TeethFdi { get; set; }
    public string? Notes { get; set; }
    public Guid? LinkedByUserId { get; set; }
    public string LinkedByName { get; set; } = string.Empty;
}
