using Denttag.Application.Abstractions;
using Denttag.Application.Accounting;
using Denttag.Application.Common;
using Denttag.Domain.Entities;
using Denttag.Domain.Exceptions;
using Denttag.Infrastructure.Persistence;
using Denttag.Infrastructure.Persistence.Seeders;
using Microsoft.EntityFrameworkCore;

namespace Denttag.Infrastructure.Services;

/// <summary>The lab's chart of accounts: the standard accounts plus any the lab adds.</summary>
public sealed class ChartOfAccountsService(AppDbContext db, ITenantContext tenantContext) : IChartOfAccountsService
{
    private const int CodeLength = 4;
    private const int MaxNameLength = 160;

    public async Task<IReadOnlyList<LedgerAccountDto>> ListAsync(CancellationToken ct = default)
    {
        await new DefaultChartOfAccountsSeeder(db).SeedAsync(tenantContext.GetRequiredTenantId(), ct);
        return await db.LedgerAccounts.AsNoTracking()
            .OrderBy(a => a.Code)
            .Select(a => new LedgerAccountDto(a.Id, a.Code, a.NameAr, a.NameEn, a.AccountType, a.IsSystemAccount, a.IsActive))
            .ToListAsync(ct);
    }

    public async Task<LedgerAccountDto> CreateAsync(CreateLedgerAccountRequest request, CancellationToken ct = default)
    {
        var code = request.Code.Trim();
        if (code.Length != CodeLength || !code.All(char.IsAsciiDigit))
            throw new DomainRuleException("Account codes are four digits.", "invalid_account_code");
        if (code[0] != TypeDigit(request.AccountType))
            throw new DomainRuleException(
                $"A {request.AccountType} account code starts with {TypeDigit(request.AccountType)}.", "account_code_type_mismatch");
        var nameAr = RequireName(request.NameAr);
        if (await db.LedgerAccounts.AnyAsync(a => a.Code == code, ct))
            throw new ConflictException($"Account {code} already exists.", "account_exists");

        var account = new LedgerAccount
        {
            TenantId = tenantContext.GetRequiredTenantId(),
            Code = code,
            NameAr = nameAr,
            NameEn = string.IsNullOrWhiteSpace(request.NameEn) ? nameAr : request.NameEn.Trim(),
            AccountType = request.AccountType,
            IsSystemAccount = false,
        };
        db.LedgerAccounts.Add(account);
        await db.SaveChangesAsync(ct);
        return Map(account);
    }

    public async Task<LedgerAccountDto> UpdateAsync(string code, UpdateLedgerAccountRequest request, CancellationToken ct = default)
    {
        var account = await db.LedgerAccounts.FirstOrDefaultAsync(a => a.Code == code, ct)
                      ?? throw new NotFoundException(nameof(LedgerAccount), code);
        if (account.IsSystemAccount && !request.IsActive)
            throw new DomainRuleException("Standard accounts cannot be retired.", "system_account");
        account.NameAr = RequireName(request.NameAr);
        account.NameEn = string.IsNullOrWhiteSpace(request.NameEn) ? account.NameAr : request.NameEn.Trim();
        account.IsActive = request.IsActive;
        await db.SaveChangesAsync(ct);
        return Map(account);
    }

    private static char TypeDigit(AccountType type) => (char)('1' + (int)type);

    private static string RequireName(string? name)
    {
        var trimmed = name?.Trim() ?? string.Empty;
        if (trimmed.Length == 0 || trimmed.Length > MaxNameLength)
            throw new DomainRuleException("The account needs a name of up to 160 characters.", "invalid_name");
        return trimmed;
    }

    private static LedgerAccountDto Map(LedgerAccount a) =>
        new(a.Id, a.Code, a.NameAr, a.NameEn, a.AccountType, a.IsSystemAccount, a.IsActive);
}

/// <summary>Cost centers and the profit-by-cost-center report.</summary>
public sealed class CostCenterService(AppDbContext db, ITenantContext tenantContext) : ICostCenterService
{
    private const int MaxCodeLength = 24;
    private const int MaxNameLength = 120;
    private const int DefaultReportDays = 30;

    public async Task<IReadOnlyList<CostCenterDto>> ListAsync(CancellationToken ct = default) =>
        await db.CostCenters.AsNoTracking()
            .OrderBy(c => c.Code)
            .Select(c => new CostCenterDto(c.Id, c.Code, c.Name, c.IsActive))
            .ToListAsync(ct);

