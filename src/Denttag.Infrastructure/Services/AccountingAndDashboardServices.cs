using Denttag.Application.Abstractions;
using Denttag.Application.Accounting;
using Denttag.Application.Common;
using Denttag.Application.Dashboard;
using Denttag.Application.Platform;
using Denttag.Domain.Entities;
using Denttag.Domain.Exceptions;
using Denttag.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace Denttag.Infrastructure.Services;

public sealed class PaymentService(
    AppDbContext db,
    ITenantContext tenantContext,
    ICurrentUser currentUser,
    IAccountingEngine accounting,
    ITenantSequenceGenerator sequences,
    INotificationService notifications,
    ILabCacheService cache) : IPaymentService
{
    public async Task<PagedResult<PaymentDto>> ListAsync(PagedQuery query, Guid? doctorId, CancellationToken ct = default)
    {
        var q = db.Payments.AsNoTracking().AsQueryable();

        if (doctorId.HasValue) q = q.Where(p => p.DoctorId == doctorId.Value);

        var total = await q.CountAsync(ct);
        if (total == 0)
            return PagedResult<PaymentDto>.Create([], query.NormalizedPage, query.NormalizedPageSize, 0);

        // Column-only SQL projection — skips Doctor entity & full Invoice JSON snapshots
        var dtos = await q
            .OrderByDescending(p => p.PaymentDateUtc)
            .Skip(query.Skip)
            .Take(query.NormalizedPageSize)
            .Select(p => new PaymentDto(
                p.Id,
                p.ReceiptNumber,
                p.DoctorId,
                p.Doctor != null ? p.Doctor.FullNameAr : string.Empty,
                p.Doctor != null ? p.Doctor.FullNameEn : string.Empty,
                p.PaymentDateUtc,
                p.Method,
                p.Amount,
                p.UnallocatedAmount,
                p.ReferenceNumber,
                p.Notes,
                p.IsReversed,
                p.Allocations.Select(a => new PaymentAllocationDto(
                    a.InvoiceId,
                    a.Invoice != null ? a.Invoice.InvoiceNumber : string.Empty,
                    a.AllocatedAmount)).ToList(),
                p.ChequeDueDate,
                p.ChequeBankName,
                p.ChequeStatus,
                p.ChequeSettledAtUtc))
            .AsSplitQuery()
            .ToListAsync(ct);

        return PagedResult<PaymentDto>.Create(dtos, query.NormalizedPage, query.NormalizedPageSize, total);
    }

    public async Task<PaymentDto> RecordAsync(RecordPaymentRequest request, CancellationToken ct = default)
    {
        var tenantId = tenantContext.GetRequiredTenantId();
        if (request.Amount <= 0m)
            throw new DomainRuleException("Payment amount must be greater than zero.", "invalid_payment_amount");

        var doctor = await db.Doctors.FirstOrDefaultAsync(d => d.Id == request.DoctorId, ct)
                     ?? throw new NotFoundException(nameof(Doctor), request.DoctorId);

        var postDated = request.ChequeDueDate.HasValue;
        if (postDated && request.Method != PaymentMethod.Cheque)
            throw new DomainRuleException("Only a cheque can have a due date.", "cheque_fields_need_cheque");
        if (request.ChequeBankName is { Length: > MaxBankNameLength })
            throw new DomainRuleException("The bank name is up to 120 characters.", "invalid_bank_name");

        var amount = decimal.Round(request.Amount, 5, MidpointRounding.AwayFromZero);
        var paymentDate = request.PaymentDateUtc ?? DateTimeOffset.UtcNow;
        var seq = await sequences.NextReceiptAsync(tenantId, ct);

        var payment = new Payment
        {
            TenantId = tenantId,
            ReceiptNumber = $"PAY-{paymentDate.Year}-{seq:D5}",
            DoctorId = doctor.Id,
            PaymentDateUtc = paymentDate,
            Method = request.Method,
            Amount = amount,
            UnallocatedAmount = amount,
            ReferenceNumber = request.ReferenceNumber?.Trim(),
            Notes = request.Notes?.Trim(),
            ReceivedByUserId = currentUser.UserId ?? Guid.Empty,
            ChequeDueDate = request.ChequeDueDate,
            ChequeBankName = string.IsNullOrWhiteSpace(request.ChequeBankName) ? null : request.ChequeBankName.Trim(),
            ChequeStatus = postDated ? ChequeStatus.Pending : ChequeStatus.None,
        };

        var remaining = amount;

        if (request.ManualAllocations is { Count: > 0 })
        {
            var requestedSum = decimal.Round(request.ManualAllocations.Sum(a => a.Amount), 5, MidpointRounding.AwayFromZero);
            if (requestedSum > amount)
                throw new DomainRuleException("Allocated total exceeds the payment amount.", "over_allocation");

            var invIds = request.ManualAllocations.Select(a => a.InvoiceId).Distinct().ToList();
            var invoices = await db.Invoices
                .Where(i => invIds.Contains(i.Id) && i.DoctorId == doctor.Id && i.Status != InvoiceStatus.Voided)
                .ToDictionaryAsync(i => i.Id, ct);

            foreach (var alloc in request.ManualAllocations)
            {
                if (alloc.Amount <= 0m)
                    throw new DomainRuleException("Allocation amount must be positive.");
                if (!invoices.TryGetValue(alloc.InvoiceId, out var inv))
                    throw new NotFoundException(nameof(Invoice), alloc.InvoiceId);
                if (alloc.Amount > inv.BalanceDue)
                    throw new DomainRuleException($"Allocation {alloc.Amount:N2} exceeds invoice '{inv.InvoiceNumber}' balance due ({inv.BalanceDue:N2}).", "exceeds_invoice_balance");

                ApplyAllocation(payment, inv, decimal.Round(alloc.Amount, 5, MidpointRounding.AwayFromZero), tenantId);
                remaining -= decimal.Round(alloc.Amount, 5, MidpointRounding.AwayFromZero);
            }
        }
        else if (request.AutoAllocateFifo)
        {
            var openInvoices = await db.Invoices
                .Where(i => i.DoctorId == doctor.Id
                            && i.DocumentType == InvoiceDocumentType.Invoice
                            && (i.Status == InvoiceStatus.Issued || i.Status == InvoiceStatus.PartiallyPaid)
                            && i.BalanceDue > 0m)
                .OrderBy(i => i.IssueDateUtc)
                .ToListAsync(ct);

            foreach (var inv in openInvoices)
            {
                if (remaining <= 0m) break;
                var toApply = Math.Min(remaining, inv.BalanceDue);
                ApplyAllocation(payment, inv, toApply, tenantId);
                remaining = decimal.Round(remaining - toApply, 5, MidpointRounding.AwayFromZero);
            }
        }

        payment.UnallocatedAmount = decimal.Round(remaining, 5, MidpointRounding.AwayFromZero);
        db.Payments.Add(payment);

        // A post-dated cheque is not money in the bank yet: it waits in "cheques under collection".
        var cashOrBankCode = postDated ? SystemAccountCodes.ChequesUnderCollection : SystemAccountCodes.ForMethod(request.Method);

        await accounting.PostJournalAsync(new PostJournalRequest(
            SourceType: "Payment",
            SourceId: payment.Id,
            Description: $"Payment {payment.ReceiptNumber} ({request.Method}) from {doctor.FullNameEn}",
            EntryDateUtc: paymentDate,
            Lines:
            [
                new(cashOrBankCode, amount, 0m, doctor.Id),
                new(SystemAccountCodes.AccountsReceivable, 0m, amount, doctor.Id),
            ]), ct);

        await db.SaveChangesAsync(ct);
        await cache.InvalidateDashboardAsync(tenantId, ct);

        await notifications.NotifyEventAsync(
            tenantId, null, "LabFinance", "Financial", "Success", "PaymentRecorded",
            titleAr: $"تم تسجيل دفعة مالية من د. {doctor.FullNameAr}",
            bodyAr: $"إيصال {payment.ReceiptNumber} بمبلغ {amount:N2} ({request.Method}).",
            titleEn: $"Payment recorded from Dr. {doctor.FullNameEn}",
            bodyEn: $"Receipt {payment.ReceiptNumber} for {amount:N2} ({request.Method}).",
            titleFr: $"Paiement enregistré de Dr. {doctor.FullNameEn}",
            bodyFr: $"Reçu {payment.ReceiptNumber} de {amount:N2} ({request.Method}).",
            actionRoute: "accounting",
            entityId: payment.Id.ToString(),
            requiresPermission: "CanViewFinance",
            ct: ct);

        var loaded = await db.Payments.AsNoTracking()
            .Include(p => p.Doctor)
            .Include(p => p.Allocations).ThenInclude(a => a.Invoice)
            .FirstAsync(p => p.Id == payment.Id, ct);
        return Map(loaded);
    }

    public async Task<PaymentDto> ReverseAsync(Guid paymentId, CancellationToken ct = default)
    {
        var payment = await LoadForChangeAsync(paymentId, ct);
        await ReverseCoreAsync(payment, "PaymentReversal", $"Reversed payment {payment.ReceiptNumber}", ct);
        await db.SaveChangesAsync(ct);
        await cache.InvalidateDashboardAsync(payment.TenantId, ct);
        return Map(payment);
    }

    public async Task<PagedResult<PaymentDto>> ListChequesAsync(PagedQuery query, ChequeStatus? status, CancellationToken ct = default)
    {
        var q = db.Payments.AsNoTracking().Include(p => p.Doctor).Where(p => p.ChequeDueDate != null);
        if (status is { } s)
            q = q.Where(p => p.ChequeStatus == s && (s == ChequeStatus.Bounced || !p.IsReversed));
        var total = await q.CountAsync(ct);
        var items = await q.OrderBy(p => p.ChequeDueDate).ThenBy(p => p.ReceiptNumber)
            .Skip(query.Skip).Take(query.NormalizedPageSize)
            .Include(p => p.Allocations).ThenInclude(a => a.Invoice)
            .AsSplitQuery()
            .ToListAsync(ct);
        return PagedResult<PaymentDto>.Create(items.Select(Map).ToList(), query.NormalizedPage, query.NormalizedPageSize, total);
    }

    public async Task<PaymentDto> ClearChequeAsync(Guid paymentId, ClearChequeRequest request, CancellationToken ct = default)
    {
        var payment = await LoadForChangeAsync(paymentId, ct);
        RequirePendingCheque(payment);
        var today = LabClock.Today();
        var date = request.Date ?? today;
        if (date > today)
            throw new DomainRuleException("The clearing date cannot be in the future.", "future_date");
        if (date < LabClock.ToLocalDate(payment.PaymentDateUtc))
            throw new DomainRuleException("A cheque cannot clear before it was received.", "invalid_date");

        payment.ChequeStatus = ChequeStatus.Cleared;
        payment.ChequeSettledAtUtc = DateTimeOffset.UtcNow;
        await accounting.PostJournalAsync(new PostJournalRequest(
            SourceType: "ChequeCleared",
            SourceId: payment.Id,
            Description: $"Cheque {payment.ReferenceNumber ?? payment.ReceiptNumber} cleared ({payment.ReceiptNumber})",
            EntryDateUtc: date == today ? DateTimeOffset.UtcNow : LabClock.StartOfDayUtc(date).AddHours(MiddayHour),
            Lines:
            [
                new(SystemAccountCodes.Bank, payment.Amount, 0m, payment.DoctorId),
                new(SystemAccountCodes.ChequesUnderCollection, 0m, payment.Amount, payment.DoctorId),
            ]), ct);
        await db.SaveChangesAsync(ct);
        await cache.InvalidateDashboardAsync(payment.TenantId, ct);
        return Map(payment);
    }

    public async Task<PaymentDto> BounceChequeAsync(Guid paymentId, CancellationToken ct = default)
    {
        var payment = await LoadForChangeAsync(paymentId, ct);
        RequirePendingCheque(payment);
        await ReverseCoreAsync(payment, "ChequeBounced", $"Cheque {payment.ReferenceNumber ?? payment.ReceiptNumber} bounced ({payment.ReceiptNumber})", ct);
        payment.ChequeStatus = ChequeStatus.Bounced;
        payment.ChequeSettledAtUtc = DateTimeOffset.UtcNow;
        await db.SaveChangesAsync(ct);
        await cache.InvalidateDashboardAsync(payment.TenantId, ct);
        return Map(payment);
    }

    private const int MaxBankNameLength = 120;
    private const int MiddayHour = 12;

    private static void RequirePendingCheque(Payment payment)
    {
        if (payment.ChequeStatus != ChequeStatus.Pending || payment.IsReversed)
            throw new ConflictException("This payment is not a cheque waiting for collection.", "cheque_not_pending");
    }

    private async Task<Payment> LoadForChangeAsync(Guid paymentId, CancellationToken ct) =>
        await db.Payments
            .Include(p => p.Doctor)
            .Include(p => p.Allocations).ThenInclude(a => a.Invoice)
            .FirstOrDefaultAsync(p => p.Id == paymentId, ct)
        ?? throw new NotFoundException(nameof(Payment), paymentId);

    private async Task ReverseCoreAsync(Payment payment, string sourceType, string description, CancellationToken ct)
    {
        if (payment.IsReversed)
            throw new ConflictException("Payment is already reversed.");

        payment.IsReversed = true;
        payment.ReversedAtUtc = DateTimeOffset.UtcNow;

        foreach (var alloc in payment.Allocations)
        {
            if (alloc.Invoice is null) continue;
            alloc.Invoice.PaidAmount = Math.Max(0m, decimal.Round(alloc.Invoice.PaidAmount - alloc.AllocatedAmount, 5, MidpointRounding.AwayFromZero));
            alloc.Invoice.BalanceDue = decimal.Round(alloc.Invoice.TotalAmount - alloc.Invoice.PaidAmount, 5, MidpointRounding.AwayFromZero);
            alloc.Invoice.Status = alloc.Invoice.PaidAmount <= 0m ? InvoiceStatus.Issued : InvoiceStatus.PartiallyPaid;
        }

        // A cheque still waiting for collection comes back out of that account, not out of the bank.
        var cashOrBankCode = payment.ChequeStatus == ChequeStatus.Pending
            ? SystemAccountCodes.ChequesUnderCollection
            : SystemAccountCodes.ForMethod(payment.Method);

        await accounting.PostJournalAsync(new PostJournalRequest(
            SourceType: sourceType,
            SourceId: payment.Id,
            Description: description,
            EntryDateUtc: DateTimeOffset.UtcNow,
            Lines:
            [
                new(SystemAccountCodes.AccountsReceivable, payment.Amount, 0m, payment.DoctorId),
                new(cashOrBankCode, 0m, payment.Amount, payment.DoctorId),
            ]), ct);
    }

    private static void ApplyAllocation(Payment payment, Invoice inv, decimal amount, Guid tenantId)
    {
        inv.PaidAmount = decimal.Round(inv.PaidAmount + amount, 5, MidpointRounding.AwayFromZero);
        inv.BalanceDue = decimal.Round(inv.TotalAmount - inv.PaidAmount, 5, MidpointRounding.AwayFromZero);
        inv.Status = inv.BalanceDue <= 0m ? InvoiceStatus.Paid : InvoiceStatus.PartiallyPaid;

        payment.Allocations.Add(new PaymentAllocation
        {
            TenantId = tenantId,
            InvoiceId = inv.Id,
            AllocatedAmount = amount,
            AllocatedAtUtc = DateTimeOffset.UtcNow,
        });
    }

    private static PaymentDto Map(Payment p) => new(
        p.Id,
        p.ReceiptNumber,
        p.DoctorId,
        p.Doctor?.FullNameAr ?? string.Empty,
        p.Doctor?.FullNameEn ?? string.Empty,
        p.PaymentDateUtc,
        p.Method,
        p.Amount,
        p.UnallocatedAmount,
        p.ReferenceNumber,
        p.Notes,
        p.IsReversed,
        p.Allocations.Select(a => new PaymentAllocationDto(
            a.InvoiceId,
            a.Invoice?.InvoiceNumber ?? string.Empty,
            a.AllocatedAmount)).ToList(),
        p.ChequeDueDate,
        p.ChequeBankName,
        p.ChequeStatus,
        p.ChequeSettledAtUtc);
}

