using Denttag.Application.LabProfile;
using Denttag.Domain.Entities;
using QuestPDF.Fluent;
using QuestPDF.Helpers;
using QuestPDF.Infrastructure;
using static Denttag.Infrastructure.Documents.PdfKit;

namespace Denttag.Infrastructure.Documents;

/// <summary>Everything the A4 invoice and the 80mm receipt need, loaded once by the export service.</summary>
internal sealed record InvoiceDocumentModel(
    Invoice Invoice,
    LabProfileDto? Lab,
    byte[]? Logo,
    byte[]? Stamp,
    IReadOnlyDictionary<Guid, DentalCase> Cases,
    PdfLang Lang)
{
    public InvoiceDisplayOptions Display => Lab?.DisplayOptions ?? new InvoiceDisplayOptions();
    public string Currency => string.IsNullOrWhiteSpace(Lab?.CurrencyCode) ? "EGP" : Lab.CurrencyCode;
    public string LabName => Lang.IsAr ? Lab?.NameAr ?? "Dental Lab" : Lab?.NameEn ?? Lab?.NameAr ?? "Dental Lab";

    public string DoctorName => Lang.IsAr
        ? Invoice.Doctor?.FullNameAr ?? string.Empty
        : Invoice.Doctor?.FullNameEn ?? Invoice.Doctor?.FullNameAr ?? string.Empty;

    /// <summary>Invoice lines grouped by case, in the order the cases were received.</summary>
    public IReadOnlyList<CaseGroup> Groups => Invoice.Lines
        .GroupBy(l => (l.CaseId, l.CaseNumberSnapshot))
        .Select(g => new CaseGroup(
            g.Key.CaseNumberSnapshot,
            g.First().PatientNameSnapshot,
            g.Key.CaseId is Guid id && Cases.TryGetValue(id, out var c) ? c : null,
            g.ToList()))
        .OrderBy(g => g.Case?.CreatedAtUtc ?? DateTimeOffset.MaxValue)
        .ThenBy(g => g.CaseNumber, StringComparer.Ordinal)
        .ToList();

    public string Title => Invoice.DocumentType == InvoiceDocumentType.CreditNote
        ? Lang.T("إشعار دائن", "CREDIT NOTE", "AVOIR")
        : Lang.T("فاتورة", "INVOICE", "FACTURE");
}

internal sealed record CaseGroup(string CaseNumber, string Patient, DentalCase? Case, IReadOnlyList<InvoiceLine> Lines)
{
    public decimal Total => Lines.Sum(l => l.LineTotal);
}

/// <summary>
/// The lab's main A4 invoice: charcoal header band with a curved edge, "Bill to" and invoice details,
/// every case as its own block of lines, a grand-total bar, payment details, terms and signature. No tax.
/// </summary>
internal static class InvoicePdf
{
    private const float SidePadding = 34;

    public static byte[] Render(InvoiceDocumentModel m) => Document.Create(doc =>
    {
        doc.Page(page =>
        {
            page.Size(PageSizes.A4);
            page.Margin(0);
            page.PageColor(Paper);
            page.DefaultTextStyle(Base(9.5f));
            if (m.Lang.IsAr) page.ContentFromRightToLeft();

            page.Header().ShowOnce().Element(c => Header(c, m));
            page.Content().PaddingHorizontal(SidePadding).PaddingTop(6).Column(col =>
            {
                col.Spacing(12);
                col.Item().Element(c => TitleAndParties(c, m));
                col.Item().Element(c => LinesTable(c, m));
                col.Item().ShowEntire().Element(c => TotalsAndPayment(c, m));
                col.Item().ShowEntire().Element(c => Signatures(c, m));
            });
            page.Footer().Element(c => Footer(c, m));
        });
    }).GeneratePdf();

