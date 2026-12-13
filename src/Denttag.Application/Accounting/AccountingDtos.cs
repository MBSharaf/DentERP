using Denttag.Application.Common;
using Denttag.Domain.Entities;

namespace Denttag.Application.Accounting;

public static class SystemAccountCodes
{
    public const string Cash = "1101";
    public const string Wallets = "1102";
    public const string Bank = "1103";
    public const string AccountsReceivable = "1200";
    public const string DoctorAdvances = "2200";
    public const string AccountsPayable = "2300";
    public const string ProstheticRevenue = "4100";
    public const string SalesDiscounts = "4200";
    public const string MaterialsExpense = "5100";
    public const string TechnicianWages = "5200";
    public const string OperatingExpenses = "5300";
    public const string OpeningBalanceEquity = "3100";
    public const string CashOverShort = "5400";

    /// <summary>The treasury account a payment method moves money in or out of.</summary>
    public static string ForMethod(PaymentMethod method) => ForTreasury(TreasuryFor(method));

    public static TreasuryAccount TreasuryFor(PaymentMethod method) => method switch
    {
        PaymentMethod.Cash => TreasuryAccount.Cash,
        PaymentMethod.InstaPay or PaymentMethod.VodafoneCash => TreasuryAccount.Wallets,
        _ => TreasuryAccount.Bank,
    };

    public static string ForTreasury(TreasuryAccount account) => account switch
    {
        TreasuryAccount.Cash => Cash,
        TreasuryAccount.Wallets => Wallets,
        TreasuryAccount.Bank => Bank,
        _ => throw new ArgumentOutOfRangeException(nameof(account)),
    };

    public static readonly IReadOnlyList<TreasuryAccount> TreasuryAccounts =
        [TreasuryAccount.Cash, TreasuryAccount.Wallets, TreasuryAccount.Bank];
}

public sealed record PostJournalLineInput(
    string AccountCode,
    decimal Debit,
    decimal Credit,
    Guid? DoctorId = null,
    Guid? CostCenterId = null,
    string? Memo = null);

public sealed record PostJournalRequest(
    string SourceType,
    Guid? SourceId,
    string Description,
    DateTimeOffset EntryDateUtc,
    IReadOnlyList<PostJournalLineInput> Lines);

public interface IAccountingEngine
{
    Task<JournalEntry> PostJournalAsync(PostJournalRequest request, CancellationToken ct = default);
}

public sealed record PaymentAllocationInput(Guid InvoiceId, decimal Amount);

public sealed record RecordPaymentRequest(
    Guid DoctorId,
    decimal Amount,
    PaymentMethod Method,
    DateTimeOffset? PaymentDateUtc = null,
    string? ReferenceNumber = null,
    string? Notes = null,
    bool AutoAllocateFifo = true,
    IReadOnlyList<PaymentAllocationInput>? ManualAllocations = null);

public sealed record PaymentAllocationDto(Guid InvoiceId, string InvoiceNumber, decimal AllocatedAmount);

public sealed record PaymentDto(
    Guid Id,
    string ReceiptNumber,
    Guid DoctorId,
    string DoctorNameAr,
    string DoctorNameEn,
    DateTimeOffset PaymentDateUtc,
    PaymentMethod Method,
    decimal Amount,
    decimal UnallocatedAmount,
    string? ReferenceNumber,
    string? Notes,
    bool IsReversed,
    IReadOnlyList<PaymentAllocationDto> Allocations);

public interface IPaymentService
{
    Task<PagedResult<PaymentDto>> ListAsync(PagedQuery query, Guid? doctorId, CancellationToken ct = default);
    Task<PaymentDto> RecordAsync(RecordPaymentRequest request, CancellationToken ct = default);
    Task<PaymentDto> ReverseAsync(Guid paymentId, CancellationToken ct = default);
}

public sealed record UpsertExpenseRequest(
    ExpenseCategory Category,
    string VendorName,
    string Description,
    decimal Amount,
    PaymentMethod PaymentMethod,
    DateTimeOffset? ExpenseDateUtc = null,
    Guid? CostCenterId = null);

