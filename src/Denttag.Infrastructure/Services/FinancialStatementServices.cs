using Denttag.Application.Abstractions;
using Denttag.Application.Accounting;
using Denttag.Application.Common;
using Denttag.Domain.Entities;
using Denttag.Domain.Exceptions;
using Denttag.Infrastructure.Persistence;
using Denttag.Infrastructure.Persistence.Seeders;
using Microsoft.EntityFrameworkCore;

namespace Denttag.Infrastructure.Services;

/// <summary>Fixed assets: purchase, monthly straight-line depreciation, and disposal.</summary>
public sealed class FixedAssetService(AppDbContext db, ITenantContext tenantContext, IAccountingEngine accounting) : IFixedAssetService
{
    public const string DepreciationSource = "Depreciation";
    private const int MaxNameLength = 160;
    private const int MaxCategoryLength = 80;
    private const int MaxNotesLength = 400;
    private const int MaxLifeMonths = 600;
    private const int MiddayHour = 12;
    private const int MoneyDecimals = 2;

    public async Task<PagedResult<FixedAssetDto>> ListAsync(PagedQuery query, bool includeDisposed, CancellationToken ct = default)
    {
        var q = db.FixedAssets.AsNoTracking();
        if (!includeDisposed) q = q.Where(a => !a.IsDisposed);
        var total = await q.CountAsync(ct);
        var items = await q.OrderBy(a => a.IsDisposed).ThenByDescending(a => a.PurchaseDate).ThenBy(a => a.Name)
            .Skip(query.Skip).Take(query.NormalizedPageSize).ToListAsync(ct);
        return PagedResult<FixedAssetDto>.Create(items.Select(Map).ToList(), query.NormalizedPage, query.NormalizedPageSize, total);
    }

    public async Task<FixedAssetDto> CreateAsync(CreateFixedAssetRequest request, CancellationToken ct = default)
    {
        var name = request.Name?.Trim() ?? string.Empty;
        if (name.Length == 0 || name.Length > MaxNameLength)
            throw new DomainRuleException("The asset needs a name of up to 160 characters.", "invalid_name");
        if (request.Category is { Length: > MaxCategoryLength } || request.Notes is { Length: > MaxNotesLength })
            throw new DomainRuleException("The category or notes are too long.", "invalid_text");
        var cost = Money(request.Cost);
        var salvage = Money(request.SalvageValue);
        if (cost <= 0m || salvage < 0m || salvage >= cost)
            throw new DomainRuleException("The cost must be positive and the salvage value below it.", "invalid_amount");
        if (request.UsefulLifeMonths is < 1 or > MaxLifeMonths)
            throw new DomainRuleException("The useful life is between 1 and 600 months.", "invalid_useful_life");

        var today = LabClock.Today();
        if (request.PurchaseDate > today)
            throw new DomainRuleException("The purchase date cannot be in the future.", "future_date");

        var ownedBefore = request.Funding == AssetFunding.OwnedBefore;
        var openingAccumulated = ownedBefore ? Money(request.OpeningAccumulatedDepreciation) : 0m;
        if (openingAccumulated < 0m || openingAccumulated > cost - salvage)
            throw new DomainRuleException("The depreciation already taken cannot exceed cost minus salvage.", "invalid_amount");
        // An asset owned before Denttag enters the books on the opening day; a bought one on its purchase day.
        var bookedOn = ownedBefore ? request.OpeningDate ?? today : request.PurchaseDate;
        if (bookedOn > today || bookedOn < request.PurchaseDate)
            throw new DomainRuleException("The opening day must be between the purchase day and today.", "invalid_date");

        var asset = new FixedAsset
        {
            TenantId = tenantContext.GetRequiredTenantId(),
            Name = name,
            Category = string.IsNullOrWhiteSpace(request.Category) ? null : request.Category.Trim(),
            Notes = string.IsNullOrWhiteSpace(request.Notes) ? null : request.Notes.Trim(),
            PurchaseDate = request.PurchaseDate,
            Cost = cost,
            SalvageValue = salvage,
            UsefulLifeMonths = request.UsefulLifeMonths,
            Funding = request.Funding,
            AccumulatedDepreciation = openingAccumulated,
            // Depreciation starts with the month the asset enters the books.
            DepreciatedThrough = MonthStart(bookedOn).AddDays(-1),
        };
        db.FixedAssets.Add(asset);

        List<PostJournalLineInput> lines = [new(SystemAccountCodes.FixedAssets, cost, 0m)];
        if (openingAccumulated > 0m)
            lines.Add(new(SystemAccountCodes.AccumulatedDepreciation, 0m, openingAccumulated));
        lines.Add(new(FundingAccount(request.Funding), 0m, cost - openingAccumulated));

        await accounting.PostJournalAsync(new PostJournalRequest(
            "FixedAssetPurchase", asset.Id, $"Fixed asset: {name}", DateOn(bookedOn), lines), ct);
        await db.SaveChangesAsync(ct);
        return Map(asset);
    }