public sealed class ExpenseService(
    AppDbContext db,
    ITenantContext tenantContext,
    ICurrentUser currentUser,
    IAccountingEngine accounting,
    ILabCacheService cache) : IExpenseService
{
    public async Task<PagedResult<ExpenseDto>> ListAsync(
        PagedQuery query,
        ExpenseCategory? category,
        DateTimeOffset? from,
        DateTimeOffset? to,
        CancellationToken ct = default)
    {
        var q = db.Expenses.AsNoTracking().Include(e => e.LedgerAccount).AsQueryable();
        if (category.HasValue) q = q.Where(e => e.Category == category.Value);
        if (from.HasValue) q = q.Where(e => e.ExpenseDateUtc >= from.Value);
        if (to.HasValue) q = q.Where(e => e.ExpenseDateUtc <= to.Value);

        var total = await q.CountAsync(ct);
        var items = await q
            .OrderByDescending(e => e.ExpenseDateUtc)
            .Skip(query.Skip)
            .Take(query.NormalizedPageSize)
            .Select(e => new ExpenseDto(
                e.Id,
                e.Category,
                e.LedgerAccount != null ? e.LedgerAccount.Code : string.Empty,
                e.VendorName,
                e.Description,
                e.Amount,
                e.PaymentMethod,
                e.ExpenseDateUtc,
                e.CreatedAtUtc,
                e.IsReversed,
                e.ReversedAtUtc,
                e.ReversalReason,
                e.ReversedByName))
            .ToListAsync(ct);

        return PagedResult<ExpenseDto>.Create(items, query.NormalizedPage, query.NormalizedPageSize, total);
    }

    public async Task<ExpenseDto> CreateAsync(UpsertExpenseRequest request, CancellationToken ct = default)
    {
        var tenantId = tenantContext.GetRequiredTenantId();
        if (request.Amount <= 0m)
            throw new DomainRuleException("Expense amount must be greater than zero.");

        var accountCode = request.Category switch
        {
            ExpenseCategory.Materials => SystemAccountCodes.MaterialsExpense,
            ExpenseCategory.Salaries => SystemAccountCodes.TechnicianWages,
            _ => SystemAccountCodes.OperatingExpenses,
        };

        var expenseAccount = await db.LedgerAccounts.FirstOrDefaultAsync(a => a.Code == accountCode, ct);
        if (expenseAccount is null)
        {
            var seeder = new Persistence.Seeders.DefaultChartOfAccountsSeeder(db);
            await seeder.SeedAsync(tenantId, ct);
            expenseAccount = await db.LedgerAccounts.FirstAsync(a => a.Code == accountCode, ct);
        }

        var amount = decimal.Round(request.Amount, 5, MidpointRounding.AwayFromZero);
        var expDate = request.ExpenseDateUtc ?? DateTimeOffset.UtcNow;
        if (request.CostCenterId is { } ccId && !await db.CostCenters.AnyAsync(c => c.Id == ccId && c.IsActive, ct))
            throw new DomainRuleException("The cost center does not exist or is inactive.", "invalid_cost_center");

        var expense = new Expense
        {
            TenantId = tenantId,
            Category = request.Category,
            LedgerAccountId = expenseAccount.Id,
            VendorName = request.VendorName.Trim(),
            Description = request.Description.Trim(),
            Amount = amount,
            PaymentMethod = request.PaymentMethod,
            ExpenseDateUtc = expDate,
            CreatedByUserId = currentUser.UserId ?? Guid.Empty,
            CostCenterId = request.CostCenterId,
        };

        db.Expenses.Add(expense);

        var cashOrBank = SystemAccountCodes.ForMethod(request.PaymentMethod);

        await accounting.PostJournalAsync(new PostJournalRequest(
            SourceType: "Expense",
            SourceId: expense.Id,
            Description: $"Expense ({request.Category}): {request.VendorName} - {request.Description}",
            EntryDateUtc: expDate,
            Lines:
            [
                new(accountCode, amount, 0m, CostCenterId: request.CostCenterId),
                new(cashOrBank, 0m, amount),
            ]), ct);

        await db.SaveChangesAsync(ct);
        await cache.InvalidateDashboardAsync(tenantId, ct);

        return new ExpenseDto(
            expense.Id, expense.Category, accountCode, expense.VendorName,
            expense.Description, expense.Amount, expense.PaymentMethod,
            expense.ExpenseDateUtc, expense.CreatedAtUtc);
    }

    public async Task<ExpenseDto> ReverseAsync(Guid id, ReverseExpenseRequest request, CancellationToken ct = default)
    {
        var expense = await db.Expenses.Include(e => e.LedgerAccount).FirstOrDefaultAsync(e => e.Id == id, ct)
                      ?? throw new NotFoundException(nameof(Expense), id);
        if (expense.IsReversed)
            throw new ConflictException("This expense is already reversed.");

        var reason = request.Reason?.Trim();
        if (reason is { Length: > MaxReversalReasonLength })
            throw new DomainRuleException("The reason is too long.", "reason_too_long");

        expense.IsReversed = true;
        expense.ReversedAtUtc = DateTimeOffset.UtcNow;
        expense.ReversalReason = string.IsNullOrEmpty(reason) ? null : reason;
        expense.ReversedByName = currentUser.FullName;

        var cashOrBank = SystemAccountCodes.ForMethod(expense.PaymentMethod);

        await accounting.PostJournalAsync(new PostJournalRequest(
            SourceType: "ExpenseReversal",
            SourceId: expense.Id,
            Description: $"Reversed expense: {expense.Description}",
            EntryDateUtc: DateTimeOffset.UtcNow,
            Lines:
            [
                new(cashOrBank, expense.Amount, 0m),
                new(expense.LedgerAccount?.Code ?? SystemAccountCodes.OperatingExpenses, 0m, expense.Amount, CostCenterId: expense.CostCenterId),
            ]), ct);

        await db.SaveChangesAsync(ct);
        await cache.InvalidateDashboardAsync(expense.TenantId, ct);
        return new ExpenseDto(
            expense.Id, expense.Category, expense.LedgerAccount?.Code ?? string.Empty, expense.VendorName,
            expense.Description, expense.Amount, expense.PaymentMethod, expense.ExpenseDateUtc, expense.CreatedAtUtc,
            expense.IsReversed, expense.ReversedAtUtc, expense.ReversalReason, expense.ReversedByName);
    }

    private const int MaxReversalReasonLength = 300;
}