    public async Task<CostCenterDto> CreateAsync(UpsertCostCenterRequest request, CancellationToken ct = default)
    {
        var (code, name) = Validate(request);
        if (await db.CostCenters.AnyAsync(c => c.Code == code, ct))
            throw new ConflictException($"Cost center {code} already exists.", "cost_center_exists");
        var center = new CostCenter { TenantId = tenantContext.GetRequiredTenantId(), Code = code, Name = name, IsActive = request.IsActive };
        db.CostCenters.Add(center);
        await db.SaveChangesAsync(ct);
        return new CostCenterDto(center.Id, center.Code, center.Name, center.IsActive);
    }

    public async Task<CostCenterDto> UpdateAsync(Guid id, UpsertCostCenterRequest request, CancellationToken ct = default)
    {
        var center = await db.CostCenters.FirstOrDefaultAsync(c => c.Id == id, ct)
                     ?? throw new NotFoundException(nameof(CostCenter), id);
        var (code, name) = Validate(request);
        if (code != center.Code && await db.CostCenters.AnyAsync(c => c.Code == code, ct))
            throw new ConflictException($"Cost center {code} already exists.", "cost_center_exists");
        center.Code = code;
        center.Name = name;
        center.IsActive = request.IsActive;
        await db.SaveChangesAsync(ct);
        return new CostCenterDto(center.Id, center.Code, center.Name, center.IsActive);
    }

    public async Task<CostCenterReportDto> GetReportAsync(DateOnly? from, DateOnly? to, CancellationToken ct = default)
    {
        var toDay = to ?? LabClock.Today();
        var fromDay = from ?? toDay.AddDays(-DefaultReportDays);
        if (fromDay > toDay)
            throw new DomainRuleException("The start date is after the end date.", "invalid_range");
        var fromUtc = LabClock.StartOfDayUtc(fromDay);
        var toUtc = LabClock.StartOfDayUtc(toDay.AddDays(1));

        var sums = await db.JournalLines.AsNoTracking()
            .Where(l => l.JournalEntry!.EntryDateUtc >= fromUtc && l.JournalEntry.EntryDateUtc < toUtc
                        && l.JournalEntry.SourceType != FinancialStatementService.YearCloseSource
                        && (l.LedgerAccount!.AccountType == AccountType.Revenue || l.LedgerAccount.AccountType == AccountType.Expense))
            .GroupBy(l => new { l.CostCenterId, l.LedgerAccount!.AccountType })
            .Select(g => new { g.Key.CostCenterId, g.Key.AccountType, Debit = g.Sum(x => x.Debit), Credit = g.Sum(x => x.Credit) })
            .ToListAsync(ct);
        var centers = await db.CostCenters.AsNoTracking().OrderBy(c => c.Code).ToListAsync(ct);

        CostCenterReportRowDto Row(Guid? id, string code, string name)
        {
            var revenue = sums.Where(s => s.CostCenterId == id && s.AccountType == AccountType.Revenue).Sum(s => s.Credit - s.Debit);
            var expenses = sums.Where(s => s.CostCenterId == id && s.AccountType == AccountType.Expense).Sum(s => s.Debit - s.Credit);
            return new CostCenterReportRowDto(id, code, name, revenue, expenses, revenue - expenses);
        }

        var rows = centers.Select(c => Row(c.Id, c.Code, c.Name)).ToList();
        rows.Add(Row(null, string.Empty, string.Empty));
        return new CostCenterReportDto(fromDay, toDay, rows);
    }

    private static (string Code, string Name) Validate(UpsertCostCenterRequest request)
    {
        var code = request.Code?.Trim() ?? string.Empty;
        var name = request.Name?.Trim() ?? string.Empty;
        if (code.Length == 0 || code.Length > MaxCodeLength || name.Length == 0 || name.Length > MaxNameLength)
            throw new DomainRuleException("A cost center needs a short code and a name.", "invalid_cost_center");
        return (code, name);
    }
}

/// <summary>Journal entries (system and manual), manual posting and reversal, and the account ledger.</summary>
public sealed class JournalService(AppDbContext db, IAccountingEngine accounting) : IJournalService
{
    public const string ManualSource = "Manual";
    public const string ManualReversalSource = "ManualReversal";
    private const int MaxDescriptionLength = 320;
    private const int MaxMemoLength = 200;
    private const int MaxLines = 50;
    private const int MiddayHour = 12;