    public async Task<DepreciationRunDto> RunDepreciationAsync(RunDepreciationRequest request, CancellationToken ct = default)
    {
        var today = LabClock.Today();
        if (MonthStart(request.ThroughDate) > MonthStart(today))
            throw new DomainRuleException("Depreciation can run up to the current month.", "future_date");
        var through = MonthEnd(request.ThroughDate);

        var assets = await db.FixedAssets.Where(a => !a.IsDisposed && a.DepreciatedThrough < through).ToListAsync(ct);
        var months = new List<DepreciationMonthDto>();
        if (assets.Count == 0) return new DepreciationRunDto(months, 0m);

        var first = assets.Min(a => a.DepreciatedThrough).AddDays(1);
        for (var monthEnd = MonthEnd(first); monthEnd <= through; monthEnd = MonthEnd(monthEnd.AddDays(1)))
        {
            var total = 0m;
            foreach (var asset in assets.Where(a => a.DepreciatedThrough < monthEnd))
            {
                total += TakeMonth(asset);
                asset.DepreciatedThrough = monthEnd;
            }
            if (total <= 0m) continue;

            var entry = await accounting.PostJournalAsync(new PostJournalRequest(
                DepreciationSource, null, $"Depreciation for {monthEnd:yyyy-MM}", DateOn(monthEnd, today),
                [
                    new(SystemAccountCodes.DepreciationExpense, total, 0m),
                    new(SystemAccountCodes.AccumulatedDepreciation, 0m, total),
                ]), ct);
            months.Add(new DepreciationMonthDto(monthEnd, total, entry.EntryNumber));
        }

        await db.SaveChangesAsync(ct);
        return new DepreciationRunDto(months, months.Sum(m => m.Amount));
    }

    public async Task<FixedAssetDto> DisposeAsync(Guid id, DisposeFixedAssetRequest request, CancellationToken ct = default)
    {
        var asset = await db.FixedAssets.FirstOrDefaultAsync(a => a.Id == id, ct)
                    ?? throw new NotFoundException(nameof(FixedAsset), id);
        if (asset.IsDisposed)
            throw new ConflictException("This asset is already disposed of.", "already_disposed");
        var today = LabClock.Today();
        var date = request.Date ?? today;
        if (date > today)
            throw new DomainRuleException("The disposal date cannot be in the future.", "future_date");
        if (date < asset.PurchaseDate)
            throw new DomainRuleException("An asset cannot be disposed of before it was bought.", "invalid_date");
        var proceeds = Money(request.Proceeds);
        if (proceeds < 0m)
            throw new DomainRuleException("The sale price cannot be negative.", "invalid_amount");

        // Catch up depreciation through the month before the disposal.
        var catchUp = 0m;
        var lastFullMonth = MonthStart(date).AddDays(-1);
        while (asset.DepreciatedThrough < lastFullMonth)
        {
            catchUp += TakeMonth(asset);
            asset.DepreciatedThrough = MonthEnd(asset.DepreciatedThrough.AddDays(1));
        }

        var bookValue = asset.Cost - asset.AccumulatedDepreciation;
        var gain = proceeds - bookValue;
        List<PostJournalLineInput> lines = [];
        if (catchUp > 0m)
        {
            lines.Add(new(SystemAccountCodes.DepreciationExpense, catchUp, 0m));
            lines.Add(new(SystemAccountCodes.AccumulatedDepreciation, 0m, catchUp));
        }
        if (proceeds > 0m)
            lines.Add(new(SystemAccountCodes.ForTreasury(request.ReceivedInto), proceeds, 0m));
        if (asset.AccumulatedDepreciation > 0m)
            lines.Add(new(SystemAccountCodes.AccumulatedDepreciation, asset.AccumulatedDepreciation, 0m));
        lines.Add(new(SystemAccountCodes.FixedAssets, 0m, asset.Cost));
        if (gain > 0m)
            lines.Add(new(SystemAccountCodes.AssetDisposalGainLoss, 0m, gain));
        else if (gain < 0m)
            lines.Add(new(SystemAccountCodes.AssetDisposalGainLoss, -gain, 0m));

        asset.IsDisposed = true;
        asset.DisposedOn = date;
        asset.DisposalProceeds = proceeds;
        await accounting.PostJournalAsync(new PostJournalRequest(
            "FixedAssetDisposal", asset.Id, $"Disposal of {asset.Name}", DateOn(date, today), lines), ct);
        await db.SaveChangesAsync(ct);
        return Map(asset);
    }

