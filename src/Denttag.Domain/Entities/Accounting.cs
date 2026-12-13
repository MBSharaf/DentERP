using Denttag.Domain.Common;

namespace Denttag.Domain.Entities;

public enum PaymentMethod
{
    Cash = 0,
    InstaPay = 1,
    BankTransfer = 2,
    VodafoneCash = 3,
    Cheque = 4,
}

public enum AccountType
{
    Asset = 0,
    Liability = 1,
    Equity = 2,
    Revenue = 3,
    Expense = 4,
}

public enum ExpenseCategory
{
    Materials = 0,
    Salaries = 1,
    Rent = 2,
    Utilities = 3,
    Maintenance = 4,
    Courier = 5,
    Other = 6,
}

public sealed class Payment : BaseEntity, ITenantEntity
{
    public Guid TenantId { get; set; }
    public string ReceiptNumber { get; set; } = string.Empty;
    public Guid DoctorId { get; set; }
    public Doctor? Doctor { get; set; }
    public DateTimeOffset PaymentDateUtc { get; set; } = DateTimeOffset.UtcNow;
    public PaymentMethod Method { get; set; } = PaymentMethod.Cash;
    public decimal Amount { get; set; }
    public decimal UnallocatedAmount { get; set; }
    public string? ReferenceNumber { get; set; }
    public string? Notes { get; set; }
    public Guid ReceivedByUserId { get; set; }
    public bool IsReversed { get; set; }
    public DateTimeOffset? ReversedAtUtc { get; set; }

    /// <summary>For a post-dated cheque: the day it can be deposited. Null for every other payment.</summary>
    public DateOnly? ChequeDueDate { get; set; }
    public string? ChequeBankName { get; set; }
    public ChequeStatus ChequeStatus { get; set; } = ChequeStatus.None;
    public DateTimeOffset? ChequeSettledAtUtc { get; set; }

    public List<PaymentAllocation> Allocations { get; set; } = [];
}

/// <summary>
/// A post-dated cheque sits in "cheques under collection" until the bank clears it or it bounces.
/// None is every payment that is not a post-dated cheque.
/// </summary>
public enum ChequeStatus
{
    None = 0,
    Pending = 1,
    Cleared = 2,
    Bounced = 3,
}

/// <summary>Where the money for a fixed asset came from.</summary>
public enum AssetFunding
{
    Cash = 0,
    Wallets = 1,
    Bank = 2,
    /// <summary>Bought on credit from a supplier (accounts payable).</summary>
    OnCredit = 3,
    /// <summary>Owned before the lab started on Denttag; brought in as an opening balance.</summary>
    OwnedBefore = 4,
}

/// <summary>
/// Equipment and other long-lived assets (a milling machine, a furnace, a scanner), depreciated
/// straight-line by month down to the salvage value.
/// </summary>
public sealed class FixedAsset : BaseEntity, ITenantEntity
{
    public Guid TenantId { get; set; }
    public string Name { get; set; } = string.Empty;
    public string? Category { get; set; }
    public DateOnly PurchaseDate { get; set; }
    public decimal Cost { get; set; }
    public decimal SalvageValue { get; set; }
    public int UsefulLifeMonths { get; set; }
    public AssetFunding Funding { get; set; }
    public decimal AccumulatedDepreciation { get; set; }

    /// <summary>Last day of the last month already depreciated.</summary>
    public DateOnly DepreciatedThrough { get; set; }

    public bool IsDisposed { get; set; }
    public DateOnly? DisposedOn { get; set; }
    public decimal? DisposalProceeds { get; set; }
    public string? Notes { get; set; }
}

public sealed class PaymentAllocation : BaseEntity, ITenantEntity
{
    public Guid TenantId { get; set; }
    public Guid PaymentId { get; set; }
    public Payment? Payment { get; set; }
    public Guid InvoiceId { get; set; }
    public Invoice? Invoice { get; set; }
    public decimal AllocatedAmount { get; set; }
    public DateTimeOffset AllocatedAtUtc { get; set; } = DateTimeOffset.UtcNow;
}

public sealed class LedgerAccount : BaseEntity, ITenantEntity
{
    public Guid TenantId { get; set; }
    public string Code { get; set; } = string.Empty;
    public string NameAr { get; set; } = string.Empty;
    public string NameEn { get; set; } = string.Empty;
    public AccountType AccountType { get; set; }
    public bool IsSystemAccount { get; set; } = true;

