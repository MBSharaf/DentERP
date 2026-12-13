using Denttag.Application.Common;
using Denttag.Domain.Entities;

namespace Denttag.Application.Accounting;

public sealed record LedgerAccountDto(
    Guid Id,
    string Code,
    string NameAr,
    string NameEn,
    AccountType AccountType,
    bool IsSystemAccount,
    bool IsActive);

/// <summary>
/// A lab-defined account. Codes are four digits; the first digit follows the account type
/// (1 assets, 2 liabilities, 3 equity, 4 revenue, 5 expenses), as in the standard chart.
/// </summary>
public sealed record CreateLedgerAccountRequest(string Code, string NameAr, string? NameEn, AccountType AccountType);

public sealed record UpdateLedgerAccountRequest(string NameAr, string? NameEn, bool IsActive);

public sealed record CostCenterDto(Guid Id, string Code, string Name, bool IsActive);

public sealed record UpsertCostCenterRequest(string Code, string Name, bool IsActive = true);

/// <summary>Revenue and expenses per cost center for a period. A null id is the untagged remainder.</summary>
public sealed record CostCenterReportRowDto(Guid? CostCenterId, string Code, string Name, decimal Revenue, decimal Expenses, decimal Net);

public sealed record CostCenterReportDto(DateOnly From, DateOnly To, IReadOnlyList<CostCenterReportRowDto> Rows);

public sealed record ManualJournalLineInput(
    string AccountCode,
    decimal Debit,
    decimal Credit,
    Guid? DoctorId = null,
    Guid? CostCenterId = null,
    string? Memo = null);

/// <summary>A manual journal entry dated on a lab-local day (today if omitted). Debits must equal credits.</summary>
public sealed record CreateManualJournalRequest(string Description, IReadOnlyList<ManualJournalLineInput> Lines, DateOnly? Date = null);

public sealed record ReverseJournalRequest(string? Reason);

public sealed record JournalLineDto(
    string AccountCode,
    string AccountNameAr,
    string AccountNameEn,
    decimal Debit,
    decimal Credit,
    Guid? DoctorId,
    string? DoctorName,
    Guid? CostCenterId,
    string? CostCenterName,
    string? Memo);

/// <summary>
/// A journal entry with its lines. ReversedByEntryId is set when a later entry reverses this one;
/// ReversesEntryId when this entry is itself a reversal.
/// </summary>
public sealed record JournalEntryDto(
    Guid Id,
    string EntryNumber,
    DateTimeOffset EntryDateUtc,
    string SourceType,
    Guid? SourceId,
    string Description,
    decimal Total,
    bool IsManual,
    Guid? ReversedByEntryId,
    Guid? ReversesEntryId,
    IReadOnlyList<JournalLineDto> Lines);

public sealed record JournalListQuery(DateOnly? From = null, DateOnly? To = null, string? SourceType = null, string? Search = null);

public sealed record LedgerLineDto(
    Guid JournalEntryId,
    string EntryNumber,
    DateTimeOffset EntryDateUtc,
    string SourceType,
    string Description,
    string? Memo,
    decimal Debit,
    decimal Credit,
    decimal Balance,
    string? DoctorName,
    string? CostCenterName);

/// <summary>
/// One account's movements over a period, oldest first, with a running balance (debit minus credit).
/// OpeningBalance is everything before From; ClosingBalance includes the whole period.
/// </summary>
public sealed record LedgerDto(
    LedgerAccountDto Account,
    DateOnly? From,
    DateOnly? To,
    decimal OpeningBalance,
    decimal TotalDebit,
    decimal TotalCredit,
    decimal ClosingBalance,
    PagedResult<LedgerLineDto> Lines);

public interface IChartOfAccountsService
{
    Task<IReadOnlyList<LedgerAccountDto>> ListAsync(CancellationToken ct = default);
    Task<LedgerAccountDto> CreateAsync(CreateLedgerAccountRequest request, CancellationToken ct = default);
    Task<LedgerAccountDto> UpdateAsync(string code, UpdateLedgerAccountRequest request, CancellationToken ct = default);
}

public interface ICostCenterService
{
    Task<IReadOnlyList<CostCenterDto>> ListAsync(CancellationToken ct = default);
    Task<CostCenterDto> CreateAsync(UpsertCostCenterRequest request, CancellationToken ct = default);
    Task<CostCenterDto> UpdateAsync(Guid id, UpsertCostCenterRequest request, CancellationToken ct = default);
    Task<CostCenterReportDto> GetReportAsync(DateOnly? from, DateOnly? to, CancellationToken ct = default);
}

public interface IJournalService
{
    Task<PagedResult<JournalEntryDto>> ListAsync(PagedQuery paging, JournalListQuery query, CancellationToken ct = default);
    Task<JournalEntryDto> GetAsync(Guid id, CancellationToken ct = default);
    Task<JournalEntryDto> CreateManualAsync(CreateManualJournalRequest request, CancellationToken ct = default);
    Task<JournalEntryDto> ReverseManualAsync(Guid id, ReverseJournalRequest request, CancellationToken ct = default);
    Task<LedgerDto> GetLedgerAsync(string accountCode, DateOnly? from, DateOnly? to, Guid? costCenterId, PagedQuery paging, CancellationToken ct = default);
}
