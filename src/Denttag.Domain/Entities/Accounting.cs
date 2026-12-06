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

    public List<PaymentAllocation> Allocations { get; set; } = [];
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

    public bool IsDeleted { get; set; }
    public DateTimeOffset? DeletedAtUtc { get; set; }
}
