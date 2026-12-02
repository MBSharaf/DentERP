using System.Text.Json;
using ClosedXML.Excel;
using DentERP.Application.Abstractions;
using DentERP.Application.Invoices;
using DentERP.Application.LabProfile;
using DentERP.Domain.Entities;
using DentERP.Domain.Exceptions;
using DentERP.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using QRCoder;
using QuestPDF.Fluent;
using QuestPDF.Helpers;
using QuestPDF.Infrastructure;

namespace DentERP.Infrastructure.Documents;

public sealed class DocumentExportService(
    AppDbContext db,
    ITenantContext tenantContext,
    IFileStorageService storage) : IDocumentExportService
{
    private static readonly JsonSerializerOptions JsonOpts = new(JsonSerializerDefaults.Web);

    static DocumentExportService()
    {
        QuestPDF.Settings.License = LicenseType.Community;
        QuestPDF.Settings.UseSystemFonts = true;
        QuestPDF.Settings.ThrowOnMissingTextGlyphs = false;
    }

    public async Task<(byte[] Bytes, string FileName)> RenderInvoicePdfAsync(
        Guid invoiceId,
        string format = "a4",
        string lang = "ar",
        CancellationToken ct = default)
    {
        var invoice = await db.Invoices.AsNoTracking()
                          .Include(i => i.Doctor)
                          .Include(i => i.Lines)
                          .Include(i => i.EtaDocument)
                          .FirstOrDefaultAsync(i => i.Id == invoiceId, ct)
                      ?? throw new NotFoundException(nameof(Invoice), invoiceId);

        // Always render from frozen historical LabProfileSnapshotJson (Review Focus #3)
        LabProfileDto? labSnap = null;
        try { labSnap = JsonSerializer.Deserialize<LabProfileDto>(invoice.LabProfileSnapshotJson, JsonOpts); }
        catch { /* fallback below */ }

        var liveLab = await db.Laboratories.AsNoTracking().FirstOrDefaultAsync(l => l.Id == invoice.TenantId, ct);
        labSnap ??= liveLab is not null ? Services.LabProfileService.Map(liveLab) : null;

        byte[]? logoBytes = await TryLoadAssetBytesAsync(liveLab?.LogoStorageKey, ct);
        byte[]? stampBytes = (labSnap?.DisplayOptions.ShowStamp ?? true)
            ? await TryLoadAssetBytesAsync(liveLab?.StampStorageKey, ct)
            : null;

        var qrText = invoice.EtaDocument?.QrPayload
                     ?? $"DentERP|INV:{invoice.InvoiceNumber}|LAB:{labSnap?.NameEn}|TOTAL:{invoice.TotalAmount:0.00}|DATE:{invoice.IssueDateUtc:yyyy-MM-dd}";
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
                page.DefaultTextStyle(x => x.FontFamily("Segoe UI").FontSize(isThermal ? 8.5f : 10f).FontColor("#303841"));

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

                    // Invoice Meta & Doctor Box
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
                            right.Item().Text(isAr ? (invoice.Doctor?.FullNameAr ?? "") : (invoice.Doctor?.FullNameEn ?? "")).SemiBold();
                            if (!string.IsNullOrWhiteSpace(invoice.Doctor?.Phone))
                                right.Item().Text(invoice.Doctor.Phone).FontColor("#6B7785");
                            if (!string.IsNullOrWhiteSpace(invoice.EtaDocument?.DocumentUuid))
                                right.Item().Text($"ETA UUID: {invoice.EtaDocument.DocumentUuid}").FontSize(7.5f).FontColor("#275D60");
                        });
                    });

                    // Itemized Table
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

                    // Totals Box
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

                    // Payment instructions & Stamp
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
                    txt.Span(labSnap?.NameEn ?? "Dent ERP").FontSize(8).FontColor("#8F9AA6");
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

    public async Task<(byte[] Bytes, string FileName)> RenderCaseJobTicketPdfAsync(
        Guid caseId,
        string lang = "ar",
        CancellationToken ct = default)
    {
        var c = await db.DentalCases.AsNoTracking()
                    .Include(x => x.Doctor)
                    .Include(x => x.Items)
                    .Include(x => x.Stages)
                    .FirstOrDefaultAsync(x => x.Id == caseId, ct)
                ?? throw new NotFoundException(nameof(DentalCase), caseId);

        var lab = await db.Laboratories.AsNoTracking().FirstOrDefaultAsync(l => l.Id == c.TenantId, ct);
        var qrBytes = GenerateQrPng($"DENTERP:CASE:{c.Id}:{c.CaseNumber}");
        var isAr = !string.Equals(lang, "en", StringComparison.OrdinalIgnoreCase);

        var doc = Document.Create(container =>
        {
            container.Page(page =>
            {
                page.Size(PageSizes.A6);
                page.Margin(14);
                page.PageColor(Colors.White);
                page.DefaultTextStyle(x => x.FontFamily("Segoe UI").FontSize(9.5f).FontColor("#303841"));
                if (isAr) page.ContentFromRightToLeft();

                page.Content().Column(col =>
                {
                    col.Spacing(6);
                    col.Item().Row(r =>
                    {
                        r.RelativeItem().Column(head =>
                        {
                            head.Item().Text(isAr ? (lab?.NameAr ?? "Dent ERP") : (lab?.NameEn ?? "Dent ERP")).Bold().FontSize(12);
                            head.Item().Text(c.CaseNumber).Bold().FontSize(14).FontColor("#3A7578");
                            if (c.IsUrgent)
                                head.Item().Text(isAr ? "⚡ حالة مستعجلة" : "URGENT CASE").Bold().FontColor("#FF5722");
                        });
                        r.ConstantItem(58).Height(58).Image(qrBytes).FitArea();
                    });

                    col.Item().LineHorizontal(1).LineColor("#76ABAE");
                    col.Item().Text($"{(isAr ? "الدكتور:" : "Doctor:")} {(isAr ? c.Doctor?.FullNameAr : c.Doctor?.FullNameEn)}").SemiBold();
                    col.Item().Text($"{(isAr ? "المريض:" : "Patient:")} {c.PatientName}").SemiBold();
                    col.Item().Text($"{(isAr ? "موعد التسليم:" : "Due Date:")} {c.DueDateUtc:yyyy-MM-dd}");

                    foreach (var item in c.Items)
                    {
                        col.Item().Background("#F5F5F5").Padding(6).Column(ic =>
                        {
                            ic.Item().Text(isAr ? item.ServiceNameSnapshotAr : item.ServiceNameSnapshotEn).Bold();
                            ic.Item().Text($"FDI: {item.ToothNumbersCsv} ({item.UnitCount}u) · Shade: {item.Shade}");
                        });
                    }

                    if (!string.IsNullOrWhiteSpace(c.Notes))
                        col.Item().Text($"{(isAr ? "ملاحظات:" : "Notes:")} {c.Notes}").FontSize(8.5f).FontColor("#4A5562");

                    col.Item().PaddingTop(4).Text(isAr ? "مراحل الإنتاج:" : "Production Checklist:").Bold();
                    foreach (var st in c.Stages.OrderBy(s => s.SortOrder))
                    {
                        col.Item().Text($"[ {(st.Status == StageStatus.Completed ? "X" : " ")} ] {st.Stage}");
                    }
                });
            });
        });

        return (doc.GeneratePdf(), $"{c.CaseNumber}-ticket.pdf");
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

        // Lab & Doctor Title Block
        ws.Cell(1, 1).Value = isAr ? (lab?.NameAr ?? "Dent ERP") : (lab?.NameEn ?? "Dent ERP");
        ws.Range(1, 1, 1, 11).Merge().Style.Font.SetBold().Font.SetFontSize(15).Font.SetFontColor(XLColor.FromHtml("#303841"));

        ws.Cell(2, 1).Value = isAr
            ? $"كشف حالات الدكتور: {doctor.FullNameAr} ({doctor.Phone}) — تاريخ التصدير: {DateTimeOffset.UtcNow:yyyy-MM-dd}"
            : $"Doctor Cases Report: {doctor.FullNameEn} ({doctor.Phone}) — Exported: {DateTimeOffset.UtcNow:yyyy-MM-dd}";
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

        // Summary Totals Row with real Excel SUM formulas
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