    /// <summary>One month of straight-line depreciation, never past cost minus salvage; adds it to the asset.</summary>
    private static decimal TakeMonth(FixedAsset asset)
    {
        var remaining = asset.Cost - asset.SalvageValue - asset.AccumulatedDepreciation;
        var amount = Math.Min(Monthly(asset), remaining);
        if (amount <= 0m) return 0m;
        asset.AccumulatedDepreciation += amount;
        return amount;
    }

    private static decimal Monthly(FixedAsset a) =>
        decimal.Round((a.Cost - a.SalvageValue) / a.UsefulLifeMonths, MoneyDecimals, MidpointRounding.AwayFromZero);

    private static string FundingAccount(AssetFunding funding) => funding switch
    {
        AssetFunding.Cash => SystemAccountCodes.Cash,
        AssetFunding.Wallets => SystemAccountCodes.Wallets,
        AssetFunding.Bank => SystemAccountCodes.Bank,
        AssetFunding.OnCredit => SystemAccountCodes.AccountsPayable,
        AssetFunding.OwnedBefore => SystemAccountCodes.OpeningBalanceEquity,
        _ => throw new DomainRuleException("Unknown funding source.", "invalid_funding"),
    };

    private static decimal Money(decimal value) => decimal.Round(value, MoneyDecimals, MidpointRounding.AwayFromZero);
    private static DateOnly MonthStart(DateOnly d) => new(d.Year, d.Month, 1);
    private static DateOnly MonthEnd(DateOnly d) => MonthStart(d).AddMonths(1).AddDays(-1);

    /// <summary>Midday on a lab-local day; for today (or a month that has not ended), now.</summary>
    private static DateTimeOffset DateOn(DateOnly day, DateOnly? today = null)
    {
        var t = today ?? LabClock.Today();
        return day >= t ? DateTimeOffset.UtcNow : LabClock.StartOfDayUtc(day).AddHours(MiddayHour);
    }

    private static FixedAssetDto Map(FixedAsset a)
    {
        var depreciable = a.Cost - a.SalvageValue;
        return new FixedAssetDto(
            a.Id, a.Name, a.Category, a.PurchaseDate, a.Cost, a.SalvageValue, a.UsefulLifeMonths, a.Funding,
            Monthly(a), a.AccumulatedDepreciation, a.Cost - a.AccumulatedDepreciation, a.DepreciatedThrough,
            a.AccumulatedDepreciation >= depreciable, a.IsDisposed, a.DisposedOn, a.DisposalProceeds, a.Notes);
    }
}

