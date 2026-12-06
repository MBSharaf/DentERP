using Denttag.Domain.Entities;

namespace Denttag.Application.Dashboard;

public sealed record RevenueSeriesPointDto(
    string LabelAr,
    string LabelEn,
    decimal Invoiced,
    decimal Collected,
    decimal Expenses,
    decimal Profit);

public sealed record RestorationMixItemDto(
    string NameAr,
    string NameEn,
    int Units,
    decimal Revenue);

public sealed record PipelineStageCountDto(string Stage, int Count);

public sealed record UrgentCaseFeedItemDto(
    Guid Id,
    string CaseNumber,
    string PatientName,
    string DoctorNameAr,
    string DoctorNameEn,
    string ServiceAr,
    string ServiceEn,
    int Units,
    string CurrentStage,
    int ProgressPercent,
    DateTimeOffset DueDateUtc,
    bool IsUrgent,
    bool IsOverdue);

public sealed record TopDoctorWidgetDto(
    Guid DoctorId,
    string NameAr,
    string NameEn,
    string? ClinicCity,
    int ActiveCases,
    int UninvoicedCases,
    decimal BalanceDue);

public sealed record ExecutiveDashboardDto(
    decimal MonthlyRevenue,
    decimal PreviousMonthRevenue,
    decimal MonthlyCollected,
    decimal MonthlyExpenses,
    decimal NetProfitThisMonth,
    decimal TotalReceivables,
    decimal TotalSupplierPayables,
    decimal TotalMaterialsSpendThisMonth,
    int LowStockItemsCount,
    int ActiveCasesCount,
    int DueTodayOrOverdueCount,
    int UrgentCasesCount,
    int CompletedThisMonthCount,
    int TotalDoctorsCount,
    int TotalUnitsThisMonth,
    IReadOnlyList<RevenueSeriesPointDto> RevenueSeries,
    IReadOnlyList<RestorationMixItemDto> RestorationMix,
    IReadOnlyList<PipelineStageCountDto> Pipeline,
    IReadOnlyList<UrgentCaseFeedItemDto> UrgentFeed,
    IReadOnlyList<TopDoctorWidgetDto> TopDoctors);

public interface IDashboardService
{
    Task<ExecutiveDashboardDto> GetExecutiveDashboardAsync(string period = "monthly", CancellationToken ct = default);
}
