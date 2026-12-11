using System.Text.Json;
using ClosedXML.Excel;
using Denttag.Application.Abstractions;
using Denttag.Application.Invoices;
using Denttag.Application.LabProfile;
using Denttag.Domain.Entities;
using Denttag.Domain.Exceptions;
using Denttag.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using QRCoder;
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
            FontManager.RegisterFont(stream);
        }
    }

    private const string ArabicFont = "Noto Sans Arabic";
    private const string LatinFont = "Lato";

    public async Task<(byte[] Bytes, string FileName)> RenderInvoicePdfAsync(
        Guid invoiceId,
        string format = "a4",
        string lang = "ar",
        CancellationToken ct = default)
    {
        var invoice = await db.Invoices.AsNoTracking()
                          .Include(i => i.Doctor).ThenInclude(d => d!.Clinics)
                          .Include(i => i.Lines)
                          .FirstOrDefaultAsync(i => i.Id == invoiceId, ct)
                      ?? throw new NotFoundException(nameof(Invoice), invoiceId);

        LabProfileDto? labSnap = null;
        try { labSnap = JsonSerializer.Deserialize<LabProfileDto>(invoice.LabProfileSnapshotJson, JsonOpts); }
        catch { /* fallback below */ }

        var liveLab = await db.Laboratories.AsNoTracking().FirstOrDefaultAsync(l => l.Id == invoice.TenantId, ct);
        labSnap ??= liveLab is not null ? Services.LabProfileService.Map(liveLab) : null;

        byte[]? logoBytes = await TryLoadAssetBytesAsync(liveLab?.LogoStorageKey, ct);
        byte[]? stampBytes = (labSnap?.DisplayOptions.ShowStamp ?? true)
            ? await TryLoadAssetBytesAsync(liveLab?.StampStorageKey, ct)
            : null;

        // Load linked dental cases so the 80mm thermal lab slip & A4 invoice carry real clinical details
        // (Palmer tooth chart, receive/due dates, technician, remake parent case #, clinic governorate & notes)
        var linkedCaseIds = invoice.Lines
            .Where(l => l.CaseId.HasValue)
            .Select(l => l.CaseId!.Value)
            .Distinct()
            .ToList();

        var linkedCases = linkedCaseIds.Count == 0
            ? []
            : await db.DentalCases.AsNoTracking()
                .Include(c => c.Clinic)
                .Include(c => c.Items)
                .Include(c => c.Stages)
                .Where(c => linkedCaseIds.Contains(c.Id))
                .ToListAsync(ct);

        var primaryCase = linkedCases.Count == 1 ? linkedCases[0] : null;
        string? parentCaseNumber = null;
        if (primaryCase?.ParentCaseId is Guid parentId)
        {
            parentCaseNumber = await db.DentalCases.AsNoTracking()
                .Where(p => p.Id == parentId)
                .Select(p => p.CaseNumber)
                .FirstOrDefaultAsync(ct);
        }

        var qrText = $"Denttag|INV:{invoice.InvoiceNumber}|LAB:{labSnap?.NameEn}|TOTAL:{invoice.TotalAmount:0.00}|DATE:{invoice.IssueDateUtc:yyyy-MM-dd}";
        var qrBytes = GenerateQrPng(qrText);

        var isAr = !string.Equals(lang, "en", StringComparison.OrdinalIgnoreCase)
                   && !string.Equals(lang, "fr", StringComparison.OrdinalIgnoreCase);
        var isFr = string.Equals(lang, "fr", StringComparison.OrdinalIgnoreCase);
        var isThermal = string.Equals(format, "thermal80", StringComparison.OrdinalIgnoreCase)
                        || string.Equals(format, "slip", StringComparison.OrdinalIgnoreCase);
        var display = labSnap?.DisplayOptions ?? new InvoiceDisplayOptions();

        if (isThermal)
        {
            var thermalBytes = RenderThermalLabSlipPdf(
                invoice, labSnap, logoBytes, primaryCase, linkedCases, parentCaseNumber, display, isAr, isFr);
            return (thermalBytes, $"{invoice.InvoiceNumber}-80mm.pdf");
        }

        var defaultClinic = primaryCase?.Clinic
                            ?? invoice.Doctor?.Clinics?.FirstOrDefault(cl => cl.IsDefault)
                            ?? invoice.Doctor?.Clinics?.FirstOrDefault();
        var doctorLocation = string.Join(" - ", new[] { defaultClinic?.Governorate, defaultClinic?.City }
            .Where(s => !string.IsNullOrWhiteSpace(s)).Distinct());

        var doc = Document.Create(container =>
        {
            container.Page(page =>
            {
                page.Size(PageSizes.A4);
                page.Margin(24);
                page.PageColor(Colors.White);
                page.DefaultTextStyle(x => x.FontFamily(ArabicFont, LatinFont).FontSize(10f).FontColor("#222831"));
                if (isAr) page.ContentFromRightToLeft();

                page.Header().Column(col =>
                {
                    col.Item().Row(row =>
                    {
                        if (logoBytes is not null)
                        {
                            row.ConstantItem(64).Height(48).Image(logoBytes).FitArea();
                            row.ConstantItem(12);
                        }

                        row.RelativeItem().Column(info =>
                        {
                            info.Item().Text(isAr ? (labSnap?.NameAr ?? "Dental Lab") : (labSnap?.NameEn ?? "Dental Lab"))
                                .FontSize(17).Bold().FontColor("#112B47");

                            var tagline = isAr ? labSnap?.TaglineAr : labSnap?.TaglineEn;
                            if (!string.IsNullOrWhiteSpace(tagline))
                                info.Item().Text(tagline).FontSize(9).FontColor("#03AB96");

                            var contactLine = string.Join(" · ", new[]
                            {
                                labSnap?.Address,
                                labSnap?.City,
                                labSnap?.PhonePrimary,
                            }.Where(s => !string.IsNullOrWhiteSpace(s)));
                            if (!string.IsNullOrEmpty(contactLine))
                                info.Item().Text(contactLine).FontSize(8.5f).FontColor("#6B7785");

                            if (!string.IsNullOrWhiteSpace(labSnap?.CommercialRegister))
                            {
                                info.Item().Text(isAr ? $"سجل تجاري: {labSnap.CommercialRegister}" : $"CR: {labSnap.CommercialRegister}")
                                    .FontSize(8).FontColor("#4A5562");
                            }

                            if (labSnap?.CustomInvoiceFields is { Count: > 0 })
                            {
                                foreach (var cf in labSnap.CustomInvoiceFields)
                                {
                                    info.Item().Text($"{(isAr ? cf.LabelAr : cf.LabelEn)}: {cf.Value}")
                                        .FontSize(8).FontColor("#4A5562");
                                }
                            }
                        });

                        if (display.ShowQrCode)
                        {
                            row.ConstantItem(64).Height(64).Image(qrBytes).FitArea();
                        }
                    });

                    col.Item().PaddingVertical(8).LineHorizontal(1.5f).LineColor("#112B47");
                });

                page.Content().PaddingVertical(6).Column(col =>
                {
                    col.Spacing(8);

                    col.Item().BorderTop(1).BorderRight(1).BorderLeft(0.5f).BorderColor("#B5BDC4").Background("#FAFAFB").Padding(10).Row(row =>
                    {
                        row.RelativeItem().Column(left =>
                        {
                            var docTitle = invoice.DocumentType switch
                            {
                                InvoiceDocumentType.CreditNote => isAr ? "إشعار دائن (Credit Note)" : isFr ? "AVOIR" : "CREDIT NOTE",
                                _ => invoice.InvoiceMode == InvoiceMode.Consolidated
                                    ? (isAr ? "فاتورة مجمّعة للدكتور" : isFr ? "FACTURE GROUPÉE" : "CONSOLIDATED LAB INVOICE")
                                    : (isAr ? "فاتورة تسليم حالة معمل" : isFr ? "FACTURE DE LABORATOIRE" : "DENTAL LAB INVOICE"),
                            };
                            left.Item().Text(docTitle).Bold().FontSize(11.5f).FontColor("#112B47");
                            left.Item().Text($"{(isAr ? "رقم الفاتورة:" : isFr ? "Facture N° :" : "Invoice #:")} {invoice.InvoiceNumber}").SemiBold();
                            left.Item().Text($"{(isAr ? "تاريخ الاستلام / الإصدار:" : isFr ? "Date :" : "Issued:")} {(isAr ? FormatArabicSlipDate(primaryCase?.CreatedAtUtc ?? invoice.IssueDateUtc) : invoice.IssueDateUtc.ToString("yyyy-MM-dd"))}");
                            left.Item().Text($"{(isAr ? "تاريخ التسليم / الاستحقاق:" : isFr ? "Échéance :" : "Due:")} {(isAr ? FormatArabicSlipDate(primaryCase?.DueDateUtc ?? invoice.DueDateUtc) : invoice.DueDateUtc.ToString("yyyy-MM-dd"))}");
                        });

                        row.RelativeItem().Column(right =>
                        {
                            right.Item().Text(isAr ? "بيانات الدكتور / العميل" : isFr ? "Praticien / Client" : "Bill To Doctor").Bold().FontColor("#03AB96");
                            if (!string.IsNullOrWhiteSpace(invoice.Doctor?.Code))
                                right.Item().Text($"{(isAr ? "كود العميل:" : "Code:")} {invoice.Doctor.Code}").FontSize(9).FontColor("#4A5562");
                            right.Item().Text(isAr ? (invoice.Doctor?.FullNameAr ?? "") : (invoice.Doctor?.FullNameEn ?? invoice.Doctor?.FullNameAr ?? "")).SemiBold().FontSize(11);
                            if (!string.IsNullOrWhiteSpace(doctorLocation))
                                right.Item().Text(doctorLocation).FontSize(9).FontColor("#4A5562");
                            if (!string.IsNullOrWhiteSpace(invoice.Doctor?.Phone))
                                right.Item().Text(invoice.Doctor.Phone).FontColor("#6B7785");
                        });
                    });

                    col.Item().Table(table =>
                    {
                        table.ColumnsDefinition(c =>
                        {
                            c.ConstantColumn(24);
                            c.ConstantColumn(82);
                            c.RelativeColumn(2.4f);
                            c.ConstantColumn(74);
                            c.ConstantColumn(36);
                            c.ConstantColumn(62);
                            c.ConstantColumn(72);
                        });

                        table.Header(h =>
                        {
                            static IContainer HeaderCell(IContainer c) =>
                                c.Background("#112B47").PaddingVertical(6).PaddingHorizontal(4);

                            h.Cell().Element(HeaderCell).Text("#").FontColor(Colors.White).Bold();
                            h.Cell().Element(HeaderCell).Text(isAr ? "كود الحالة" : isFr ? "Cas N°" : "Case #").FontColor(Colors.White).Bold();
                            h.Cell().Element(HeaderCell).Text(isAr ? "التركيبة / المريض" : isFr ? "Prothèse / Patient" : "Restoration / Patient").FontColor(Colors.White).Bold();
                            h.Cell().Element(HeaderCell).Text(isAr ? "الأسنان / اللون" : isFr ? "Dents / Teinte" : "Teeth / Shade").FontColor(Colors.White).Bold();
                            h.Cell().Element(HeaderCell).Text(isAr ? "العدد" : isFr ? "Qté" : "Units").FontColor(Colors.White).Bold();
                            h.Cell().Element(HeaderCell).Text(isAr ? "سعر الوحدة" : isFr ? "P.U." : "Unit Price").FontColor(Colors.White).Bold();
                            h.Cell().Element(HeaderCell).Text(isAr ? "الإجمالي" : isFr ? "Total" : "Line Total").FontColor(Colors.White).Bold();
                        });

                        var idx = 1;
                        foreach (var line in invoice.Lines)
                        {
                            var rowBg = idx % 2 == 0 ? "#FAFAFB" : "#FFFFFF";
                            IContainer BodyCell(IContainer c) =>
                                c.Background(rowBg).BorderBottom(0.5f).BorderColor("#E3E7EA").PaddingVertical(5).PaddingHorizontal(4);

                            var desc = isAr ? line.DescriptionAr : line.DescriptionEn;
                            if (!display.ShowPatientName && desc.Contains(" — "))
                                desc = desc.Split(" — ")[0];

                            var toothShade = string.Join(" · ", new[]
                            {
                                display.ShowTeethFdi ? line.ToothNumbersSnapshot : null,
                                display.ShowShade ? line.ShadeSnapshot : null,
                            }.Where(s => !string.IsNullOrWhiteSpace(s)));

                            table.Cell().Element(BodyCell).Text(idx.ToString());
                            table.Cell().Element(BodyCell).Text(line.CaseNumberSnapshot).FontSize(8.5f);
                            table.Cell().Element(BodyCell).Text(desc);
                            table.Cell().Element(BodyCell).Text(toothShade).FontSize(8.5f).FontColor("#4A5562");
                            table.Cell().Element(BodyCell).Text($"{line.Quantity:0.##}");
                            table.Cell().Element(BodyCell).Text($"{line.UnitPrice:N2}");
                            table.Cell().Element(BodyCell).Text($"{line.LineTotal:N2}").SemiBold();

                            idx++;
                        }
                    });

                    col.Item().AlignRight().Width(240).Background("#F5F7F9").Padding(10).Column(tot =>
                    {
                        tot.Spacing(3);
                        tot.Item().Row(r =>
                        {
                            r.RelativeItem().Text(isAr ? "المجموع الفرعي:" : isFr ? "Sous-total :" : "Subtotal:");
                            r.ConstantItem(95).AlignRight().Text($"{invoice.Subtotal:N2} EGP");
                        });
                        if (invoice.DiscountAmount > 0m)
                        {
                            tot.Item().Row(r =>
                            {
                                r.RelativeItem().Text(isAr ? "الخصم:" : isFr ? "Remise :" : "Discount:");
                                r.ConstantItem(95).AlignRight().Text($"-{invoice.DiscountAmount:N2} EGP").FontColor("#FF5722");
                            });
                        }
                        tot.Item().PaddingVertical(3).LineHorizontal(1).LineColor("#03AB96");
                        tot.Item().Row(r =>
                        {
                            r.RelativeItem().Text(isAr ? "الإجمالي المستحق:" : isFr ? "Total à payer :" : "Total Amount:").Bold().FontSize(11.5f);
                            r.ConstantItem(100).AlignRight().Text($"{invoice.TotalAmount:N2} EGP").Bold().FontSize(11.5f).FontColor("#112B47");
                        });
                        if (invoice.PaidAmount > 0m)
                        {
                            tot.Item().Row(r =>
                            {
                                r.RelativeItem().Text(isAr ? "المدفوع:" : isFr ? "Payé :" : "Paid:").FontColor("#15803D");
                                r.ConstantItem(95).AlignRight().Text($"{invoice.PaidAmount:N2} EGP").FontColor("#15803D");
                            });
                            tot.Item().Row(r =>
                            {
                                r.RelativeItem().Text(isAr ? "المتبقي:" : isFr ? "Reste dû :" : "Balance Due:").Bold().FontColor("#FF5722");
                                r.ConstantItem(95).AlignRight().Text($"{invoice.BalanceDue:N2} EGP").Bold().FontColor("#FF5722");
                            });
                        }
                    });

                    if (display.ShowPaymentInstructions && labSnap?.PaymentInstructions is { Count: > 0 })
                    {
                        col.Item().Border(0.75f).BorderColor("#E3E7EA").Padding(8).Column(pay =>
                        {
                            pay.Item().Text(isAr ? "بيانات التحويل والدفع:" : isFr ? "Modalités de paiement :" : "Payment Instructions:").Bold().FontColor("#03AB96");
                            foreach (var p in labSnap.PaymentInstructions)
                            {
                                pay.Item().Text($"{p.Method}: {p.Details}").FontSize(9);
                            }
                        });
                    }

                    // Delivery & Try-in signature stub on A4
                    col.Item().PaddingTop(6).Row(stub =>
                    {
                        stub.RelativeItem().Element(SlipOpenBox).Padding(6).Column(b =>
                        {
                            b.Item().Text(isAr ? "خروج بروفة:" : isFr ? "Sortie essayage :" : "Try-In Out:").FontSize(8.5f).SemiBold().FontColor("#4A5562");
                            b.Item().Height(14);
                        });
                        stub.ConstantItem(12);
                        stub.RelativeItem().Element(SlipOpenBox).Padding(6).Column(b =>
                        {
                            b.Item().Text(isAr ? "تسليم نهائي:" : isFr ? "Livraison finale :" : "Final Delivery:").FontSize(8.5f).SemiBold().FontColor("#4A5562");
                            b.Item().Height(14);
                        });
                        if (stampBytes is not null)
                        {
                            stub.ConstantItem(12);
                            stub.ConstantItem(90).Height(54).Image(stampBytes).FitArea();
                        }
                    });

                    var footer = isAr ? labSnap?.InvoiceFooterAr : labSnap?.InvoiceFooterEn;
                    if (!string.IsNullOrWhiteSpace(footer))
                    {
                        col.Item().PaddingTop(4).Text(footer).FontSize(8.5f).FontColor("#6B7785");
                    }
                });

                page.Footer().AlignCenter().Text(txt =>
                {
                    txt.Span(labSnap?.NameEn ?? "Denttag").FontSize(8).FontColor("#8F9AA6");
                    txt.Span(" · ").FontSize(8).FontColor("#8F9AA6");
                    txt.CurrentPageNumber().FontSize(8).FontColor("#8F9AA6");
                    txt.Span(" / ").FontSize(8).FontColor("#8F9AA6");
                    txt.TotalPages().FontSize(8).FontColor("#8F9AA6");
                });
            });
        });

        var bytes = doc.GeneratePdf();
        return (bytes, $"{invoice.InvoiceNumber}.pdf");
    }

    /// <summary>
    /// Renders the classic 80mm Egyptian dental laboratory thermal slip / doctor invoice:
    /// Split Lab Logo + Case Code / Client Code + Doctor + Governorate + Patient header,
    /// Shade + Technician + Remake + Material, Palmer Dental Cross (R ──┼── L) + Unit Count,
    /// Technical Notes, 3-Date Intake/Due/Intake-2 row, compact financial summary,
    /// Dash-Dot tear-off perforation, and bottom Try-In / Final Delivery stub.
    /// </summary>
    private byte[] RenderThermalLabSlipPdf(
        Invoice invoice,
        LabProfileDto? labSnap,
        byte[]? logoBytes,
        DentalCase? primaryCase,
        List<DentalCase> linkedCases,
        string? parentCaseNumber,
        InvoiceDisplayOptions display,
        bool isAr,
        bool isFr)
    {
        var firstLine = invoice.Lines.FirstOrDefault();
        var doctor = invoice.Doctor;
        var clinic = primaryCase?.Clinic
                     ?? doctor?.Clinics?.FirstOrDefault(cl => cl.IsDefault)
                     ?? doctor?.Clinics?.FirstOrDefault();

        var labTitle = !string.IsNullOrWhiteSpace(labSnap?.NameEn) ? labSnap.NameEn : (labSnap?.NameAr ?? "Denttag Lab");
        var labSub = !string.IsNullOrWhiteSpace(labSnap?.TaglineEn)
            ? labSnap.TaglineEn
            : (!string.IsNullOrWhiteSpace(labSnap?.TaglineAr) ? labSnap.TaglineAr : labSnap?.PhonePrimary);

        var clientCode = !string.IsNullOrWhiteSpace(doctor?.Code) ? doctor.Code : "—";
        var doctorName = isAr
            ? (doctor?.FullNameAr ?? doctor?.FullNameEn ?? "")
            : (doctor?.FullNameEn ?? doctor?.FullNameAr ?? "");
        var locationText = !string.IsNullOrWhiteSpace(clinic?.Governorate)
            ? clinic.Governorate
            : (!string.IsNullOrWhiteSpace(clinic?.City) ? clinic.City : (clinic?.Name ?? ""));

        var rawPatient = primaryCase?.PatientName ?? firstLine?.PatientNameSnapshot ?? "";
        var patientName = display.ShowPatientName ? rawPatient : "";
        var caseCode = primaryCase?.CaseNumber
                       ?? (invoice.InvoiceMode == InvoiceMode.SingleCase ? firstLine?.CaseNumberSnapshot : null)
                       ?? invoice.InvoiceNumber;

        var shade = display.ShowShade
            ? (primaryCase?.Items.FirstOrDefault()?.Shade ?? firstLine?.ShadeSnapshot ?? "")
            : "";

        var primaryService = primaryCase is not null && primaryCase.Items.Count > 0
            ? (string.IsNullOrWhiteSpace(primaryCase.Items[0].ServiceNameSnapshotEn)
                ? primaryCase.Items[0].ServiceNameSnapshotAr
                : primaryCase.Items[0].ServiceNameSnapshotEn.ToUpperInvariant())
            : (firstLine is not null
                ? (firstLine.DescriptionEn.Contains(" — ") ? firstLine.DescriptionEn.Split(" — ")[0] : firstLine.DescriptionEn).ToUpperInvariant()
                : "");

        var techName = primaryCase?.Stages
            .OrderByDescending(s => s.Status == StageStatus.InProgress ? 2 : s.Status == StageStatus.Completed ? 1 : 0)
            .ThenBy(s => s.SortOrder)
            .Select(s => s.AssignedTechnicianName)
            .FirstOrDefault(n => !string.IsNullOrWhiteSpace(n)) ?? "";
        var techBadge = ExtractShortTechLabel(techName);

        var isRemake = primaryCase is not null && (primaryCase.ParentCaseId.HasValue || primaryCase.Status == CaseStatus.Remake);
        var totalUnits = primaryCase is not null
            ? primaryCase.Items.Sum(i => i.UnitCount)
            : (int)Math.Round(invoice.Lines.Sum(l => l.Quantity));

        var allTeethCsv = primaryCase is not null
            ? string.Join(",", primaryCase.Items.Select(i => i.ToothNumbersCsv))
            : string.Join(",", invoice.Lines.Select(l => l.ToothNumbersSnapshot));
        var palmer = ParsePalmerQuadrants(allTeethCsv);

        var notesParts = new List<string>();
        if (!string.IsNullOrWhiteSpace(primaryCase?.Notes))
            notesParts.Add(primaryCase.Notes.Trim());
        if (primaryCase is not null && primaryCase.Items.Count > 1)
        {
            foreach (var extra in primaryCase.Items.Skip(1))
            {
                var svcName = string.IsNullOrWhiteSpace(extra.ServiceNameSnapshotEn) ? extra.ServiceNameSnapshotAr : extra.ServiceNameSnapshotEn;
                notesParts.Add($"{svcName} ({extra.UnitCount}) {extra.Shade}");
            }
        }
        if (notesParts.Count == 0 && !string.IsNullOrWhiteSpace(invoice.Notes))
            notesParts.Add(invoice.Notes.Trim());
        var specLine = string.Join(" · ", notesParts);

        var receiveDateStr = isAr
            ? FormatArabicSlipDate(primaryCase?.CreatedAtUtc ?? invoice.IssueDateUtc)
            : (primaryCase?.CreatedAtUtc ?? invoice.IssueDateUtc).ToString("dd MMM, yyyy");
        var dueDateStr = isAr
            ? FormatArabicSlipDate(primaryCase?.DueDateUtc ?? invoice.DueDateUtc)
            : (primaryCase?.DueDateUtc ?? invoice.DueDateUtc).ToString("dd MMM, yyyy");

        var doc = Document.Create(container =>
        {
            container.Page(page =>
            {
                page.ContinuousSize(80, Unit.Millimetre);
                page.MarginHorizontal(3.5f, Unit.Millimetre);
                page.MarginVertical(4f, Unit.Millimetre);
                page.PageColor(Colors.White);
                page.DefaultTextStyle(x => x.FontFamily(ArabicFont, LatinFont).FontSize(8.5f).FontColor("#111111"));
                page.ContentFromRightToLeft();

                page.Content().Column(col =>
                {
                    col.Spacing(4);

                    // 1. TOP 2-COLUMN HEADER (RTL: Right = Client/Doctor/Patient, Left = Lab Logo + Name + Case Code)
                    col.Item().Row(header =>
                    {
                        // Right side (Client Code, Doctor Name, Governorate, Patient)
                        header.RelativeItem(1.18f).Column(right =>
                        {
                            right.Spacing(3);
                            right.Item().Row(codeRow =>
                            {
                                codeRow.ConstantItem(38).AlignMiddle().Text(isAr ? "كود العميل" : isFr ? "Code Dr" : "Client ID")
                                    .FontSize(7.5f).FontColor("#444444");
                                codeRow.ConstantItem(3);
                                codeRow.RelativeItem().Element(SlipOpenBox).PaddingVertical(2).PaddingHorizontal(4)
                                    .AlignCenter().Text(clientCode).FontSize(9f).SemiBold();
                            });

                            right.Item().PaddingTop(3).AlignCenter().Text(doctorName).FontSize(9.5f).Bold();
                            if (!string.IsNullOrWhiteSpace(locationText))
                                right.Item().AlignCenter().Text(locationText).FontSize(8.5f).FontColor("#333333");

                            right.Item().PaddingTop(2).Row(patRow =>
                            {
                                patRow.ConstantItem(32).AlignMiddle().Text(isAr ? "المريض" : isFr ? "Patient" : "Patient")
                                    .FontSize(7.5f).FontColor("#444444");
                                patRow.ConstantItem(3);
                                patRow.RelativeItem().Element(SlipOpenBox).PaddingVertical(2).PaddingHorizontal(4)
                                    .AlignCenter().Text(string.IsNullOrWhiteSpace(patientName) ? " " : patientName).FontSize(8.5f).SemiBold();
                            });
                        });

                        header.ConstantItem(6);

                        // Left side (Lab Logo, Lab Name, Owner/Subtitle, Case Code)
                        header.RelativeItem(0.95f).Column(left =>
                        {
                            left.Spacing(2);
                            if (logoBytes is not null)
                            {
                                left.Item().AlignCenter().Height(36).Image(logoBytes).FitArea();
                            }
                            left.Item().AlignCenter().Text(labTitle).FontSize(9f).Bold();
                            if (!string.IsNullOrWhiteSpace(labSub))
                                left.Item().AlignCenter().Text(labSub).FontSize(7.5f).SemiBold().FontColor("#333333");

                            left.Item().PaddingTop(1).AlignCenter().Text(isAr ? "كود الحاله" : isFr ? "Code Cas" : "Case Code")
                                .FontSize(7.5f).FontColor("#444444");
                            left.Item().Element(SlipOpenBox).PaddingVertical(2).PaddingHorizontal(4)
                                .AlignCenter().Text(caseCode).FontSize(9.5f).Bold();
                        });
                    });

                    // Solid black horizontal rule separating header from clinical body
                    col.Item().PaddingVertical(2).LineHorizontal(1.2f).LineColor("#1F2933");

                    if (invoice.InvoiceMode == InvoiceMode.Consolidated && linkedCases.Count > 1)
                    {
                        // Consolidated multi-case thermal invoice: same crisp monochrome thermal aesthetic
                        col.Item().AlignCenter().Text(isAr ? $"فاتورة مجمّعة — {invoice.InvoiceNumber}" : $"Consolidated Invoice — {invoice.InvoiceNumber}")
                            .FontSize(8.5f).Bold();

                        foreach (var line in invoice.Lines)
                        {
                            var itemDesc = isAr ? line.DescriptionAr : line.DescriptionEn;
                            if (!display.ShowPatientName && itemDesc.Contains(" — "))
                                itemDesc = itemDesc.Split(" — ")[0];

                            col.Item().Element(SlipOpenBox).PaddingVertical(3).PaddingHorizontal(5).Column(lc =>
                            {
                                lc.Item().Row(r =>
                                {
                                    r.RelativeItem().Text($"{line.CaseNumberSnapshot} · {itemDesc}").FontSize(7.5f).Bold();
                                    r.ConstantItem(46).AlignLeft().Text($"{line.LineTotal:N0}").FontSize(8f).Bold();
                                });
                                var meta = string.Join(" · ", new[]
                                {
                                    display.ShowTeethFdi && !string.IsNullOrWhiteSpace(line.ToothNumbersSnapshot) ? line.ToothNumbersSnapshot : null,
                                    display.ShowShade && !string.IsNullOrWhiteSpace(line.ShadeSnapshot) ? line.ShadeSnapshot : null,
                                    $"{(isAr ? "عدد" : "Qty")}: {line.Quantity:0.##}",
                                }.Where(s => !string.IsNullOrWhiteSpace(s)));
                                lc.Item().Text(meta).FontSize(7f).FontColor("#444444");
                            });
                        }
                    }
                    else
                    {
                        // 2. FOLLOW-UP / LINKED CASE # ("تابع رقم")
                        col.Item().AlignLeft().Width(115).Column(refCol =>
                        {
                            refCol.Item().AlignCenter().Text(isAr ? "تابع رقم" : isFr ? "Suite N°" : "Ref #").FontSize(7.5f).FontColor("#444444");
                            refCol.Item().Element(SlipOpenBox).MinHeight(13).PaddingVertical(1).PaddingHorizontal(4)
                                .AlignCenter().Text(parentCaseNumber ?? "").FontSize(8f).SemiBold();
                        });

                        // 3. SHADE + SERVICE/MATERIAL FLANKED BY TECHNICIAN (RIGHT) & REMAKE (LEFT)
                        col.Item().Row(specRow =>
                        {
                            // Right: Technician & Code
                            specRow.ConstantItem(52).Column(techCol =>
                            {
                                techCol.Spacing(2);
                                techCol.Item().AlignCenter().Text(isAr ? "فنى" : isFr ? "Tech" : "Tech").FontSize(7.5f).FontColor("#444444");
                                techCol.Item().Row(tr =>
                                {
                                    tr.ConstantItem(18).AlignMiddle().Text(isAr ? "كود" : "ID").FontSize(7f).FontColor("#444444");
                                    tr.RelativeItem().Element(SlipOpenBox).MinHeight(14).PaddingVertical(1).PaddingHorizontal(2)
                                        .AlignCenter().Text(techBadge).FontSize(7.5f).SemiBold();
                                });
                            });

                            specRow.ConstantItem(4);

                            // Center: Shade box stacked over Service/Material box
                            specRow.RelativeItem().Column(midCol =>
                            {
                                midCol.Spacing(2);
                                midCol.Item().AlignCenter().Text(isAr ? "اللون" : isFr ? "Teinte" : "Shade").FontSize(7.5f).FontColor("#444444");
                                midCol.Item().Element(SlipOpenBox).MinHeight(15).PaddingVertical(2).PaddingHorizontal(4)
                                    .AlignCenter().Text(string.IsNullOrWhiteSpace(shade) ? "—" : shade).FontSize(9.5f).Bold();
                                midCol.Item().Element(SlipOpenBox).MinHeight(16).PaddingVertical(2).PaddingHorizontal(4)
                                    .AlignCenter().Text(string.IsNullOrWhiteSpace(primaryService) ? "—" : primaryService).FontSize(9.5f).Bold();
                            });

                            specRow.ConstantItem(4);

                            // Left: Remake indicator ("اعاده")
                            specRow.ConstantItem(36).AlignBottom().Column(rmCol =>
                            {
                                rmCol.Item().AlignCenter().Text(isAr ? "اعاده" : isFr ? "Reprise" : "Remake").FontSize(7.5f).FontColor("#444444");
                                if (isRemake)
                                {
                                    rmCol.Item().Element(SlipOpenBox).PaddingVertical(1)
                                        .AlignCenter().Text("✓").FontSize(9f).Bold();
                                }
                            });
                        });

                        // 4. PALMER DENTAL CROSS (R ───┼─── L) + TOTAL UNIT COUNT ON LEFT
                        col.Item().PaddingTop(4).ContentFromLeftToRight().Row(palmerRow =>
                        {
                            // Far-left unit count ("عدد / 9") matching photo
                            palmerRow.ConstantItem(28).AlignMiddle().Column(cnt =>
                            {
                                cnt.Item().AlignCenter().Text(isAr ? "عدد" : "Qty").FontSize(7.5f).FontColor("#444444");
                                cnt.Item().AlignCenter().Text(totalUnits.ToString()).FontSize(10f).Bold();
                            });

                            palmerRow.ConstantItem(4);
                            palmerRow.ConstantItem(13).AlignMiddle().AlignCenter().Text("R").FontSize(9.5f).Bold();

                            // 2x2 Anatomical Palmer Quadrant Cross
                            palmerRow.RelativeItem().Column(cross =>
                            {
                                cross.Item().Row(upper =>
                                {
                                    upper.RelativeItem()
                                        .BorderBottom(1.2f).BorderRight(1.2f).BorderColor("#111111")
                                        .MinHeight(15).PaddingRight(4).PaddingBottom(2).AlignBottom().AlignRight()
                                        .Text(palmer.UpperRight).FontSize(8.5f).Bold();
                                    upper.RelativeItem()
                                        .BorderBottom(1.2f).BorderColor("#111111")
                                        .MinHeight(15).PaddingLeft(4).PaddingBottom(2).AlignBottom().AlignLeft()
                                        .Text(palmer.UpperLeft).FontSize(8.5f).Bold();
                                });
                                cross.Item().Row(lower =>
                                {
                                    lower.RelativeItem()
                                        .BorderRight(1.2f).BorderColor("#111111")
                                        .MinHeight(15).PaddingRight(4).PaddingTop(2).AlignTop().AlignRight()
                                        .Text(palmer.LowerRight).FontSize(8.5f).Bold();
                                    lower.RelativeItem()
                                        .MinHeight(15).PaddingLeft(4).PaddingTop(2).AlignTop().AlignLeft()
                                        .Text(palmer.LowerLeft).FontSize(8.5f).Bold();
                                });
                            });

                            palmerRow.ConstantItem(13).AlignMiddle().AlignCenter().Text("L").FontSize(9.5f).Bold();
                        });

                        // 5. SPECIAL CLINICAL NOTES / BAR / MATERIAL LINE ("WITH METAL BAR")
                        col.Item().PaddingTop(3).Element(SlipOpenBox).MinHeight(16).PaddingVertical(2).PaddingHorizontal(6)
                            .AlignCenter().Text(specLine).FontSize(8.5f).Bold();
                    }

                    // 6. THREE-COLUMN DATES ROW: الاستلام | مطلوبه | استلام 2
                    col.Item().PaddingTop(3).Row(datesRow =>
                    {
                        datesRow.RelativeItem(1.2f).Column(d1 =>
                        {
                            d1.Item().AlignCenter().Text(isAr ? "الاستلام" : isFr ? "Reçu le" : "Received").FontSize(7.5f).FontColor("#444444");
                            d1.Item().Element(SlipOpenBox).MinHeight(16).PaddingVertical(2).PaddingHorizontal(2)
                                .AlignCenter().Text(receiveDateStr).FontSize(7.5f).Bold();
                        });
                        datesRow.ConstantItem(4);
                        datesRow.RelativeItem(1.05f).Column(d2 =>
                        {
                            d2.Item().AlignCenter().Text(isAr ? "مطلوبه" : isFr ? "Prévu le" : "Due Date").FontSize(7.5f).FontColor("#444444");
                            d2.Item().Element(SlipOpenBox).MinHeight(16).PaddingVertical(2).PaddingHorizontal(2)
                                .AlignCenter().Text(dueDateStr).FontSize(7.5f).Bold();
                        });
                        datesRow.ConstantItem(4);
                        datesRow.RelativeItem(0.85f).Column(d3 =>
                        {
                            d3.Item().AlignCenter().Text(isAr ? "استلام 2" : isFr ? "Reçu 2" : "Intake 2").FontSize(7.5f).FontColor("#444444");
                            d3.Item().Element(SlipOpenBox).MinHeight(16).PaddingVertical(2).PaddingHorizontal(2)
                                .AlignCenter().Text("").FontSize(7.5f);
                        });
                    });

                    // 7. MONOCHROME THERMAL FINANCIAL SUMMARY (Invoice Total, Discount, Paid, Balance)
                    col.Item().PaddingTop(3).BorderTop(0.75f).BorderColor("#8A8F94").PaddingTop(3).Column(fin =>
                    {
                        fin.Spacing(1.5f);
                        fin.Item().Row(r =>
                        {
                            r.RelativeItem().Text(isAr ? $"فاتورة: {invoice.InvoiceNumber}" : $"Inv: {invoice.InvoiceNumber}")
                                .FontSize(7.5f).FontColor("#444444");
                            r.ConstantItem(82).AlignLeft().Text($"{(isAr ? "الإجمالي:" : "Total:")} {invoice.TotalAmount:N0} EGP")
                                .FontSize(8.5f).Bold();
                        });
                        if (invoice.DiscountAmount > 0m || invoice.PaidAmount > 0m)
                        {
                            fin.Item().Row(r =>
                            {
                                var leftText = invoice.DiscountAmount > 0m
                                    ? $"{(isAr ? "خصم:" : "Disc:")} {invoice.DiscountAmount:N0}"
                                    : $"{(isAr ? "مدفوع:" : "Paid:")} {invoice.PaidAmount:N0}";
                                r.RelativeItem().Text(leftText).FontSize(7.5f).FontColor("#444444");
                                r.ConstantItem(82).AlignLeft().Text($"{(isAr ? "المتبقي:" : "Due:")} {invoice.BalanceDue:N0} EGP")
                                    .FontSize(8f).SemiBold();
                            });
                        }
                    });

                    // 8. PERFORATED DASH-DOT TEAR-OFF LINE (- · - · - · - · -)
                    col.Item().PaddingVertical(4).AlignCenter()
                        .Text("- · - · - · - · - · - · - · - · - · - · - · - · - · -")
                        .FontSize(8f).Bold().FontColor("#222222");

                    // 9. BOTTOM DELIVERY / TRY-IN TEAR-OFF STUB
                    col.Item().AlignCenter().Text(doctorName).FontSize(7.5f).FontColor("#555555");

                    col.Item().Row(stubDates =>
                    {
                        stubDates.RelativeItem().Column(s1 =>
                        {
                            s1.Item().AlignCenter().Text(isAr ? "خروج بروفه" : isFr ? "Essayage" : "Try-In Out").FontSize(7.5f).FontColor("#333333");
                            s1.Item().Element(SlipOpenBox).MinHeight(15).Padding(2).Text(" ");
                        });
                        stubDates.ConstantItem(12);
                        stubDates.RelativeItem().Column(s2 =>
                        {
                            s2.Item().AlignCenter().Text(isAr ? "تسليم نهائى" : isFr ? "Livraison" : "Final Delivery").FontSize(7.5f).FontColor("#333333");
                            s2.Item().Element(SlipOpenBox).MinHeight(15).Padding(2).Text(" ");
                        });
                    });

                    col.Item().AlignCenter().Width(88).Element(SlipOpenBox).PaddingVertical(2).PaddingHorizontal(6)
                        .AlignCenter().Text(caseCode).FontSize(9f).Bold();

                    col.Item().PaddingTop(2).Column(noteStub =>
                    {
                        noteStub.Item().Text(isAr ? "ملاحظات:" : isFr ? "Remarques :" : "Notes:").FontSize(7.5f).SemiBold().FontColor("#333333");
                        noteStub.Item().BorderBottom(0.6f).BorderColor("#8A8F94").Height(14);
                        var footer = isAr ? labSnap?.InvoiceFooterAr : labSnap?.InvoiceFooterEn;
                        if (!string.IsNullOrWhiteSpace(footer))
                            noteStub.Item().PaddingTop(3).AlignCenter().Text(footer).FontSize(6.5f).FontColor("#666666");
                    });
                });
            });
        });

        return doc.GeneratePdf();
    }

    private static string ExtractShortTechLabel(string? fullName)
    {
        if (string.IsNullOrWhiteSpace(fullName)) return string.Empty;
        var parts = fullName.Split(' ', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
        foreach (var part in parts)
        {
            var clean = part.TrimEnd('.', '،', ':');
            if (clean is "م" or "أ" or "د" or "Mr" or "Dr" or "Eng" or "Tech") continue;
            return part.Length > 10 ? part[..10] : part;
        }
        return parts[0];
    }

    private static IContainer SlipOpenBox(IContainer container) =>
        container.BorderTop(0.8f).BorderRight(0.75f).BorderLeft(0.55f).BorderColor("#8A8F94");

    private static readonly string[] ArabicMonths =
    [
        "يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو",
        "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر",
    ];

    private static string FormatArabicSlipDate(DateTimeOffset utc)
    {
        var d = utc.ToOffset(TimeSpan.FromHours(2));
        return $"{d.Day:D2} {ArabicMonths[d.Month - 1]}، {d.Year}";
    }

    private sealed record PalmerQuadrants(string UpperRight, string UpperLeft, string LowerRight, string LowerLeft);

    private static PalmerQuadrants ParsePalmerQuadrants(string? csv)
    {
        var ur = new SortedSet<int>();
        var ul = new SortedSet<int>();
        var lr = new SortedSet<int>();
        var ll = new SortedSet<int>();

        if (!string.IsNullOrWhiteSpace(csv))
        {
            var tokens = csv.Split([',', ';', ' ', '·', '/', '|'], StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
            foreach (var rawTok in tokens)
            {
                var tok = rawTok.TrimStart('#');
                if (tok.Contains('-'))
                {
                    var parts = tok.Split('-', StringSplitOptions.TrimEntries);
                    if (parts.Length == 2 && int.TryParse(parts[0], out var a) && int.TryParse(parts[1], out var b))
                    {
                        var min = Math.Min(a, b);
                        var max = Math.Max(a, b);
                        if (max - min <= 16)
                        {
                            for (var n = min; n <= max; n++) AddFdi(n, ur, ul, lr, ll);
                        }
                        continue;
                    }
                }
                if (int.TryParse(tok, out var single))
                    AddFdi(single, ur, ul, lr, ll);
            }
        }

        // Standard Palmer order looking at patient:
        // UpperRight (R side) runs 8..1 toward midline; UpperLeft (L side) runs 1..8 away from midline.
        return new PalmerQuadrants(
            string.Join(" ", ur.Reverse()),
            string.Join(" ", ul),
            string.Join(" ", lr.Reverse()),
            string.Join(" ", ll));

        static void AddFdi(int fdi, SortedSet<int> urSet, SortedSet<int> ulSet, SortedSet<int> lrSet, SortedSet<int> llSet)
        {
            var q = fdi / 10;
            var pos = fdi % 10;
            if (pos < 1 || pos > 8) return;
            switch (q)
            {
                case 1 or 5: urSet.Add(pos); break;
                case 2 or 6: ulSet.Add(pos); break;
                case 4 or 8: lrSet.Add(pos); break;
                case 3 or 7: llSet.Add(pos); break;
            }
        }
    }

    /// <summary>Renders an official A5 (148 x 210 mm) Laboratory Bench Job Ticket with QR, Clinic Branch, Technician Assignments, and Central Incisor Diagram.</summary>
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

        var lab = await db.Laboratories.AsNoTracking().FirstOrDefaultAsync(l => l.Id == c.TenantId, ct);
        var qrBytes = GenerateQrPng($"DENTTAG:CASE:{c.Id}:{c.CaseNumber}");
        var isAr = !string.Equals(lang, "en", StringComparison.OrdinalIgnoreCase);

        byte[]? diagramBytes = null;
        if (!string.IsNullOrWhiteSpace(c.ShadeDiagramImageBase64))
        {
            try
            {
                var rawBase64 = c.ShadeDiagramImageBase64.Contains(',')
                    ? c.ShadeDiagramImageBase64.Split(',')[1]
                    : c.ShadeDiagramImageBase64;
                diagramBytes = Convert.FromBase64String(rawBase64);
            }
            catch { /* ignore invalid base64 */ }
        }

        var doc = Document.Create(container =>
        {
            container.Page(page =>
            {
                // Official A5 Lab Bench Ticket Size (148 x 210 mm)
                page.Size(PageSizes.A5);
                page.Margin(18);
                page.PageColor(Colors.White);
                page.DefaultTextStyle(x => x.FontFamily(ArabicFont, LatinFont).FontSize(10f).FontColor("#303841"));
                if (isAr) page.ContentFromRightToLeft();

                page.Content().Column(col =>
                {
                    col.Spacing(8);

                    // Top Lab Header & QR
                    col.Item().Row(r =>
                    {
                        r.RelativeItem().Column(head =>
                        {
                            head.Item().Text(isAr ? (lab?.NameAr ?? "Denttag") : (lab?.NameEn ?? "Denttag")).Bold().FontSize(14).FontColor("#303841");
                            head.Item().Text(isAr ? $"تذكرة معمل (A5) — {c.CaseNumber}" : $"LAB JOB TICKET (A5) — {c.CaseNumber}").Bold().FontSize(13).FontColor("#3A7578");
                            if (c.IsUrgent)
                                head.Item().Text(isAr ? "⚡ حالة مستعجلة — أولوية قصوى" : "URGENT — TOP PRIORITY").Bold().FontSize(10).FontColor("#FF5722");
                            if (c.ParentCaseId.HasValue || c.Status == CaseStatus.Remake)
                            {
                                var origTech = string.IsNullOrWhiteSpace(c.OriginalResponsibleTechnicianName) ? "—" : c.OriginalResponsibleTechnicianName;
                                head.Item().Text(isAr ? $"إعادة تصنيع (Remake) · الفني الأصلي: {origTech}" : $"REMAKE · Original Tech: {origTech}")
                                    .Bold().FontSize(9).FontColor("#FF5722");
                            }
                        });
                        r.ConstantItem(68).Height(68).Image(qrBytes).FitArea();
                    });

                    col.Item().LineHorizontal(1.5f).LineColor("#76ABAE");

                    // Clinical Identity Grid
                    col.Item().Background("#F5F5F5").Padding(10).Row(row =>
                    {
                        row.RelativeItem().Column(left =>
                        {
                            left.Spacing(3);
                            left.Item().Text($"{(isAr ? "الدكتور:" : "Doctor:")} {c.Doctor?.FullNameAr ?? ""}").Bold();
                            if (!string.IsNullOrWhiteSpace(c.Clinic?.Name))
                                left.Item().Text($"{(isAr ? "فرع العيادة:" : "Clinic Branch:")} {c.Clinic.Name} ({c.Clinic.Address})").FontSize(9).FontColor("#3A7578");
                            left.Item().Text($"{(isAr ? "المريض:" : "Patient:")} {c.PatientName}").Bold().FontSize(11);
                        });
                        row.ConstantItem(130).Column(right =>
                        {
                            right.Spacing(3);
                            right.Item().Text($"{(isAr ? "تاريخ الاستلام:" : "Received:")} {c.CreatedAtUtc:yyyy-MM-dd}").FontSize(9);
                            right.Item().Text($"{(isAr ? "موعد التسليم:" : "Due Date:")} {c.DueDateUtc:yyyy-MM-dd}").Bold().FontColor("#FF5722");
                            right.Item().Text($"{(isAr ? "الطبعة:" : "Impression:")} {c.ImpressionMode}").FontSize(8.5f).FontColor("#6B7785");
                        });
                    });

                    // Restorations & FDI Teeth Box
                    foreach (var item in c.Items)
                    {
                        col.Item().Border(0.75f).BorderColor("#76ABAE").Padding(8).Column(ic =>
                        {
                            ic.Item().Text(isAr ? item.ServiceNameSnapshotAr : item.ServiceNameSnapshotEn).Bold().FontSize(11);
                            ic.Item().Text($"FDI: {item.ToothNumbersCsv}  ({item.UnitCount} {(isAr ? "وحدة" : "units")})  ·  Shade: {item.Shade}").SemiBold().FontColor("#3A7578");
                        });
                    }

                    // Technical Notes + Central Incisor Annotated Diagram
                    col.Item().Row(row =>
                    {
                        row.RelativeItem().Column(notesCol =>
                        {
                            notesCol.Item().Text(isAr ? "الملاحظات الفنية للمعمل:" : "Technical Lab Notes:").Bold().FontColor("#303841");
                            notesCol.Item().Border(0.5f).BorderColor("#D5DCE0").Padding(7).MinHeight(58)
                                .Text(string.IsNullOrWhiteSpace(c.Notes) ? (isAr ? "لا توجد ملاحظات إضافية." : "No additional notes.") : c.Notes)
                                .FontSize(9).FontColor("#4A5562");
                        });

                        if (diagramBytes is not null)
                        {
                            row.ConstantItem(10);
                            row.ConstantItem(145).Column(diagCol =>
                            {
                                diagCol.Item().Text(isAr ? "مخطط السنترال واللون:" : "Central Tooth Map:").Bold().FontSize(8.5f).FontColor("#3A7578");
                                diagCol.Item().Border(0.75f).BorderColor("#76ABAE").Padding(3).Height(115).Image(diagramBytes).FitArea();
                            });
                        }
                    });

                    // Production Stages & Technician Sign-off Table
                    col.Item().PaddingTop(4).Text(isAr ? "مراحل الإنتاج والفنيين المسئولين:" : "Production Stages & Assigned Technicians:").Bold();
                    col.Item().Table(tbl =>
                    {
                        tbl.ColumnsDefinition(cols =>
                        {
                            cols.ConstantColumn(28);
                            cols.RelativeColumn(1.4f);
                            cols.RelativeColumn(1.8f);
                            cols.ConstantColumn(70);
                        });
                        tbl.Header(h =>
                        {
                            static IContainer H(IContainer c2) => c2.Background("#303841").Padding(4);
                            h.Cell().Element(H).Text("[X]").FontColor(Colors.White).Bold();
                            h.Cell().Element(H).Text(isAr ? "المرحلة" : "Stage").FontColor(Colors.White).Bold().FontSize(8.5f);
                            h.Cell().Element(H).Text(isAr ? "الفني المسئول" : "Technician").FontColor(Colors.White).Bold().FontSize(8.5f);
                            h.Cell().Element(H).Text(isAr ? "الحالة" : "Status").FontColor(Colors.White).Bold().FontSize(8.5f);
                        });

                        foreach (var st in c.Stages.OrderBy(s => s.SortOrder))
                        {
                            static IContainer B(IContainer c2) => c2.BorderBottom(0.5f).BorderColor("#E3E7EA").Padding(4);
                            tbl.Cell().Element(B).Text(st.Status == StageStatus.Completed ? "[X]" : "[  ]").FontSize(8.5f);
                            tbl.Cell().Element(B).Text(st.Stage.ToString()).SemiBold().FontSize(8.5f);
                            tbl.Cell().Element(B).Text(st.AssignedTechnicianName ?? "—").FontSize(8.5f);
                            tbl.Cell().Element(B).Text(st.Status.ToString()).FontSize(8f).FontColor("#4A5562");
                        }
                    });
                });

                page.Footer().AlignCenter().Text($"{lab?.NameEn ?? "Denttag"} · A5 Lab Ticket · {c.CaseNumber}").FontSize(7.5f).FontColor("#8F9AA6");
            });
        });

        return (doc.GeneratePdf(), $"{c.CaseNumber}-A5-ticket.pdf");
    }

    public async Task<(byte[] Bytes, string FileName)> ExportDoctorCasesExcelAsync(
        Guid doctorId,
        DateTimeOffset? fromDate,
        DateTimeOffset? toDate,
        string? billingState,
        string lang = "ar",
        CancellationToken ct = default)
    {
        var tenantId = tenantContext.GetRequiredTenantId();
        var lab = await db.Laboratories.AsNoTracking().FirstOrDefaultAsync(l => l.Id == tenantId, ct);
        var doctor = await db.Doctors.AsNoTracking().FirstOrDefaultAsync(d => d.Id == doctorId, ct)
                     ?? throw new NotFoundException(nameof(Doctor), doctorId);

        var q = db.DentalCases.AsNoTracking()
            .Include(c => c.Items)
            .Include(c => c.Invoice)
            .Where(c => c.DoctorId == doctorId && c.Status != CaseStatus.Cancelled);

        if (fromDate.HasValue) q = q.Where(c => c.CreatedAtUtc >= fromDate.Value);
        if (toDate.HasValue) q = q.Where(c => c.CreatedAtUtc <= toDate.Value);
        if (string.Equals(billingState, "uninvoiced", StringComparison.OrdinalIgnoreCase))
            q = q.Where(c => c.InvoiceId == null);
        else if (string.Equals(billingState, "invoiced", StringComparison.OrdinalIgnoreCase))
            q = q.Where(c => c.InvoiceId != null);

        var cases = await q.OrderBy(c => c.CreatedAtUtc).ToListAsync(ct);
        var isAr = !string.Equals(lang, "en", StringComparison.OrdinalIgnoreCase);

        using var wb = new XLWorkbook();
        var ws = wb.Worksheets.Add(isAr ? "حالات الدكتور" : "Doctor Cases");
        ws.RightToLeft = isAr;

        ws.Cell(1, 1).Value = isAr ? (lab?.NameAr ?? "Denttag") : (lab?.NameEn ?? "Denttag");
        ws.Range(1, 1, 1, 11).Merge().Style.Font.SetBold().Font.SetFontSize(15).Font.SetFontColor(XLColor.FromHtml("#303841"));

        ws.Cell(2, 1).Value = isAr
            ? $"كشف حالات الدكتور: {doctor.FullNameAr} ({doctor.Phone}) — تاريخ التصدير: {DateTimeOffset.UtcNow:yyyy-MM-dd}"
            : $"Doctor Cases Report: {doctor.FullNameAr} ({doctor.Phone}) — Exported: {DateTimeOffset.UtcNow:yyyy-MM-dd}";
        ws.Range(2, 1, 2, 11).Merge().Style.Font.SetFontSize(10.5).Font.SetFontColor(XLColor.FromHtml("#3A7578"));

        var headers = isAr
            ? new[] { "رقم الحالة", "التاريخ", "اسم المريض", "التركيبة", "الأسنان (FDI)", "عدد الوحدات", "اللون", "الحالة", "الخصم", "الإجمالي (ج.م)", "رقم الفاتورة" }
            : new[] { "Case #", "Date", "Patient Name", "Restoration", "Teeth (FDI)", "Units", "Shade", "Status", "Discount", "Total (EGP)", "Invoice #" };

        const int headerRow = 4;
        for (int i = 0; i < headers.Length; i++)
        {
            var cell = ws.Cell(headerRow, i + 1);
            cell.Value = headers[i];
            cell.Style.Fill.BackgroundColor = XLColor.FromHtml("#303841");
            cell.Style.Font.Bold = true;
            cell.Style.Font.FontColor = XLColor.White;
            cell.Style.Alignment.Horizontal = XLAlignmentHorizontalValues.Center;
        }

        int row = headerRow + 1;
        foreach (var c in cases)
        {
            var restoration = string.Join(" + ", c.Items.Select(i => isAr ? i.ServiceNameSnapshotAr : i.ServiceNameSnapshotEn));
            var teeth = string.Join(" | ", c.Items.Select(i => i.ToothNumbersCsv));
            var units = c.Items.Sum(i => i.UnitCount);
            var shade = string.Join("/", c.Items.Select(i => i.Shade).Distinct());

            ws.Cell(row, 1).Value = c.CaseNumber;
            ws.Cell(row, 2).Value = c.CreatedAtUtc.ToString("yyyy-MM-dd");
            ws.Cell(row, 3).Value = c.PatientName;
            ws.Cell(row, 4).Value = restoration;
            ws.Cell(row, 5).Value = teeth;
            ws.Cell(row, 6).Value = units;
            ws.Cell(row, 7).Value = shade;
            ws.Cell(row, 8).Value = c.Status.ToString();
            ws.Cell(row, 9).Value = c.DiscountAmount;
            ws.Cell(row, 9).Style.NumberFormat.Format = "#,##0.00";
            ws.Cell(row, 10).Value = c.TotalAmount;
            ws.Cell(row, 10).Style.NumberFormat.Format = "#,##0.00";
            ws.Cell(row, 11).Value = c.Invoice?.InvoiceNumber ?? (isAr ? "غير مفوترة" : "Uninvoiced");

            if ((row - headerRow) % 2 == 0)
                ws.Range(row, 1, row, 11).Style.Fill.BackgroundColor = XLColor.FromHtml("#F5F5F5");

            row++;
        }

        ws.Cell(row, 1).Value = isAr ? "الإجمالي" : "TOTAL";
        ws.Cell(row, 1).Style.Font.Bold = true;
        if (cases.Count > 0)
        {
            ws.Cell(row, 6).FormulaA1 = $"SUM(F{headerRow + 1}:F{row - 1})";
            ws.Cell(row, 9).FormulaA1 = $"SUM(I{headerRow + 1}:I{row - 1})";
            ws.Cell(row, 10).FormulaA1 = $"SUM(J{headerRow + 1}:J{row - 1})";
        }
        else
        {
            ws.Cell(row, 6).Value = 0;
            ws.Cell(row, 9).Value = 0;
            ws.Cell(row, 10).Value = 0;
        }
        ws.Cell(row, 9).Style.NumberFormat.Format = "#,##0.00";
        ws.Cell(row, 10).Style.NumberFormat.Format = "#,##0.00";
        ws.Range(row, 1, row, 11).Style.Font.SetBold().Fill.SetBackgroundColor(XLColor.FromHtml("#ECF5F5"));

        ws.Columns().AdjustToContents();

        using var ms = new MemoryStream();
        wb.SaveAs(ms);
        return (ms.ToArray(), $"doctor-{doctor.Code}-cases.xlsx");
    }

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
        var expQ = db.Expenses.AsNoTracking().AsQueryable();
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

    private static byte[] GenerateQrPng(string payload)
    {
        using var generator = new QRCodeGenerator();
        using var data = generator.CreateQrCode(payload, QRCodeGenerator.ECCLevel.M);
        var png = new PngByteQRCode(data);
        return png.GetGraphic(6);
    }
}
