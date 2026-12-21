using Denttag.Domain.Enums;
using Denttag.Domain.Entities;

namespace Denttag.Application.Staff;

public sealed record TechnicianCompensationConfigDto(
    Guid TechnicianUserId,
    string TechnicianName,
    string SpecialtyLabel,
    TechnicianPayModel PayModel,
    decimal BaseMonthlySalary,
    decimal DefaultRatePerUnit,
    Dictionary<string, decimal> ServiceRates,
    RemakePenaltyModel RemakePenaltyModel,
    decimal RemakePenaltyValue,
    string? Notes,
    decimal WeeklySalary = 0m,
    string Role = AppRoles.Technician,
    bool IsActive = true,
    string? Phone = null);

public sealed record UpsertTechnicianCompensationRequest(
    TechnicianPayModel PayModel,
    decimal BaseMonthlySalary,
    decimal DefaultRatePerUnit,
    Dictionary<string, decimal>? ServiceRates,
    RemakePenaltyModel RemakePenaltyModel,
    decimal RemakePenaltyValue,
    string? Notes,
    decimal WeeklySalary = 0m);

public sealed record TechnicianServiceBreakdownDto(
    Guid LabServiceId,
    string ServiceNameAr,
    int CasesCount,
    int UnitsCount,
    decimal RatePerUnit,
    decimal CommissionAmount);

public sealed record TechnicianProductivityRowDto(
    Guid TechnicianUserId,
    string TechnicianName,
    string SpecialtyLabel,
    TechnicianPayModel PayModel,
    decimal BaseMonthlySalary,
    decimal DefaultRatePerUnit,
    RemakePenaltyModel RemakePenaltyModel,
    decimal RemakePenaltyValue,
    int CompletedStagesCount,
    int CompletedCasesCount,
    int TotalUnitsProduced,
    int RemakesCausedCount,
    decimal QualityRatePercent,
    decimal GrossCommissionAmount,
    decimal RemakeDeductionAmount,
    decimal NetPayoutAmount,
    bool IsSettledForPeriod,
    Guid? ExistingSettlementId,
    IReadOnlyList<TechnicianServiceBreakdownDto> ServiceBreakdown,
    decimal WeeklySalary = 0m,
    string Role = AppRoles.Technician,
    bool IsActive = true,
    string? Phone = null,
    int ActiveCasesCount = 0);

public sealed record TechnicianSettlementDto(
    Guid Id,
    Guid TechnicianUserId,
    string TechnicianName,
    DateTimeOffset PeriodStartUtc,
    DateTimeOffset PeriodEndUtc,
    int TotalCases,
    int TotalUnits,
    int RemakesCaused,
    decimal QualityRatePercent,
    decimal BaseSalaryAmount,
    decimal GrossCommissionAmount,
    decimal RemakeDeductionAmount,
    decimal NetPayoutAmount,
    Guid? ExpenseId,
    string PostedByName,
    DateTimeOffset PostedAtUtc,
    string? Notes);

public sealed record TechnicianProductivityReportDto(
    DateTimeOffset PeriodStartUtc,
    DateTimeOffset PeriodEndUtc,
    int TotalTechnicians,
    int TotalCasesCompleted,
    int TotalUnitsProduced,
    int TotalRemakesCaused,
    decimal OverallQualityRatePercent,
    decimal TotalNetPayoutEgp,
    string? TopTechnicianName,
    IReadOnlyList<TechnicianProductivityRowDto> Rows,
    IReadOnlyList<TechnicianSettlementDto> RecentSettlements,
    int ActiveEmployeesCount = 0,
    int InactiveEmployeesCount = 0);

public sealed record PostTechnicianSettlementRequest(
    Guid TechnicianUserId,
    DateTimeOffset PeriodStartUtc,
    DateTimeOffset PeriodEndUtc,
    string? Notes = null);

public interface ITechnicianCommissionService
{
    Task<IReadOnlyList<TechnicianCompensationConfigDto>> ListConfigsAsync(CancellationToken ct = default);
    Task<TechnicianCompensationConfigDto> UpsertConfigAsync(Guid technicianUserId, UpsertTechnicianCompensationRequest request, CancellationToken ct = default);
    Task<TechnicianProductivityReportDto> GetReportAsync(DateTimeOffset? fromUtc = null, DateTimeOffset? toUtc = null, CancellationToken ct = default);
    Task<TechnicianSettlementDto> PostSettlementToExpensesAsync(PostTechnicianSettlementRequest request, CancellationToken ct = default);
    Task<(byte[] Bytes, string FileName)> ExportReportExcelAsync(DateTimeOffset? fromUtc = null, DateTimeOffset? toUtc = null, CancellationToken ct = default);
}
