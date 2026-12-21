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

        var activeCasesByUser = (await db.CaseStages.AsNoTracking()
            .Where(s => s.AssignedTechnicianId != null
                        && (s.Status == StageStatus.NotStarted || s.Status == StageStatus.InProgress || s.Status == StageStatus.RevisionRequired)
                        && s.Case != null
                        && (s.Case.Status == CaseStatus.Received || s.Case.Status == CaseStatus.InProduction || s.Case.Status == CaseStatus.Remake))
            .Select(s => new { TechId = s.AssignedTechnicianId!.Value, s.CaseId })
            .ToListAsync(ct))
            .GroupBy(x => x.TechId)
            .ToDictionary(g => g.Key, g => g.Select(x => x.CaseId).Distinct().Count());

        var totalPeriodDays = Math.Max(1, (periodEnd.Date - periodStart.Date).Days + 1);
        var periodWeeks = totalPeriodDays <= 7
            ? 1m
            : decimal.Round(totalPeriodDays / 7m, 2, MidpointRounding.AwayFromZero);

        var profiles = await db.TechnicianCompensationProfiles.AsNoTracking()
            .ToDictionaryAsync(p => p.TechnicianUserId, ct);

        // Completed stages within period (with lightweight case + items projection)
        var completedStages = await db.CaseStages.AsNoTracking()
            .Where(s => s.AssignedTechnicianId != null
                        && s.Status == StageStatus.Completed
                        && ((s.CompletedAtUtc != null && s.CompletedAtUtc >= periodStart && s.CompletedAtUtc <= periodEnd)
                            || (s.CompletedAtUtc == null && s.CreatedAtUtc >= periodStart && s.CreatedAtUtc <= periodEnd)))
            .Select(s => new
            {
                TechId = s.AssignedTechnicianId!.Value,
                s.CaseId,
                s.Stage,
            })
            .ToListAsync(ct);

        var caseIds = completedStages.Select(s => s.CaseId).Distinct().ToList();
        var caseItemsByCase = caseIds.Count == 0
            ? new Dictionary<Guid, List<(Guid ServiceId, string ServiceNameAr, int Units)>>()
            : (await db.CaseItems.AsNoTracking()
                .Where(i => caseIds.Contains(i.CaseId))
                .Select(i => new { i.CaseId, i.LabServiceId, i.ServiceNameSnapshotAr, i.UnitCount })
                .ToListAsync(ct))
                .GroupBy(i => i.CaseId)
                .ToDictionary(
                    g => g.Key,
                    g => g.Select(x => (ServiceId: x.LabServiceId, ServiceNameAr: x.ServiceNameSnapshotAr, Units: x.UnitCount)).ToList());

        // Remakes caused by lab fault in this period, attributed to OriginalResponsibleTechnicianId
        var remakes = await db.DentalCases.AsNoTracking()
            .Where(c => c.ParentCaseId != null
                        && c.RemakeFaultParty == RemakeFaultParty.LabFault
                        && c.OriginalResponsibleTechnicianId != null
                        && c.CreatedAtUtc >= periodStart
                        && c.CreatedAtUtc <= periodEnd)
            .Select(c => new
            {
                TechId = c.OriginalResponsibleTechnicianId!.Value,
                Units = c.Items.Sum(i => i.UnitCount),
            })
            .ToListAsync(ct);

        var settlements = await db.TechnicianPayrollSettlements.AsNoTracking()
            .OrderByDescending(s => s.PostedAtUtc)
            .Take(30)
            .ToListAsync(ct);

        // Separate from the recent list above: an older settlement still marks its period as paid.
        var paidSettlements = await ActiveSettlements()
            .Where(s => s.PeriodStartUtc.Date <= periodStart.Date && s.PeriodEndUtc.Date >= periodEnd.Date)
            .Select(s => new { s.Id, s.TechnicianUserId })
            .ToListAsync(ct);

        var rows = new List<TechnicianProductivityRowDto>();

        foreach (var tech in techs)
        {
            profiles.TryGetValue(tech.Id, out var profile);
            var defaultModel = IsProductionRole(tech.Role) ? TechnicianPayModel.PerUnitFixed : TechnicianPayModel.FixedSalaryOnly;
            var payModel = profile?.PayModel ?? defaultModel;
            var baseSalary = profile?.BaseMonthlySalary ?? 0m;
            var weeklySalary = profile?.WeeklySalary ?? 0m;
            var defaultRate = profile?.DefaultRatePerUnit ?? (IsProductionRole(tech.Role) ? 35m : 0m);
            var serviceRates = ParseRates(profile?.ServiceRatesJson);
            var penaltyModel = profile?.RemakePenaltyModel ?? RemakePenaltyModel.None;
            var penaltyValue = profile?.RemakePenaltyValue ?? 0m;
            activeCasesByUser.TryGetValue(tech.Id, out var activeCasesCount);

            var techStages = completedStages.Where(s => s.TechId == tech.Id).ToList();
            var distinctCaseIds = techStages.Select(s => s.CaseId).Distinct().ToList();

            var breakdownMap = new Dictionary<Guid, (string NameAr, int Cases, int Units, decimal Rate, decimal Commission)>();
            var totalUnits = 0;

            var isSalaryOnly = payModel is TechnicianPayModel.FixedSalaryOnly or TechnicianPayModel.WeeklySalaryOnly;

            foreach (var cid in distinctCaseIds)
            {
                if (!caseItemsByCase.TryGetValue(cid, out var items))
                    continue;
                foreach (var item in items)
                {
                    totalUnits += item.Units;
                    var rate = isSalaryOnly
                        ? 0m
                        : payModel switch
                        {
                            TechnicianPayModel.PerServiceRate => serviceRates.TryGetValue(item.ServiceId.ToString(), out var r) ? r : defaultRate,
                            _ => serviceRates.TryGetValue(item.ServiceId.ToString(), out var customR) ? customR : defaultRate,
                        };
                    var comm = decimal.Round(rate * item.Units, 2, MidpointRounding.AwayFromZero);

                    if (breakdownMap.TryGetValue(item.ServiceId, out var cur))
                        breakdownMap[item.ServiceId] = (cur.NameAr, cur.Cases + 1, cur.Units + item.Units, rate, cur.Commission + comm);
                    else
                        breakdownMap[item.ServiceId] = (item.ServiceNameAr, 1, item.Units, rate, comm);
                }
            }

            var grossCommission = isSalaryOnly
                ? 0m
                : decimal.Round(breakdownMap.Values.Sum(v => v.Commission), 2, MidpointRounding.AwayFromZero);

            var techRemakes = remakes.Where(r => r.TechId == tech.Id).ToList();
            var remakeCount = techRemakes.Count;
            var remakeUnits = techRemakes.Sum(r => r.Units);

            decimal deduction = penaltyModel switch
            {
                RemakePenaltyModel.DeductUnitCommission => decimal.Round(remakeUnits * defaultRate, 2, MidpointRounding.AwayFromZero),
                RemakePenaltyModel.FixedAmountPerRemake => decimal.Round(remakeCount * penaltyValue, 2, MidpointRounding.AwayFromZero),
                _ => 0m,
            };

            var salaryPart = payModel switch
            {
                TechnicianPayModel.BaseSalaryPlusPerUnit or TechnicianPayModel.FixedSalaryOnly =>
                    PayrollProration.MonthlySalaryFor(
                        baseSalary, DateOnly.FromDateTime(periodStart.Date), DateOnly.FromDateTime(periodEnd.Date)),
                TechnicianPayModel.WeeklySalaryOnly or TechnicianPayModel.WeeklySalaryPlusPerUnit =>
                    decimal.Round(weeklySalary * periodWeeks, 2, MidpointRounding.AwayFromZero),
                _ => 0m,
            };

            var netPayout = Math.Max(0m, decimal.Round(salaryPart + grossCommission - deduction, 2, MidpointRounding.AwayFromZero));

            var totalWorkDenominator = distinctCaseIds.Count + remakeCount;
            var qualityRate = totalWorkDenominator == 0
                ? 100m
                : decimal.Round((decimal)distinctCaseIds.Count / totalWorkDenominator * 100m, 1, MidpointRounding.AwayFromZero);

            var existingSettlement = paidSettlements.FirstOrDefault(s => s.TechnicianUserId == tech.Id);

            rows.Add(new TechnicianProductivityRowDto(
                tech.Id,
                tech.FullName,
                tech.SpecialtyLabel,
                payModel,
                salaryPart,
                defaultRate,
                penaltyModel,
                penaltyValue,
                techStages.Count,
                distinctCaseIds.Count,
                totalUnits,
                remakeCount,
                qualityRate,
                grossCommission,
                deduction,
                netPayout,
                existingSettlement is not null,
                existingSettlement?.Id,
                breakdownMap.Select(kv => new TechnicianServiceBreakdownDto(
                    kv.Key, kv.Value.NameAr, kv.Value.Cases, kv.Value.Units, kv.Value.Rate, kv.Value.Commission))
                    .OrderByDescending(b => b.UnitsCount)
                    .ToList(),
                weeklySalary,
                tech.Role,
                tech.IsActive,
                tech.PhoneNumber,
                activeCasesCount));
        }

        var orderedRows = rows
            .OrderByDescending(r => r.IsActive)
            .ThenByDescending(r => r.TotalUnitsProduced)
            .ThenByDescending(r => r.NetPayoutAmount)
            .ThenBy(r => r.TechnicianName)
            .ToList();
        var totalCases = orderedRows.Sum(r => r.CompletedCasesCount);
        var totalUnitsAll = orderedRows.Sum(r => r.TotalUnitsProduced);
        var totalRemakesAll = orderedRows.Sum(r => r.RemakesCausedCount);
        var overallQuality = (totalCases + totalRemakesAll) == 0
            ? 100m
            : decimal.Round((decimal)totalCases / (totalCases + totalRemakesAll) * 100m, 1, MidpointRounding.AwayFromZero);
        var topTech = orderedRows.FirstOrDefault(r => r.TotalUnitsProduced > 0)?.TechnicianName;
        var activeEmployeesCount = orderedRows.Count(r => r.IsActive);
        var inactiveEmployeesCount = orderedRows.Count(r => !r.IsActive);

        return new TechnicianProductivityReportDto(
            periodStart,
            periodEnd,
            orderedRows.Count,
            totalCases,
            totalUnitsAll,
            totalRemakesAll,
            overallQuality,
            decimal.Round(orderedRows.Sum(r => r.NetPayoutAmount), 2, MidpointRounding.AwayFromZero),
            topTech,
            orderedRows,
            settlements.Select(s => new TechnicianSettlementDto(
                s.Id, s.TechnicianUserId, s.TechnicianNameSnapshot, s.PeriodStartUtc, s.PeriodEndUtc,
                s.TotalCases, s.TotalUnits, s.RemakesCaused, s.QualityRatePercent,
                s.BaseSalaryAmount, s.GrossCommissionAmount, s.RemakeDeductionAmount, s.NetPayoutAmount,
                s.ExpenseId, s.PostedByName, s.PostedAtUtc, s.Notes)).ToList(),
            activeEmployeesCount,
            inactiveEmployeesCount);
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
