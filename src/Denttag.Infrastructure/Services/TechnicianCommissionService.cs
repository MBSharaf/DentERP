using Denttag.Application.Common;
using System.Text.Json;
using ClosedXML.Excel;
using Denttag.Application.Abstractions;
using Denttag.Application.Accounting;
using Denttag.Application.Staff;
using Denttag.Domain.Entities;
using Denttag.Domain.Enums;
using Denttag.Domain.Exceptions;
using Denttag.Domain.Rules;
using Denttag.Infrastructure.Identity;
using Denttag.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace Denttag.Infrastructure.Services;

public sealed class TechnicianCommissionService(
    AppDbContext db,
    ITenantContext tenantContext,
    ICurrentUser currentUser,
    IExpenseService expenseService) : ITechnicianCommissionService
{
    private static readonly JsonSerializerOptions JsonOpts = new(JsonSerializerDefaults.Web);

    private static readonly string[] TeamRoles =
    [
        AppRoles.LabManager,
        AppRoles.Supervisor,
        AppRoles.Technician,
        AppRoles.Receptionist,
        AppRoles.Accountant,
        AppRoles.Milling,
        AppRoles.DataEntry,
        AppRoles.Courier,
    ];

    private static bool IsProductionRole(string role) =>
        role is AppRoles.Technician or AppRoles.Supervisor or AppRoles.Milling;

    public async Task<IReadOnlyList<TechnicianCompensationConfigDto>> ListConfigsAsync(CancellationToken ct = default)
    {
        var tenantId = tenantContext.GetRequiredTenantId();
        var staff = await db.Users.AsNoTracking()
            .Where(u => u.TenantId == tenantId && TeamRoles.Contains(u.Role))
            .OrderByDescending(u => u.IsActive)
            .ThenBy(u => u.FullName)
            .ToListAsync(ct);

        var profiles = await db.TechnicianCompensationProfiles.AsNoTracking()
            .ToDictionaryAsync(p => p.TechnicianUserId, ct);

        return staff.Select(t =>
        {
            profiles.TryGetValue(t.Id, out var p);
            var defaultModel = IsProductionRole(t.Role) ? TechnicianPayModel.PerUnitFixed : TechnicianPayModel.FixedSalaryOnly;
            var defaultRate = IsProductionRole(t.Role) ? 35m : 0m;
            return new TechnicianCompensationConfigDto(
                t.Id,
                t.FullName,
                t.SpecialtyLabel,
                p?.PayModel ?? defaultModel,
                p?.BaseMonthlySalary ?? 0m,
                p?.DefaultRatePerUnit ?? defaultRate,
                ParseRates(p?.ServiceRatesJson),
                p?.RemakePenaltyModel ?? RemakePenaltyModel.None,
                p?.RemakePenaltyValue ?? 0m,
                p?.Notes,
                p?.WeeklySalary ?? 0m,
                t.Role,
                t.IsActive,
                t.PhoneNumber);
        }).ToList();
    }

    public async Task<TechnicianCompensationConfigDto> UpsertConfigAsync(
        Guid technicianUserId,
        UpsertTechnicianCompensationRequest request,
        CancellationToken ct = default)
    {
        var tenantId = tenantContext.GetRequiredTenantId();
        if (request.BaseMonthlySalary < 0 || request.WeeklySalary < 0 || request.DefaultRatePerUnit < 0 || request.RemakePenaltyValue < 0)
            throw new DomainRuleException("القيم المالية لا يمكن أن تكون سالبة.", "negative_compensation");

        var tech = await db.Users.AsNoTracking()
            .FirstOrDefaultAsync(u => u.Id == technicianUserId && u.TenantId == tenantId, ct)
            ?? throw new NotFoundException("Employee", technicianUserId);

        var sanitizedRates = new Dictionary<string, decimal>();
        if (request.ServiceRates is not null)
        {
            foreach (var (k, v) in request.ServiceRates)
            {
                if (Guid.TryParse(k, out var sid) && v >= 0)
                    sanitizedRates[sid.ToString()] = decimal.Round(v, 2, MidpointRounding.AwayFromZero);
            }
        }

        var profile = await db.TechnicianCompensationProfiles
            .FirstOrDefaultAsync(p => p.TechnicianUserId == technicianUserId, ct);

        if (profile is null)
        {
            profile = new TechnicianCompensationProfile
            {
                TenantId = tenantId,
                TechnicianUserId = technicianUserId,
            };
            db.TechnicianCompensationProfiles.Add(profile);
        }

        profile.PayModel = request.PayModel;
        profile.BaseMonthlySalary = decimal.Round(request.BaseMonthlySalary, 2, MidpointRounding.AwayFromZero);
        profile.WeeklySalary = decimal.Round(request.WeeklySalary, 2, MidpointRounding.AwayFromZero);
        profile.DefaultRatePerUnit = decimal.Round(request.DefaultRatePerUnit, 2, MidpointRounding.AwayFromZero);
        profile.ServiceRatesJson = JsonSerializer.Serialize(sanitizedRates, JsonOpts);
        profile.RemakePenaltyModel = request.RemakePenaltyModel;
        profile.RemakePenaltyValue = decimal.Round(request.RemakePenaltyValue, 2, MidpointRounding.AwayFromZero);
        profile.Notes = request.Notes?.Trim();

        await db.SaveChangesAsync(ct);

        return new TechnicianCompensationConfigDto(
            tech.Id,
            tech.FullName,
            tech.SpecialtyLabel,
            profile.PayModel,
            profile.BaseMonthlySalary,
            profile.DefaultRatePerUnit,
            sanitizedRates,
            profile.RemakePenaltyModel,
            profile.RemakePenaltyValue,
            profile.Notes,
            profile.WeeklySalary,
            tech.Role,
            tech.IsActive,
            tech.PhoneNumber);
    }

    public async Task<TechnicianProductivityReportDto> GetReportAsync(
        DateTimeOffset? fromUtc = null,
        DateTimeOffset? toUtc = null,
        CancellationToken ct = default)
    {
        var tenantId = tenantContext.GetRequiredTenantId();
        var now = DateTimeOffset.UtcNow;
        var periodStart = fromUtc ?? LabClock.StartOfMonthUtc(now);
        var periodEnd = toUtc ?? now;
        if (periodEnd < periodStart)
            (periodStart, periodEnd) = (periodEnd, periodStart);

        var techs = await db.Users.AsNoTracking()
            .Where(u => u.TenantId == tenantId && TeamRoles.Contains(u.Role))
            .OrderByDescending(u => u.IsActive)
            .ThenBy(u => u.FullName)
            .ToListAsync(ct);
        var period = await LoadPayrollPeriodAsync(periodStart, periodEnd, ct);
        var rows = techs.Select(tech => BuildPayrollRow(tech, period)).ToList();

        var recentSettlements = await db.TechnicianPayrollSettlements.AsNoTracking()
            .OrderByDescending(s => s.PostedAtUtc)
            .Take(RecentSettlementsShown)
            .Select(s => new TechnicianSettlementDto(
                s.Id, s.TechnicianUserId, s.TechnicianNameSnapshot, s.PeriodStartUtc, s.PeriodEndUtc,
                s.TotalCases, s.TotalUnits, s.RemakesCaused, s.QualityRatePercent,
                s.BaseSalaryAmount, s.GrossCommissionAmount, s.RemakeDeductionAmount, s.NetPayoutAmount,
                s.ExpenseId, s.PostedByName, s.PostedAtUtc, s.Notes))
            .ToListAsync(ct);
        return BuildPayrollReport(periodStart, periodEnd, rows, recentSettlements);
    }

    private const int RecentSettlementsShown = 30;
    private const decimal DefaultProductionRatePerUnit = 35m;
    private const int DaysPerWeek = 7;
    private const decimal FullQualityPercent = 100m;

    private sealed record CompletedStageWork(Guid TechId, Guid CaseId);
    private sealed record CaseItemWork(Guid ServiceId, string ServiceNameAr, int Units);
    private sealed record RemakeWork(Guid TechId, int Units);
    private sealed record ServiceCommission(string NameAr, int Cases, int Units, decimal Rate, decimal Commission);

    /// <summary>Everything the payroll rows need for one period, loaded once for the whole team.</summary>
    private sealed record PayrollPeriod(
        DateTimeOffset Start,
        DateTimeOffset End,
        decimal Weeks,
        IReadOnlyDictionary<Guid, TechnicianCompensationProfile> Profiles,
        IReadOnlyDictionary<Guid, int> ActiveCasesByUser,
        IReadOnlyList<CompletedStageWork> CompletedStages,
        IReadOnlyDictionary<Guid, List<CaseItemWork>> ItemsByCase,
        IReadOnlyList<RemakeWork> Remakes,
        IReadOnlyDictionary<Guid, Guid> PaidSettlementByUser);

    private async Task<PayrollPeriod> LoadPayrollPeriodAsync(DateTimeOffset start, DateTimeOffset end, CancellationToken ct)
    {
        var activeCasesByUser = await db.CaseStages.AsNoTracking()
            .Where(s => s.AssignedTechnicianId != null
                        && (s.Status == StageStatus.NotStarted || s.Status == StageStatus.InProgress || s.Status == StageStatus.RevisionRequired)
                        && s.Case != null
                        && (s.Case.Status == CaseStatus.Received || s.Case.Status == CaseStatus.InProduction || s.Case.Status == CaseStatus.Remake))
            .GroupBy(s => s.AssignedTechnicianId!.Value)
            .Select(g => new { TechId = g.Key, Cases = g.Select(s => s.CaseId).Distinct().Count() })
            .ToDictionaryAsync(x => x.TechId, x => x.Cases, ct);

        var profiles = await db.TechnicianCompensationProfiles.AsNoTracking().ToDictionaryAsync(p => p.TechnicianUserId, ct);

        var completedStages = await db.CaseStages.AsNoTracking()
            .Where(s => s.AssignedTechnicianId != null
                        && s.Status == StageStatus.Completed
                        && ((s.CompletedAtUtc != null && s.CompletedAtUtc >= start && s.CompletedAtUtc <= end)
                            || (s.CompletedAtUtc == null && s.CreatedAtUtc >= start && s.CreatedAtUtc <= end)))
            .Select(s => new CompletedStageWork(s.AssignedTechnicianId!.Value, s.CaseId))
            .ToListAsync(ct);

        var caseIds = completedStages.Select(s => s.CaseId).Distinct().ToList();
        var itemsByCase = caseIds.Count == 0
            ? new Dictionary<Guid, List<CaseItemWork>>()
            : (await db.CaseItems.AsNoTracking()
                    .Where(i => caseIds.Contains(i.CaseId))
                    .Select(i => new { i.CaseId, Work = new CaseItemWork(i.LabServiceId, i.ServiceNameSnapshotAr, i.UnitCount) })
                    .ToListAsync(ct))
                .GroupBy(i => i.CaseId)
                .ToDictionary(g => g.Key, g => g.Select(x => x.Work).ToList());

        // Remakes the lab caused in this period, charged to the technician held responsible.
        var remakes = await db.DentalCases.AsNoTracking()
            .Where(c => c.ParentCaseId != null
                        && c.RemakeFaultParty == RemakeFaultParty.LabFault
                        && c.OriginalResponsibleTechnicianId != null
                        && c.CreatedAtUtc >= start
                        && c.CreatedAtUtc <= end)
            .Select(c => new RemakeWork(c.OriginalResponsibleTechnicianId!.Value, c.Items.Sum(i => i.UnitCount)))
            .ToListAsync(ct);

        // An older settlement still marks its period as paid, so this is not limited to the recent list.
        var paid = (await ActiveSettlements()
                .Where(s => s.PeriodStartUtc.Date <= start.Date && s.PeriodEndUtc.Date >= end.Date)
                .Select(s => new { s.Id, s.TechnicianUserId })
                .ToListAsync(ct))
            .GroupBy(s => s.TechnicianUserId)
            .ToDictionary(g => g.Key, g => g.First().Id);

        return new PayrollPeriod(start, end, PeriodWeeks(start, end), profiles, activeCasesByUser,
            completedStages, itemsByCase, remakes, paid);
    }

    /// <summary>A period of a week or less counts as one week; longer ones count their days over seven.</summary>
    private static decimal PeriodWeeks(DateTimeOffset start, DateTimeOffset end)
    {
        var days = Math.Max(1, (end.Date - start.Date).Days + 1);
        return days <= DaysPerWeek ? 1m : decimal.Round(days / (decimal)DaysPerWeek, 2, MidpointRounding.AwayFromZero);
    }

    private static TechnicianProductivityRowDto BuildPayrollRow(AppUser tech, PayrollPeriod period)
    {
        period.Profiles.TryGetValue(tech.Id, out var profile);
        var isProduction = IsProductionRole(tech.Role);
        var payModel = profile?.PayModel ?? (isProduction ? TechnicianPayModel.PerUnitFixed : TechnicianPayModel.FixedSalaryOnly);
        var defaultRate = profile?.DefaultRatePerUnit ?? (isProduction ? DefaultProductionRatePerUnit : 0m);
        var penaltyModel = profile?.RemakePenaltyModel ?? RemakePenaltyModel.None;
        var penaltyValue = profile?.RemakePenaltyValue ?? 0m;

        var stagesDone = period.CompletedStages.Count(s => s.TechId == tech.Id);
        var caseIds = period.CompletedStages.Where(s => s.TechId == tech.Id).Select(s => s.CaseId).Distinct().ToList();
        var (breakdown, totalUnits, grossCommission) = ComputeCommission(caseIds, period.ItemsByCase, payModel, defaultRate, ParseRates(profile?.ServiceRatesJson));

        var techRemakes = period.Remakes.Where(r => r.TechId == tech.Id).ToList();
        var deduction = penaltyModel switch
        {
            RemakePenaltyModel.DeductUnitCommission => decimal.Round(techRemakes.Sum(r => r.Units) * defaultRate, 2, MidpointRounding.AwayFromZero),
            RemakePenaltyModel.FixedAmountPerRemake => decimal.Round(techRemakes.Count * penaltyValue, 2, MidpointRounding.AwayFromZero),
            _ => 0m,
        };
        var salaryPart = SalaryForPeriod(payModel, profile, period);
        var netPayout = Math.Max(0m, decimal.Round(salaryPart + grossCommission - deduction, 2, MidpointRounding.AwayFromZero));
        var hasSettlement = period.PaidSettlementByUser.TryGetValue(tech.Id, out var settlementId);
        period.ActiveCasesByUser.TryGetValue(tech.Id, out var activeCases);

        return new TechnicianProductivityRowDto(
            tech.Id, tech.FullName, tech.SpecialtyLabel, payModel, salaryPart, defaultRate, penaltyModel, penaltyValue,
            stagesDone, caseIds.Count, totalUnits, techRemakes.Count, QualityPercent(caseIds.Count, techRemakes.Count),
            grossCommission, deduction, netPayout,
            hasSettlement, hasSettlement ? settlementId : null,
            breakdown,
            profile?.WeeklySalary ?? 0m, tech.Role, tech.IsActive, tech.PhoneNumber, activeCases);
    }

    /// <summary>Per-unit commission by service; salary-only plans earn none, a custom service rate beats the default.</summary>
    private static (IReadOnlyList<TechnicianServiceBreakdownDto> Breakdown, int TotalUnits, decimal Gross) ComputeCommission(
        IReadOnlyList<Guid> caseIds, IReadOnlyDictionary<Guid, List<CaseItemWork>> itemsByCase,
        TechnicianPayModel payModel, decimal defaultRate, IReadOnlyDictionary<string, decimal> serviceRates)
    {
        var isSalaryOnly = payModel is TechnicianPayModel.FixedSalaryOnly or TechnicianPayModel.WeeklySalaryOnly;
        var byService = new Dictionary<Guid, ServiceCommission>();
        var totalUnits = 0;
        foreach (var item in caseIds.SelectMany(id => itemsByCase.TryGetValue(id, out var items) ? items : []))
        {
            totalUnits += item.Units;
            var rate = isSalaryOnly ? 0m : serviceRates.TryGetValue(item.ServiceId.ToString(), out var custom) ? custom : defaultRate;
            var commission = decimal.Round(rate * item.Units, 2, MidpointRounding.AwayFromZero);
            byService[item.ServiceId] = byService.TryGetValue(item.ServiceId, out var cur)
                ? cur with { Cases = cur.Cases + 1, Units = cur.Units + item.Units, Rate = rate, Commission = cur.Commission + commission }
                : new ServiceCommission(item.ServiceNameAr, 1, item.Units, rate, commission);
        }

        var gross = isSalaryOnly ? 0m : decimal.Round(byService.Values.Sum(v => v.Commission), 2, MidpointRounding.AwayFromZero);
        var breakdown = byService
            .Select(kv => new TechnicianServiceBreakdownDto(kv.Key, kv.Value.NameAr, kv.Value.Cases, kv.Value.Units, kv.Value.Rate, kv.Value.Commission))
            .OrderByDescending(b => b.UnitsCount)
            .ToList();
        return (breakdown, totalUnits, gross);
    }

    /// <summary>Monthly pay is prorated by calendar days; weekly pay by the weeks in the period.</summary>
    private static decimal SalaryForPeriod(TechnicianPayModel payModel, TechnicianCompensationProfile? profile, PayrollPeriod period) =>
        payModel switch
        {
            TechnicianPayModel.BaseSalaryPlusPerUnit or TechnicianPayModel.FixedSalaryOnly =>
                PayrollProration.MonthlySalaryFor(
                    profile?.BaseMonthlySalary ?? 0m, DateOnly.FromDateTime(period.Start.Date), DateOnly.FromDateTime(period.End.Date)),
            TechnicianPayModel.WeeklySalaryOnly or TechnicianPayModel.WeeklySalaryPlusPerUnit =>
                decimal.Round((profile?.WeeklySalary ?? 0m) * period.Weeks, 2, MidpointRounding.AwayFromZero),
            _ => 0m,
        };

    private static decimal QualityPercent(int goodCases, int remakes) =>
        goodCases + remakes == 0
            ? FullQualityPercent
            : decimal.Round((decimal)goodCases / (goodCases + remakes) * FullQualityPercent, 1, MidpointRounding.AwayFromZero);

    private static TechnicianProductivityReportDto BuildPayrollReport(
        DateTimeOffset periodStart, DateTimeOffset periodEnd,
        IReadOnlyList<TechnicianProductivityRowDto> rows, IReadOnlyList<TechnicianSettlementDto> recentSettlements)
    {
        var ordered = rows
            .OrderByDescending(r => r.IsActive)
            .ThenByDescending(r => r.TotalUnitsProduced)
            .ThenByDescending(r => r.NetPayoutAmount)
            .ThenBy(r => r.TechnicianName)
            .ToList();
        var totalCases = ordered.Sum(r => r.CompletedCasesCount);
        var totalRemakes = ordered.Sum(r => r.RemakesCausedCount);
        return new TechnicianProductivityReportDto(
            periodStart,
            periodEnd,
            ordered.Count,
            totalCases,
            ordered.Sum(r => r.TotalUnitsProduced),
            totalRemakes,
            QualityPercent(totalCases, totalRemakes),
            decimal.Round(ordered.Sum(r => r.NetPayoutAmount), 2, MidpointRounding.AwayFromZero),
            ordered.FirstOrDefault(r => r.TotalUnitsProduced > 0)?.TechnicianName,
            ordered,
            recentSettlements,
            ordered.Count(r => r.IsActive),
            ordered.Count(r => !r.IsActive));
    }

    public async Task<TechnicianSettlementDto> PostSettlementToExpensesAsync(
        PostTechnicianSettlementRequest request,
        CancellationToken ct = default)
    {
        var tenantId = tenantContext.GetRequiredTenantId();
        if (request.PeriodEndUtc < request.PeriodStartUtc)
            throw new DomainRuleException("تاريخ نهاية الفترة لازم يكون بعد بدايتها.", "invalid_payroll_period");

        // Any shared day would pay the same salary and commissions twice.
        var overlap = await ActiveSettlements()
            .Where(s => s.TechnicianUserId == request.TechnicianUserId &&
                        s.PeriodStartUtc.Date <= request.PeriodEndUtc.Date &&
                        s.PeriodEndUtc.Date >= request.PeriodStartUtc.Date)
            .OrderByDescending(s => s.PeriodEndUtc)
            .Select(s => new { s.PeriodStartUtc, s.PeriodEndUtc })
            .FirstOrDefaultAsync(ct);

        if (overlap is not null)
            throw new ConflictException(
                $"اتسجل راتب للموظف ده قبل كده عن الفترة من {overlap.PeriodStartUtc:yyyy-MM-dd} إلى {overlap.PeriodEndUtc:yyyy-MM-dd}. اختار فترة تبدأ بعدها.",
                "payroll_already_settled");

        var report = await GetReportAsync(request.PeriodStartUtc, request.PeriodEndUtc, ct);
        var row = report.Rows.FirstOrDefault(r => r.TechnicianUserId == request.TechnicianUserId)
                  ?? throw new NotFoundException("Technician", request.TechnicianUserId);

        if (row.NetPayoutAmount <= 0)
            throw new DomainRuleException("صافي المستحقات صفر — لا يمكن ترحيل مصروف بقيمة صفر.", "zero_payout");

        var description = IsProductionRole(row.Role)
            ? $"راتب وعمولات {row.TechnicianName} ({request.PeriodStartUtc:yyyy-MM-dd} إلى {request.PeriodEndUtc:yyyy-MM-dd}) — {row.TotalUnitsProduced} وحدة · جودة {row.QualityRatePercent}%"
            : $"راتب الموظف {row.TechnicianName} ({row.Role}) للفترة ({request.PeriodStartUtc:yyyy-MM-dd} إلى {request.PeriodEndUtc:yyyy-MM-dd})";
        var expense = await expenseService.CreateAsync(new UpsertExpenseRequest(
            Category: ExpenseCategory.Salaries,
            VendorName: row.TechnicianName,
            Description: description,
            Amount: row.NetPayoutAmount,
            PaymentMethod: PaymentMethod.Cash,
            ExpenseDateUtc: DateTimeOffset.UtcNow), ct);

        var settlement = new TechnicianPayrollSettlement
        {
            TenantId = tenantId,
            TechnicianUserId = row.TechnicianUserId,
            TechnicianNameSnapshot = row.TechnicianName,
            PeriodStartUtc = request.PeriodStartUtc,
            PeriodEndUtc = request.PeriodEndUtc,
            TotalCases = row.CompletedCasesCount,
            TotalUnits = row.TotalUnitsProduced,
            RemakesCaused = row.RemakesCausedCount,
            QualityRatePercent = row.QualityRatePercent,
            BaseSalaryAmount = row.BaseMonthlySalary,
            GrossCommissionAmount = row.GrossCommissionAmount,
            RemakeDeductionAmount = row.RemakeDeductionAmount,
            NetPayoutAmount = row.NetPayoutAmount,
            ExpenseId = expense.Id,
            PostedByUserId = currentUser.UserId ?? Guid.Empty,
            PostedByName = currentUser.FullName,
            PostedAtUtc = DateTimeOffset.UtcNow,
            Notes = request.Notes?.Trim(),
        };

        db.TechnicianPayrollSettlements.Add(settlement);
        await db.SaveChangesAsync(ct);

        return new TechnicianSettlementDto(
            settlement.Id, settlement.TechnicianUserId, settlement.TechnicianNameSnapshot,
            settlement.PeriodStartUtc, settlement.PeriodEndUtc, settlement.TotalCases,
            settlement.TotalUnits, settlement.RemakesCaused, settlement.QualityRatePercent,
            settlement.BaseSalaryAmount, settlement.GrossCommissionAmount,
            settlement.RemakeDeductionAmount, settlement.NetPayoutAmount,
            settlement.ExpenseId, settlement.PostedByName, settlement.PostedAtUtc, settlement.Notes);
    }

    public async Task<(byte[] Bytes, string FileName)> ExportReportExcelAsync(
        DateTimeOffset? fromUtc = null,
        DateTimeOffset? toUtc = null,
        CancellationToken ct = default)
    {
        var report = await GetReportAsync(fromUtc, toUtc, ct);
        using var wb = new XLWorkbook();
        var ws = wb.Worksheets.Add("إنتاجية وعمولات الفنيين");
        ws.RightToLeft = true;

        ws.Cell(1, 1).Value = $"تقرير إنتاجية وعمولات الفنيين ومؤشر الجودة ({report.PeriodStartUtc:yyyy-MM-dd} إلى {report.PeriodEndUtc:yyyy-MM-dd})";
        ws.Range(1, 1, 1, 10).Merge().Style.Font.SetBold().Font.SetFontSize(13).Fill.SetBackgroundColor(XLColor.FromHtml("#303841")).Font.SetFontColor(XLColor.White);

        string[] headers =
        [
            "الفني", "التخصص", "الحالات المنجزة", "إجمالي الوحدات",
            "حالات الإعادة (Remake)", "مؤشر الجودة %", "راتب الفترة",
            "إجمالي العمولات", "خصم الإعادة", "صافي المستحقات (ج.م)"
        ];
        for (var i = 0; i < headers.Length; i++)
        {
            var c = ws.Cell(3, i + 1);
            c.Value = headers[i];
            c.Style.Font.SetBold().Fill.SetBackgroundColor(XLColor.FromHtml("#76ABAE")).Font.SetFontColor(XLColor.White);
        }

        var rowIdx = 4;
        foreach (var r in report.Rows)
        {
            ws.Cell(rowIdx, 1).Value = r.TechnicianName;
            ws.Cell(rowIdx, 2).Value = r.SpecialtyLabel;
            ws.Cell(rowIdx, 3).Value = r.CompletedCasesCount;
            ws.Cell(rowIdx, 4).Value = r.TotalUnitsProduced;
            ws.Cell(rowIdx, 5).Value = r.RemakesCausedCount;
            ws.Cell(rowIdx, 6).Value = r.QualityRatePercent / 100m;
            ws.Cell(rowIdx, 6).Style.NumberFormat.Format = "0.0%";
            ws.Cell(rowIdx, 7).Value = r.BaseMonthlySalary;
            ws.Cell(rowIdx, 8).Value = r.GrossCommissionAmount;
            ws.Cell(rowIdx, 9).Value = r.RemakeDeductionAmount;
            ws.Cell(rowIdx, 10).Value = r.NetPayoutAmount;
            for (var col = 7; col <= 10; col++)
                ws.Cell(rowIdx, col).Style.NumberFormat.Format = "#,##0.00";
            rowIdx++;
        }

        ws.Cell(rowIdx, 1).Value = "الإجمالي";
        ws.Cell(rowIdx, 3).Value = report.TotalCasesCompleted;
        ws.Cell(rowIdx, 4).Value = report.TotalUnitsProduced;
        ws.Cell(rowIdx, 5).Value = report.TotalRemakesCaused;
        ws.Cell(rowIdx, 6).Value = report.OverallQualityRatePercent / 100m;
        ws.Cell(rowIdx, 6).Style.NumberFormat.Format = "0.0%";
        ws.Cell(rowIdx, 10).Value = report.TotalNetPayoutEgp;
        ws.Cell(rowIdx, 10).Style.NumberFormat.Format = "#,##0.00";
        ws.Range(rowIdx, 1, rowIdx, 10).Style.Font.SetBold().Fill.SetBackgroundColor(XLColor.FromHtml("#F5F5F5"));

        ws.Columns().AdjustToContents();

        using var ms = new MemoryStream();
        wb.SaveAs(ms);
        return (ms.ToArray(), $"Technician-Commissions-{report.PeriodStartUtc:yyyyMMdd}-{report.PeriodEndUtc:yyyyMMdd}.xlsx");
    }

    /// <summary>Settlements still in force: reversing the salary expense frees its period to be posted again.</summary>
    private IQueryable<TechnicianPayrollSettlement> ActiveSettlements() =>
        db.TechnicianPayrollSettlements.AsNoTracking()
            .Where(s => s.ExpenseId == null || db.Expenses.Any(e => e.Id == s.ExpenseId && !e.IsReversed));

    private static Dictionary<string, decimal> ParseRates(string? json)
    {
        if (string.IsNullOrWhiteSpace(json))
            return [];
        try
        {
            return JsonSerializer.Deserialize<Dictionary<string, decimal>>(json, JsonOpts) ?? [];
        }
        catch (JsonException)
        {
            return [];
        }
    }
}