public sealed class FinancialReportService(AppDbContext db) : IFinancialReportService
{
    public async Task<DoctorStatementDto> GetDoctorStatementAsync(
        Guid doctorId,
        DateTimeOffset? from,
        DateTimeOffset? to,
        CancellationToken ct = default)
    {
        var doctor = await db.Doctors.AsNoTracking().FirstOrDefaultAsync(d => d.Id == doctorId, ct)
                     ?? throw new NotFoundException(nameof(Doctor), doctorId);

        var invoices = await db.Invoices.AsNoTracking()
            .Where(i => i.DoctorId == doctorId && i.Status != InvoiceStatus.Voided && i.Status != InvoiceStatus.Draft)
            .ToListAsync(ct);

        var payments = await db.Payments.AsNoTracking()
            .Where(p => p.DoctorId == doctorId && !p.IsReversed)
            .ToListAsync(ct);

        var rawEvents = new List<(DateTimeOffset Date, string Ref, string Type, string Desc, decimal Debit, decimal Credit)>();

        foreach (var inv in invoices)
        {
            if (inv.DocumentType == InvoiceDocumentType.CreditNote)
                rawEvents.Add((inv.IssueDateUtc, inv.InvoiceNumber, "CreditNote", inv.Notes ?? "Credit Note", 0m, inv.TotalAmount));
            else
                rawEvents.Add((inv.IssueDateUtc, inv.InvoiceNumber, "Invoice", inv.InvoiceMode == InvoiceMode.Consolidated ? "Consolidated Invoice" : "Case Invoice", inv.TotalAmount, 0m));
        }

        foreach (var pay in payments)
        {
            rawEvents.Add((pay.PaymentDateUtc, pay.ReceiptNumber, "Payment", $"{pay.Method} {(pay.ReferenceNumber ?? "")}".Trim(), 0m, pay.Amount));
        }

        var ordered = rawEvents.OrderBy(e => e.Date).ToList();
        var running = doctor.OpeningBalance;
        var rows = new List<DoctorStatementRowDto>();

        foreach (var ev in ordered)
        {
            running = decimal.Round(running + ev.Debit - ev.Credit, 5, MidpointRounding.AwayFromZero);
            if (from.HasValue && ev.Date < from.Value) continue;
            if (to.HasValue && ev.Date > to.Value) continue;
            rows.Add(new DoctorStatementRowDto(ev.Date, ev.Ref, ev.Type, ev.Desc, ev.Debit, ev.Credit, running));
        }

        var totalInvoiced = decimal.Round(rows.Sum(r => r.Debit), 5, MidpointRounding.AwayFromZero);
        var totalPaid = decimal.Round(rows.Sum(r => r.Credit), 5, MidpointRounding.AwayFromZero);

        return new DoctorStatementDto(
            doctor.Id, doctor.FullNameAr, doctor.FullNameEn,
            doctor.OpeningBalance, totalInvoiced, totalPaid, running, rows);
    }

