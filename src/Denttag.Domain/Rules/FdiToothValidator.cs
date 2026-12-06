using Denttag.Domain.Entities;
using Denttag.Domain.Exceptions;

namespace Denttag.Domain.Rules;

/// <summary>Validates permanent adult FDI dental notation (quadrants 1–4, teeth 1–8).</summary>
public static class FdiToothValidator
{
    private static readonly HashSet<int> ValidFdiNumbers =
    [
        11, 12, 13, 14, 15, 16, 17, 18,
        21, 22, 23, 24, 25, 26, 27, 28,
        31, 32, 33, 34, 35, 36, 37, 38,
        41, 42, 43, 44, 45, 46, 47, 48,
    ];

    public static IReadOnlyList<int> ParseAndValidate(string? toothNumbersCsv, ServiceUnitType unitType)
    {
        if (string.IsNullOrWhiteSpace(toothNumbersCsv))
        {
            if (unitType == ServiceUnitType.PerTooth)
                throw new DomainRuleException("At least one valid FDI tooth number is required.", "teeth_required");
            return [];
        }

        var parts = toothNumbersCsv
            .Split([',', ' ', ';'], StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);

        var unique = new SortedSet<int>();
        foreach (var part in parts)
        {
            if (!int.TryParse(part, out var fdi) || !ValidFdiNumbers.Contains(fdi))
                throw new DomainRuleException($"Invalid FDI tooth number '{part}'. Valid range: 11-18, 21-28, 31-38, 41-48.", "invalid_fdi_tooth");
            unique.Add(fdi);
        }

        if (unique.Count == 0 && unitType == ServiceUnitType.PerTooth)
            throw new DomainRuleException("At least one valid FDI tooth number is required.", "teeth_required");

        return [.. unique];
    }

    public static string FormatCsv(IReadOnlyList<int> teeth) => string.Join(", ", teeth);
}

public static class CasePricingCalculator
{
    public static int ComputeUnitCount(ServiceUnitType unitType, IReadOnlyList<int> validTeeth, int? explicitUnits = null)
    {
        return unitType switch
        {
            ServiceUnitType.PerTooth => Math.Max(1, validTeeth.Count),
            ServiceUnitType.PerArch => Math.Max(1, explicitUnits ?? (CountArches(validTeeth))),
            ServiceUnitType.Flat => 1,
            _ => 1,
        };
    }

    public static (decimal Subtotal, decimal Discount, decimal Total) ComputeTotals(
        IEnumerable<decimal> lineTotals,
        decimal requestedDiscount)
    {
        var subtotal = decimal.Round(lineTotals.Sum(), 5, MidpointRounding.AwayFromZero);
        if (requestedDiscount < 0m)
            throw new DomainRuleException("Discount amount cannot be negative.", "negative_discount");

        var clampedDiscount = Math.Min(subtotal, decimal.Round(requestedDiscount, 5, MidpointRounding.AwayFromZero));
        var total = decimal.Round(subtotal - clampedDiscount, 5, MidpointRounding.AwayFromZero);
        return (subtotal, clampedDiscount, total);
    }

    private static int CountArches(IReadOnlyList<int> teeth)
    {
        if (teeth.Count == 0) return 1;
        var hasUpper = teeth.Any(t => t is >= 11 and <= 28);
        var hasLower = teeth.Any(t => t is >= 31 and <= 48);
        return (hasUpper ? 1 : 0) + (hasLower ? 1 : 0);
    }
}
