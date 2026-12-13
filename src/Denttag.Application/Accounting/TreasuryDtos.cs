using Denttag.Application.Common;
using Denttag.Domain.Entities;

namespace Denttag.Application.Accounting;

public sealed record TreasuryBalanceDto(TreasuryAccount Account, string Code, string NameAr, string NameEn, decimal Balance);

public sealed record TreasuryOverviewDto(
    IReadOnlyList<TreasuryBalanceDto> Accounts,
    decimal Total,
    DateOnly Today,
    bool TodayClosed,
    DateOnly? LastClosedDate);

public sealed record TreasuryTransferRequest(
    TreasuryAccount From,
    TreasuryAccount To,
    decimal Amount,
    DateTimeOffset? DateUtc = null,
    string? Notes = null);

/// <summary>One movement on a treasury account. Exactly one of In or Out is non-zero.</summary>
public sealed record TreasuryMovementDto(
    Guid JournalEntryId,
    string EntryNumber,
    DateTimeOffset DateUtc,
    string SourceType,
    string Description,
    TreasuryAccount Account,
    decimal In,
    decimal Out);

public sealed record DoctorOpeningBalanceInput(Guid DoctorId, decimal Balance);

/// <summary>
/// Balances brought over when a lab starts using Denttag. Treasury amounts are what the lab held at the
/// start of <paramref name="StartDate"/> (a lab-local day, today if omitted); doctor amounts are what each
/// doctor owed then. Sending the form again replaces the earlier values instead of adding to them.
/// </summary>
public sealed record OpeningBalancesRequest(
    decimal Cash,
    decimal Wallets,
    decimal Bank,
    DateOnly? StartDate = null,
    IReadOnlyList<DoctorOpeningBalanceInput>? Doctors = null);

/// <summary>
/// Treasury opening balances currently on the books. StartDate is the day they were entered for, or null
/// before the first save; SuggestedStartDate is the day of the lab's first money movement, so the opening
/// balance sits before everything already recorded. Doctor balances are read from the doctors list.
/// </summary>
public sealed record OpeningBalancesDto(decimal Cash, decimal Wallets, decimal Bank, DateOnly? StartDate, DateOnly SuggestedStartDate);

public sealed record CashDayPreviewDto(
    DateOnly Date,
    decimal OpeningBalance,
    decimal CashIn,
    decimal CashOut,
    decimal ExpectedBalance,
    IReadOnlyList<TreasuryMovementDto> Movements,
    CashCloseDto? Close);

public sealed record CloseCashDayRequest(DateOnly Date, decimal CountedBalance, string? Notes = null);

public sealed record CashCloseDto(
    Guid Id,
    DateOnly Date,
    decimal OpeningBalance,
    decimal CashIn,
    decimal CashOut,
    decimal ExpectedBalance,
    decimal CountedBalance,
    decimal Difference,
    string? Notes,
    string ClosedByName,
    DateTimeOffset ClosedAtUtc);

public interface ITreasuryService
{
    Task<TreasuryOverviewDto> GetOverviewAsync(CancellationToken ct = default);
    Task<PagedResult<TreasuryMovementDto>> ListMovementsAsync(PagedQuery query, TreasuryAccount? account, CancellationToken ct = default);
    Task<TreasuryMovementDto> TransferAsync(TreasuryTransferRequest request, CancellationToken ct = default);
    Task<OpeningBalancesDto> GetOpeningBalancesAsync(CancellationToken ct = default);
    Task<OpeningBalancesDto> SetOpeningBalancesAsync(OpeningBalancesRequest request, CancellationToken ct = default);
    Task<CashDayPreviewDto> PreviewCashDayAsync(DateOnly date, CancellationToken ct = default);
    Task<CashCloseDto> CloseCashDayAsync(CloseCashDayRequest request, CancellationToken ct = default);
    Task<PagedResult<CashCloseDto>> ListCashClosesAsync(PagedQuery query, CancellationToken ct = default);
}