    public async Task<ProfitAndLossDto> GetProfitAndLossAsync(DateTimeOffset? from, DateTimeOffset? to, CancellationToken ct = default)
    {
        var start = from ?? LabClock.StartOfMonthUtc(DateTimeOffset.UtcNow);
        var end = to ?? DateTimeOffset.UtcNow;

        // The year-end closing entry empties revenue and expenses into retained earnings; it is not activity.
        var lines = await db.JournalLines.AsNoTracking()
            .Include(l => l.LedgerAccount)
            .Include(l => l.JournalEntry)
            .Where(l => l.JournalEntry != null && l.JournalEntry.EntryDateUtc >= start && l.JournalEntry.EntryDateUtc <= end
                        && l.JournalEntry.SourceType != FinancialStatementService.YearCloseSource)
            .ToListAsync(ct);

        decimal SumNetCredit(string code) =>
            lines.Where(l => l.LedgerAccount?.Code == code).Sum(l => l.Credit - l.Debit);
        decimal SumNetDebit(string code) =>
            lines.Where(l => l.LedgerAccount?.Code == code).Sum(l => l.Debit - l.Credit);

        var grossRevenue = decimal.Round(SumNetCredit(SystemAccountCodes.ProstheticRevenue), 5, MidpointRounding.AwayFromZero);
        var discounts = decimal.Round(SumNetDebit(SystemAccountCodes.SalesDiscounts), 5, MidpointRounding.AwayFromZero);
        var netRevenue = decimal.Round(grossRevenue - discounts, 5, MidpointRounding.AwayFromZero);

        var collectedCash = await db.Payments.AsNoTracking()
            .Where(p => !p.IsReversed && p.PaymentDateUtc >= start && p.PaymentDateUtc <= end)
            .SumAsync(p => (decimal?)p.Amount, ct) ?? 0m;

        var materials = decimal.Round(SumNetDebit(SystemAccountCodes.MaterialsExpense), 5, MidpointRounding.AwayFromZero);
        var wages = decimal.Round(SumNetDebit(SystemAccountCodes.TechnicianWages), 5, MidpointRounding.AwayFromZero);
        var operating = decimal.Round(SumNetDebit(SystemAccountCodes.OperatingExpenses), 5, MidpointRounding.AwayFromZero);
        // Everything else on revenue and expense accounts: lab accounts, cash differences, depreciation, disposals.
        string[] namedRevenue = [SystemAccountCodes.ProstheticRevenue, SystemAccountCodes.SalesDiscounts];
        string[] namedExpenses = [SystemAccountCodes.MaterialsExpense, SystemAccountCodes.TechnicianWages, SystemAccountCodes.OperatingExpenses];
        var otherIncome = decimal.Round(lines
            .Where(l => l.LedgerAccount?.AccountType == AccountType.Revenue && !namedRevenue.Contains(l.LedgerAccount.Code))
            .Sum(l => l.Credit - l.Debit), 5, MidpointRounding.AwayFromZero);
        var otherExpenses = decimal.Round(lines
            .Where(l => l.LedgerAccount?.AccountType == AccountType.Expense && !namedExpenses.Contains(l.LedgerAccount.Code))
            .Sum(l => l.Debit - l.Credit), 5, MidpointRounding.AwayFromZero);
        var totalExpenses = decimal.Round(materials + wages + operating + otherExpenses, 5, MidpointRounding.AwayFromZero);
        var netProfit = decimal.Round(netRevenue + otherIncome - totalExpenses, 5, MidpointRounding.AwayFromZero);

        return new ProfitAndLossDto(
            start, end, grossRevenue, discounts, netRevenue,
            decimal.Round(collectedCash, 5, MidpointRounding.AwayFromZero),
            materials, wages, operating, totalExpenses, netProfit, otherIncome, otherExpenses);
    }

