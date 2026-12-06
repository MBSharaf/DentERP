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
                          .Include(i => i.Doctor)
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

        var qrText = $"Denttag|INV:{invoice.InvoiceNumber}|LAB:{labSnap?.NameEn}|TOTAL:{invoice.TotalAmount:0.00}|DATE:{invoice.IssueDateUtc:yyyy-MM-dd}";
        var qrBytes = GenerateQrPng(qrText);

        var isAr = !string.Equals(lang, "en", StringComparison.OrdinalIgnoreCase);
        var isThermal = string.Equals(format, "thermal80", StringComparison.OrdinalIgnoreCase);
        var display = labSnap?.DisplayOptions ?? new InvoiceDisplayOptions();

        var doc = Document.Create(container =>
        {
            container.Page(page =>
            {
                if (isThermal)
                {
                    page.ContinuousSize(80, Unit.Millimetre);
                    page.Margin(4, Unit.Millimetre);
                }
                else
                {
                    page.Size(PageSizes.A4);
                    page.Margin(24);
                }

                page.PageColor(Colors.White);
                page.DefaultTextStyle(x => x.FontFamily(ArabicFont, LatinFont).FontSize(isThermal ? 8.5f : 10f).FontColor("#303841"));
                if (isAr) page.ContentFromRightToLeft();

                page.Header().Column(col =>
                {
                    col.Item().Row(row =>
                    {
                        if (logoBytes is not null && !isThermal)
                        {
                            row.ConstantItem(64).Height(48).Image(logoBytes).FitArea();
                            row.ConstantItem(12);
                        }

                        row.RelativeItem().Column(info =>
                        {
                            info.Item().Text(isAr ? (labSnap?.NameAr ?? "Dental Lab") : (labSnap?.NameEn ?? "Dental Lab"))
                                .FontSize(isThermal ? 12 : 17).Bold().FontColor("#303841");

                            var tagline = isAr ? labSnap?.TaglineAr : labSnap?.TaglineEn;
                            if (!string.IsNullOrWhiteSpace(tagline))
                                info.Item().Text(tagline).FontSize(isThermal ? 7.5f : 9).FontColor("#3A7578");

                            var contactLine = string.Join(" · ", new[]
                            {
                                labSnap?.Address,
                                labSnap?.City,
                                labSnap?.PhonePrimary,
                            }.Where(s => !string.IsNullOrWhiteSpace(s)));
                            if (!string.IsNullOrEmpty(contactLine))
                                info.Item().Text(contactLine).FontSize(isThermal ? 7.5f : 8.5f).FontColor("#6B7785");

                            if (!string.IsNullOrWhiteSpace(labSnap?.TaxRegistrationNumber) || !string.IsNullOrWhiteSpace(labSnap?.CommercialRegister))
                            {
                                var taxLine = string.Join(" | ", new[]
                                {
                                    !string.IsNullOrWhiteSpace(labSnap?.TaxRegistrationNumber)
                                        ? (isAr ? $"الرقم الضريبي: {labSnap.TaxRegistrationNumber}" : $"Tax Reg: {labSnap.TaxRegistrationNumber}")
                                        : null,
                                    !string.IsNullOrWhiteSpace(labSnap?.CommercialRegister)
                                        ? (isAr ? $"سجل تجاري: {labSnap.CommercialRegister}" : $"CR: {labSnap.CommercialRegister}")
                                        : null,
                                }.Where(s => s is not null));
                                info.Item().Text(taxLine).FontSize(isThermal ? 7 : 8).FontColor("#4A5562");
                            }

                            if (labSnap?.CustomInvoiceFields is { Count: > 0 })
                            {
                                foreach (var cf in labSnap.CustomInvoiceFields)
                                {
                                    info.Item().Text($"{(isAr ? cf.LabelAr : cf.LabelEn)}: {cf.Value}")
                                        .FontSize(isThermal ? 7 : 8).FontColor("#4A5562");
                                }
                            }
                        });

                        if (!isThermal && display.ShowQrCode)
                        {
                            row.ConstantItem(64).Height(64).Image(qrBytes).FitArea();
                        }
                    });

                    col.Item().PaddingVertical(8).LineHorizontal(1.5f).LineColor("#76ABAE");
                });

                page.Content().PaddingVertical(6).Column(col =>
                {
                    col.Spacing(8);

                    col.Item().Background("#F5F5F5").Padding(isThermal ? 6 : 10).Row(row =>
                    {
                        row.RelativeItem().Column(left =>
                        {
                            var docTitle = invoice.DocumentType switch
                            {
                                InvoiceDocumentType.CreditNote => isAr ? "إشعار دائن (Credit Note)" : "CREDIT NOTE",
                                _ => invoice.InvoiceMode == InvoiceMode.Consolidated
                                    ? (isAr ? "فاتورة مجمّعة للدكتور" : "CONSOLIDATED LAB INVOICE")
                                    : (isAr ? "فاتورة حالة معمل" : "DENTAL LAB INVOICE"),
                            };
                            left.Item().Text(docTitle).Bold().FontSize(isThermal ? 9.5f : 11.5f).FontColor("#303841");
                            left.Item().Text($"{(isAr ? "رقم الفاتورة:" : "Invoice #:")} {invoice.InvoiceNumber}").SemiBold();
                            left.Item().Text($"{(isAr ? "تاريخ الإصدار:" : "Issued:")} {invoice.IssueDateUtc:yyyy-MM-dd}");
                            left.Item().Text($"{(isAr ? "تاريخ الاستحقاق:" : "Due:")} {invoice.DueDateUtc:yyyy-MM-dd}");
                        });

                        row.RelativeItem().Column(right =>
                        {
                            right.Item().Text(isAr ? "بيانات الدكتور / العيادة" : "Bill To Doctor").Bold().FontColor("#3A7578");
                            right.Item().Text(invoice.Doctor?.FullNameAr ?? "").SemiBold();
                            if (!string.IsNullOrWhiteSpace(invoice.Doctor?.Phone))
                                right.Item().Text(invoice.Doctor.Phone).FontColor("#6B7785");
                        });
                    });

                    col.Item().Table(table =>
                    {
                        if (isThermal)
                        {
                            table.ColumnsDefinition(c =>
                            {
                                c.RelativeColumn(3);
                                c.ConstantColumn(22);
                                c.ConstantColumn(44);
                            });
                        }
                        else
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
                        }

                        table.Header(h =>
                        {
                            static IContainer HeaderCell(IContainer c) =>
                                c.Background("#303841").PaddingVertical(6).PaddingHorizontal(4);

                            if (isThermal)
                            {
                                h.Cell().Element(HeaderCell).Text(isAr ? "البند" : "Item").FontColor(Colors.White).Bold();
                                h.Cell().Element(HeaderCell).Text(isAr ? "عدد" : "Qty").FontColor(Colors.White).Bold();
                                h.Cell().Element(HeaderCell).Text(isAr ? "الإجمالي" : "Total").FontColor(Colors.White).Bold();
                            }
                            else
                            {
                                h.Cell().Element(HeaderCell).Text("#").FontColor(Colors.White).Bold();
                                h.Cell().Element(HeaderCell).Text(isAr ? "رقم الحالة" : "Case #").FontColor(Colors.White).Bold();
                                h.Cell().Element(HeaderCell).Text(isAr ? "الوصف / المريض" : "Restoration / Patient").FontColor(Colors.White).Bold();
                                h.Cell().Element(HeaderCell).Text(isAr ? "الأسنان / اللون" : "Teeth / Shade").FontColor(Colors.White).Bold();
                                h.Cell().Element(HeaderCell).Text(isAr ? "الوحدات" : "Units").FontColor(Colors.White).Bold();
                                h.Cell().Element(HeaderCell).Text(isAr ? "سعر الوحدة" : "Unit Price").FontColor(Colors.White).Bold();
                                h.Cell().Element(HeaderCell).Text(isAr ? "الإجمالي" : "Line Total").FontColor(Colors.White).Bold();
                            }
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

                            if (isThermal)
                            {
                                table.Cell().Element(BodyCell).Text($"{line.CaseNumberSnapshot}\n{desc}");
                                table.Cell().Element(BodyCell).Text($"{line.Quantity:0.##}");
                                table.Cell().Element(BodyCell).Text($"{line.LineTotal:N2}");
                            }
                            else
                            {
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
                            }

                            idx++;
                        }
                    });

                    col.Item().AlignRight().Width(isThermal ? 190 : 240).Background("#F5F5F5").Padding(10).Column(tot =>
                    {
                        tot.Spacing(3);
                        tot.Item().Row(r =>
                        {
                            r.RelativeItem().Text(isAr ? "المجموع الفرعي:" : "Subtotal:");
                            r.ConstantItem(90).AlignRight().Text($"{invoice.Subtotal:N2} EGP");
                        });
                        if (invoice.DiscountAmount > 0m)
                        {
                            tot.Item().Row(r =>
                            {
                                r.RelativeItem().Text(isAr ? "الخصم:" : "Discount:");
                                r.ConstantItem(90).AlignRight().Text($"-{invoice.DiscountAmount:N2} EGP").FontColor("#FF5722");
                            });
                        }
                        if (invoice.VatAmount > 0m)
                        {
                            tot.Item().Row(r =>
                            {
                                r.RelativeItem().Text(isAr ? $"ضريبة القيمة المضافة ({invoice.VatRate:0.##}%):" : $"VAT ({invoice.VatRate:0.##}%):");
                                r.ConstantItem(90).AlignRight().Text($"{invoice.VatAmount:N2} EGP");
                            });
                        }
                        tot.Item().PaddingVertical(3).LineHorizontal(1).LineColor("#76ABAE");
                        tot.Item().Row(r =>
                        {
                            r.RelativeItem().Text(isAr ? "الإجمالي المستحق:" : "Total Amount:").Bold().FontSize(isThermal ? 9.5f : 11.5f);
                            r.ConstantItem(100).AlignRight().Text($"{invoice.TotalAmount:N2} EGP").Bold().FontSize(isThermal ? 9.5f : 11.5f).FontColor("#303841");
                        });
                        if (invoice.PaidAmount > 0m)
                        {
                            tot.Item().Row(r =>
                            {
                                r.RelativeItem().Text(isAr ? "المدفوع:" : "Paid:").FontColor("#15803D");
                                r.ConstantItem(90).AlignRight().Text($"{invoice.PaidAmount:N2} EGP").FontColor("#15803D");
                            });
                            tot.Item().Row(r =>
                            {
                                r.RelativeItem().Text(isAr ? "المتبقي:" : "Balance Due:").Bold().FontColor("#FF5722");
                                r.ConstantItem(90).AlignRight().Text($"{invoice.BalanceDue:N2} EGP").Bold().FontColor("#FF5722");
                            });
                        }
                    });

                    if (display.ShowPaymentInstructions && labSnap?.PaymentInstructions is { Count: > 0 })
                    {
                        col.Item().Border(0.75f).BorderColor("#E3E7EA").Padding(8).Column(pay =>
                        {
                            pay.Item().Text(isAr ? "بيانات التحويل والدفع:" : "Payment Instructions:").Bold().FontColor("#3A7578");
                            foreach (var p in labSnap.PaymentInstructions)
                            {
                                pay.Item().Text($"{p.Method}: {p.Details}").FontSize(isThermal ? 7.5f : 9);
                            }
                        });
                    }

                    if (stampBytes is not null && !isThermal)
                    {
                        col.Item().AlignRight().Width(90).Height(54).Image(stampBytes).FitArea();
                    }

                    var footer = isAr ? labSnap?.InvoiceFooterAr : labSnap?.InvoiceFooterEn;
                    if (!string.IsNullOrWhiteSpace(footer))
                    {
                        col.Item().PaddingTop(4).Text(footer).FontSize(isThermal ? 7.5f : 8.5f).FontColor("#6B7785");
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