public sealed record ExpenseDto(
    Guid Id,
    ExpenseCategory Category,
    string AccountCode,
    string VendorName,
    string Description,
    decimal Amount,
    PaymentMethod PaymentMethod,
    DateTimeOffset ExpenseDateUtc,
    DateTimeOffset CreatedAtUtc,
    bool IsReversed = false,
    DateTimeOffset? ReversedAtUtc = null,
    string? ReversalReason = null,
    string? ReversedByName = null);

public sealed record ReverseExpenseRequest(string? Reason);

/// <summary>
/// The books are closed through LockedThrough (a lab-local day): nothing can be posted on or before it.
/// Null means nothing is locked.
/// </summary>
public sealed record PeriodLockDto(DateOnly? LockedThrough, DateTimeOffset? LockedAtUtc, string? LockedByName);

public sealed record SetPeriodLockRequest(DateOnly? LockedThrough);

public interface IPeriodLockService
{
    Task<PeriodLockDto> GetAsync(CancellationToken ct = default);
    Task<PeriodLockDto> SetAsync(SetPeriodLockRequest request, CancellationToken ct = default);
}

public interface IExpenseService
{
    Task<PagedResult<ExpenseDto>> ListAsync(PagedQuery query, ExpenseCategory? category, DateTimeOffset? from, DateTimeOffset? to, CancellationToken ct = default);
    Task<ExpenseDto> CreateAsync(UpsertExpenseRequest request, CancellationToken ct = default);
    Task<ExpenseDto> ReverseAsync(Guid id, ReverseExpenseRequest request, CancellationToken ct = default);
}

public sealed record DoctorStatementRowDto(
    DateTimeOffset DateUtc,
    string Reference,
    string Type,
    string Description,
    decimal Debit,
    decimal Credit,
    decimal RunningBalance);

public sealed record DoctorStatementDto(
    Guid DoctorId,
    string DoctorNameAr,
    string DoctorNameEn,
    decimal OpeningBalance,
    decimal TotalInvoiced,
    decimal TotalPaid,
    decimal ClosingBalance,
    IReadOnlyList<DoctorStatementRowDto> Entries);

public sealed record ProfitAndLossDto(
    DateTimeOffset FromUtc,
    DateTimeOffset ToUtc,
    decimal GrossRevenue,
    decimal SalesDiscounts,
    decimal NetRevenue,
    decimal CollectedCash,
    decimal MaterialsExpense,
    decimal TechnicianWages,
    decimal OperatingExpenses,
    decimal TotalExpenses,
    decimal NetProfit);

public sealed record AgingDoctorBucketDto(
    Guid DoctorId,
    string DoctorNameAr,
    string DoctorNameEn,
    decimal Current,
    decimal Days1To30,
    decimal Days31To60,
    decimal Days61To90,
    decimal Over90Days,
    decimal TotalBalance);

public sealed record AgingReceivablesDto(
    DateTimeOffset AsOfUtc,
    decimal TotalReceivables,
    IReadOnlyList<AgingDoctorBucketDto> Doctors);

public sealed record TrialBalanceLineDto(
    string Code,
    string NameAr,
    string NameEn,
    AccountType AccountType,
    decimal TotalDebit,
    decimal TotalCredit,
    decimal NetBalance);

public sealed record TrialBalanceDto(
    DateTimeOffset AsOfUtc,
    decimal SumDebit,
    decimal SumCredit,
    bool IsBalanced,
    IReadOnlyList<TrialBalanceLineDto> Lines);

public interface IFinancialReportService
{
    Task<DoctorStatementDto> GetDoctorStatementAsync(Guid doctorId, DateTimeOffset? from, DateTimeOffset? to, CancellationToken ct = default);
    Task<ProfitAndLossDto> GetProfitAndLossAsync(DateTimeOffset? from, DateTimeOffset? to, CancellationToken ct = default);
    Task<AgingReceivablesDto> GetAgingReceivablesAsync(CancellationToken ct = default);
    Task<TrialBalanceDto> GetTrialBalanceAsync(CancellationToken ct = default);
}