    public async Task<AgingReceivablesDto> GetAgingReceivablesAsync(CancellationToken ct = default)
    {
        var now = DateTimeOffset.UtcNow;
        var openInvoices = await db.Invoices.AsNoTracking()
            .Include(i => i.Doctor)
            .Where(i => i.DocumentType == InvoiceDocumentType.Invoice
                        && (i.Status == InvoiceStatus.Issued || i.Status == InvoiceStatus.PartiallyPaid)
                        && i.BalanceDue > 0m)
            .ToListAsync(ct);

        var grouped = openInvoices
            .GroupBy(i => i.DoctorId)
            .Select(g =>
            {
                var doc = g.First().Doctor;
                decimal current = 0, d30 = 0, d60 = 0, d90 = 0, dOver = 0;
                foreach (var inv in g)
                {
                    var overdueDays = (now - inv.DueDateUtc).TotalDays;
                    if (overdueDays <= 0) current += inv.BalanceDue;
                    else if (overdueDays <= 30) d30 += inv.BalanceDue;
                    else if (overdueDays <= 60) d60 += inv.BalanceDue;
                    else if (overdueDays <= 90) d90 += inv.BalanceDue;
                    else dOver += inv.BalanceDue;
                }

                return new AgingDoctorBucketDto(
                    g.Key,
                    doc?.FullNameAr ?? string.Empty,
                    doc?.FullNameEn ?? string.Empty,
                    decimal.Round(current, 5),
                    decimal.Round(d30, 5),
                    decimal.Round(d60, 5),
                    decimal.Round(d90, 5),
                    decimal.Round(dOver, 5),
                    decimal.Round(current + d30 + d60 + d90 + dOver, 5));
            })
            .OrderByDescending(x => x.TotalBalance)
            .ToList();

        return new AgingReceivablesDto(now, decimal.Round(grouped.Sum(x => x.TotalBalance), 5), grouped);
    }