    public async Task<PagedResult<JournalEntryDto>> ListAsync(PagedQuery paging, JournalListQuery query, CancellationToken ct = default)
    {
        var q = db.JournalEntries.AsNoTracking();
        if (query.From is { } from)
        {
            var fromUtc = LabClock.StartOfDayUtc(from);
            q = q.Where(e => e.EntryDateUtc >= fromUtc);
        }
        if (query.To is { } to)
        {
            var toUtc = LabClock.StartOfDayUtc(to.AddDays(1));
            q = q.Where(e => e.EntryDateUtc < toUtc);
        }
        if (!string.IsNullOrWhiteSpace(query.SourceType))
            q = q.Where(e => e.SourceType == query.SourceType);
        if (!string.IsNullOrWhiteSpace(query.Search))
        {
            var term = query.Search.Trim();
            q = q.Where(e => e.EntryNumber.Contains(term) || e.Description.Contains(term));
        }

        var total = await q.CountAsync(ct);
        var ids = await q.OrderByDescending(e => e.EntryDateUtc).ThenByDescending(e => e.EntryNumber)
            .Skip(paging.Skip).Take(paging.NormalizedPageSize)
            .Select(e => e.Id)
            .ToListAsync(ct);
        var items = await LoadAsync(ids, ct);
        return PagedResult<JournalEntryDto>.Create(items, paging.NormalizedPage, paging.NormalizedPageSize, total);
    }

    public async Task<JournalEntryDto> GetAsync(Guid id, CancellationToken ct = default) =>
        (await LoadAsync([id], ct)).SingleOrDefault() ?? throw new NotFoundException(nameof(JournalEntry), id);

    public async Task<JournalEntryDto> CreateManualAsync(CreateManualJournalRequest request, CancellationToken ct = default)
    {
        var description = request.Description?.Trim() ?? string.Empty;
        if (description.Length == 0 || description.Length > MaxDescriptionLength)
            throw new DomainRuleException("Describe the entry in up to 320 characters.", "invalid_description");
        if (request.Lines is not { Count: >= 2 } || request.Lines.Count > MaxLines)
            throw new DomainRuleException("A journal entry needs between 2 and 50 lines.", "invalid_journal");

        var date = request.Date ?? LabClock.Today();
        if (date > LabClock.Today())
            throw new DomainRuleException("The entry date cannot be in the future.", "future_date");

        await ValidateLinesAsync(request.Lines, ct);

        var entry = await accounting.PostJournalAsync(new PostJournalRequest(
            ManualSource,
            null,
            description,
            date == LabClock.Today() ? DateTimeOffset.UtcNow : LabClock.StartOfDayUtc(date).AddHours(MiddayHour),
            request.Lines.Select(l => new PostJournalLineInput(
                l.AccountCode.Trim(), l.Debit, l.Credit, l.DoctorId, l.CostCenterId,
                string.IsNullOrWhiteSpace(l.Memo) ? null : l.Memo.Trim())).ToList()), ct);
        await db.SaveChangesAsync(ct);
        return await GetAsync(entry.Id, ct);
    }

    public async Task<JournalEntryDto> ReverseManualAsync(Guid id, ReverseJournalRequest request, CancellationToken ct = default)
    {
        var original = await db.JournalEntries.AsNoTracking()
                           .Include(e => e.Lines).ThenInclude(l => l.LedgerAccount)
                           .FirstOrDefaultAsync(e => e.Id == id, ct)
                       ?? throw new NotFoundException(nameof(JournalEntry), id);
        if (original.SourceType != ManualSource)
            throw new DomainRuleException(
                "Only manual entries are reversed here. Reverse a payment, expense or invoice from its own screen.", "not_manual");
        if (await db.JournalEntries.AnyAsync(e => e.SourceType == ManualReversalSource && e.SourceId == id, ct))
            throw new ConflictException("This entry is already reversed.", "already_reversed");

        var reason = request.Reason?.Trim();
        var description = $"Reversal of {original.EntryNumber}" + (string.IsNullOrEmpty(reason) ? string.Empty : $": {reason}");
        var reversal = await accounting.PostJournalAsync(new PostJournalRequest(
            ManualReversalSource,
            original.Id,
            description.Length > MaxDescriptionLength ? description[..MaxDescriptionLength] : description,
            DateTimeOffset.UtcNow,
            original.Lines.Select(l => new PostJournalLineInput(
                l.LedgerAccount!.Code, l.Credit, l.Debit, l.DoctorId, l.CostCenterId, l.Memo)).ToList()), ct);
        await db.SaveChangesAsync(ct);
        return await GetAsync(reversal.Id, ct);
    }