    private static void Header(IContainer container, InvoiceDocumentModel m) => container.Column(col =>
    {
        col.Item().Background(Charcoal).PaddingHorizontal(SidePadding).PaddingTop(22).PaddingBottom(10).Row(row =>
        {
            row.RelativeItem().Row(brand =>
            {
                if (m.Logo is not null)
                {
                    brand.ConstantItem(62).Height(62).Background(Paper).CornerRadius(8).Padding(5).Image(m.Logo).FitArea();
                    brand.ConstantItem(12);
                }
                brand.RelativeItem().AlignMiddle().Column(name =>
                {
                    name.Item().Text(m.LabName).FontSize(17).Bold().FontColor(Paper);
                    var tagline = m.Lang.IsAr ? m.Lab?.TaglineAr : m.Lab?.TaglineEn;
                    if (!string.IsNullOrWhiteSpace(tagline))
                        name.Item().PaddingTop(2).Text(tagline).FontSize(9).FontColor(Teal);
                });
            });

            row.ConstantItem(190).AlignMiddle().Column(contacts =>
            {
                contacts.Spacing(2);
                void Line(string? value)
                {
                    if (!string.IsNullOrWhiteSpace(value))
                        contacts.Item().Element(e => m.Lang.IsAr ? e.AlignLeft() : e.AlignRight()).Text(value).FontSize(8.5f).FontColor("#D9DEE3");
                }
                Line(m.Lab?.PhonePrimary);
                Line(m.Lab?.WhatsApp is { Length: > 0 } wa && wa != m.Lab.PhonePrimary ? $"WhatsApp {wa}" : null);
                Line(m.Lab?.Email);
                Line(m.Lab?.Website);
                Line(string.Join(m.Lang.IsAr ? "، " : ", ", new[] { m.Lab?.Address, m.Lab?.City }.Where(s => !string.IsNullOrWhiteSpace(s))));
                if (!string.IsNullOrWhiteSpace(m.Lab?.CommercialRegister))
                    Line($"{m.Lang.T("سجل تجاري", "CR", "RC")} {m.Lab.CommercialRegister}");
            });
        });
        col.Item().Height(26).Svg(HeaderWaveSvg(mirrored: m.Lang.IsAr));
    });

