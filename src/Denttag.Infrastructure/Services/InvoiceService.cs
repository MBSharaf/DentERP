using System.Text.Json;
using Denttag.Application.Abstractions;
using Denttag.Application.Accounting;
using Denttag.Application.Common;
using Denttag.Application.Invoices;
using Denttag.Domain.Entities;
using Denttag.Domain.Exceptions;
using Denttag.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace Denttag.Infrastructure.Services;

public sealed class InvoiceService(
    AppDbContext db,
    ITenantContext tenantContext,
    ICurrentUser currentUser,
    IAccountingEngine accounting,
    ITenantSequenceGenerator sequences,
    ILabCacheService cache) : IInvoiceService
{
    private static readonly JsonSerializerOptions JsonOpts = new(JsonSerializerDefaults.Web);

    public async Task<PagedResult<InvoiceSummaryDto>> ListAsync(InvoiceFilterQuery query, CancellationToken ct = default)
    {
        var q = db.Invoices.AsNoTracking().AsQueryable();

        if (!string.IsNullOrWhiteSpace(query.Q))
        {
            var term = query.Q.Trim();
            q = q.Where(i =>
                i.InvoiceNumber.Contains(term) ||
                (i.Doctor != null && (i.Doctor.Code.Contains(term) || i.Doctor.FullNameAr.Contains(term) || i.Doctor.FullNameEn.Contains(term))));
        }

        if (query.DoctorId.HasValue) q = q.Where(i => i.DoctorId == query.DoctorId.Value);
        if (query.Status.HasValue) q = q.Where(i => i.Status == query.Status.Value);
        if (query.FromDate.HasValue) q = q.Where(i => i.IssueDateUtc >= query.FromDate.Value);
        if (query.ToDate.HasValue) q = q.Where(i => i.IssueDateUtc <= query.ToDate.Value);

        var total = await q.CountAsync(ct);
        if (total == 0)
            return PagedResult<InvoiceSummaryDto>.Create([], query.NormalizedPage, query.NormalizedPageSize, 0);

        // Column-only SQL projection — never pulls LabProfileSnapshotJson, DoctorSnapshotJson, or full InvoiceLines!
        var items = await q
            .OrderByDescending(i => i.IssueDateUtc)
            .Skip(query.Skip)
            .Take(query.NormalizedPageSize)
            .Select(i => new InvoiceSummaryDto(
                i.Id,
                i.InvoiceNumber,
                i.InvoiceMode,
                i.DocumentType,
                i.DoctorId,
                i.Doctor != null ? i.Doctor.FullNameAr : string.Empty,
                i.Doctor != null ? i.Doctor.FullNameEn : string.Empty,
                i.IssueDateUtc,
                i.DueDateUtc,
                i.Status,
                i.TotalAmount,
                i.PaidAmount,
                i.BalanceDue,
                i.Lines.Count))
            .ToListAsync(ct);

        return PagedResult<InvoiceSummaryDto>.Create(items, query.NormalizedPage, query.NormalizedPageSize, total);
    }

    public async Task<InvoiceDetailDto> GetByIdAsync(Guid id, CancellationToken ct = default)
    {
        var inv = await db.Invoices.AsNoTracking()
                      .Include(i => i.Doctor)
                      .Include(i => i.Lines)
                      .FirstOrDefaultAsync(i => i.Id == id, ct)
                  ?? throw new NotFoundException(nameof(Invoice), id);

        return MapDetail(inv);
    }

    public async Task<InvoiceDetailDto> IssueSingleCaseAsync(IssueSingleCaseInvoiceRequest request, CancellationToken ct = default)
    {
        var dentalCase = await db.DentalCases.AsNoTracking()
                             .FirstOrDefaultAsync(c => c.Id == request.CaseId, ct)
                         ?? throw new NotFoundException(nameof(DentalCase), request.CaseId);

        return await IssueInternalAsync(
            doctorId: dentalCase.DoctorId,
            caseIds: [dentalCase.Id],
            mode: InvoiceMode.SingleCase,
            issueDateUtc: request.IssueDateUtc,
            dueDateUtc: request.DueDateUtc,
            extraDiscount: request.DiscountAmount ?? 0m,
            notes: request.Notes,
            ct: ct);
    }

    public async Task<InvoiceDetailDto> IssueConsolidatedAsync(IssueConsolidatedInvoiceRequest request, CancellationToken ct = default)
    {
        if (request.CaseIds is null || request.CaseIds.Count == 0)
            throw new DomainRuleException("At least one case must be selected for a consolidated invoice.", "cases_required");

        return await IssueInternalAsync(
            doctorId: request.DoctorId,
            caseIds: request.CaseIds.Distinct().ToList(),
            mode: InvoiceMode.Consolidated,
            issueDateUtc: request.IssueDateUtc,
            dueDateUtc: request.DueDateUtc,
            extraDiscount: request.DiscountAmount,
            notes: request.Notes,
            ct: ct);
    }

    private async Task<InvoiceDetailDto> IssueInternalAsync(
        Guid doctorId,
        IReadOnlyList<Guid> caseIds,
        InvoiceMode mode,
        DateTimeOffset? issueDateUtc,
        DateTimeOffset? dueDateUtc,
        decimal extraDiscount,
        string? notes,
        CancellationToken ct)
    {
        if (extraDiscount < 0m)
            throw new DomainRuleException("Invoice discount cannot be negative.");

        var tenantId = tenantContext.GetRequiredTenantId();
        var strategy = db.Database.CreateExecutionStrategy();
        Guid createdInvoiceId = Guid.Empty;

        await strategy.ExecuteAsync(async () =>
        {
            await using var tx = await db.Database.BeginTransactionAsync(ct);

            var lab = await db.Laboratories.AsNoTracking().FirstOrDefaultAsync(l => l.Id == tenantId, ct)
                      ?? throw new NotFoundException(nameof(Laboratory), tenantId);
            var doctor = await db.Doctors.Include(d => d.Clinics).FirstOrDefaultAsync(d => d.Id == doctorId, ct)
                         ?? throw new NotFoundException(nameof(Doctor), doctorId);
            var cases = await LoadInvoiceableCasesAsync(doctorId, caseIds, ct);

            var issueDate = issueDateUtc ?? DateTimeOffset.UtcNow;
            var (seq, invPrefix) = await sequences.NextInvoiceAsync(tenantId, ct);
            var invoice = NewInvoiceHeader(tenantId, $"{invPrefix}-{issueDate.Year}-{seq:D5}", mode, lab, doctor,
                issueDate, dueDateUtc ?? issueDate.AddDays(DefaultPaymentTermDays), notes);

            var (subtotal, caseDiscounts) = AddInvoiceLines(invoice, cases);
            var totalDiscount = Math.Min(subtotal, decimal.Round(caseDiscounts + extraDiscount, 5, MidpointRounding.AwayFromZero));
            invoice.Subtotal = decimal.Round(subtotal, 5, MidpointRounding.AwayFromZero);
            invoice.DiscountAmount = totalDiscount;
            invoice.TotalAmount = decimal.Round(subtotal - totalDiscount, 5, MidpointRounding.AwayFromZero);
            invoice.PaidAmount = 0m;
            invoice.BalanceDue = invoice.TotalAmount;
            db.Invoices.Add(invoice);

            LockBilledCases(cases, invoice.Id);
            if (subtotal > 0m)
                await PostInvoiceJournalAsync(invoice, doctor, issueDate, ct);

            createdInvoiceId = await SaveInvoiceAsync(tx, invoice, ct);
        });

        await cache.InvalidateDashboardAsync(tenantId, ct);
        return await GetByIdAsync(createdInvoiceId, ct);
    }

    private const int DefaultPaymentTermDays = 15;

    /// <summary>The cases must exist, belong to the doctor, not be cancelled, and not be billed already.</summary>
    private async Task<List<DentalCase>> LoadInvoiceableCasesAsync(Guid doctorId, IReadOnlyList<Guid> caseIds, CancellationToken ct)
    {
        var cases = await db.DentalCases
            .Include(c => c.Items)
            .Include(c => c.Invoice)
            .Where(c => caseIds.Contains(c.Id))
            .ToListAsync(ct);

        if (cases.Count != caseIds.Count)
            throw new NotFoundException(nameof(DentalCase), string.Join(',', caseIds));
        if (cases.Any(c => c.DoctorId != doctorId))
            throw new DomainRuleException("All cases in an invoice must belong to the same doctor.", "mixed_doctors");
        if (cases.Any(c => c.Status == CaseStatus.Cancelled))
            throw new DomainRuleException("Cancelled cases cannot be invoiced.", "cancelled_case");

        var alreadyBilled = cases.FirstOrDefault(c => c.InvoiceId.HasValue);
        if (alreadyBilled is not null)
            throw new ConflictException(
                $"Case '{alreadyBilled.CaseNumber}' is already billed under invoice '{alreadyBilled.Invoice?.InvoiceNumber ?? alreadyBilled.InvoiceId.ToString()}'.",
                "case_already_invoiced");
        return cases;
    }

    /// <summary>The invoice keeps frozen copies of the lab profile and the doctor, so later edits never change it.</summary>
    private Invoice NewInvoiceHeader(
        Guid tenantId, string invoiceNumber, InvoiceMode mode, Laboratory lab, Doctor doctor,
        DateTimeOffset issueDate, DateTimeOffset dueDate, string? notes)
    {
        var defaultClinic = doctor.Clinics.FirstOrDefault(c => c.IsDefault) ?? doctor.Clinics.FirstOrDefault();
        var doctorSnapshot = new
        {
            doctor.Id,
            doctor.Code,
            doctor.FullNameAr,
            doctor.FullNameEn,
            doctor.Phone,
            ClinicName = defaultClinic?.Name,
            ClinicGovernorate = defaultClinic?.Governorate,
            ClinicCity = defaultClinic?.City,
            ClinicAddress = defaultClinic?.Address,
        };
        return new Invoice
        {
            TenantId = tenantId,
            InvoiceNumber = invoiceNumber,
            InvoiceMode = mode,
            DocumentType = InvoiceDocumentType.Invoice,
            DoctorId = doctor.Id,
            IssueDateUtc = issueDate,
            DueDateUtc = dueDate,
            Status = InvoiceStatus.Issued,
            LabProfileSnapshotJson = JsonSerializer.Serialize(LabProfileService.Map(lab), JsonOpts),
            DoctorSnapshotJson = JsonSerializer.Serialize(doctorSnapshot, JsonOpts),
            Notes = notes?.Trim(),
            CreatedByUserId = currentUser.UserId ?? Guid.Empty,
            IssuedAtUtc = DateTimeOffset.UtcNow,
        };
    }

    /// <summary>One line per restoration; a case's discount is spread evenly over its lines.</summary>
    private static (decimal Subtotal, decimal CaseDiscounts) AddInvoiceLines(Invoice invoice, IReadOnlyList<DentalCase> cases)
    {
        decimal subtotal = 0m;
        decimal caseDiscounts = 0m;
        foreach (var c in cases.OrderBy(x => x.CreatedAtUtc))
        {
            var perItemDiscount = c.DiscountAmount > 0m
                ? decimal.Round(c.DiscountAmount / Math.Max(1, c.Items.Count), 5, MidpointRounding.AwayFromZero)
                : 0m;
            foreach (var item in c.Items)
            {
                var salesTotal = decimal.Round(item.UnitPrice * item.UnitCount, 5, MidpointRounding.AwayFromZero);
                var lineDiscount = Math.Min(salesTotal, perItemDiscount);
                subtotal += salesTotal;
                caseDiscounts += lineDiscount;
                invoice.Lines.Add(new InvoiceLine
                {
                    TenantId = invoice.TenantId,
                    CaseId = c.Id,
                    CaseItemId = item.Id,
                    CaseNumberSnapshot = c.CaseNumber,
                    PatientNameSnapshot = c.PatientName,
                    DescriptionAr = $"{item.ServiceNameSnapshotAr} — {c.PatientName}",
                    DescriptionEn = $"{item.ServiceNameSnapshotEn} — {c.PatientName}",
                    ToothNumbersSnapshot = item.ToothNumbersCsv,
                    ShadeSnapshot = item.Shade,
                    Quantity = item.UnitCount,
                    UnitPrice = item.UnitPrice,
                    DiscountAmount = lineDiscount,
                    LineTotal = decimal.Round(salesTotal - lineDiscount, 5, MidpointRounding.AwayFromZero),
                });
            }
        }
        return (subtotal, caseDiscounts);
    }

    /// <summary>Billed cases point at the invoice; a delivered case is now complete.</summary>
    private static void LockBilledCases(IEnumerable<DentalCase> cases, Guid invoiceId)
    {
        foreach (var c in cases)
        {
            c.InvoiceId = invoiceId;
            if (c.Status == CaseStatus.Delivered)
                c.Status = CaseStatus.Completed;
        }
    }

    /// <summary>Dr receivables (and sales discounts) / Cr prosthetic revenue.</summary>
    private Task PostInvoiceJournalAsync(Invoice invoice, Doctor doctor, DateTimeOffset issueDate, CancellationToken ct)
    {
        var lines = new List<PostJournalLineInput>
        {
            new(SystemAccountCodes.AccountsReceivable, invoice.TotalAmount, 0m, doctor.Id),
            new(SystemAccountCodes.ProstheticRevenue, 0m, invoice.Subtotal, doctor.Id),
        };
        if (invoice.DiscountAmount > 0m)
            lines.Add(new(SystemAccountCodes.SalesDiscounts, invoice.DiscountAmount, 0m, doctor.Id));

        return accounting.PostJournalAsync(new PostJournalRequest(
            SourceType: "Invoice",
            SourceId: invoice.Id,
            Description: $"Issued invoice {invoice.InvoiceNumber} for {doctor.FullNameEn}",
            EntryDateUtc: issueDate,
            Lines: lines), ct);
    }

    /// <summary>A concurrency clash means another user billed one of the cases at the same moment.</summary>
    private async Task<Guid> SaveInvoiceAsync(Microsoft.EntityFrameworkCore.Storage.IDbContextTransaction tx, Invoice invoice, CancellationToken ct)
    {
        try
        {
            await db.SaveChangesAsync(ct);
            await tx.CommitAsync(ct);
            return invoice.Id;
        }
        catch (DbUpdateConcurrencyException)
        {
            await tx.RollbackAsync(ct);
            throw new ConflictException(
                "تم إصدار فاتورة لإحدى الحالات المحددة في نفس اللحظة من مستخدم آخر (تم منع الازدواج بنجاح).",
                "case_already_invoiced");
        }
    }

    public async Task<InvoiceDetailDto> VoidAsync(Guid id, VoidInvoiceRequest request, CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(request.Reason))
            throw new DomainRuleException("Void reason is required.");

        var invoice = await db.Invoices.Include(i => i.Doctor).FirstOrDefaultAsync(i => i.Id == id, ct)
                      ?? throw new NotFoundException(nameof(Invoice), id);

        if (invoice.Status == InvoiceStatus.Voided)
            throw new ConflictException("Invoice is already voided.");
        if (invoice.PaidAmount > 0m)
            throw new ConflictException("Cannot void an invoice with active payments. Reverse payments first or issue a Credit Note.", "invoice_has_payments");

        invoice.Status = InvoiceStatus.Voided;
        invoice.VoidedAtUtc = DateTimeOffset.UtcNow;
        invoice.VoidReason = request.Reason.Trim();
        invoice.BalanceDue = 0m;

        // Release linked cases so they can be re-invoiced cleanly
        var linkedCases = await db.DentalCases.Where(c => c.InvoiceId == invoice.Id).ToListAsync(ct);
        foreach (var c in linkedCases) c.InvoiceId = null;

        // Post exact reversing journal entry
        if (invoice.Subtotal > 0m)
        {
            var reverseLines = new List<PostJournalLineInput>
            {
                new(SystemAccountCodes.ProstheticRevenue, invoice.Subtotal, 0m, invoice.DoctorId),
                new(SystemAccountCodes.AccountsReceivable, 0m, invoice.TotalAmount, invoice.DoctorId),
            };
            if (invoice.DiscountAmount > 0m)
                reverseLines.Add(new(SystemAccountCodes.SalesDiscounts, 0m, invoice.DiscountAmount, invoice.DoctorId));

            await accounting.PostJournalAsync(new PostJournalRequest(
                SourceType: "VoidInvoice",
                SourceId: invoice.Id,
                Description: $"Voided invoice {invoice.InvoiceNumber}: {request.Reason}",
                EntryDateUtc: DateTimeOffset.UtcNow,
                Lines: reverseLines), ct);
        }

        await db.SaveChangesAsync(ct);
        await cache.InvalidateDashboardAsync(invoice.TenantId, ct);
        return await GetByIdAsync(id, ct);
    }

    public async Task<InvoiceDetailDto> IssueCreditNoteAsync(Guid originalInvoiceId, VoidInvoiceRequest request, CancellationToken ct = default)
    {
        var tenantId = tenantContext.GetRequiredTenantId();
        var original = await db.Invoices
                           .Include(i => i.Lines)
                           .FirstOrDefaultAsync(i => i.Id == originalInvoiceId, ct)
                       ?? throw new NotFoundException(nameof(Invoice), originalInvoiceId);

        if (original.DocumentType != InvoiceDocumentType.Invoice || original.Status == InvoiceStatus.Voided)
            throw new DomainRuleException("Credit notes can only be issued against active invoices.");

        var (seq, _) = await sequences.NextInvoiceAsync(tenantId, ct);
        var creditNote = new Invoice
        {
            TenantId = tenantId,
            InvoiceNumber = $"CN-{DateTimeOffset.UtcNow.Year}-{seq:D5}",
            InvoiceMode = original.InvoiceMode,
            DocumentType = InvoiceDocumentType.CreditNote,
            ReferencedInvoiceId = original.Id,
            DoctorId = original.DoctorId,
            IssueDateUtc = DateTimeOffset.UtcNow,
            DueDateUtc = DateTimeOffset.UtcNow,
            Status = InvoiceStatus.Issued,
            Subtotal = original.Subtotal,
            DiscountAmount = original.DiscountAmount,
            TotalAmount = original.TotalAmount,
            PaidAmount = 0m,
            BalanceDue = 0m,
            LabProfileSnapshotJson = original.LabProfileSnapshotJson,
            DoctorSnapshotJson = original.DoctorSnapshotJson,
            Notes = $"Credit note for {original.InvoiceNumber}: {request.Reason}",
            CreatedByUserId = currentUser.UserId ?? Guid.Empty,
            IssuedAtUtc = DateTimeOffset.UtcNow,
            Lines = original.Lines.Select(l => new InvoiceLine
            {
                TenantId = tenantId,
                CaseId = l.CaseId,
                CaseItemId = l.CaseItemId,
                CaseNumberSnapshot = l.CaseNumberSnapshot,
                PatientNameSnapshot = l.PatientNameSnapshot,
                DescriptionAr = l.DescriptionAr,
                DescriptionEn = l.DescriptionEn,
                ToothNumbersSnapshot = l.ToothNumbersSnapshot,
                ShadeSnapshot = l.ShadeSnapshot,
                Quantity = l.Quantity,
                UnitPrice = l.UnitPrice,
                DiscountAmount = l.DiscountAmount,
                LineTotal = l.LineTotal,
            }).ToList(),
        };

        db.Invoices.Add(creditNote);

        if (original.Subtotal > 0m)
        {
            var revLines = new List<PostJournalLineInput>
            {
                new(SystemAccountCodes.ProstheticRevenue, original.Subtotal, 0m, original.DoctorId),
                new(SystemAccountCodes.AccountsReceivable, 0m, original.TotalAmount, original.DoctorId),
            };
            if (original.DiscountAmount > 0m)
                revLines.Add(new(SystemAccountCodes.SalesDiscounts, 0m, original.DiscountAmount, original.DoctorId));

            await accounting.PostJournalAsync(new PostJournalRequest(
                SourceType: "CreditNote",
                SourceId: creditNote.Id,
                Description: $"Credit note {creditNote.InvoiceNumber} reversing {original.InvoiceNumber}",
                EntryDateUtc: DateTimeOffset.UtcNow,
                Lines: revLines), ct);
        }

        await db.SaveChangesAsync(ct);
        return await GetByIdAsync(creditNote.Id, ct);
    }

    private static InvoiceDetailDto MapDetail(Invoice i) => new(
        i.Id,
        i.InvoiceNumber,
        i.InvoiceMode,
        i.DocumentType,
        i.ReferencedInvoiceId,
        i.DoctorId,
        i.Doctor?.FullNameAr ?? string.Empty,
        i.Doctor?.FullNameEn ?? string.Empty,
        i.IssueDateUtc,
        i.DueDateUtc,
        i.Status,
        i.Subtotal,
        i.DiscountAmount,
        i.TotalAmount,
        i.PaidAmount,
        i.BalanceDue,
        i.LabProfileSnapshotJson,
        i.Notes,
        i.VoidReason,
        i.Lines.Select(l => new InvoiceLineDto(
            l.Id, l.CaseId, l.CaseNumberSnapshot, l.PatientNameSnapshot,
            l.DescriptionAr, l.DescriptionEn, l.ToothNumbersSnapshot, l.ShadeSnapshot,
            l.Quantity, l.UnitPrice, l.DiscountAmount, l.LineTotal)).ToList());
}
