using Denttag.Domain.Common;

namespace Denttag.Domain.Entities;

/// <summary>
/// The price of one subscription plan in one country. The row with <see cref="DefaultCountry"/> is the
/// price for every country that has no row of its own.
/// </summary>
public sealed class PlanPrice : BaseEntity
{
    public const string DefaultCountry = "DEFAULT";
    public const string DefaultCurrency = "EGP";

    public string PlanCode { get; set; } = string.Empty;

    /// <summary>ISO 3166-1 alpha-2 code (EG, SA, AE...) or <see cref="DefaultCountry"/>.</summary>
    public string CountryCode { get; set; } = DefaultCountry;

    /// <summary>ISO 4217 code (EGP, SAR, USD...).</summary>
    public string Currency { get; set; } = DefaultCurrency;

    public decimal Amount { get; set; }
    public bool IsActive { get; set; } = true;
}
