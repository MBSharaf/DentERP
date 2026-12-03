using DentERP.Application.Abstractions;
using DentERP.Application.Accounting;
using DentERP.Application.Common;
using DentERP.Application.Dashboard;
using DentERP.Domain.Entities;
using DentERP.Domain.Exceptions;
using DentERP.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace DentERP.Infrastructure.Services;

public sealed class PaymentService(
    AppDbContext db,
    ITenantContext tenantContext,
    ICurrentUser currentUser,
    IAccountingEngine accounting) : IPaymentService
{
    public async Task<PagedResult<PaymentDto>> ListAsync(PagedQuery query, Guid? doctorId, CancellationToken ct = default)
    {
        var q = db.Payments.AsNoTracking()
            .Include(p => p.Doctor)
            .Include(p => p.Allocations).ThenInclude(a => a.Invoice)
            .AsQueryable();

        if (doctorId.HasValue) q = q.Where(p => p.DoctorId == doctorId.Value);

        var total = await q.CountAsync(ct);
        var items = await q
            .OrderByDescending(p => p.PaymentDateUtc)
            .Skip(query.Skip)
            .Take(query.NormalizedPageSize)
            .ToListAsync(ct);

        var dtos = items.Select(Map).ToList();
        return PagedResult<PaymentDto>.Create(dtos, query.NormalizedPage, query.NormalizedPageSize, total);
    }

    public async Task<PaymentDto> RecordAsync(RecordPaymentRequest request, CancellationToken ct = default)
    {
        var tenantId = tenantContext.GetRequiredTenantId();
        if (request.Amount <= 0m)
            throw new DomainRuleException("Payment amount must be greater than zero.", "invalid_payment_amount");

        var doctor = await db.Doctors.FirstOrDefaultAsync(d => d.Id == request.DoctorId, ct)
                     ?? throw new NotFoundException(nameof(Doctor), request.DoctorId);

        var lab = await db.Laboratories.FirstOrDefaultAsync(l => l.Id == tenantId, ct)
                  ?? throw new NotFoundException(nameof(Laboratory), tenantId);

        var amount = decimal.Round(request.Amount, 5, MidpointRounding.AwayFromZero);
        var paymentDate = request.PaymentDateUtc ?? DateTimeOffset.UtcNow;
        var seq = lab.NextReceiptNumber++;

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

        var cashOrBankCode = request.Method == PaymentMethod.Cash
            ? SystemAccountCodes.Cash
            : SystemAccountCodes.BankAndWallets;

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

        var loaded = await db.Payments.AsNoTracking()
            .Include(p => p.Doctor)
            .Include(p => p.Allocations).ThenInclude(a => a.Invoice)
            .FirstAsync(p => p.Id == payment.Id, ct);
        return Map(loaded);
    }

    public async Task<PaymentDto> ReverseAsync(Guid paymentId, CancellationToken ct = default)
    {
        var payment = await db.Payments
                          .Include(p => p.Doctor)
                          .Include(p => p.Allocations).ThenInclude(a => a.Invoice)
                          .FirstOrDefaultAsync(p => p.Id == paymentId, ct)
                      ?? throw new NotFoundException(nameof(Payment), paymentId);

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

        var cashOrBankCode = payment.Method == PaymentMethod.Cash
            ? SystemAccountCodes.Cash
            : SystemAccountCodes.BankAndWallets;

        await accounting.PostJournalAsync(new PostJournalRequest(
            SourceType: "PaymentReversal",
            SourceId: payment.Id,
            Description: $"Reversed payment {payment.ReceiptNumber}",
            EntryDateUtc: DateTimeOffset.UtcNow,
            Lines:
            [
                new(SystemAccountCodes.AccountsReceivable, payment.Amount, 0m, payment.DoctorId),
                new(cashOrBankCode, 0m, payment.Amount, payment.DoctorId),
            ]), ct);

        await db.SaveChangesAsync(ct);
        return Map(payment);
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
            a.AllocatedAmount)).ToList());
}

