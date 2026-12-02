using DentERP.Application.Abstractions;
using DentERP.Application.Accounting;
using DentERP.Domain.Entities;
using DentERP.Domain.Exceptions;
using DentERP.Infrastructure.Persistence;
using DentERP.Infrastructure.Persistence.Seeders;
using Microsoft.EntityFrameworkCore;

namespace DentERP.Infrastructure.Accounting;

public sealed class AccountingEngine(
    AppDbContext db,
    ITenantContext tenantContext,
    ICurrentUser currentUser) : IAccountingEngine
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
                l.DoctorId))
            .ToList();

        if (nonZeroLines.Count < 2)
            throw new DomainRuleException("A journal entry requires at least two non-zero lines.", "invalid_journal");

        if (nonZeroLines.Any(l => l.Debit < 0m || l.Credit < 0m || (l.Debit > 0m && l.Credit > 0m)))
            throw new DomainRuleException("Each journal line must have either a positive Debit or a positive Credit.", "invalid_journal_line");

        var sumDebit = decimal.Round(nonZeroLines.Sum(l => l.Debit), 5, MidpointRounding.AwayFromZero);
        var sumCredit = decimal.Round(nonZeroLines.Sum(l => l.Credit), 5, MidpointRounding.AwayFromZero);

        if (sumDebit != sumCredit)
            throw new UnbalancedJournalException(sumDebit, sumCredit);

        // Ensure standard accounts exist for tenant
        var accounts = await db.LedgerAccounts
            .Where(a => a.TenantId == tenantId)
            .ToDictionaryAsync(a => a.Code, ct);

        if (accounts.Count < DefaultChartOfAccountsSeeder.StandardAccounts.Length)
        {
            var seeder = new DefaultChartOfAccountsSeeder(db);
            await seeder.SeedAsync(tenantId, ct);
            accounts = await db.LedgerAccounts
                .Where(a => a.TenantId == tenantId)
                .ToDictionaryAsync(a => a.Code, ct);
        }

        var lab = await db.Laboratories.FirstOrDefaultAsync(l => l.Id == tenantId, ct)
                  ?? throw new NotFoundException(nameof(Laboratory), tenantId);

        var seq = lab.NextJournalNumber++;
        var entry = new JournalEntry
        {
            TenantId = tenantId,
            EntryNumber = $"JE-{DateTimeOffset.UtcNow.Year}-{seq:D6}",
            EntryDateUtc = request.EntryDateUtc == default ? DateTimeOffset.UtcNow : request.EntryDateUtc,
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
            });
        }

        db.JournalEntries.Add(entry);
        return entry;
    }
}
