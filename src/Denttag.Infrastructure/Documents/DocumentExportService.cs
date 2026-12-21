using System.Text.Json;
using ClosedXML.Excel;
using Denttag.Application.Abstractions;
using Denttag.Application.Invoices;
using Denttag.Application.LabProfile;
using Denttag.Domain.Entities;
using Denttag.Domain.Exceptions;
using Denttag.Infrastructure.Exports;
using Denttag.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using QuestPDF.Drawing;
using QuestPDF.Fluent;
using QuestPDF.Helpers;
using QuestPDF.Infrastructure;

namespace Denttag.Infrastructure.Documents;

public sealed class DocumentExportService(
    AppDbContext db,
    ITenantContext tenantContext,
    IFileStorageService storage) : IDocumentExportService
{
    private static readonly JsonSerializerOptions JsonOpts = new(JsonSerializerDefaults.Web);

    static DocumentExportService()
    {
        QuestPDF.Settings.License = LicenseType.Community;
        QuestPDF.Settings.UseSystemFonts = false; // Linux servers have no Segoe UI: rely only on bundled fonts.
        QuestPDF.Settings.ThrowOnMissingTextGlyphs = false;

        // Bundled Arabic font (SIL OFL, see Fonts/OFL.txt); Latin glyphs fall back to QuestPDF's built-in Lato.
        var assembly = typeof(DocumentExportService).Assembly;
        foreach (var name in assembly.GetManifestResourceNames().Where(n => n.EndsWith(".ttf", StringComparison.OrdinalIgnoreCase)))
        {
            using var stream = assembly.GetManifestResourceStream(name)!;
            FontManager.RegisterFontFromStream(stream);
        }
    }

    public async Task<(byte[] Bytes, string FileName)> RenderInvoicePdfAsync(
        Guid invoiceId,
        string format = InvoicePdfFormats.Invoice,
        string lang = "ar",
        CancellationToken ct = default)
    {
        var invoice = await db.Invoices.AsNoTracking()
                          .Include(i => i.Doctor).ThenInclude(d => d!.Clinics)
                          .Include(i => i.Lines)
                          .FirstOrDefaultAsync(i => i.Id == invoiceId, ct)
                      ?? throw new NotFoundException(nameof(Invoice), invoiceId);

        LabProfileDto? lab = null;
        try { lab = JsonSerializer.Deserialize<LabProfileDto>(invoice.LabProfileSnapshotJson, JsonOpts); }
        catch (JsonException) { /* old or empty snapshot: fall back to the live profile */ }

        var liveLab = await db.Laboratories.AsNoTracking().FirstOrDefaultAsync(l => l.Id == invoice.TenantId, ct);
        lab ??= liveLab is not null ? Services.LabProfileService.Map(liveLab) : null;

        var caseIds = invoice.Lines.Where(l => l.CaseId.HasValue).Select(l => l.CaseId!.Value).Distinct().ToList();
        var cases = caseIds.Count == 0
            ? new Dictionary<Guid, DentalCase>()
            : await db.DentalCases.AsNoTracking()
                .Include(c => c.Clinic)
                .Include(c => c.TryInLogs)
                .Where(c => caseIds.Contains(c.Id))
                .ToDictionaryAsync(c => c.Id, ct);

        var model = new InvoiceDocumentModel(
            invoice,
            lab,
            await TryLoadAssetBytesAsync(liveLab?.LogoStorageKey, ct),
            await TryLoadAssetBytesAsync(liveLab?.StampStorageKey, ct),
            cases,
            PdfLang.From(lang));

        return InvoicePdfFormats.IsReceipt(format)
            ? (ReceiptPdf.Render(model), $"{invoice.InvoiceNumber}-receipt.pdf")
            : (InvoicePdf.Render(model), $"{invoice.InvoiceNumber}.pdf");
    }

    public async Task<(byte[] Bytes, string FileName)> RenderCaseJobTicketPdfAsync(
        Guid caseId,
        string lang = "ar",
        CancellationToken ct = default)
    {
        var c = await db.DentalCases.AsNoTracking()
                    .Include(x => x.Doctor)
                    .Include(x => x.Clinic)
                    .Include(x => x.Items)
                    .Include(x => x.Stages)
                    .FirstOrDefaultAsync(x => x.Id == caseId, ct)
                ?? throw new NotFoundException(nameof(DentalCase), caseId);

        var pdfLang = PdfLang.From(lang);
        var lab = await db.Laboratories.AsNoTracking().FirstOrDefaultAsync(l => l.Id == c.TenantId, ct);
        var labName = pdfLang.IsAr ? lab?.NameAr ?? "Denttag" : lab?.NameEn ?? lab?.NameAr ?? "Denttag";
        return (CaseTicketPdf.Render(c, labName, pdfLang), $"{c.CaseNumber}-ticket.pdf");
    }

    public async Task<(byte[] Bytes, string FileName)> RenderCaseReceiptPdfAsync(
        Guid caseId,
        string lang = "ar",
        CancellationToken ct = default)
    {
        var c = await db.DentalCases.AsNoTracking()
                    .Include(x => x.Doctor).ThenInclude(d => d!.Clinics)
                    .Include(x => x.Clinic)
                    .Include(x => x.Items)
                    .Include(x => x.TryInLogs)
                    .AsSplitQuery()
                    .FirstOrDefaultAsync(x => x.Id == caseId, ct)
                ?? throw new NotFoundException(nameof(DentalCase), caseId);

        var pdfLang = PdfLang.From(lang);
        var lab = await db.Laboratories.AsNoTracking().FirstOrDefaultAsync(l => l.Id == c.TenantId, ct);
        var labName = pdfLang.IsAr ? lab?.NameAr ?? "Denttag" : lab?.NameEn ?? lab?.NameAr ?? "Denttag";
        var logo = await TryLoadAssetBytesAsync(lab?.LogoStorageKey, ct);
        return (CaseReceiptPdf.Render(c, labName, lab?.PhonePrimary, logo, pdfLang), $"{c.CaseNumber}-receipt.pdf");
    }

    public async Task<(byte[] Bytes, string FileName)> ExportDoctorCasesExcelAsync(
        Guid doctorId,
        DateTimeOffset? fromDate,
        DateTimeOffset? toDate,
        string? billingState,
        string lang = "ar",
        CancellationToken ct = default)
    {
        var doctor = await db.Doctors.AsNoTracking().FirstOrDefaultAsync(d => d.Id == doctorId, ct)
                     ?? throw new NotFoundException(nameof(Doctor), doctorId);
        var labName = await LabNameAsync(ct);

        var q = db.DentalCases.AsNoTracking()
            .Include(c => c.Items)
            .Include(c => c.Clinic)
            .Include(c => c.Invoice)
            .Where(c => c.DoctorId == doctorId && c.Status != CaseStatus.Cancelled);
        if (fromDate.HasValue) q = q.Where(c => c.CreatedAtUtc >= fromDate.Value);
        if (toDate.HasValue) q = q.Where(c => c.CreatedAtUtc <= toDate.Value);
        if (string.Equals(billingState, "uninvoiced", StringComparison.OrdinalIgnoreCase)) q = q.Where(c => c.InvoiceId == null);
        else if (string.Equals(billingState, "invoiced", StringComparison.OrdinalIgnoreCase)) q = q.Where(c => c.InvoiceId != null);
        var cases = await q.OrderBy(c => c.CreatedAtUtc).ToListAsync(ct);

        var period = fromDate.HasValue || toDate.HasValue
            ? $"الفترة: {fromDate?.ToString("yyyy-MM-dd") ?? "البداية"} إلى {toDate?.ToString("yyyy-MM-dd") ?? "اليوم"}"
            : "كل الفترات";
        var subtitle = $"{labName} · {period} · تاريخ التصدير {DateTimeOffset.UtcNow:yyyy-MM-dd}";
        using var wb = ExcelReport.NewWorkbook();

        ExcelReport.AddTable(wb, "الحالات", $"كشف حالات {doctor.FullNameAr}", subtitle,
        [
            new ExcelColumn<DentalCase>("رقم الحالة", c => c.CaseNumber),
            new ExcelColumn<DentalCase>("تاريخ الاستلام", c => c.CreatedAtUtc, ExcelColumnKind.Date),
            new ExcelColumn<DentalCase>("تاريخ التسليم", c => c.DeliveredAtUtc ?? c.DueDateUtc, ExcelColumnKind.Date),
            new ExcelColumn<DentalCase>("العيادة / الفرع", c => c.Clinic?.Name),
            new ExcelColumn<DentalCase>("المريض", c => c.PatientName),
            new ExcelColumn<DentalCase>("التركيبات", c => string.Join(" + ", c.Items.Select(i => i.ServiceNameSnapshotAr))),
            new ExcelColumn<DentalCase>("الأسنان", c => string.Join(" | ", c.Items.Select(i => i.ToothNumbersCsv))),
            new ExcelColumn<DentalCase>("اللون", c => string.Join(" / ", c.Items.Select(i => i.Shade).Where(s => !string.IsNullOrWhiteSpace(s)).Distinct())),
            new ExcelColumn<DentalCase>("الوحدات", c => c.Items.Sum(i => i.UnitCount), ExcelColumnKind.Integer, Sum: true),
            new ExcelColumn<DentalCase>("الحالة", c => CaseStatusLabels.Ar(c.Status)),
            new ExcelColumn<DentalCase>("الخصم", c => c.DiscountAmount, ExcelColumnKind.Money, Sum: true),
            new ExcelColumn<DentalCase>("الإجمالي", c => c.TotalAmount, ExcelColumnKind.Money, Sum: true),
            new ExcelColumn<DentalCase>("الفاتورة", c => c.Invoice?.InvoiceNumber ?? "غير مفوترة"),
        ], cases);

        var branches = cases
            .GroupBy(c => c.Clinic?.Name ?? "بدون فرع")
            .Select(g => new BranchTotal(g.Key, g.Count(), g.Sum(c => c.Items.Sum(i => i.UnitCount)), g.Sum(c => c.TotalAmount), g.Count(c => c.InvoiceId == null)))
            .OrderByDescending(b => b.Total)
            .ToList();
        ExcelReport.AddTable(wb, "ملخص الفروع", $"حالات {doctor.FullNameAr} حسب الفرع", subtitle,
        [
            new ExcelColumn<BranchTotal>("الفرع", b => b.Branch),
            new ExcelColumn<BranchTotal>("عدد الحالات", b => b.Cases, ExcelColumnKind.Integer, Sum: true),
            new ExcelColumn<BranchTotal>("الوحدات", b => b.Units, ExcelColumnKind.Integer, Sum: true),
            new ExcelColumn<BranchTotal>("غير مفوترة", b => b.Uninvoiced, ExcelColumnKind.Integer, Sum: true),
            new ExcelColumn<BranchTotal>("الإجمالي", b => b.Total, ExcelColumnKind.Money, Sum: true),
        ], branches);

        return (ExcelReport.ToBytes(wb), $"doctor-{doctor.Code}-cases.xlsx");
    }

    public async Task<(byte[] Bytes, string FileName)> ExportDoctorsExcelAsync(bool includeArchived, CancellationToken ct = default)
    {
        var labName = await LabNameAsync(ct);
        var doctors = await db.Doctors.AsNoTracking()
            .Include(d => d.Clinics)
            .Where(d => includeArchived || !d.IsArchived)
            .OrderBy(d => d.Code)
            .ToListAsync(ct);
        var ids = doctors.Select(d => d.Id).ToList();

        var caseStats = await db.DentalCases.AsNoTracking()
            .Where(c => ids.Contains(c.DoctorId) && c.Status != CaseStatus.Cancelled)
            .GroupBy(c => c.DoctorId)
            .Select(g => new { g.Key, Count = g.Count(), Total = g.Sum(c => c.TotalAmount), LastAt = g.Max(c => c.CreatedAtUtc) })
            .ToDictionaryAsync(x => x.Key, ct);
        var clinicCases = await db.DentalCases.AsNoTracking()
            .Where(c => ids.Contains(c.DoctorId) && c.ClinicId != null && c.Status != CaseStatus.Cancelled)
            .GroupBy(c => c.ClinicId!.Value)
            .Select(g => new { g.Key, Count = g.Count(), Total = g.Sum(c => c.TotalAmount) })
            .ToDictionaryAsync(x => x.Key, ct);
        var money = await db.Invoices.AsNoTracking()
            .Where(i => ids.Contains(i.DoctorId) && i.Status != InvoiceStatus.Voided && i.Status != InvoiceStatus.Draft)
            .GroupBy(i => i.DoctorId)
            .Select(g => new { g.Key, Invoiced = g.Sum(i => i.TotalAmount), Paid = g.Sum(i => i.PaidAmount), Due = g.Sum(i => i.BalanceDue) })
            .ToDictionaryAsync(x => x.Key, ct);

        var rows = doctors.Select(d =>
        {
            caseStats.TryGetValue(d.Id, out var cs);
            money.TryGetValue(d.Id, out var mo);
            return new DoctorSummary(d, cs?.Count ?? 0, cs?.Total ?? 0m, cs?.LastAt, mo?.Invoiced ?? 0m, mo?.Paid ?? 0m,
                d.OpeningBalance + (mo?.Due ?? 0m));
        }).ToList();
        var subtitle = $"{labName} · تاريخ التصدير {DateTimeOffset.UtcNow:yyyy-MM-dd}";
        using var wb = ExcelReport.NewWorkbook();

        ExcelReport.AddTable(wb, "الدكاترة", "الدكاترة وأرصدتهم", subtitle,
        [
            new ExcelColumn<DoctorSummary>("الكود", r => r.Doctor.Code),
            new ExcelColumn<DoctorSummary>("الاسم", r => r.Doctor.FullNameAr),
            new ExcelColumn<DoctorSummary>("التليفون", r => r.Doctor.Phone),
            new ExcelColumn<DoctorSummary>("واتساب", r => r.Doctor.WhatsApp),
            new ExcelColumn<DoctorSummary>("التخصص", r => r.Doctor.Specialization),
            new ExcelColumn<DoctorSummary>("عدد الفروع", r => r.Doctor.Clinics.Count(c => !c.IsArchived), ExcelColumnKind.Integer),
            new ExcelColumn<DoctorSummary>("عدد الحالات", r => r.Cases, ExcelColumnKind.Integer, Sum: true),
            new ExcelColumn<DoctorSummary>("آخر حالة", r => r.LastCaseAt, ExcelColumnKind.Date),
            new ExcelColumn<DoctorSummary>("قيمة الحالات", r => r.CasesTotal, ExcelColumnKind.Money, Sum: true),
            new ExcelColumn<DoctorSummary>("المفوتر", r => r.Invoiced, ExcelColumnKind.Money, Sum: true),
            new ExcelColumn<DoctorSummary>("المحصّل", r => r.Paid, ExcelColumnKind.Money, Sum: true),
            new ExcelColumn<DoctorSummary>("الرصيد المستحق", r => r.Balance, ExcelColumnKind.Money, Sum: true),
            new ExcelColumn<DoctorSummary>("حد الائتمان", r => r.Doctor.CreditLimit, ExcelColumnKind.Money),
            new ExcelColumn<DoctorSummary>("مؤرشف", r => r.Doctor.IsArchived, ExcelColumnKind.YesNo),
        ], rows);

        var clinics = doctors
            .SelectMany(d => d.Clinics.Where(c => !c.IsArchived).Select(c => (Doctor: d, Clinic: c)))
            .OrderBy(x => x.Doctor.Code).ThenByDescending(x => x.Clinic.IsDefault)
            .ToList();
        ExcelReport.AddTable(wb, "الفروع", "فروع وعيادات الدكاترة", subtitle,
        [
            new ExcelColumn<(Doctor Doctor, DoctorClinic Clinic)>("كود الدكتور", x => x.Doctor.Code),
            new ExcelColumn<(Doctor Doctor, DoctorClinic Clinic)>("الدكتور", x => x.Doctor.FullNameAr),
            new ExcelColumn<(Doctor Doctor, DoctorClinic Clinic)>("الفرع", x => x.Clinic.Name),
            new ExcelColumn<(Doctor Doctor, DoctorClinic Clinic)>("المحافظة", x => x.Clinic.Governorate),
            new ExcelColumn<(Doctor Doctor, DoctorClinic Clinic)>("المدينة", x => x.Clinic.City),
            new ExcelColumn<(Doctor Doctor, DoctorClinic Clinic)>("العنوان", x => x.Clinic.Address),
            new ExcelColumn<(Doctor Doctor, DoctorClinic Clinic)>("التليفون", x => x.Clinic.Phone),
            new ExcelColumn<(Doctor Doctor, DoctorClinic Clinic)>("الفرع الرئيسي", x => x.Clinic.IsDefault, ExcelColumnKind.YesNo),
            new ExcelColumn<(Doctor Doctor, DoctorClinic Clinic)>("عدد الحالات", x => clinicCases.TryGetValue(x.Clinic.Id, out var s) ? s.Count : 0, ExcelColumnKind.Integer, Sum: true),
            new ExcelColumn<(Doctor Doctor, DoctorClinic Clinic)>("قيمة الحالات", x => clinicCases.TryGetValue(x.Clinic.Id, out var s) ? s.Total : 0m, ExcelColumnKind.Money, Sum: true),
        ], clinics);

        return (ExcelReport.ToBytes(wb), $"denttag-doctors-{DateTimeOffset.UtcNow:yyyyMMdd}.xlsx");
    }

    private async Task<string> LabNameAsync(CancellationToken ct)
    {
        var tenantId = tenantContext.GetRequiredTenantId();
        return await db.Laboratories.AsNoTracking().Where(l => l.Id == tenantId).Select(l => l.NameAr).FirstOrDefaultAsync(ct) ?? "Denttag";
    }

    private sealed record BranchTotal(string Branch, int Cases, int Units, decimal Total, int Uninvoiced);

    private sealed record DoctorSummary(Doctor Doctor, int Cases, decimal CasesTotal, DateTimeOffset? LastCaseAt, decimal Invoiced, decimal Paid, decimal Balance);

    public async Task<(byte[] Bytes, string FileName)> ExportInvoicesExcelAsync(
        DateTimeOffset? fromDate,
        DateTimeOffset? toDate,
        CancellationToken ct = default)
    {
        var q = db.Invoices.AsNoTracking().Include(i => i.Doctor).AsQueryable();
        if (fromDate.HasValue) q = q.Where(i => i.IssueDateUtc >= fromDate.Value);
        if (toDate.HasValue) q = q.Where(i => i.IssueDateUtc <= toDate.Value);
        var invoices = await q.OrderByDescending(i => i.IssueDateUtc).Take(1000).ToListAsync(ct);

        using var wb = new XLWorkbook();
        var ws = wb.Worksheets.Add("سجل الفواتير");
        ws.RightToLeft = true;

        string[] headers = ["رقم الفاتورة", "الدكتور", "النوع", "تاريخ الإصدار", "الإجمالي (ج.م)", "المدفوع (ج.م)", "المتبقي (ج.م)", "الحالة", "ملاحظات"];
        for (var c = 0; c < headers.Length; c++)
        {
            ws.Cell(1, c + 1).Value = headers[c];
            ws.Cell(1, c + 1).Style.Font.Bold = true;
            ws.Cell(1, c + 1).Style.Fill.BackgroundColor = XLColor.FromHtml("#303841");
            ws.Cell(1, c + 1).Style.Font.FontColor = XLColor.White;
        }

        for (var i = 0; i < invoices.Count; i++)
        {
            var inv = invoices[i];
            var r = i + 2;
            ws.Cell(r, 1).Value = inv.InvoiceNumber;
            ws.Cell(r, 2).Value = inv.Doctor?.FullNameAr ?? "—";
            ws.Cell(r, 3).Value = inv.InvoiceMode == InvoiceMode.Consolidated ? "فاتورة مجمّعة" : "حالة فردية";
            ws.Cell(r, 4).Value = inv.IssueDateUtc.ToString("yyyy-MM-dd");
            ws.Cell(r, 5).Value = inv.TotalAmount;
            ws.Cell(r, 6).Value = inv.PaidAmount;
            ws.Cell(r, 7).Value = inv.BalanceDue;
            ws.Cell(r, 8).Value = inv.Status.ToString();
            ws.Cell(r, 9).Value = inv.Notes ?? "";
            ws.Range(r, 5, r, 7).Style.NumberFormat.Format = "#,##0.00";
        }

        var sumRow = invoices.Count + 2;
        ws.Cell(sumRow, 1).Value = "الإجمالي";
        ws.Cell(sumRow, 5).Value = invoices.Where(i => i.Status != InvoiceStatus.Voided).Sum(i => i.TotalAmount);
        ws.Cell(sumRow, 6).Value = invoices.Where(i => i.Status != InvoiceStatus.Voided).Sum(i => i.PaidAmount);
        ws.Cell(sumRow, 7).Value = invoices.Where(i => i.Status != InvoiceStatus.Voided).Sum(i => i.BalanceDue);
        ws.Range(sumRow, 5, sumRow, 7).Style.NumberFormat.Format = "#,##0.00";
        ws.Range(sumRow, 1, sumRow, 9).Style.Font.SetBold().Fill.SetBackgroundColor(XLColor.FromHtml("#ECF5F5"));
        ws.Columns().AdjustToContents();

        using var ms = new MemoryStream();
        wb.SaveAs(ms);
        return (ms.ToArray(), $"Denttag-Invoices-{DateTime.UtcNow:yyyyMMdd}.xlsx");
    }

    public async Task<(byte[] Bytes, string FileName)> ExportInventoryExcelAsync(CancellationToken ct = default)
    {
        var items = await db.InventoryItems.AsNoTracking().Include(i => i.Supplier).OrderBy(i => i.Name).ToListAsync(ct);
        var purchases = await db.MaterialPurchases.AsNoTracking().Include(p => p.Supplier).OrderByDescending(p => p.PurchaseDateUtc).Take(500).ToListAsync(ct);
        var suppliers = await db.Suppliers.AsNoTracking().OrderBy(s => s.Name).ToListAsync(ct);

        using var wb = new XLWorkbook();

        // Sheet 1: Warehouse Stock
        var ws1 = wb.Worksheets.Add("جرد المخزن والخامات");
        ws1.RightToLeft = true;
        string[] h1 = ["اسم الخامة", "التصنيف", "الشركة / المورد", "الوحدة", "الكمية المتاحة", "حد الطلب", "تكلفة الوحدة (ج.م)", "إجمالي القيمة (ج.م)"];
        for (var c = 0; c < h1.Length; c++)
        {
            ws1.Cell(1, c + 1).Value = h1[c];
            ws1.Cell(1, c + 1).Style.Font.Bold = true;
            ws1.Cell(1, c + 1).Style.Fill.BackgroundColor = XLColor.FromHtml("#303841");
            ws1.Cell(1, c + 1).Style.Font.FontColor = XLColor.White;
        }
        for (var i = 0; i < items.Count; i++)
        {
            var x = items[i];
            var r = i + 2;
            ws1.Cell(r, 1).Value = x.Name;
            ws1.Cell(r, 2).Value = x.Category;
            ws1.Cell(r, 3).Value = x.Supplier?.Name ?? (string.IsNullOrWhiteSpace(x.SupplierNameSnapshot) ? "—" : x.SupplierNameSnapshot);
            ws1.Cell(r, 4).Value = x.Unit;
            ws1.Cell(r, 5).Value = x.QuantityOnHand;
            ws1.Cell(r, 6).Value = x.ReorderLevel;
            ws1.Cell(r, 7).Value = x.UnitCost;
            ws1.Cell(r, 8).Value = x.QuantityOnHand * x.UnitCost;
            ws1.Range(r, 7, r, 8).Style.NumberFormat.Format = "#,##0.00";
        }
        ws1.Columns().AdjustToContents();

        // Sheet 2: Purchases Ledger
        var ws2 = wb.Worksheets.Add("سجل المشتريات");
        ws2.RightToLeft = true;
        string[] h2 = ["رقم المشتراة", "تاريخ الشراء", "الشركة / المورد", "رقم فاتورة المورد", "الإجمالي (ج.م)", "المدفوع (ج.م)", "المتبقي آجل (ج.م)", "الحالة"];
        for (var c = 0; c < h2.Length; c++)
        {
            ws2.Cell(1, c + 1).Value = h2[c];
            ws2.Cell(1, c + 1).Style.Font.Bold = true;
            ws2.Cell(1, c + 1).Style.Fill.BackgroundColor = XLColor.FromHtml("#3A7578");
            ws2.Cell(1, c + 1).Style.Font.FontColor = XLColor.White;
        }
        for (var i = 0; i < purchases.Count; i++)
        {
            var p = purchases[i];
            var r = i + 2;
            ws2.Cell(r, 1).Value = p.PurchaseNumber;
            ws2.Cell(r, 2).Value = p.PurchaseDateUtc.ToString("yyyy-MM-dd");
            ws2.Cell(r, 3).Value = p.Supplier?.Name ?? p.SupplierNameSnapshot;
            ws2.Cell(r, 4).Value = p.SupplierInvoiceRef ?? "—";
            ws2.Cell(r, 5).Value = p.TotalAmount;
            ws2.Cell(r, 6).Value = p.PaidAmount;
            ws2.Cell(r, 7).Value = p.BalanceDue;
            ws2.Cell(r, 8).Value = p.PaymentStatus.ToString();
            ws2.Range(r, 5, r, 7).Style.NumberFormat.Format = "#,##0.00";
        }
        ws2.Columns().AdjustToContents();

        // Sheet 3: Suppliers & Debts
        var ws3 = wb.Worksheets.Add("حسابات وديون الموردين");
        ws3.RightToLeft = true;
        string[] h3 = ["الشركة / المورد", "الهاتف", "العنوان", "ملاحظات"];
        for (var c = 0; c < h3.Length; c++)
        {
            ws3.Cell(1, c + 1).Value = h3[c];
            ws3.Cell(1, c + 1).Style.Font.Bold = true;
            ws3.Cell(1, c + 1).Style.Fill.BackgroundColor = XLColor.FromHtml("#303841");
            ws3.Cell(1, c + 1).Style.Font.FontColor = XLColor.White;
        }
        for (var i = 0; i < suppliers.Count; i++)
        {
            var s = suppliers[i];
            var r = i + 2;
            ws3.Cell(r, 1).Value = s.Name;
            ws3.Cell(r, 2).Value = s.Phone ?? "—";
            ws3.Cell(r, 3).Value = s.Address ?? "—";
            ws3.Cell(r, 4).Value = s.Notes ?? "";
        }
        ws3.Columns().AdjustToContents();

        using var ms = new MemoryStream();
        wb.SaveAs(ms);
        return (ms.ToArray(), $"Denttag-Warehouse-{DateTime.UtcNow:yyyyMMdd}.xlsx");
    }

    public async Task<(byte[] Bytes, string FileName)> ExportAccountingExcelAsync(
        DateTimeOffset? fromDate,
        DateTimeOffset? toDate,
        CancellationToken ct = default)
    {
        var invQ = db.Invoices.AsNoTracking().Where(i => i.Status != InvoiceStatus.Voided);
        var payQ = db.Payments.AsNoTracking().Include(p => p.Doctor).Where(p => !p.IsReversed);
        var expQ = db.Expenses.AsNoTracking().Where(e => !e.IsReversed);
        var purQ = db.MaterialPurchases.AsNoTracking().AsQueryable();

        if (fromDate.HasValue)
        {
            invQ = invQ.Where(i => i.IssueDateUtc >= fromDate.Value);
            payQ = payQ.Where(p => p.PaymentDateUtc >= fromDate.Value);
            expQ = expQ.Where(e => e.ExpenseDateUtc >= fromDate.Value);
            purQ = purQ.Where(p => p.PurchaseDateUtc >= fromDate.Value);
        }
        if (toDate.HasValue)
        {
            invQ = invQ.Where(i => i.IssueDateUtc <= toDate.Value);
            payQ = payQ.Where(p => p.PaymentDateUtc <= toDate.Value);
            expQ = expQ.Where(e => e.ExpenseDateUtc <= toDate.Value);
            purQ = purQ.Where(p => p.PurchaseDateUtc <= toDate.Value);
        }

        var invoicedTotal = await invQ.SumAsync(i => (decimal?)i.TotalAmount, ct) ?? 0m;
        var payments = await payQ.OrderByDescending(p => p.PaymentDateUtc).Take(500).ToListAsync(ct);
        var expenses = await expQ.OrderByDescending(e => e.ExpenseDateUtc).Take(500).ToListAsync(ct);
        var materialsTotal = await purQ.SumAsync(p => (decimal?)p.TotalAmount, ct) ?? 0m;
        var supplierPayables = await db.MaterialPurchases.AsNoTracking().SumAsync(p => (decimal?)p.BalanceDue, ct) ?? 0m;
        var doctorReceivables = await db.Invoices.AsNoTracking().Where(i => i.Status != InvoiceStatus.Voided).SumAsync(i => (decimal?)i.BalanceDue, ct) ?? 0m;

        var collectedTotal = payments.Sum(p => p.Amount);
        var otherExpensesTotal = expenses.Sum(e => e.Amount);
        var netProfit = invoicedTotal - materialsTotal - otherExpensesTotal;

        using var wb = new XLWorkbook();

        // Sheet 1: P&L Summary
        var ws1 = wb.Worksheets.Add("قائمة الدخل والأرباح");
        ws1.RightToLeft = true;
        ws1.Cell(1, 1).Value = "البند المالي";
        ws1.Cell(1, 2).Value = "القيمة (ج.م)";
        ws1.Range(1, 1, 1, 2).Style.Font.SetBold().Fill.SetBackgroundColor(XLColor.FromHtml("#303841")).Font.SetFontColor(XLColor.White);

        var rows = new (string Label, decimal Val)[]
        {
            ("إجمالي الإيرادات المفوترة", invoicedTotal),
            ("إجمالي التحصيلات النقدية من الدكاترة", collectedTotal),
            ("مصروفات مشتريات الخامات والمخزن", materialsTotal),
            ("مصروفات التشغيل الأخرى (رواتب / إيجار / صيانة)", otherExpensesTotal),
            ("صافي الربح (الإيرادات - الخامات - المصروفات)", netProfit),
            ("مستحقات المعمل عند الدكاترة (المدينون)", doctorReceivables),
            ("ديون شركات الخامات والموردين (الدائنون)", supplierPayables),
        };
        for (var i = 0; i < rows.Length; i++)
        {
            ws1.Cell(i + 2, 1).Value = rows[i].Label;
            ws1.Cell(i + 2, 2).Value = rows[i].Val;
            ws1.Cell(i + 2, 2).Style.NumberFormat.Format = "#,##0.00";
            if (i == 4) ws1.Range(i + 2, 1, i + 2, 2).Style.Font.SetBold().Fill.SetBackgroundColor(XLColor.FromHtml("#ECF5F5"));
        }
        ws1.Columns().AdjustToContents();

        // Sheet 2: Expenses
        var ws2 = wb.Worksheets.Add("سجل المصروفات");
        ws2.RightToLeft = true;
        string[] h2 = ["التاريخ", "البند", "الجهة / المستفيد", "الوصف", "المبلغ (ج.م)", "طريقة الدفع"];
        for (var c = 0; c < h2.Length; c++)
        {
            ws2.Cell(1, c + 1).Value = h2[c];
            ws2.Cell(1, c + 1).Style.Font.Bold = true;
            ws2.Cell(1, c + 1).Style.Fill.BackgroundColor = XLColor.FromHtml("#3A7578");
            ws2.Cell(1, c + 1).Style.Font.FontColor = XLColor.White;
        }
        for (var i = 0; i < expenses.Count; i++)
        {
            var e = expenses[i];
            var r = i + 2;
            ws2.Cell(r, 1).Value = e.ExpenseDateUtc.ToString("yyyy-MM-dd");
            ws2.Cell(r, 2).Value = e.Category.ToString();
            ws2.Cell(r, 3).Value = e.VendorName;
            ws2.Cell(r, 4).Value = e.Description;
            ws2.Cell(r, 5).Value = e.Amount;
            ws2.Cell(r, 5).Style.NumberFormat.Format = "#,##0.00";
            ws2.Cell(r, 6).Value = e.PaymentMethod.ToString();
        }
        ws2.Columns().AdjustToContents();

        // Sheet 3: Doctor Payments
        var ws3 = wb.Worksheets.Add("تحصيلات الدكاترة");
        ws3.RightToLeft = true;
        string[] h3 = ["التاريخ", "الدكتور", "المبلغ (ج.م)", "طريقة السداد", "المرجع", "ملاحظات"];
        for (var c = 0; c < h3.Length; c++)
        {
            ws3.Cell(1, c + 1).Value = h3[c];
            ws3.Cell(1, c + 1).Style.Font.Bold = true;
            ws3.Cell(1, c + 1).Style.Fill.BackgroundColor = XLColor.FromHtml("#303841");
            ws3.Cell(1, c + 1).Style.Font.FontColor = XLColor.White;
        }
        for (var i = 0; i < payments.Count; i++)
        {
            var p = payments[i];
            var r = i + 2;
            ws3.Cell(r, 1).Value = p.PaymentDateUtc.ToString("yyyy-MM-dd");
            ws3.Cell(r, 2).Value = p.Doctor?.FullNameAr ?? "—";
            ws3.Cell(r, 3).Value = p.Amount;
            ws3.Cell(r, 3).Style.NumberFormat.Format = "#,##0.00";
            ws3.Cell(r, 4).Value = p.Method.ToString();
            ws3.Cell(r, 5).Value = p.ReferenceNumber ?? "—";
            ws3.Cell(r, 6).Value = p.Notes ?? "";
        }
        ws3.Columns().AdjustToContents();

        using var ms = new MemoryStream();
        wb.SaveAs(ms);
        return (ms.ToArray(), $"Denttag-Accounting-{DateTime.UtcNow:yyyyMMdd}.xlsx");
    }

    private async Task<byte[]?> TryLoadAssetBytesAsync(string? storageKey, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(storageKey) || !await storage.ExistsAsync(storageKey, ct))
            return null;
        await using var stream = await storage.OpenReadAsync(storageKey, ct);
        using var ms = new MemoryStream();
        await stream.CopyToAsync(ms, ct);
        return ms.ToArray();
    }
}
