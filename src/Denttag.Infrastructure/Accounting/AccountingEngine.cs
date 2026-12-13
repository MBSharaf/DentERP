using Denttag.Application.Common;
using Denttag.Application.Abstractions;
using Denttag.Application.Accounting;
using Denttag.Domain.Entities;
using Denttag.Domain.Exceptions;
using Denttag.Infrastructure.Persistence;
using Denttag.Infrastructure.Persistence.Seeders;
using Microsoft.EntityFrameworkCore;

namespace Denttag.Infrastructure.Accounting;

public sealed class AccountingEngine(
    AppDbContext db,
    ITenantContext tenantContext,
    ICurrentUser currentUser,
    ITenantSequenceGenerator sequences) : IAccountingEngine
{
    public async Task<JournalEntry> PostJournalAsync(PostJournalRequest request, CancellationToken ct = default)
    {
        var tenantId = tenantContext.GetRequiredTenantId();

        var nonZeroLines = request.Lines
            .Where(l => l.Debit != 0m || l.Credit != 0m)
            .Select(l => new PostJournalLineInput(
                l.AccountCode,
                decimal.Round(l.Debit, 5, MidpointRounding.AwayFromZero),
                decimal.Round(l.Credit, 5, MidpointRounding.AwayFromZero),
                l.DoctorId,
                l.CostCenterId,
                string.IsNullOrWhiteSpace(l.Memo) ? null : l.Memo.Trim()))
            .ToList();

        if (nonZeroLines.Count < 2)
            throw new DomainRuleException("A journal entry requires at least two non-zero lines.", "invalid_journal");

        if (nonZeroLines.Any(l => l.Debit < 0m || l.Credit < 0m || (l.Debit > 0m && l.Credit > 0m)))
            throw new DomainRuleException("Each journal line must have either a positive Debit or a positive Credit.", "invalid_journal_line");

        var sumDebit = decimal.Round(nonZeroLines.Sum(l => l.Debit), 5, MidpointRounding.AwayFromZero);
        var sumCredit = decimal.Round(nonZeroLines.Sum(l => l.Credit), 5, MidpointRounding.AwayFromZero);

        if (sumDebit != sumCredit)
            throw new UnbalancedJournalException(sumDebit, sumCredit);

        var entryDateUtc = request.EntryDateUtc == default ? DateTimeOffset.UtcNow : request.EntryDateUtc;
        var lockedThrough = await db.Laboratories.AsNoTracking()
            .Where(l => l.Id == tenantId)
            .Select(l => l.BooksLockedThroughDate)
            .FirstOrDefaultAsync(ct);
        if (lockedThrough is { } locked && LabClock.ToLocalDate(entryDateUtc) <= locked)
            throw new DomainRuleException(
                $"The books are locked through {locked:yyyy-MM-dd}. Date the entry after that day, or ask the lab owner to reopen the period.",
                "period_locked");

        // Ensure standard accounts exist for tenant
        var accounts = await db.LedgerAccounts
            .Where(a => a.TenantId == tenantId)
            .ToDictionaryAsync(a => a.Code, ct);

        // Seed by code, not by count: a lab's own accounts must not hide a missing standard one.
        if (DefaultChartOfAccountsSeeder.StandardAccounts.Any(s => !accounts.ContainsKey(s.Code)))
        {
            var seeder = new DefaultChartOfAccountsSeeder(db);
            await seeder.SeedAsync(tenantId, ct);
            accounts = await db.LedgerAccounts
                .Where(a => a.TenantId == tenantId)
                .ToDictionaryAsync(a => a.Code, ct);
        }

        var seq = await sequences.NextJournalAsync(tenantId, ct);
        var entry = new JournalEntry
        {
            TenantId = tenantId,
            EntryNumber = $"JE-{DateTimeOffset.UtcNow.Year}-{seq:D6}",
            EntryDateUtc = entryDateUtc,
            SourceType = request.SourceType,
            SourceId = request.SourceId,
            Description = request.Description.Trim(),
            CreatedByUserId = currentUser.UserId ?? Guid.Empty,
        };

        foreach (var line in nonZeroLines)
        {
            if (!accounts.TryGetValue(line.AccountCode, out var account))
                throw new NotFoundException(nameof(LedgerAccount), line.AccountCode);

            entry.Lines.Add(new JournalLine
            {
                TenantId = tenantId,
                LedgerAccountId = account.Id,
                DoctorId = line.DoctorId,
                Debit = line.Debit,
                Credit = line.Credit,
                CostCenterId = line.CostCenterId,
                Memo = line.Memo,
            });
        }

        db.JournalEntries.Add(entry);
        return entry;
    }
}