    public async Task<TrialBalanceDto> GetTrialBalanceAsync(CancellationToken ct = default)
    {
        var accounts = await db.LedgerAccounts.AsNoTracking().OrderBy(a => a.Code).ToListAsync(ct);
        var sums = await db.JournalLines.AsNoTracking()
            .GroupBy(l => l.LedgerAccountId)
            .Select(g => new { AccountId = g.Key, Debit = g.Sum(x => x.Debit), Credit = g.Sum(x => x.Credit) })
            .ToDictionaryAsync(x => x.AccountId, ct);

        var lines = accounts.Select(a =>
        {
            sums.TryGetValue(a.Id, out var s);
            var dr = decimal.Round(s?.Debit ?? 0m, 5);
            var cr = decimal.Round(s?.Credit ?? 0m, 5);
            return new TrialBalanceLineDto(a.Code, a.NameAr, a.NameEn, a.AccountType, dr, cr, decimal.Round(dr - cr, 5));
        }).ToList();

        var totalDr = decimal.Round(lines.Sum(l => l.TotalDebit), 5);
        var totalCr = decimal.Round(lines.Sum(l => l.TotalCredit), 5);

        return new TrialBalanceDto(DateTimeOffset.UtcNow, totalDr, totalCr, totalDr == totalCr, lines);
    }
}