    public async Task<LedgerDto> GetLedgerAsync(
        string accountCode, DateOnly? from, DateOnly? to, Guid? costCenterId, PagedQuery paging, CancellationToken ct = default)
    {
        var account = await db.LedgerAccounts.AsNoTracking().FirstOrDefaultAsync(a => a.Code == accountCode, ct)
                      ?? throw new NotFoundException(nameof(LedgerAccount), accountCode);
        if (from is { } f && to is { } t && f > t)
            throw new DomainRuleException("The start date is after the end date.", "invalid_range");

        var lines = db.JournalLines.AsNoTracking().Where(l => l.LedgerAccountId == account.Id);
        if (costCenterId is { } cc)
            lines = lines.Where(l => l.CostCenterId == cc);

        var opening = 0m;
        var period = lines;
        if (from is { } fromDay)
        {
            var fromUtc = LabClock.StartOfDayUtc(fromDay);
            opening = await lines.Where(l => l.JournalEntry!.EntryDateUtc < fromUtc).SumAsync(l => (decimal?)(l.Debit - l.Credit), ct) ?? 0m;
            period = period.Where(l => l.JournalEntry!.EntryDateUtc >= fromUtc);
        }
        if (to is { } toDay)
        {
            var toUtc = LabClock.StartOfDayUtc(toDay.AddDays(1));
            period = period.Where(l => l.JournalEntry!.EntryDateUtc < toUtc);
        }

        var totals = await period.GroupBy(_ => 1)
            .Select(g => new { Count = g.Count(), Debit = g.Sum(x => x.Debit), Credit = g.Sum(x => x.Credit) })
            .FirstOrDefaultAsync(ct);
        var ordered = period
            .OrderBy(l => l.JournalEntry!.EntryDateUtc)
            .ThenBy(l => l.JournalEntry!.EntryNumber)
            .ThenBy(l => l.Id);
        // Running balance at the top of this page: opening plus every earlier line in the period.
        var beforePage = paging.Skip == 0
            ? 0m
            : await ordered.Take(paging.Skip).SumAsync(l => (decimal?)(l.Debit - l.Credit), ct) ?? 0m;
        var pageRows = await ordered.Skip(paging.Skip).Take(paging.NormalizedPageSize)
            .Select(l => new
            {
                l.JournalEntryId,
                l.JournalEntry!.EntryNumber,
                l.JournalEntry.EntryDateUtc,
                l.JournalEntry.SourceType,
                l.JournalEntry.Description,
                l.Memo,
                l.Debit,
                l.Credit,
                l.DoctorId,
                CostCenterName = l.CostCenter != null ? l.CostCenter.Name : null,
            })
            .ToListAsync(ct);
        var doctorNames = await DoctorNamesAsync(pageRows.Select(r => r.DoctorId), ct);

        var balance = opening + beforePage;
        var items = pageRows.Select(r =>
        {
            balance += r.Debit - r.Credit;
            return new LedgerLineDto(
                r.JournalEntryId, r.EntryNumber, r.EntryDateUtc, r.SourceType, r.Description, r.Memo, r.Debit, r.Credit,
                balance, r.DoctorId is { } d ? doctorNames.GetValueOrDefault(d) : null, r.CostCenterName);
        }).ToList();

        var totalDebit = totals?.Debit ?? 0m;
        var totalCredit = totals?.Credit ?? 0m;
        return new LedgerDto(
            new LedgerAccountDto(account.Id, account.Code, account.NameAr, account.NameEn, account.AccountType, account.IsSystemAccount, account.IsActive),
            from, to, opening, totalDebit, totalCredit, opening + totalDebit - totalCredit,
            PagedResult<LedgerLineDto>.Create(items, paging.NormalizedPage, paging.NormalizedPageSize, totals?.Count ?? 0));
    }

