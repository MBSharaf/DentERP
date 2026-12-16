using Denttag.Domain.Common;

namespace Denttag.Domain.Entities;

public enum TechnicianPayModel
{
    PerUnitFixed = 0,
    PerServiceRate = 1,
    BaseSalaryPlusPerUnit = 2,
    FixedSalaryOnly = 3,
    WeeklySalaryOnly = 4,
    WeeklySalaryPlusPerUnit = 5,
}

public enum RemakePenaltyModel
{
    None = 0,
    DeductUnitCommission = 1,
    FixedAmountPerRemake = 2,
}

/// <summary>Per-technician commission and salary configuration inside a dental lab.</summary>
public sealed class TechnicianCompensationProfile : BaseEntity, ITenantEntity
{
    public Guid TenantId { get; set; }
    public Guid TechnicianUserId { get; set; }
    public TechnicianPayModel PayModel { get; set; } = TechnicianPayModel.PerUnitFixed;
    public decimal BaseMonthlySalary { get; set; }
    public decimal WeeklySalary { get; set; }
    public decimal DefaultRatePerUnit { get; set; } = 35m;
    /// <summary>JSON dictionary mapping LabServiceId (string Guid) -> decimal EGP rate per unit.</summary>
    public string ServiceRatesJson { get; set; } = "{}";
    public RemakePenaltyModel RemakePenaltyModel { get; set; } = RemakePenaltyModel.None;
    public decimal RemakePenaltyValue { get; set; }
    public string? Notes { get; set; }
}

/// <summary>Posted payroll/commission settlement for a technician across a period, linked to an Expense entry.</summary>
public sealed class TechnicianPayrollSettlement : BaseEntity, ITenantEntity
{
    public Guid TenantId { get; set; }
    public Guid TechnicianUserId { get; set; }
    public string TechnicianNameSnapshot { get; set; } = string.Empty;
    public DateTimeOffset PeriodStartUtc { get; set; }
    public DateTimeOffset PeriodEndUtc { get; set; }
    public int TotalCases { get; set; }
    public int TotalUnits { get; set; }
    public int RemakesCaused { get; set; }
    public decimal QualityRatePercent { get; set; }
    public decimal BaseSalaryAmount { get; set; }
    public decimal GrossCommissionAmount { get; set; }
    public decimal RemakeDeductionAmount { get; set; }
    public decimal NetPayoutAmount { get; set; }
    public Guid? ExpenseId { get; set; }
    public Guid PostedByUserId { get; set; }
    public string PostedByName { get; set; } = string.Empty;
    public DateTimeOffset PostedAtUtc { get; set; } = DateTimeOffset.UtcNow;
    public string? Notes { get; set; }
}