public sealed class ExpenseService(
    AppDbContext db,
    ITenantContext tenantContext,
    ICurrentUser currentUser,
    IAccountingEngine accounting) : IExpenseService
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
                e.CreatedAtUtc))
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
        };

        db.Expenses.Add(expense);

        var cashOrBank = request.PaymentMethod == PaymentMethod.Cash
            ? SystemAccountCodes.Cash
            : SystemAccountCodes.BankAndWallets;

        await accounting.PostJournalAsync(new PostJournalRequest(
            SourceType: "Expense",
            SourceId: expense.Id,
            Description: $"Expense ({request.Category}): {request.VendorName} - {request.Description}",
            EntryDateUtc: expDate,
            Lines:
            [
                new(accountCode, amount, 0m),
                new(cashOrBank, 0m, amount),
            ]), ct);

        await db.SaveChangesAsync(ct);

        return new ExpenseDto(
            expense.Id, expense.Category, accountCode, expense.VendorName,
            expense.Description, expense.Amount, expense.PaymentMethod,
            expense.ExpenseDateUtc, expense.CreatedAtUtc);
    }

    public async Task DeleteAsync(Guid id, CancellationToken ct = default)
    {
        var expense = await db.Expenses.Include(e => e.LedgerAccount).FirstOrDefaultAsync(e => e.Id == id, ct)
                      ?? throw new NotFoundException(nameof(Expense), id);

        expense.IsDeleted = true;
        expense.DeletedAtUtc = DateTimeOffset.UtcNow;

        var cashOrBank = expense.PaymentMethod == PaymentMethod.Cash
            ? SystemAccountCodes.Cash
            : SystemAccountCodes.BankAndWallets;

        await accounting.PostJournalAsync(new PostJournalRequest(
            SourceType: "ExpenseReversal",
            SourceId: expense.Id,
            Description: $"Reversed expense: {expense.Description}",
            EntryDateUtc: DateTimeOffset.UtcNow,
            Lines:
            [
                new(cashOrBank, expense.Amount, 0m),
                new(expense.LedgerAccount?.Code ?? SystemAccountCodes.OperatingExpenses, 0m, expense.Amount),
            ]), ct);

        await db.SaveChangesAsync(ct);
    }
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
        var start = from ?? new DateTimeOffset(DateTimeOffset.UtcNow.Year, DateTimeOffset.UtcNow.Month, 1, 0, 0, 0, TimeSpan.Zero);
        var end = to ?? DateTimeOffset.UtcNow;

        var lines = await db.JournalLines.AsNoTracking()
            .Include(l => l.LedgerAccount)
            .Include(l => l.JournalEntry)
            .Where(l => l.JournalEntry != null && l.JournalEntry.EntryDateUtc >= start && l.JournalEntry.EntryDateUtc <= end)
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
        var totalExpenses = decimal.Round(materials + wages + operating, 5, MidpointRounding.AwayFromZero);
        var netProfit = decimal.Round(netRevenue - totalExpenses, 5, MidpointRounding.AwayFromZero);

        return new ProfitAndLossDto(
            start, end, grossRevenue, discounts, netRevenue,
            decimal.Round(collectedCash, 5, MidpointRounding.AwayFromZero),
            materials, wages, operating, totalExpenses, netProfit);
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