/// <summary>The balance sheet and the year-end close.</summary>
public sealed class FinancialStatementService(
    AppDbContext db,
    ITenantContext tenantContext,
    ICurrentUser currentUser,
    IAccountingEngine accounting) : IFinancialStatementService
{
    public const string YearCloseSource = "YearClose";
    private const decimal BalanceTolerance = 0.01m;
    private const int LastHourOfDay = 23;

    public async Task<BalanceSheetDto> GetBalanceSheetAsync(DateOnly? asOf, CancellationToken ct = default)
    {
        await new DefaultChartOfAccountsSeeder(db).SeedAsync(tenantContext.GetRequiredTenantId(), ct);
        var day = asOf ?? LabClock.Today();
        var endUtc = LabClock.StartOfDayUtc(day.AddDays(1));

        var sums = await db.JournalLines.AsNoTracking()
            .Where(l => l.JournalEntry!.EntryDateUtc < endUtc)
            .GroupBy(l => l.LedgerAccountId)
            .Select(g => new { AccountId = g.Key, Net = g.Sum(x => x.Debit - x.Credit) })
            .ToDictionaryAsync(x => x.AccountId, x => x.Net, ct);
        var accounts = await db.LedgerAccounts.AsNoTracking().OrderBy(a => a.Code).ToListAsync(ct);

        List<BalanceSheetLineDto> Section(AccountType type, int sign) => accounts
            .Where(a => a.AccountType == type && sums.TryGetValue(a.Id, out var n) && n != 0m)
            .Select(a => new BalanceSheetLineDto(a.Code, a.NameAr, a.NameEn, sign * sums[a.Id]))
            .ToList();

        var assets = Section(AccountType.Asset, 1);
        var liabilities = Section(AccountType.Liability, -1);
        var equity = Section(AccountType.Equity, -1);
        // Revenue minus expenses not yet closed into retained earnings.
        var earnings = -accounts
            .Where(a => a.AccountType is AccountType.Revenue or AccountType.Expense)
            .Sum(a => sums.GetValueOrDefault(a.Id));

        var totalAssets = assets.Sum(l => l.Amount);
        var totalLiabilities = liabilities.Sum(l => l.Amount);
        var totalEquity = equity.Sum(l => l.Amount);
        return new BalanceSheetDto(
            day, assets, liabilities, equity, totalAssets, totalLiabilities, totalEquity, earnings,
            Math.Abs(totalAssets - totalLiabilities - totalEquity - earnings) < BalanceTolerance);
    }

    public async Task<IReadOnlyList<ClosedYearDto>> ListClosedYearsAsync(CancellationToken ct = default)
    {
        var entries = await db.JournalEntries.AsNoTracking()
            .Where(e => e.SourceType == YearCloseSource)
            .Include(e => e.Lines).ThenInclude(l => l.LedgerAccount)
            .OrderByDescending(e => e.EntryDateUtc)
            .ToListAsync(ct);
        return entries.Select(ToDto).ToList();
    }

    public async Task<ClosedYearDto> CloseYearAsync(CloseYearRequest request, CancellationToken ct = default)
    {
        var yearEnd = new DateOnly(request.Year, 12, 31);
        if (yearEnd >= LabClock.Today())
            throw new DomainRuleException("A year can be closed once it has ended.", "year_not_ended");

        var startUtc = LabClock.StartOfDayUtc(new DateOnly(request.Year, 1, 1));
        var endUtc = LabClock.StartOfDayUtc(yearEnd.AddDays(1));
        if (await db.JournalEntries.AnyAsync(e => e.SourceType == YearCloseSource && e.EntryDateUtc >= startUtc && e.EntryDateUtc < endUtc, ct))
            throw new ConflictException($"{request.Year} is already closed.", "year_already_closed");

        var balances = await db.JournalLines.AsNoTracking()
            .Where(l => l.JournalEntry!.EntryDateUtc >= startUtc && l.JournalEntry.EntryDateUtc < endUtc
                        && (l.LedgerAccount!.AccountType == AccountType.Revenue || l.LedgerAccount.AccountType == AccountType.Expense))
            .GroupBy(l => l.LedgerAccount!.Code)
            .Select(g => new { Code = g.Key, Net = g.Sum(x => x.Debit - x.Credit) })
            .ToListAsync(ct);
        var open = balances.Where(b => b.Net != 0m).ToList();
        if (open.Count == 0)
            throw new DomainRuleException($"There is no revenue or expense in {request.Year} to close.", "nothing_to_close");

        // Every revenue and expense account goes back to zero; the difference is the year's profit.
        var lines = open.Select(b => b.Net > 0m
            ? new PostJournalLineInput(b.Code, 0m, b.Net)
            : new PostJournalLineInput(b.Code, -b.Net, 0m)).ToList();
        var netIncome = -open.Sum(b => b.Net);
        lines.Add(netIncome >= 0m
            ? new PostJournalLineInput(SystemAccountCodes.RetainedEarnings, 0m, netIncome)
            : new PostJournalLineInput(SystemAccountCodes.RetainedEarnings, -netIncome, 0m));

        var entry = await accounting.PostJournalAsync(new PostJournalRequest(
            YearCloseSource, null, $"Closing of {request.Year}", LabClock.StartOfDayUtc(yearEnd).AddHours(LastHourOfDay), lines), ct);

        if (request.LockBooks)
        {
            var lab = await db.Laboratories.FirstAsync(l => l.Id == tenantContext.GetRequiredTenantId(), ct);
            if (lab.BooksLockedThroughDate is null || lab.BooksLockedThroughDate < yearEnd)
            {
                lab.BooksLockedThroughDate = yearEnd;
                lab.BooksLockedAtUtc = DateTimeOffset.UtcNow;
                lab.BooksLockedByName = currentUser.FullName;
            }
        }

        await db.SaveChangesAsync(ct);
        return new ClosedYearDto(request.Year, entry.Id, entry.EntryNumber, netIncome, DateTimeOffset.UtcNow);
    }

    private static ClosedYearDto ToDto(JournalEntry e)
    {
        var retained = e.Lines.Where(l => l.LedgerAccount?.Code == SystemAccountCodes.RetainedEarnings).Sum(l => l.Credit - l.Debit);
        return new ClosedYearDto(LabClock.ToLocalDate(e.EntryDateUtc).Year, e.Id, e.EntryNumber, retained, e.CreatedAtUtc);
    }
}
