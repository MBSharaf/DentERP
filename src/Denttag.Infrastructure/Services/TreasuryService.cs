using Denttag.Application.Abstractions;
using Denttag.Application.Accounting;
using Denttag.Application.Common;
using Denttag.Domain.Entities;
using Denttag.Domain.Exceptions;
using Denttag.Infrastructure.Persistence;
using Denttag.Infrastructure.Persistence.Seeders;
using Microsoft.EntityFrameworkCore;

namespace Denttag.Infrastructure.Services;

/// <summary>
/// The lab's money accounts (cash drawer, wallets, bank): balances, moves between them, the balances
/// brought over at go-live, and the end-of-day cash count.
/// </summary>
public sealed class TreasuryService(
    AppDbContext db,
    ITenantContext tenantContext,
    ICurrentUser currentUser,
    IAccountingEngine accounting,
    ILabCacheService cache) : ITreasuryService
{
    public const string TransferSource = "TreasuryTransfer";
    public const string OpeningSource = "OpeningBalance";
    public const string CashOverShortSource = "CashOverShort";

    private static readonly string[] TreasuryCodes = [SystemAccountCodes.Cash, SystemAccountCodes.Wallets, SystemAccountCodes.Bank];

    public async Task<TreasuryOverviewDto> GetOverviewAsync(CancellationToken ct = default)
    {
        await EnsureAccountsAsync(ct);
        var accounts = await db.LedgerAccounts.AsNoTracking()
            .Where(a => TreasuryCodes.Contains(a.Code))
            .ToDictionaryAsync(a => a.Code, ct);
        var balances = await BalancesAsync(null, ct);

        var rows = SystemAccountCodes.TreasuryAccounts.Select(t =>
        {
            var code = SystemAccountCodes.ForTreasury(t);
            var acc = accounts[code];
            return new TreasuryBalanceDto(t, code, acc.NameAr, acc.NameEn, balances.GetValueOrDefault(code));
        }).ToList();

        var today = LabClock.Today();
        var lastClosed = await db.CashCloses.AsNoTracking()
            .OrderByDescending(c => c.BusinessDate)
            .Select(c => (DateOnly?)c.BusinessDate)
            .FirstOrDefaultAsync(ct);

        return new TreasuryOverviewDto(rows, Round(rows.Sum(r => r.Balance)), today, lastClosed == today, lastClosed);
    }

    public async Task<PagedResult<TreasuryMovementDto>> ListMovementsAsync(PagedQuery query, TreasuryAccount? account, CancellationToken ct = default)
    {
        var codes = account is { } a ? [SystemAccountCodes.ForTreasury(a)] : TreasuryCodes;
        var lines = db.JournalLines.AsNoTracking().Where(l => codes.Contains(l.LedgerAccount!.Code));

        var total = await lines.CountAsync(ct);
        var page = await lines
            .OrderByDescending(l => l.JournalEntry!.EntryDateUtc).ThenByDescending(l => l.JournalEntry!.EntryNumber)
            .Skip(query.Skip).Take(query.NormalizedPageSize)
            .Select(l => new
            {
                l.JournalEntryId, l.JournalEntry!.EntryNumber, l.JournalEntry.EntryDateUtc, l.JournalEntry.SourceType,
                l.JournalEntry.Description, l.LedgerAccount!.Code, l.Debit, l.Credit,
            })
            .ToListAsync(ct);

        var items = page.Select(x => new TreasuryMovementDto(
            x.JournalEntryId, x.EntryNumber, x.EntryDateUtc, x.SourceType, x.Description,
            TreasuryOf(x.Code), Round(x.Debit), Round(x.Credit))).ToList();
        return PagedResult<TreasuryMovementDto>.Create(items, query.NormalizedPage, query.NormalizedPageSize, total);
    }

    public async Task<TreasuryMovementDto> TransferAsync(TreasuryTransferRequest request, CancellationToken ct = default)
    {
        if (request.From == request.To)
            throw new DomainRuleException("Choose two different accounts to transfer between.", "same_account");
        var amount = Round(request.Amount);
        if (amount <= 0m)
            throw new DomainRuleException("The transfer amount must be more than zero.", "invalid_amount");
        var date = request.DateUtc ?? DateTimeOffset.UtcNow;
        if (date > DateTimeOffset.UtcNow.AddMinutes(5))
            throw new DomainRuleException("A transfer cannot be dated in the future.", "future_date");

        await EnsureAccountsAsync(ct);
        var fromCode = SystemAccountCodes.ForTreasury(request.From);
        var toCode = SystemAccountCodes.ForTreasury(request.To);
        var available = (await BalancesAsync(null, ct)).GetValueOrDefault(fromCode);
        if (available < amount)
            throw new DomainRuleException(
                $"The source account holds {available:N2} only; the transfer needs {amount:N2}.", "insufficient_balance");

        var notes = string.IsNullOrWhiteSpace(request.Notes) ? null : request.Notes.Trim();
        var entry = await accounting.PostJournalAsync(new PostJournalRequest(
            SourceType: TransferSource,
            SourceId: null,
            Description: $"Transfer {request.From} → {request.To}" + (notes is null ? "" : $": {notes}"),
            EntryDateUtc: date,
            Lines:
            [
                new(toCode, amount, 0m),
                new(fromCode, 0m, amount),
            ]), ct);

        await db.SaveChangesAsync(ct);
        await cache.InvalidateDashboardAsync(tenantContext.GetRequiredTenantId(), ct);
        return new TreasuryMovementDto(entry.Id, entry.EntryNumber, entry.EntryDateUtc, entry.SourceType, entry.Description, request.To, amount, 0m);
    }

    public async Task<OpeningBalancesDto> GetOpeningBalancesAsync(CancellationToken ct = default)
    {
        var opening = await OpeningTotalsAsync(ct);
        var openedAt = await db.JournalEntries.AsNoTracking()
            .Where(e => e.SourceType == OpeningSource)
            .OrderByDescending(e => e.EntryDateUtc)
            .Select(e => (DateTimeOffset?)e.EntryDateUtc)
            .FirstOrDefaultAsync(ct);
        var firstEntry = await db.JournalEntries.AsNoTracking()
            .Where(e => e.SourceType != OpeningSource)
            .OrderBy(e => e.EntryDateUtc)
            .Select(e => (DateTimeOffset?)e.EntryDateUtc)
            .FirstOrDefaultAsync(ct);
        return new OpeningBalancesDto(
            opening.GetValueOrDefault(SystemAccountCodes.Cash),
            opening.GetValueOrDefault(SystemAccountCodes.Wallets),
            opening.GetValueOrDefault(SystemAccountCodes.Bank),
            openedAt is { } o ? LabClock.ToLocalDate(o) : null,
            firstEntry is { } f ? LabClock.ToLocalDate(f) : LabClock.Today());
    }

    public async Task<OpeningBalancesDto> SetOpeningBalancesAsync(OpeningBalancesRequest request, CancellationToken ct = default)
    {
        if (request.Cash < 0m || request.Wallets < 0m || request.Bank < 0m)
            throw new DomainRuleException("Opening balances cannot be negative.", "invalid_amount");
        var startDate = request.StartDate ?? LabClock.Today();
        if (startDate > LabClock.Today())
            throw new DomainRuleException("The start date cannot be in the future.", "future_date");
        // The first moment of the start day, so the opening balance comes before that day's movements.
        var asOf = LabClock.StartOfDayUtc(startDate);

        await EnsureAccountsAsync(ct);
        var current = await OpeningTotalsAsync(ct);
        var wanted = new Dictionary<string, decimal>
        {
            [SystemAccountCodes.Cash] = Round(request.Cash),
            [SystemAccountCodes.Wallets] = Round(request.Wallets),
            [SystemAccountCodes.Bank] = Round(request.Bank),
        };

        // Post only the change, so saving the form twice never doubles a balance.
        var lines = new List<PostJournalLineInput>();
        foreach (var (code, amount) in wanted)
        {
            var delta = Round(amount - current.GetValueOrDefault(code));
            if (delta > 0m) lines.Add(new(code, delta, 0m));
            else if (delta < 0m) lines.Add(new(code, 0m, -delta));
        }
        var net = Round(lines.Sum(l => l.Debit - l.Credit));
        if (lines.Count > 0)
        {
            if (net > 0m) lines.Add(new(SystemAccountCodes.OpeningBalanceEquity, 0m, net));
            else if (net < 0m) lines.Add(new(SystemAccountCodes.OpeningBalanceEquity, -net, 0m));

            await accounting.PostJournalAsync(new PostJournalRequest(
                SourceType: OpeningSource,
                SourceId: null,
                Description: "Opening balances brought over at go-live",
                EntryDateUtc: asOf,
                Lines: lines), ct);
        }

        if (request.Doctors is { Count: > 0 } doctorInputs)
        {
            var ids = doctorInputs.Select(d => d.DoctorId).Distinct().ToList();
            var doctors = await db.Doctors.Where(d => ids.Contains(d.Id)).ToDictionaryAsync(d => d.Id, ct);
            foreach (var input in doctorInputs)
            {
                if (!doctors.TryGetValue(input.DoctorId, out var doctor))
                    throw new NotFoundException(nameof(Doctor), input.DoctorId);
                doctor.OpeningBalance = Round(input.Balance);
            }
        }

        await db.SaveChangesAsync(ct);
        await cache.InvalidateDashboardAsync(tenantContext.GetRequiredTenantId(), ct);
        return await GetOpeningBalancesAsync(ct);
    }

    public async Task<CashDayPreviewDto> PreviewCashDayAsync(DateOnly date, CancellationToken ct = default)
    {
        await EnsureAccountsAsync(ct);
        var close = await db.CashCloses.AsNoTracking().FirstOrDefaultAsync(c => c.BusinessDate == date, ct);
        var (opening, movements) = await CashDayAsync(date, ct);
        var cashIn = Round(movements.Sum(m => m.In));
        var cashOut = Round(movements.Sum(m => m.Out));
        return new CashDayPreviewDto(date, opening, cashIn, cashOut, Round(opening + cashIn - cashOut), movements,
            close is null ? null : Map(close));
    }

    public async Task<CashCloseDto> CloseCashDayAsync(CloseCashDayRequest request, CancellationToken ct = default)
    {
        if (request.Date > LabClock.Today())
            throw new DomainRuleException("A day can only be closed once it has started.", "future_date");
        if (request.CountedBalance < 0m)
            throw new DomainRuleException("The counted cash cannot be negative.", "invalid_amount");
        if (await db.CashCloses.AnyAsync(c => c.BusinessDate == request.Date, ct))
            throw new ConflictException("This day is already closed.", "already_closed");

        await EnsureAccountsAsync(ct);
        var tenantId = tenantContext.GetRequiredTenantId();
        var (opening, movements) = await CashDayAsync(request.Date, ct);
        var cashIn = Round(movements.Sum(m => m.In));
        var cashOut = Round(movements.Sum(m => m.Out));
        var expected = Round(opening + cashIn - cashOut);
        var counted = Round(request.CountedBalance);
        var difference = Round(counted - expected);
        var notes = string.IsNullOrWhiteSpace(request.Notes) ? null : request.Notes.Trim();

        var close = new CashClose
        {
            TenantId = tenantId,
            BusinessDate = request.Date,
            OpeningBalance = opening,
            CashIn = cashIn,
            CashOut = cashOut,
            ExpectedBalance = expected,
            CountedBalance = counted,
            Difference = difference,
            Notes = notes,
            ClosedByUserId = currentUser.UserId ?? Guid.Empty,
            ClosedByName = currentUser.FullName,
        };

        if (difference != 0m)
        {
            // Date the correction inside the closed day so later days open from the counted amount.
            var endOfDay = LabClock.StartOfDayUtc(request.Date.AddDays(1)).AddSeconds(-1);
            var when = endOfDay < DateTimeOffset.UtcNow ? endOfDay : DateTimeOffset.UtcNow;
            var amount = Math.Abs(difference);
            var entry = await accounting.PostJournalAsync(new PostJournalRequest(
                SourceType: CashOverShortSource,
                SourceId: close.Id,
                Description: $"Cash count {request.Date:yyyy-MM-dd}: {(difference > 0m ? "overage" : "shortage")} of {amount:N2}",
                EntryDateUtc: when,
                Lines: difference > 0m
                    ? [new(SystemAccountCodes.Cash, amount, 0m), new(SystemAccountCodes.CashOverShort, 0m, amount)]
                    : [new(SystemAccountCodes.CashOverShort, amount, 0m), new(SystemAccountCodes.Cash, 0m, amount)]), ct);
            close.AdjustmentJournalEntryId = entry.Id;
        }

        db.CashCloses.Add(close);
        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateException)
        {
            throw new ConflictException("This day is already closed.", "already_closed");
        }
        await cache.InvalidateDashboardAsync(tenantId, ct);
        return Map(close);
    }

    public async Task<PagedResult<CashCloseDto>> ListCashClosesAsync(PagedQuery query, CancellationToken ct = default)
    {
        var total = await db.CashCloses.CountAsync(ct);
        var rows = await db.CashCloses.AsNoTracking()
            .OrderByDescending(c => c.BusinessDate)
            .Skip(query.Skip).Take(query.NormalizedPageSize)
            .ToListAsync(ct);
        return PagedResult<CashCloseDto>.Create(rows.Select(Map).ToList(), query.NormalizedPage, query.NormalizedPageSize, total);
    }

    private async Task<(decimal Opening, List<TreasuryMovementDto> Movements)> CashDayAsync(DateOnly date, CancellationToken ct)
    {
        var start = LabClock.StartOfDayUtc(date);
        var end = LabClock.StartOfDayUtc(date.AddDays(1));
        var cashLines = db.JournalLines.AsNoTracking().Where(l => l.LedgerAccount!.Code == SystemAccountCodes.Cash);

        var opening = Round(await cashLines
            .Where(l => l.JournalEntry!.EntryDateUtc < start)
            .SumAsync(l => (decimal?)(l.Debit - l.Credit), ct) ?? 0m);

        var day = await cashLines
            .Where(l => l.JournalEntry!.EntryDateUtc >= start && l.JournalEntry.EntryDateUtc < end
                        && l.JournalEntry.SourceType != CashOverShortSource)
            .OrderBy(l => l.JournalEntry!.EntryDateUtc)
            .Select(l => new
            {
                l.JournalEntryId, l.JournalEntry!.EntryNumber, l.JournalEntry.EntryDateUtc, l.JournalEntry.SourceType,
                l.JournalEntry.Description, l.Debit, l.Credit,
            })
            .ToListAsync(ct);

        return (opening, day.Select(x => new TreasuryMovementDto(
            x.JournalEntryId, x.EntryNumber, x.EntryDateUtc, x.SourceType, x.Description,
            TreasuryAccount.Cash, Round(x.Debit), Round(x.Credit))).ToList());
    }

    private async Task<Dictionary<string, decimal>> BalancesAsync(DateTimeOffset? beforeUtc, CancellationToken ct)
    {
        var lines = db.JournalLines.AsNoTracking().Where(l => TreasuryCodes.Contains(l.LedgerAccount!.Code));
        if (beforeUtc is { } b) lines = lines.Where(l => l.JournalEntry!.EntryDateUtc < b);
        var sums = await lines
            .GroupBy(l => l.LedgerAccount!.Code)
            .Select(g => new { Code = g.Key, Net = g.Sum(x => x.Debit - x.Credit) })
            .ToListAsync(ct);
        return sums.ToDictionary(x => x.Code, x => Round(x.Net));
    }

    private async Task<Dictionary<string, decimal>> OpeningTotalsAsync(CancellationToken ct)
    {
        var sums = await db.JournalLines.AsNoTracking()
            .Where(l => l.JournalEntry!.SourceType == OpeningSource && TreasuryCodes.Contains(l.LedgerAccount!.Code))
            .GroupBy(l => l.LedgerAccount!.Code)
            .Select(g => new { Code = g.Key, Net = g.Sum(x => x.Debit - x.Credit) })
            .ToListAsync(ct);
        return sums.ToDictionary(x => x.Code, x => Round(x.Net));
    }

    private async Task EnsureAccountsAsync(CancellationToken ct)
    {
        var count = await db.LedgerAccounts.CountAsync(ct);
        if (count < DefaultChartOfAccountsSeeder.StandardAccounts.Length)
            await new DefaultChartOfAccountsSeeder(db).SeedAsync(tenantContext.GetRequiredTenantId(), ct);
    }

    private static TreasuryAccount TreasuryOf(string code) => code switch
    {
        SystemAccountCodes.Cash => TreasuryAccount.Cash,
        SystemAccountCodes.Wallets => TreasuryAccount.Wallets,
        _ => TreasuryAccount.Bank,
    };

    private static CashCloseDto Map(CashClose c) => new(
        c.Id, c.BusinessDate, c.OpeningBalance, c.CashIn, c.CashOut, c.ExpectedBalance,
        c.CountedBalance, c.Difference, c.Notes, c.ClosedByName, c.CreatedAtUtc);

    private static decimal Round(decimal v) => decimal.Round(v, 5, MidpointRounding.AwayFromZero);
}