public sealed class DashboardService(AppDbContext db) : IDashboardService
{
    private static readonly string[] ArMonths = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];
    private static readonly string[] EnMonths = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

    public async Task<ExecutiveDashboardDto> GetExecutiveDashboardAsync(string period = "monthly", CancellationToken ct = default)
    {
        var now = DateTimeOffset.UtcNow;
        var monthStart = new DateTimeOffset(now.Year, now.Month, 1, 0, 0, 0, TimeSpan.Zero);
        var prevMonthStart = monthStart.AddMonths(-1);
        var endOfToday = new DateTimeOffset(now.Year, now.Month, now.Day, 23, 59, 59, TimeSpan.Zero);

        var invoices = await db.Invoices.AsNoTracking()
            .Where(i => i.Status != InvoiceStatus.Voided && i.DocumentType == InvoiceDocumentType.Invoice)
            .ToListAsync(ct);

        var payments = await db.Payments.AsNoTracking().Where(p => !p.IsReversed).ToListAsync(ct);
        var expenses = await db.Expenses.AsNoTracking().ToListAsync(ct);
        var purchases = await db.MaterialPurchases.AsNoTracking().ToListAsync(ct);
        var suppliers = await db.Suppliers.AsNoTracking().Where(s => s.IsActive).ToListAsync(ct);
        var lowStockCount = await db.InventoryItems.AsNoTracking().CountAsync(i => i.IsActive && i.QuantityOnHand <= i.ReorderLevel, ct);

        var monthlyRev = invoices.Where(i => i.IssueDateUtc >= monthStart).Sum(i => i.TotalAmount);
        var prevRev = invoices.Where(i => i.IssueDateUtc >= prevMonthStart && i.IssueDateUtc < monthStart).Sum(i => i.TotalAmount);
        var monthlyCollected = payments.Where(p => p.PaymentDateUtc >= monthStart).Sum(p => p.Amount);
        var monthlyMaterialPurchases = purchases.Where(p => p.PurchaseDateUtc >= monthStart).Sum(p => p.TotalAmount);
        var monthlyExp = expenses.Where(e => e.ExpenseDateUtc >= monthStart).Sum(e => e.Amount) + monthlyMaterialPurchases;
        var totalReceivables = invoices.Where(i => i.BalanceDue > 0m).Sum(i => i.BalanceDue);
        var totalSupplierPayables = suppliers.Sum(s => s.OpeningBalance) + purchases.Sum(p => p.BalanceDue);
        var monthlyMaterialsTotal = expenses.Where(e => e.ExpenseDateUtc >= monthStart && e.Category == ExpenseCategory.Materials).Sum(e => e.Amount) + monthlyMaterialPurchases;

        var allCases = await db.DentalCases.AsNoTracking()
            .Include(c => c.Doctor)
            .Include(c => c.Items)
            .Include(c => c.Stages)
            .Where(c => c.Status != CaseStatus.Cancelled)
            .ToListAsync(ct);

        var activeCases = allCases.Where(c => c.Status is CaseStatus.Received or CaseStatus.InProduction or CaseStatus.ReadyForDelivery or CaseStatus.Remake).ToList();
        var dueTodayOrOverdue = activeCases.Count(c => c.DueDateUtc <= endOfToday);
        var urgentCount = activeCases.Count(c => c.IsUrgent);
        var completedThisMonth = allCases.Count(c => c.Status is CaseStatus.Delivered or CaseStatus.Completed && (c.DeliveredAtUtc ?? c.CreatedAtUtc) >= monthStart);
        var totalDoctors = await db.Doctors.AsNoTracking().CountAsync(d => !d.IsArchived, ct);
        var totalUnitsMonth = allCases.Where(c => c.CreatedAtUtc >= monthStart).SelectMany(c => c.Items).Sum(i => i.UnitCount);

        // Build 6-month revenue series
        var series = new List<RevenueSeriesPointDto>();
        for (int offset = 5; offset >= 0; offset--)
        {
            var mStart = monthStart.AddMonths(-offset);
            var mEnd = mStart.AddMonths(1);
            var invSum = invoices.Where(i => i.IssueDateUtc >= mStart && i.IssueDateUtc < mEnd).Sum(i => i.TotalAmount);
            var paySum = payments.Where(p => p.PaymentDateUtc >= mStart && p.PaymentDateUtc < mEnd).Sum(p => p.Amount);
            var expSum = expenses.Where(e => e.ExpenseDateUtc >= mStart && e.ExpenseDateUtc < mEnd).Sum(e => e.Amount)
                         + purchases.Where(p => p.PurchaseDateUtc >= mStart && p.PurchaseDateUtc < mEnd).Sum(p => p.TotalAmount);
            series.Add(new RevenueSeriesPointDto(
                ArMonths[mStart.Month - 1],
                EnMonths[mStart.Month - 1],
                decimal.Round(invSum, 2),
                decimal.Round(paySum, 2),
                decimal.Round(expSum, 2),
                decimal.Round(paySum - expSum, 2)));
        }

        // Restoration mix
        var mix = allCases.SelectMany(c => c.Items)
            .GroupBy(i => new { i.ServiceNameSnapshotAr, i.ServiceNameSnapshotEn })
            .Select(g => new RestorationMixItemDto(g.Key.ServiceNameSnapshotAr, g.Key.ServiceNameSnapshotEn, g.Sum(x => x.UnitCount), decimal.Round(g.Sum(x => x.LineTotal), 2)))
            .OrderByDescending(x => x.Units)
            .Take(5)
            .ToList();

        // Pipeline breakdown
        var pipeline = Enum.GetValues<CaseStatus>()
            .Where(s => s is not CaseStatus.Cancelled and not CaseStatus.OnHold)
            .Select(s => new PipelineStageCountDto(s.ToString(), allCases.Count(c => c.Status == s)))
            .ToList();

        // Urgent / upcoming deadlines feed
        var urgentFeed = activeCases
            .OrderBy(c => c.DueDateUtc)
            .Take(6)
            .Select(c =>
            {
                var primary = c.Items.FirstOrDefault();
                var done = c.Stages.Count(s => s.Status is StageStatus.Completed or StageStatus.Skipped);
                var pct = c.Stages.Count == 0 ? 0 : (int)Math.Round(done * 100.0 / c.Stages.Count);
                var currStage = c.Stages.OrderBy(s => s.SortOrder)
                    .FirstOrDefault(s => s.Status is StageStatus.InProgress or StageStatus.NotStarted)?.Stage.ToString() ?? "Ready";

                return new UrgentCaseFeedItemDto(
                    c.Id, c.CaseNumber, c.PatientName,
                    c.Doctor?.FullNameAr ?? string.Empty,
                    c.Doctor?.FullNameEn ?? string.Empty,
                    primary?.ServiceNameSnapshotAr ?? string.Empty,
                    primary?.ServiceNameSnapshotEn ?? string.Empty,
                    c.Items.Sum(i => i.UnitCount),
                    currStage, pct, c.DueDateUtc, c.IsUrgent, c.DueDateUtc < now);
            })
            .ToList();

        // Top active doctors
        var doctors = await db.Doctors.AsNoTracking().Include(d => d.Clinics).Where(d => !d.IsArchived).ToListAsync(ct);
        var topDoctors = doctors.Select(d =>
            {
                var docCases = allCases.Where(c => c.DoctorId == d.Id).ToList();
                var bal = d.OpeningBalance + invoices.Where(i => i.DoctorId == d.Id).Sum(i => i.BalanceDue);
                var city = (d.Clinics.FirstOrDefault(c => c.IsDefault) ?? d.Clinics.FirstOrDefault())?.City;
                return new TopDoctorWidgetDto(
                    d.Id, d.FullNameAr, d.FullNameEn, city,
                    docCases.Count(c => c.Status is CaseStatus.Received or CaseStatus.InProduction or CaseStatus.ReadyForDelivery),
                    docCases.Count(c => c.InvoiceId == null),
                    decimal.Round(bal, 2));
            })
            .OrderByDescending(x => x.ActiveCases)
            .ThenByDescending(x => x.BalanceDue)
            .Take(5)
            .ToList();

        return new ExecutiveDashboardDto(
            decimal.Round(monthlyRev, 2),
            decimal.Round(prevRev, 2),
            decimal.Round(monthlyCollected, 2),
            decimal.Round(monthlyExp, 2),
            decimal.Round(monthlyRev - monthlyExp, 2),
            decimal.Round(totalReceivables, 2),
            decimal.Round(Math.Max(0m, totalSupplierPayables), 2),
            decimal.Round(monthlyMaterialsTotal, 2),
            lowStockCount,
            activeCases.Count,
            dueTodayOrOverdue,
            urgentCount,
            completedThisMonth,
            totalDoctors,
            totalUnitsMonth,
            series, mix, pipeline, urgentFeed, topDoctors);
    }
}