    private static void TitleAndParties(IContainer container, InvoiceDocumentModel m) => container.Column(col =>
    {
        var inv = m.Invoice;
        col.Spacing(8);

        col.Item().Row(row =>
        {
            row.RelativeItem().Column(t =>
            {
                t.Item().Text(m.Title).FontSize(26).Bold().FontColor(Charcoal).LetterSpacing(m.Lang.IsAr ? 0 : 0.06f);
                if (inv.InvoiceMode == InvoiceMode.Consolidated)
                {
                    var count = m.Groups.Count;
                    t.Item().Text(m.Lang.T($"فاتورة مجمعة · {count} حالة", $"Consolidated · {count} cases", $"Groupée · {count} cas"))
                        .FontSize(10).Bold().FontColor(TealInk);
                }
                if (inv.Status == InvoiceStatus.Voided)
                    t.Item().Text(m.Lang.T("ملغاة", "VOIDED", "ANNULÉE")).FontSize(11).Bold().FontColor(Coral);
            });
            if (m.Display.ShowQrCode)
            {
                var qr = QrPng($"Denttag|INV:{inv.InvoiceNumber}|TOTAL:{inv.TotalAmount:0.00}|DATE:{inv.IssueDateUtc:yyyy-MM-dd}");
                row.ConstantItem(58).Height(58).Image(qr).FitArea();
            }
        });

        col.Item().Row(row =>
        {
            row.RelativeItem().Column(to =>
            {
                to.Item().Text(m.Lang.T("فاتورة إلى", "INVOICE TO", "FACTURÉ À")).FontSize(8.5f).Bold().FontColor(TealInk);
                to.Item().PaddingTop(3).Text(m.DoctorName).FontSize(13).Bold().FontColor(Charcoal);
                var doctor = inv.Doctor;
                var clinic = doctor?.Clinics.FirstOrDefault(c => c.IsDefault) ?? doctor?.Clinics.FirstOrDefault();
                if (clinic is not null)
                {
                    var place = string.Join(m.Lang.IsAr ? "، " : ", ",
                        new[] { clinic.Name, clinic.Address, clinic.City, clinic.Governorate }.Where(s => !string.IsNullOrWhiteSpace(s)).Distinct());
                    if (place.Length > 0) to.Item().Text(place).FontColor(InkMuted);
                }
                if (!string.IsNullOrWhiteSpace(doctor?.Phone)) to.Item().Text(doctor.Phone).FontColor(InkMuted);
                if (!string.IsNullOrWhiteSpace(doctor?.Code))
                    to.Item().Text($"{m.Lang.T("كود الدكتور", "Doctor code", "Code")}: {doctor.Code}").FontSize(8.5f).FontColor(InkMuted);
            });

            row.ConstantItem(16);
            row.ConstantItem(210).Background(Zebra).CornerRadius(6).Padding(9).Column(meta =>
            {
                meta.Spacing(3);
                void Pair(string label, string value, bool strong = false) => meta.Item().Row(r =>
                {
                    r.RelativeItem().Text(label).FontColor(InkMuted);
                    var text = r.AutoItem().Text(value);
                    if (strong) text.Bold().FontColor(Charcoal);
                });
                Pair(m.Lang.T("رقم الفاتورة", "Invoice no.", "Facture n°"), inv.InvoiceNumber, strong: true);
                Pair(m.Lang.T("تاريخ الفاتورة", "Date", "Date"), m.Lang.Date(inv.IssueDateUtc));
                Pair(m.Lang.T("تاريخ الاستحقاق", "Due date", "Échéance"), m.Lang.Date(inv.DueDateUtc));
                Pair(m.Lang.T("عدد الحالات", "Cases", "Cas"), m.Groups.Count.ToString());
            });
        });
    });

