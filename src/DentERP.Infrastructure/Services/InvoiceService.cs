using System.Text.Json;
using DentERP.Application.Abstractions;
using DentERP.Application.Accounting;
using DentERP.Application.Common;
using DentERP.Application.Invoices;
using DentERP.Domain.Entities;
using DentERP.Domain.Exceptions;
using DentERP.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace DentERP.Infrastructure.Services;

public sealed class InvoiceService(
    AppDbContext db,
    ITenantContext tenantContext,
    ICurrentUser currentUser,
    IAccountingEngine accounting) : IInvoiceService
{
    private static readonly JsonSerializerOptions JsonOpts = new(JsonSerializerDefaults.Web);

    public async Task<PagedResult<InvoiceSummaryDto>> ListAsync(InvoiceFilterQuery query, CancellationToken ct = default)
    {
        var q = db.Invoices.AsNoTracking()
            .Include(i => i.Doctor)
            .Include(i => i.Lines)
            .Include(i => i.EtaDocument)
            .AsQueryable();

        if (!string.IsNullOrWhiteSpace(query.Q))
        {
            var term = query.Q.Trim();
            q = q.Where(i =>
                i.InvoiceNumber.Contains(term) ||
                (i.Doctor != null && (i.Doctor.FullNameAr.Contains(term) || i.Doctor.FullNameEn.Contains(term))));
        }

        if (query.DoctorId.HasValue) q = q.Where(i => i.DoctorId == query.DoctorId.Value);
        if (query.Status.HasValue) q = q.Where(i => i.Status == query.Status.Value);
        if (query.FromDate.HasValue) q = q.Where(i => i.IssueDateUtc >= query.FromDate.Value);
        if (query.ToDate.HasValue) q = q.Where(i => i.IssueDateUtc <= query.ToDate.Value);

        var total = await q.CountAsync(ct);
        var list = await q
            .OrderByDescending(i => i.IssueDateUtc)
            .Skip(query.Skip)
            .Take(query.NormalizedPageSize)
            .ToListAsync(ct);

        var items = list.Select(i => new InvoiceSummaryDto(
            i.Id,
            i.InvoiceNumber,
            i.InvoiceMode,
            i.DocumentType,
            i.DoctorId,
            i.Doctor?.FullNameAr ?? string.Empty,
            i.Doctor?.FullNameEn ?? string.Empty,
            i.IssueDateUtc,
            i.DueDateUtc,
            i.Status,
            i.TotalAmount,
            i.PaidAmount,
            i.BalanceDue,
            i.Lines.Count,
            i.EtaDocument?.Status.ToString())).ToList();

        return PagedResult<InvoiceSummaryDto>.Create(items, query.NormalizedPage, query.NormalizedPageSize, total);
    }

    public async Task<InvoiceDetailDto> GetByIdAsync(Guid id, CancellationToken ct = default)
    {
        var inv = await db.Invoices.AsNoTracking()
                      .Include(i => i.Doctor)
                      .Include(i => i.Lines)
                      .Include(i => i.EtaDocument)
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
            overrideVatRate: request.VatRate,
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
            overrideVatRate: request.VatRate,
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
        decimal? overrideVatRate,
        string? notes,
        CancellationToken ct)
    {
        var tenantId = tenantContext.GetRequiredTenantId();
        var strategy = db.Database.CreateExecutionStrategy();
        Guid createdInvoiceId = Guid.Empty;

        await strategy.ExecuteAsync(async () =>
        {
            await using var tx = await db.Database.BeginTransactionAsync(ct);

            var lab = await db.Laboratories.FirstOrDefaultAsync(l => l.Id == tenantId, ct)
                      ?? throw new NotFoundException(nameof(Laboratory), tenantId);

            var doctor = await db.Doctors.Include(d => d.Clinics).FirstOrDefaultAsync(d => d.Id == doctorId, ct)
                         ?? throw new NotFoundException(nameof(Doctor), doctorId);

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

            // Double-billing guard (Review Focus #2)
            var alreadyBilled = cases.FirstOrDefault(c => c.InvoiceId.HasValue);
            if (alreadyBilled is not null)
                throw new ConflictException(
                    $"Case '{alreadyBilled.CaseNumber}' is already billed under invoice '{alreadyBilled.Invoice?.InvoiceNumber ?? alreadyBilled.InvoiceId.ToString()}'.",
                    "case_already_invoiced");

            var vatRate = overrideVatRate ?? lab.DefaultVatRate;
            if (vatRate is < 0m or > 30m)
                throw new DomainRuleException("VAT rate must be between 0% and 30%.");

            var issueDate = issueDateUtc ?? DateTimeOffset.UtcNow;
            var dueDate = dueDateUtc ?? issueDate.AddDays(15);
            var seq = lab.NextInvoiceNumber++;
            var invoiceNumber = $"{lab.InvoicePrefix}-{issueDate.Year}-{seq:D5}";

            // Freeze Lab Profile & Doctor Snapshots for legal immutability (Review Focus #3)
            var labProfileSnapshot = LabProfileService.Map(lab);
            var defaultClinic = doctor.Clinics.FirstOrDefault(c => c.IsDefault) ?? doctor.Clinics.FirstOrDefault();
            var doctorSnapshot = new
            {
                doctor.Id,
                doctor.Code,
                doctor.FullNameAr,
                doctor.FullNameEn,
                doctor.Phone,
                doctor.TaxRegistrationNumber,
                doctor.EtaReceiverType,
                ClinicName = defaultClinic?.Name,
                ClinicGovernorate = defaultClinic?.Governorate,
                ClinicCity = defaultClinic?.City,
                ClinicAddress = defaultClinic?.Address,
            };

            var invoice = new Invoice
            {
                TenantId = tenantId,
                InvoiceNumber = invoiceNumber,
                InvoiceMode = mode,
                DocumentType = InvoiceDocumentType.Invoice,
                DoctorId = doctor.Id,
                IssueDateUtc = issueDate,
                DueDateUtc = dueDate,
                Status = InvoiceStatus.Issued,
                VatRate = vatRate,
                LabProfileSnapshotJson = JsonSerializer.Serialize(labProfileSnapshot, JsonOpts),
                DoctorSnapshotJson = JsonSerializer.Serialize(doctorSnapshot, JsonOpts),
                Notes = notes?.Trim(),
                CreatedByUserId = currentUser.UserId ?? Guid.Empty,
                IssuedAtUtc = DateTimeOffset.UtcNow,
            };

            decimal subtotal = 0m;
            decimal caseLevelDiscounts = 0m;
            decimal vatTotal = 0m;

            foreach (var c in cases.OrderBy(x => x.CreatedAtUtc))
            {
                var lineShareCount = Math.Max(1, c.Items.Count);
                var perItemCaseDiscount = c.DiscountAmount > 0m
                    ? decimal.Round(c.DiscountAmount / lineShareCount, 5, MidpointRounding.AwayFromZero)
                    : 0m;

                foreach (var item in c.Items)
                {
                    var salesTotal = decimal.Round(item.UnitPrice * item.UnitCount, 5, MidpointRounding.AwayFromZero);
                    var lineDiscount = Math.Min(salesTotal, perItemCaseDiscount);
                    var netLine = decimal.Round(salesTotal - lineDiscount, 5, MidpointRounding.AwayFromZero);
                    var lineVat = decimal.Round(netLine * (vatRate / 100m), 5, MidpointRounding.AwayFromZero);
                    var lineTotal = decimal.Round(netLine + lineVat, 5, MidpointRounding.AwayFromZero);

                    subtotal += salesTotal;
                    caseLevelDiscounts += lineDiscount;
                    vatTotal += lineVat;

                    invoice.Lines.Add(new InvoiceLine
                    {
                        TenantId = tenantId,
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
                        VatRate = vatRate,
                        VatAmount = lineVat,
                        LineTotal = lineTotal,
                        EtaItemCodeSnapshot = item.EtaItemCodeSnapshot,
                    });
                }
            }

            if (extraDiscount < 0m)
                throw new DomainRuleException("Invoice discount cannot be negative.");

            var totalDiscount = Math.Min(subtotal, decimal.Round(caseLevelDiscounts + extraDiscount, 5, MidpointRounding.AwayFromZero));
            var netBeforeVat = decimal.Round(subtotal - totalDiscount, 5, MidpointRounding.AwayFromZero);
            // Recalculate VAT accurately if an extra invoice-level discount was applied
            if (extraDiscount > 0m)
                vatTotal = decimal.Round(netBeforeVat * (vatRate / 100m), 5, MidpointRounding.AwayFromZero);

            var grandTotal = decimal.Round(netBeforeVat + vatTotal, 5, MidpointRounding.AwayFromZero);

            invoice.Subtotal = decimal.Round(subtotal, 5, MidpointRounding.AwayFromZero);
            invoice.DiscountAmount = totalDiscount;
            invoice.VatAmount = decimal.Round(vatTotal, 5, MidpointRounding.AwayFromZero);
            invoice.TotalAmount = grandTotal;
            invoice.PaidAmount = 0m;
            invoice.BalanceDue = grandTotal;

            db.Invoices.Add(invoice);

            // Lock all billed cases atomically
            foreach (var c in cases)
            {
                c.InvoiceId = invoice.Id;
                if (c.Status == CaseStatus.Delivered)
                    c.Status = CaseStatus.Completed;
            }

            // Post balanced double-entry journal: Dr AR, Dr SalesDiscounts | Cr Revenue, Cr VAT Payable
            if (subtotal > 0m)
            {
                var journalLines = new List<PostJournalLineInput>
                {
                    new(SystemAccountCodes.AccountsReceivable, grandTotal, 0m, doctor.Id),
                    new(SystemAccountCodes.ProstheticRevenue, 0m, invoice.Subtotal, doctor.Id),
                };
                if (totalDiscount > 0m)
                    journalLines.Add(new(SystemAccountCodes.SalesDiscounts, totalDiscount, 0m, doctor.Id));
                if (invoice.VatAmount > 0m)
                    journalLines.Add(new(SystemAccountCodes.VatPayable, 0m, invoice.VatAmount, doctor.Id));

                await accounting.PostJournalAsync(new PostJournalRequest(
                    SourceType: "Invoice",
                    SourceId: invoice.Id,
                    Description: $"Issued invoice {invoice.InvoiceNumber} for {doctor.FullNameEn}",
                    EntryDateUtc: issueDate,
                    Lines: journalLines), ct);
            }

            await db.SaveChangesAsync(ct);
            await tx.CommitAsync(ct);
            createdInvoiceId = invoice.Id;
        });

        return await GetByIdAsync(createdInvoiceId, ct);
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
            if (invoice.VatAmount > 0m)
                reverseLines.Add(new(SystemAccountCodes.VatPayable, invoice.VatAmount, 0m, invoice.DoctorId));

            await accounting.PostJournalAsync(new PostJournalRequest(
                SourceType: "VoidInvoice",
                SourceId: invoice.Id,
                Description: $"Voided invoice {invoice.InvoiceNumber}: {request.Reason}",
                EntryDateUtc: DateTimeOffset.UtcNow,
                Lines: reverseLines), ct);
        }

        await db.SaveChangesAsync(ct);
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

        var lab = await db.Laboratories.FirstOrDefaultAsync(l => l.Id == tenantId, ct)
                  ?? throw new NotFoundException(nameof(Laboratory), tenantId);

        var seq = lab.NextInvoiceNumber++;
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
            VatRate = original.VatRate,
            VatAmount = original.VatAmount,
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
                VatRate = l.VatRate,
                VatAmount = l.VatAmount,
                LineTotal = l.LineTotal,
                EtaItemCodeSnapshot = l.EtaItemCodeSnapshot,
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
            if (original.VatAmount > 0m)
                revLines.Add(new(SystemAccountCodes.VatPayable, original.VatAmount, 0m, original.DoctorId));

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
        i.VatRate,
        i.VatAmount,
        i.TotalAmount,
        i.PaidAmount,
        i.BalanceDue,
        i.LabProfileSnapshotJson,
        i.Notes,
        i.VoidReason,
        i.EtaDocument?.Status.ToString(),
        i.EtaDocument?.DocumentUuid,
        i.EtaDocument?.QrPayload,
        i.Lines.Select(l => new InvoiceLineDto(
            l.Id, l.CaseId, l.CaseNumberSnapshot, l.PatientNameSnapshot,
            l.DescriptionAr, l.DescriptionEn, l.ToothNumbersSnapshot, l.ShadeSnapshot,
            l.Quantity, l.UnitPrice, l.DiscountAmount, l.VatRate, l.VatAmount, l.LineTotal)).ToList());
}