public sealed class DashboardService(
    AppDbContext db,
    ITenantContext tenantContext,
    ILabCacheService cache) : IDashboardService
{
    private static readonly string[] ArMonths = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];
    private static readonly string[] EnMonths = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

    public Task<ExecutiveDashboardDto> GetExecutiveDashboardAsync(string period = "monthly", CancellationToken ct = default)
    {
        var tenantId = tenantContext.GetRequiredTenantId();
        return cache.GetOrCreateAsync(
            tenantId,
            LabCacheKeys.ExecutiveDashboard(period),
            TimeSpan.FromSeconds(45),
            innerCt => ComputeExecutiveDashboardAsync(innerCt),
            ct);
    }

    private async Task<ExecutiveDashboardDto> ComputeExecutiveDashboardAsync(CancellationToken ct)
    {
        // Every figure is aggregated in SQL; only six months of totals and a few top rows leave the database.
        var window = DashboardWindow.For(DateTimeOffset.UtcNow);
        var activeInvoicesQ = db.Invoices.AsNoTracking()
            .Where(i => i.Status != InvoiceStatus.Voided && i.DocumentType == InvoiceDocumentType.Invoice);
        var nonCancelledCasesQ = db.DentalCases.AsNoTracking().Where(c => c.Status != CaseStatus.Cancelled);
        var activeCasesQ = nonCancelledCasesQ.Where(c =>
            c.Status == CaseStatus.Received ||
            c.Status == CaseStatus.InProduction ||
            c.Status == CaseStatus.ReadyForDelivery ||
            c.Status == CaseStatus.Remake);

        var money = await LoadDashboardMoneyAsync(activeInvoicesQ, window, ct);
        var cases = await LoadDashboardCaseKpisAsync(nonCancelledCasesQ, activeCasesQ, window, ct);

        return new ExecutiveDashboardDto(
            decimal.Round(money.MonthlyRevenue, 2),
            decimal.Round(money.PreviousMonthRevenue, 2),
            decimal.Round(money.MonthlyCollected, 2),
            decimal.Round(money.MonthlyExpenses, 2),
            decimal.Round(money.MonthlyRevenue - money.MonthlyExpenses, 2),
            decimal.Round(money.Receivables, 2),
            decimal.Round(Math.Max(0m, money.SupplierPayables), 2),
            decimal.Round(money.MonthlyMaterials, 2),
            cases.LowStock,
            cases.Active,
            cases.DueTodayOrOverdue,
            cases.Urgent,
            cases.CompletedThisMonth,
            cases.Doctors,
            cases.UnitsThisMonth,
            await LoadRevenueSeriesAsync(activeInvoicesQ, window, ct),
            await LoadRestorationMixAsync(ct),
            await LoadPipelineAsync(nonCancelledCasesQ, ct),
            await LoadUrgentFeedAsync(activeCasesQ, window.Now, ct),
            await LoadTopDoctorsAsync(nonCancelledCasesQ, activeInvoicesQ, ct));
    }

    private const int DashboardSeriesMonths = 6;
    private const int DashboardTopRows = 5;
    private const int DashboardUrgentRows = 6;

    private sealed record DashboardWindow(DateTimeOffset Now, DateTimeOffset MonthStart, DateTimeOffset PrevMonthStart, DateTimeOffset SeriesStart, DateTimeOffset EndOfToday)
    {
        public static DashboardWindow For(DateTimeOffset now)
        {
            var monthStart = LabClock.StartOfMonthUtc(now);
            return new DashboardWindow(
                now,
                monthStart,
                monthStart.AddMonths(-1),
                monthStart.AddMonths(-(DashboardSeriesMonths - 1)),
                new DateTimeOffset(now.Year, now.Month, now.Day, 23, 59, 59, TimeSpan.Zero));
        }
    }

    private sealed record DashboardMoney(
        decimal MonthlyRevenue, decimal PreviousMonthRevenue, decimal Receivables, decimal MonthlyCollected,
        decimal MonthlyExpenses, decimal MonthlyMaterials, decimal SupplierPayables);

    private sealed record DashboardCaseKpis(
        int LowStock, int Doctors, int Active, int DueTodayOrOverdue, int Urgent, int CompletedThisMonth, int UnitsThisMonth);

    private async Task<DashboardMoney> LoadDashboardMoneyAsync(IQueryable<Invoice> activeInvoicesQ, DashboardWindow window, CancellationToken ct)
    {
        var monthStart = window.MonthStart;
        var prevMonthStart = window.PrevMonthStart;
        var monthlyRev = await activeInvoicesQ
            .Where(i => i.IssueDateUtc >= monthStart)
            .Select(i => (decimal?)i.TotalAmount).SumAsync(ct) ?? 0m;

        var prevRev = await activeInvoicesQ
            .Where(i => i.IssueDateUtc >= prevMonthStart && i.IssueDateUtc < monthStart)
            .Select(i => (decimal?)i.TotalAmount).SumAsync(ct) ?? 0m;

        var totalReceivables = await activeInvoicesQ
            .Where(i => i.BalanceDue > 0m)
            .Select(i => (decimal?)i.BalanceDue).SumAsync(ct) ?? 0m;

        var monthlyCollected = await db.Payments.AsNoTracking()
            .Where(p => !p.IsReversed && p.PaymentDateUtc >= monthStart)
            .Select(p => (decimal?)p.Amount).SumAsync(ct) ?? 0m;

        var monthlyMaterialPurchases = await db.MaterialPurchases.AsNoTracking()
            .Where(p => p.PurchaseDateUtc >= monthStart)
            .Select(p => (decimal?)p.TotalAmount).SumAsync(ct) ?? 0m;

        var monthlyExpensesOnly = await db.Expenses.AsNoTracking()
            .Where(e => !e.IsReversed && e.ExpenseDateUtc >= monthStart)
            .Select(e => (decimal?)e.Amount).SumAsync(ct) ?? 0m;

        var monthlyMaterialsExpenseOnly = await db.Expenses.AsNoTracking()
            .Where(e => !e.IsReversed && e.ExpenseDateUtc >= monthStart && e.Category == ExpenseCategory.Materials)
            .Select(e => (decimal?)e.Amount).SumAsync(ct) ?? 0m;

        var monthlyExp = monthlyExpensesOnly + monthlyMaterialPurchases;
        var monthlyMaterialsTotal = monthlyMaterialsExpenseOnly + monthlyMaterialPurchases;

        var supplierOpeningSum = await db.Suppliers.AsNoTracking()
            .Where(s => s.IsActive)
            .Select(s => (decimal?)s.OpeningBalance).SumAsync(ct) ?? 0m;
        var purchaseBalanceSum = await db.MaterialPurchases.AsNoTracking()
            .Where(p => p.BalanceDue > 0m)
            .Select(p => (decimal?)p.BalanceDue).SumAsync(ct) ?? 0m;
        // Payments no purchase absorbed (advances) reduce what the lab owes, as on the suppliers screen.
        var unappliedSupplierPayments = await db.SupplierPayments.AsNoTracking()
            .Where(p => p.UnappliedAmount > 0m && p.Supplier!.IsActive)
            .Select(p => (decimal?)p.UnappliedAmount).SumAsync(ct) ?? 0m;
        var totalSupplierPayables = supplierOpeningSum + purchaseBalanceSum - unappliedSupplierPayments;

        return new DashboardMoney(monthlyRev, prevRev, totalReceivables, monthlyCollected, monthlyExp, monthlyMaterialsTotal, totalSupplierPayables);
    }

    private async Task<DashboardCaseKpis> LoadDashboardCaseKpisAsync(
        IQueryable<DentalCase> nonCancelledCasesQ, IQueryable<DentalCase> activeCasesQ, DashboardWindow window, CancellationToken ct)
    {
        var monthStart = window.MonthStart;
        var endOfToday = window.EndOfToday;
        var lowStockCount = await db.InventoryItems.AsNoTracking()
            .CountAsync(i => i.IsActive && i.QuantityOnHand <= i.ReorderLevel, ct);
        var totalDoctors = await db.Doctors.AsNoTracking().CountAsync(d => !d.IsArchived, ct);

        var activeCasesCount = await activeCasesQ.CountAsync(ct);
        var dueTodayOrOverdue = await activeCasesQ.CountAsync(c => c.DueDateUtc <= endOfToday, ct);
        var urgentCount = await activeCasesQ.CountAsync(c => c.IsUrgent, ct);
        var completedThisMonth = await nonCancelledCasesQ.CountAsync(c =>
            (c.Status == CaseStatus.Delivered || c.Status == CaseStatus.Completed) &&
            (c.DeliveredAtUtc ?? c.CreatedAtUtc) >= monthStart, ct);

        var totalUnitsMonth = await db.CaseItems.AsNoTracking()
            .Where(i => i.Case != null && i.Case.Status != CaseStatus.Cancelled && i.Case.CreatedAtUtc >= monthStart)
            .Select(i => (int?)i.UnitCount).SumAsync(ct) ?? 0;

        return new DashboardCaseKpis(lowStockCount, totalDoctors, activeCasesCount, dueTodayOrOverdue, urgentCount, completedThisMonth, totalUnitsMonth);
    }

    private async Task<List<RevenueSeriesPointDto>> LoadRevenueSeriesAsync(
        IQueryable<Invoice> activeInvoicesQ, DashboardWindow window, CancellationToken ct)
    {
        var monthStart = window.MonthStart;
        var sixMonthsAgo = window.SeriesStart;
        var invSeriesRows = await activeInvoicesQ
            .Where(i => i.IssueDateUtc >= sixMonthsAgo)
            .GroupBy(i => new { i.IssueDateUtc.Year, i.IssueDateUtc.Month })
            .Select(g => new { g.Key.Year, g.Key.Month, Sum = g.Sum(x => x.TotalAmount) })
            .ToListAsync(ct);
        var paySeriesRows = await db.Payments.AsNoTracking()
            .Where(p => !p.IsReversed && p.PaymentDateUtc >= sixMonthsAgo)
            .GroupBy(p => new { p.PaymentDateUtc.Year, p.PaymentDateUtc.Month })
            .Select(g => new { g.Key.Year, g.Key.Month, Sum = g.Sum(x => x.Amount) })
            .ToListAsync(ct);
        var expSeriesRows = await db.Expenses.AsNoTracking()
            .Where(e => !e.IsReversed && e.ExpenseDateUtc >= sixMonthsAgo)
            .GroupBy(e => new { e.ExpenseDateUtc.Year, e.ExpenseDateUtc.Month })
            .Select(g => new { g.Key.Year, g.Key.Month, Sum = g.Sum(x => x.Amount) })
            .ToListAsync(ct);
        var purSeriesRows = await db.MaterialPurchases.AsNoTracking()
            .Where(p => p.PurchaseDateUtc >= sixMonthsAgo)
            .GroupBy(p => new { p.PurchaseDateUtc.Year, p.PurchaseDateUtc.Month })
            .Select(g => new { g.Key.Year, g.Key.Month, Sum = g.Sum(x => x.TotalAmount) })
            .ToListAsync(ct);

        var series = new List<RevenueSeriesPointDto>();
        for (int offset = 5; offset >= 0; offset--)
        {
            var mStart = monthStart.AddMonths(-offset);
            var invSum = invSeriesRows.FirstOrDefault(x => x.Year == mStart.Year && x.Month == mStart.Month)?.Sum ?? 0m;
            var paySum = paySeriesRows.FirstOrDefault(x => x.Year == mStart.Year && x.Month == mStart.Month)?.Sum ?? 0m;
            var expSum = (expSeriesRows.FirstOrDefault(x => x.Year == mStart.Year && x.Month == mStart.Month)?.Sum ?? 0m)
                         + (purSeriesRows.FirstOrDefault(x => x.Year == mStart.Year && x.Month == mStart.Month)?.Sum ?? 0m);
            series.Add(new RevenueSeriesPointDto(
                ArMonths[mStart.Month - 1],
                EnMonths[mStart.Month - 1],
                decimal.Round(invSum, 2),
                decimal.Round(paySum, 2),
                decimal.Round(expSum, 2),
                decimal.Round(paySum - expSum, 2)));
        }

        return series;
    }

    private async Task<List<RestorationMixItemDto>> LoadRestorationMixAsync(CancellationToken ct)
    {
        var mixRows = await db.CaseItems.AsNoTracking()
            .Where(i => i.Case != null && i.Case.Status != CaseStatus.Cancelled)
            .GroupBy(i => new { i.ServiceNameSnapshotAr, i.ServiceNameSnapshotEn })
            .Select(g => new
            {
                g.Key.ServiceNameSnapshotAr,
                g.Key.ServiceNameSnapshotEn,
                Units = g.Sum(x => x.UnitCount),
                Revenue = g.Sum(x => x.LineTotal),
            })
            .OrderByDescending(x => x.Units)
            .Take(DashboardTopRows)
            .ToListAsync(ct);

        var mix = mixRows
            .Select(x => new RestorationMixItemDto(
                x.ServiceNameSnapshotAr,
                x.ServiceNameSnapshotEn,
                x.Units,
                decimal.Round(x.Revenue, 2)))
            .ToList();

        return mix;
    }

    private static async Task<List<PipelineStageCountDto>> LoadPipelineAsync(IQueryable<DentalCase> nonCancelledCasesQ, CancellationToken ct)
    {
        var statusCounts = await nonCancelledCasesQ
            .GroupBy(c => c.Status)
            .Select(g => new { Status = g.Key, Count = g.Count() })
            .ToDictionaryAsync(x => x.Status, x => x.Count, ct);

        var pipeline = Enum.GetValues<CaseStatus>()
            .Where(s => s is not CaseStatus.Cancelled and not CaseStatus.OnHold)
            .Select(s => new PipelineStageCountDto(s.ToString(), statusCounts.GetValueOrDefault(s)))
            .ToList();

        return pipeline;
    }

    private static async Task<List<UrgentCaseFeedItemDto>> LoadUrgentFeedAsync(
        IQueryable<DentalCase> activeCasesQ, DateTimeOffset now, CancellationToken ct)
    {
        var urgentCases = await activeCasesQ
            .OrderBy(c => c.DueDateUtc)
            .Take(DashboardUrgentRows)
            .Select(c => new
            {
                c.Id,
                c.CaseNumber,
                c.PatientName,
                DoctorAr = c.Doctor != null ? c.Doctor.FullNameAr : string.Empty,
                DoctorEn = c.Doctor != null ? c.Doctor.FullNameEn : string.Empty,
                c.DueDateUtc,
                c.IsUrgent,
                Items = c.Items.Select(i => new { i.ServiceNameSnapshotAr, i.ServiceNameSnapshotEn, i.UnitCount }).ToList(),
                Stages = c.Stages.Select(s => new { s.Stage, s.SortOrder, s.Status }).ToList(),
            })
            .AsSplitQuery()
            .ToListAsync(ct);

        var urgentFeed = urgentCases.Select(c =>
        {
            var primary = c.Items.FirstOrDefault();
            var done = c.Stages.Count(s => s.Status is StageStatus.Completed or StageStatus.Skipped);
            var pct = c.Stages.Count == 0 ? 0 : (int)Math.Round(done * 100.0 / c.Stages.Count);
            var currStage = c.Stages.OrderBy(s => s.SortOrder)
                .FirstOrDefault(s => s.Status is StageStatus.InProgress or StageStatus.NotStarted)?.Stage.ToString() ?? "Ready";

            return new UrgentCaseFeedItemDto(
                c.Id, c.CaseNumber, c.PatientName, c.DoctorAr, c.DoctorEn,
                primary?.ServiceNameSnapshotAr ?? string.Empty,
                primary?.ServiceNameSnapshotEn ?? string.Empty,
                c.Items.Sum(i => i.UnitCount),
                currStage, pct, c.DueDateUtc, c.IsUrgent, c.DueDateUtc < now);
        }).ToList();

        return urgentFeed;
    }

    private async Task<List<TopDoctorWidgetDto>> LoadTopDoctorsAsync(
        IQueryable<DentalCase> nonCancelledCasesQ, IQueryable<Invoice> activeInvoicesQ, CancellationToken ct)
    {
        var docCaseStats = await nonCancelledCasesQ
            .GroupBy(c => c.DoctorId)
            .Select(g => new
            {
                DoctorId = g.Key,
                Active = g.Count(c => c.Status == CaseStatus.Received || c.Status == CaseStatus.InProduction || c.Status == CaseStatus.ReadyForDelivery),
                Uninvoiced = g.Count(c => c.InvoiceId == null),
            })
            .ToDictionaryAsync(x => x.DoctorId, ct);

        var docBalances = await activeInvoicesQ
            .Where(i => i.BalanceDue > 0m)
            .GroupBy(i => i.DoctorId)
            .Select(g => new { DoctorId = g.Key, Due = g.Sum(x => x.BalanceDue) })
            .ToDictionaryAsync(x => x.DoctorId, x => x.Due, ct);

        var doctorsSlim = await db.Doctors.AsNoTracking()
            .Where(d => !d.IsArchived)
            .Select(d => new
            {
                d.Id,
                d.FullNameAr,
                d.FullNameEn,
                d.OpeningBalance,
                City = d.Clinics.Where(c => !c.IsArchived).OrderByDescending(c => c.IsDefault).Select(c => c.City).FirstOrDefault(),
            })
            .ToListAsync(ct);

        var topDoctors = doctorsSlim.Select(d =>
            {
                docCaseStats.TryGetValue(d.Id, out var cs);
                var bal = d.OpeningBalance + docBalances.GetValueOrDefault(d.Id);
                return new TopDoctorWidgetDto(
                    d.Id, d.FullNameAr, d.FullNameEn, d.City,
                    cs?.Active ?? 0,
                    cs?.Uninvoiced ?? 0,
                    decimal.Round(bal, 2));
            })
            .OrderByDescending(x => x.ActiveCases)
            .ThenByDescending(x => x.BalanceDue)
            .Take(DashboardTopRows)
            .ToList();

        return topDoctors;
    }
}