    /// <summary>Lab-added accounts can be retired; retired accounts keep their history but take no new postings.</summary>
    public bool IsActive { get; set; } = true;
}

public sealed class JournalEntry : BaseEntity, ITenantEntity
{
    public Guid TenantId { get; set; }
    public string EntryNumber { get; set; } = string.Empty;
    public DateTimeOffset EntryDateUtc { get; set; } = DateTimeOffset.UtcNow;
    public string SourceType { get; set; } = string.Empty; // Invoice | Payment | CreditNote | VoidInvoice | Expense | Manual
    public Guid? SourceId { get; set; }
    public string Description { get; set; } = string.Empty;
    public Guid CreatedByUserId { get; set; }

    public List<JournalLine> Lines { get; set; } = [];
}

public sealed class JournalLine : BaseEntity, ITenantEntity
{
    public Guid TenantId { get; set; }
    public Guid JournalEntryId { get; set; }
    public JournalEntry? JournalEntry { get; set; }
    public Guid LedgerAccountId { get; set; }
    public LedgerAccount? LedgerAccount { get; set; }
    public Guid? DoctorId { get; set; }
    public decimal Debit { get; set; }
    public decimal Credit { get; set; }

    /// <summary>Optional cost center (a department, a branch, a product line) for analysis.</summary>
    public Guid? CostCenterId { get; set; }
    public CostCenter? CostCenter { get; set; }

    /// <summary>Optional note for this line only, e.g. on a manual journal.</summary>
    public string? Memo { get; set; }
}

/// <summary>
/// A label the lab puts on revenue and expense lines to see profit by department, branch or product
/// line, e.g. "Zirconia", "CAD/CAM", "Branch 2".
/// </summary>
public sealed class CostCenter : BaseEntity, ITenantEntity
{
    public Guid TenantId { get; set; }
    public string Code { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public bool IsActive { get; set; } = true;
}

public sealed class Expense : BaseEntity, ITenantEntity, ISoftDeletable
{
    public Guid TenantId { get; set; }
    public ExpenseCategory Category { get; set; } = ExpenseCategory.Materials;
    public Guid LedgerAccountId { get; set; }
    public LedgerAccount? LedgerAccount { get; set; }
    public string VendorName { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;
    public decimal Amount { get; set; }
    public PaymentMethod PaymentMethod { get; set; } = PaymentMethod.Cash;
    public DateTimeOffset ExpenseDateUtc { get; set; } = DateTimeOffset.UtcNow;
    public string? ReceiptStorageKey { get; set; }
    public Guid CreatedByUserId { get; set; }
    public Guid? CostCenterId { get; set; }

    /// <summary>
    /// A wrong expense is reversed, not deleted: it stays in the list marked reversed, and a
    /// reversing journal entry dated the day of the reversal puts the money back.
    /// </summary>
    public bool IsReversed { get; set; }
    public DateTimeOffset? ReversedAtUtc { get; set; }
    public string? ReversalReason { get; set; }
    public string? ReversedByName { get; set; }

    public bool IsDeleted { get; set; }
    public DateTimeOffset? DeletedAtUtc { get; set; }
}

/// <summary>Where the lab's money sits. Each maps to one ledger account (1101, 1102, 1103).</summary>
public enum TreasuryAccount
{
    Cash = 0,
    Wallets = 1,
    Bank = 2,
}

/// <summary>
/// The end-of-day count of the cash drawer. The system balance at close is compared with the counted
/// amount; any difference is posted to the cash over/short account so the ledger matches the drawer.
/// </summary>
public sealed class CashClose : BaseEntity, ITenantEntity
{
    public Guid TenantId { get; set; }
    /// <summary>The lab's local (Cairo) calendar day that was closed.</summary>
    public DateOnly BusinessDate { get; set; }
    public decimal OpeningBalance { get; set; }
    public decimal CashIn { get; set; }
    public decimal CashOut { get; set; }
    public decimal ExpectedBalance { get; set; }
    public decimal CountedBalance { get; set; }
    public decimal Difference { get; set; }
    public string? Notes { get; set; }
    public Guid ClosedByUserId { get; set; }
    public string ClosedByName { get; set; } = string.Empty;
    public Guid? AdjustmentJournalEntryId { get; set; }
}
