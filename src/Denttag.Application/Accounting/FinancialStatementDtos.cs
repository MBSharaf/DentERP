using Denttag.Application.Common;
using Denttag.Domain.Entities;

namespace Denttag.Application.Accounting;

/// <summary>
/// A new fixed asset. PurchaseDate is when it was bought; for an asset owned before Denttag,
/// OpeningDate is the day it enters the books (today if omitted) and OpeningAccumulatedDepreciation
/// is what it had already lost in value by then.
/// </summary>
public sealed record CreateFixedAssetRequest(
    string Name,
    DateOnly PurchaseDate,
    decimal Cost,
    int UsefulLifeMonths,
    AssetFunding Funding,
    decimal SalvageValue = 0m,
    string? Category = null,
    string? Notes = null,
    DateOnly? OpeningDate = null,
    decimal OpeningAccumulatedDepreciation = 0m);

public sealed record FixedAssetDto(
    Guid Id,
    string Name,
    string? Category,
    DateOnly PurchaseDate,
    decimal Cost,
    decimal SalvageValue,
    int UsefulLifeMonths,
    AssetFunding Funding,
    decimal MonthlyDepreciation,
    decimal AccumulatedDepreciation,
    decimal BookValue,
    DateOnly DepreciatedThrough,
    bool IsFullyDepreciated,
    bool IsDisposed,
    DateOnly? DisposedOn,
    decimal? DisposalProceeds,
    string? Notes);

/// <summary>Depreciates every active asset for each month up to and including the month of ThroughDate.</summary>
public sealed record RunDepreciationRequest(DateOnly ThroughDate);

public sealed record DepreciationMonthDto(DateOnly MonthEnd, decimal Amount, string EntryNumber);

public sealed record DepreciationRunDto(IReadOnlyList<DepreciationMonthDto> Months, decimal Total);

/// <summary>
/// Sells or scraps an asset. Depreciation up to the end of the month before Date is caught up first;
/// proceeds (zero for scrapping) land in ReceivedInto.
/// </summary>
public sealed record DisposeFixedAssetRequest(decimal Proceeds, TreasuryAccount ReceivedInto = TreasuryAccount.Cash, DateOnly? Date = null);

public sealed record BalanceSheetLineDto(string Code, string NameAr, string NameEn, decimal Amount);

/// <summary>
/// What the lab owns and owes at the end of AsOf (lab-local day). CurrentEarnings is profit not yet
/// closed into retained earnings; Assets = Liabilities + Equity + CurrentEarnings when the books balance.
/// </summary>
public sealed record BalanceSheetDto(
    DateOnly AsOf,
    IReadOnlyList<BalanceSheetLineDto> Assets,
    IReadOnlyList<BalanceSheetLineDto> Liabilities,
    IReadOnlyList<BalanceSheetLineDto> Equity,
    decimal TotalAssets,
    decimal TotalLiabilities,
    decimal TotalEquity,
    decimal CurrentEarnings,
    bool IsBalanced);

/// <summary>Closes a finished year: revenue and expenses move into retained earnings; the books lock through 31 December by default.</summary>
public sealed record CloseYearRequest(int Year, bool LockBooks = true);

public sealed record ClosedYearDto(int Year, Guid JournalEntryId, string EntryNumber, decimal NetIncome, DateTimeOffset ClosedAtUtc);

public interface IFixedAssetService
{
    Task<PagedResult<FixedAssetDto>> ListAsync(PagedQuery query, bool includeDisposed, CancellationToken ct = default);
    Task<FixedAssetDto> CreateAsync(CreateFixedAssetRequest request, CancellationToken ct = default);
    Task<DepreciationRunDto> RunDepreciationAsync(RunDepreciationRequest request, CancellationToken ct = default);
    Task<FixedAssetDto> DisposeAsync(Guid id, DisposeFixedAssetRequest request, CancellationToken ct = default);
}

public interface IFinancialStatementService
{
    Task<BalanceSheetDto> GetBalanceSheetAsync(DateOnly? asOf, CancellationToken ct = default);
    Task<IReadOnlyList<ClosedYearDto>> ListClosedYearsAsync(CancellationToken ct = default);
    Task<ClosedYearDto> CloseYearAsync(CloseYearRequest request, CancellationToken ct = default);
}