    private static void LinesTable(IContainer container, InvoiceDocumentModel m) => container.Table(table =>
    {
        var showTeeth = m.Display.ShowTeethFdi;
        var showShade = m.Display.ShowShade;
        var columnCount = 5 + (showTeeth ? 1 : 0) + (showShade ? 1 : 0);

        table.ColumnsDefinition(c =>
        {
            c.ConstantColumn(24);
            c.RelativeColumn(3f);
            if (showTeeth) c.ConstantColumn(86);
            if (showShade) c.ConstantColumn(46);
            c.ConstantColumn(38);
            c.ConstantColumn(70);
            c.ConstantColumn(78);
        });

        table.Header(h =>
        {
            IContainer Head(IContainer c) => c.Background(TealInk).PaddingVertical(7).PaddingHorizontal(5);
            void Cell(string text) => h.Cell().Element(Head).Text(text).FontSize(8.5f).Bold().FontColor(Paper);
            Cell("#");
            Cell(m.Lang.T("البيان", "ITEM DESCRIPTION", "DÉSIGNATION"));
            if (showTeeth) Cell(m.Lang.T("الأسنان", "TEETH", "DENTS"));
            if (showShade) Cell(m.Lang.T("اللون", "SHADE", "TEINTE"));
            Cell(m.Lang.T("العدد", "QTY", "QTÉ"));
            Cell(m.Lang.T("سعر الوحدة", "PRICE", "P.U."));
            Cell(m.Lang.T("الإجمالي", "TOTAL", "TOTAL"));
        });

        var index = 1;
        foreach (var group in m.Groups)
        {
            table.Cell().ColumnSpan((uint)columnCount).Background(TealTint).PaddingVertical(5).PaddingHorizontal(6).Row(r =>
            {
                r.RelativeItem().Text(text =>
                {
                    text.Span(group.CaseNumber).Bold().FontColor(Charcoal);
                    if (m.Display.ShowPatientName && !string.IsNullOrWhiteSpace(group.Patient))
                        text.Span($"   {m.Lang.T("المريض", "Patient", "Patient")}: {group.Patient}").FontColor(Charcoal);
                    var clinic = group.Case?.Clinic?.Name;
                    if (!string.IsNullOrWhiteSpace(clinic))
                        text.Span($"   {m.Lang.T("العيادة", "Clinic", "Cabinet")}: {clinic}").FontColor(InkMuted);
                    if (group.Case is { } c)
                    {
                        var delivered = c.DeliveredAtUtc ?? c.DueDateUtc;
                        text.Span($"   {m.Lang.T("استلام", "In", "Reçu")} {m.Lang.ShortDate(c.CreatedAtUtc)} · {m.Lang.T("تسليم", "Out", "Livré")} {m.Lang.ShortDate(delivered)}")
                            .FontSize(8.5f).FontColor(InkMuted);
                    }
                });
                if (m.Groups.Count > 1)
                    r.AutoItem().PaddingLeft(10).PaddingRight(10).Text(m.Lang.Money(group.Total, m.Currency)).FontSize(8.5f).Bold().FontColor(TealInk);
            });

            for (var i = 0; i < group.Lines.Count; i++)
            {
                var line = group.Lines[i];
                var bg = i % 2 == 1 ? Zebra : Paper;
                IContainer Body(IContainer c) => c.Background(bg).BorderBottom(0.5f).BorderColor(Hairline).PaddingVertical(5).PaddingHorizontal(5);

                var description = m.Lang.IsAr ? line.DescriptionAr : line.DescriptionEn;
                if (description.Contains(" — ")) description = description.Split(" — ")[0];

                table.Cell().Element(Body).Text(index++.ToString()).FontColor(InkMuted);
                table.Cell().Element(Body).Text(description).Bold();
                if (showTeeth)
                {
                    table.Cell().Element(Body).Element(e =>
                    {
                        if (string.IsNullOrWhiteSpace(line.ToothNumbersSnapshot))
                            e.AlignCenter().Text("—").FontSize(8.5f).FontColor(InkMuted);
                        else
                            PalmerCross(e, line.ToothNumbersSnapshot, fontSize: 7.5f);
                    });
                }
                if (showShade) table.Cell().Element(Body).Text(line.ShadeSnapshot).FontSize(8.5f);
                table.Cell().Element(Body).Text($"{line.Quantity:0.##}");
                table.Cell().Element(Body).Text(m.Lang.Money(line.UnitPrice, m.Currency)).FontSize(8.5f);
                table.Cell().Element(Body).Text(m.Lang.Money(line.LineTotal, m.Currency)).Bold();
            }
        }
    });