    private async Task ValidateLinesAsync(IReadOnlyList<ManualJournalLineInput> lines, CancellationToken ct)
    {
        var codes = lines.Select(l => l.AccountCode.Trim()).Distinct().ToList();
        var accounts = await db.LedgerAccounts.AsNoTracking().Where(a => codes.Contains(a.Code)).ToDictionaryAsync(a => a.Code, ct);
        var doctorIds = lines.Where(l => l.DoctorId.HasValue).Select(l => l.DoctorId!.Value).Distinct().ToList();
        var knownDoctors = await db.Doctors.AsNoTracking().Where(d => doctorIds.Contains(d.Id)).Select(d => d.Id).ToListAsync(ct);
        var centerIds = lines.Where(l => l.CostCenterId.HasValue).Select(l => l.CostCenterId!.Value).Distinct().ToList();
        var activeCenters = await db.CostCenters.AsNoTracking().Where(c => centerIds.Contains(c.Id) && c.IsActive).Select(c => c.Id).ToListAsync(ct);

        foreach (var line in lines)
        {
            if (!accounts.TryGetValue(line.AccountCode.Trim(), out var account) || !account.IsActive)
                throw new DomainRuleException($"Account {line.AccountCode} does not exist or is retired.", "unknown_account");
            if (line.Memo is { Length: > MaxMemoLength })
                throw new DomainRuleException("A line note is up to 200 characters.", "invalid_memo");
            if (line.DoctorId is { } d && !knownDoctors.Contains(d))
                throw new NotFoundException(nameof(Doctor), d);
            // Receivable lines must name the doctor, or the doctor statements stop adding up.
            if (account.Code == SystemAccountCodes.AccountsReceivable && line.DoctorId is null)
                throw new DomainRuleException("Lines on doctors' receivables need a doctor.", "doctor_required");
            if (line.CostCenterId is { } c && !activeCenters.Contains(c))
                throw new DomainRuleException("The cost center does not exist or is inactive.", "invalid_cost_center");
        }
    }

    private async Task<Dictionary<Guid, string>> DoctorNamesAsync(IEnumerable<Guid?> ids, CancellationToken ct)
    {
        var list = ids.Where(i => i.HasValue).Select(i => i!.Value).Distinct().ToList();
        if (list.Count == 0) return [];
        return await db.Doctors.AsNoTracking().Where(d => list.Contains(d.Id)).ToDictionaryAsync(d => d.Id, d => d.FullNameAr, ct);
    }

    private async Task<List<JournalEntryDto>> LoadAsync(IReadOnlyCollection<Guid> ids, CancellationToken ct)
    {
        var entries = await db.JournalEntries.AsNoTracking()
            .Where(e => ids.Contains(e.Id))
            .Include(e => e.Lines).ThenInclude(l => l.LedgerAccount)
            .Include(e => e.Lines).ThenInclude(l => l.CostCenter)
            .AsSplitQuery()
            .ToListAsync(ct);
        var reversals = await db.JournalEntries.AsNoTracking()
            .Where(e => e.SourceType == ManualReversalSource && e.SourceId != null && ids.Contains(e.SourceId.Value))
            .Select(e => new { e.Id, Original = e.SourceId!.Value })
            .ToListAsync(ct);
        var doctorNames = await DoctorNamesAsync(entries.SelectMany(e => e.Lines).Select(l => l.DoctorId), ct);

        var byId = entries.ToDictionary(e => e.Id);
        return ids.Where(byId.ContainsKey).Select(id =>
        {
            var e = byId[id];
            return new JournalEntryDto(
                e.Id, e.EntryNumber, e.EntryDateUtc, e.SourceType, e.SourceId, e.Description,
                e.Lines.Sum(l => l.Debit),
                e.SourceType == ManualSource,
                reversals.FirstOrDefault(r => r.Original == e.Id)?.Id,
                e.SourceType == ManualReversalSource ? e.SourceId : null,
                e.Lines.OrderByDescending(l => l.Debit).ThenBy(l => l.LedgerAccount?.Code).Select(l => new JournalLineDto(
                    l.LedgerAccount?.Code ?? string.Empty,
                    l.LedgerAccount?.NameAr ?? string.Empty,
                    l.LedgerAccount?.NameEn ?? string.Empty,
                    l.Debit,
                    l.Credit,
                    l.DoctorId,
                    l.DoctorId is { } d ? doctorNames.GetValueOrDefault(d) : null,
                    l.CostCenterId,
                    l.CostCenter?.Name,
                    l.Memo)).ToList());
        }).ToList();
    }
}