    private static void TotalsAndPayment(IContainer container, InvoiceDocumentModel m) => container.Row(row =>
    {
        var inv = m.Invoice;

        row.RelativeItem().PaddingTop(4).Column(left =>
        {
            left.Spacing(8);
            if (m.Display.ShowPaymentInstructions && m.Lab?.PaymentInstructions is { Count: > 0 } payments)
            {
                left.Item().Column(pay =>
                {
                    pay.Item().Text(m.Lang.T("طرق الدفع", "PAYMENT INFO", "PAIEMENT")).FontSize(8.5f).Bold().FontColor(TealInk);
                    foreach (var p in payments)
                        pay.Item().PaddingTop(2).Text(t =>
                        {
                            t.Span($"{p.Method}: ").Bold();
                            t.Span(p.Details).FontColor(InkMuted);
                        });
                });
            }

            var terms = m.Lang.IsAr ? m.Lab?.InvoiceFooterAr : m.Lab?.InvoiceFooterEn;
            if (!string.IsNullOrWhiteSpace(terms))
            {
                left.Item().Column(t =>
                {
                    t.Item().Text(m.Lang.T("الشروط والملاحظات", "TERMS & CONDITIONS", "CONDITIONS")).FontSize(8.5f).Bold().FontColor(TealInk);
                    t.Item().PaddingTop(2).Text(terms).FontSize(8.5f).FontColor(InkMuted);
                });
            }

            left.Item().Text(m.Lang.T("شكراً لثقتكم في معملنا", "Thank you for your business", "Merci de votre confiance"))
                .FontSize(11).Bold().FontColor(Charcoal);
        });

        row.ConstantItem(20);
        row.ConstantItem(230).Column(tot =>
        {
            void Pair(string label, string value, string? color = null)
            {
                tot.Item().PaddingVertical(3).PaddingHorizontal(8).Row(r =>
                {
                    r.RelativeItem().Text(label).FontColor(InkMuted);
                    var t = r.AutoItem().Text(value).Bold();
                    if (color is not null) t.FontColor(color);
                });
            }

            Pair(m.Lang.T("المجموع", "Subtotal", "Sous-total"), m.Lang.Money(inv.Subtotal, m.Currency));
            if (inv.DiscountAmount > 0m)
                Pair(m.Lang.T("الخصم", "Discount", "Remise"), $"- {m.Lang.Money(inv.DiscountAmount, m.Currency)}", Coral);

            tot.Item().PaddingTop(4).Background(Charcoal).CornerRadius(4).PaddingVertical(9).PaddingHorizontal(10).Row(r =>
            {
                r.RelativeItem().AlignMiddle().Text(m.Lang.T("الإجمالي", "GRAND TOTAL", "TOTAL")).FontSize(10.5f).Bold().FontColor(Paper);
                r.AutoItem().Text(m.Lang.Money(inv.TotalAmount, m.Currency)).FontSize(13).Bold().FontColor(Paper);
            });

            if (inv.PaidAmount > 0m)
            {
                Pair(m.Lang.T("المدفوع", "Paid", "Payé"), m.Lang.Money(inv.PaidAmount, m.Currency), TealInk);
                Pair(m.Lang.T("المتبقي", "Balance due", "Reste dû"), m.Lang.Money(inv.BalanceDue, m.Currency), inv.BalanceDue > 0 ? Coral : TealInk);
            }
        });
    });

    private static void Signatures(IContainer container, InvoiceDocumentModel m) => container.Row(row =>
    {
        void SignatureBlock(RowDescriptor r, string label, byte[]? stamp)
        {
            r.ConstantItem(180).Column(s =>
            {
                if (stamp is not null) s.Item().Height(44).AlignCenter().Image(stamp).FitArea();
                else s.Item().Height(30);
                s.Item().LineHorizontal(0.8f).LineColor(Charcoal);
                s.Item().PaddingTop(3).AlignCenter().Text(label).FontSize(8.5f).FontColor(InkMuted);
            });
        }

        SignatureBlock(row, m.Lang.T("استلام الدكتور", "Received by doctor", "Reçu par le praticien"), null);
        row.RelativeItem();
        SignatureBlock(row, m.Lang.T("توقيع وختم المعمل", "Lab signature & stamp", "Signature du laboratoire"),
            m.Display.ShowStamp ? m.Stamp : null);
    });

    private static void Footer(IContainer container, InvoiceDocumentModel m) => container.Column(col =>
    {
        col.Item().PaddingHorizontal(SidePadding).PaddingBottom(6).Row(r =>
        {
            r.RelativeItem().Text($"{m.LabName} · {m.Invoice.InvoiceNumber}").FontSize(7.5f).FontColor(InkMuted);
            r.AutoItem().Text(t =>
            {
                t.CurrentPageNumber().FontSize(7.5f).FontColor(InkMuted);
                t.Span(" / ").FontSize(7.5f).FontColor(InkMuted);
                t.TotalPages().FontSize(7.5f).FontColor(InkMuted);
            });
        });
        col.Item().Height(8).Background(Charcoal);
    });
}
