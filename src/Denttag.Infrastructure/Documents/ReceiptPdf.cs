using QuestPDF.Fluent;
using QuestPDF.Infrastructure;
using static Denttag.Infrastructure.Documents.PdfKit;

namespace Denttag.Infrastructure.Documents;

/// <summary>
/// The default 80mm receipt handed over with the work: lab, doctor, every case with its services,
/// and the totals. Works the same for a single case and a consolidated invoice.
/// </summary>
internal static class ReceiptPdf
{
    public static byte[] Render(InvoiceDocumentModel m) => Document.Create(doc =>
    {
        doc.Page(page =>
        {
            page.ContinuousSize(80, Unit.Millimetre);
            page.MarginHorizontal(4, Unit.Millimetre);
            page.MarginVertical(5, Unit.Millimetre);
            page.PageColor(Paper);
            page.DefaultTextStyle(Base(8.5f).FontColor("#111111"));
            if (m.Lang.IsAr) page.ContentFromRightToLeft();

            page.Content().Column(col =>
            {
                col.Spacing(5);
                var inv = m.Invoice;

                if (m.Logo is not null) col.Item().AlignCenter().Height(34).Image(m.Logo).FitHeight();
                col.Item().AlignCenter().Text(m.LabName).FontSize(11).Bold();
                if (!string.IsNullOrWhiteSpace(m.Lab?.PhonePrimary))
                    col.Item().AlignCenter().Text(m.Lab.PhonePrimary).FontSize(8);

                Divider(col);
                col.Item().AlignCenter().Text(m.Lang.T("إيصال استلام حالات", "CASES RECEIPT", "REÇU")).FontSize(10).Bold();
                Pair(col, m.Lang.T("رقم", "No.", "N°"), inv.InvoiceNumber);
                Pair(col, m.Lang.T("التاريخ", "Date", "Date"), m.Lang.Date(inv.IssueDateUtc));
                Pair(col, m.Lang.T("الدكتور", "Doctor", "Praticien"), m.DoctorName);
                Divider(col);

                foreach (var group in m.Groups)
                {
                    col.Item().Column(g =>
                    {
                        g.Item().Row(r =>
                        {
                            r.RelativeItem().Text(ShortCaseLabel(group.CaseNumber, group.Patient, m.Display.ShowPatientName)).Bold();
                            if (m.Groups.Count > 1) r.AutoItem().Text(m.Lang.Money(group.Total, m.Currency)).Bold();
                        });
                        foreach (var line in group.Lines)
                        {
                            var description = m.Lang.IsAr ? line.DescriptionAr : line.DescriptionEn;
                            if (description.Contains(" — ")) description = description.Split(" — ")[0];
                            var teeth = m.Display.ShowTeethFdi && !string.IsNullOrWhiteSpace(line.ToothNumbersSnapshot) ? $" ({line.ToothNumbersSnapshot})" : string.Empty;
                            g.Item().PaddingTop(1).Row(r =>
                            {
                                r.RelativeItem().Text($"{description}{teeth}").FontSize(7.8f).FontColor("#333333");
                                r.AutoItem().PaddingHorizontal(3).Text($"×{line.Quantity:0.##}").FontSize(7.8f).FontColor("#333333");
                                r.ConstantItem(62).AlignRight().Text(m.Lang.Money(line.LineTotal, m.Currency)).FontSize(7.8f);
                            });
                        }
                    });
                }

                Divider(col);
                Pair(col, m.Lang.T("المجموع", "Subtotal", "Sous-total"), m.Lang.Money(inv.Subtotal, m.Currency));
                if (inv.DiscountAmount > 0m)
                    Pair(col, m.Lang.T("الخصم", "Discount", "Remise"), $"- {m.Lang.Money(inv.DiscountAmount, m.Currency)}");
                col.Item().Background("#111111").PaddingVertical(4).PaddingHorizontal(5).Row(r =>
                {
                    r.RelativeItem().Text(m.Lang.T("الإجمالي", "TOTAL", "TOTAL")).Bold().FontColor(Paper);
                    r.AutoItem().Text(m.Lang.Money(inv.TotalAmount, m.Currency)).FontSize(10).Bold().FontColor(Paper);
                });
                if (inv.PaidAmount > 0m)
                {
                    Pair(col, m.Lang.T("المدفوع", "Paid", "Payé"), m.Lang.Money(inv.PaidAmount, m.Currency));
                    Pair(col, m.Lang.T("المتبقي", "Balance", "Reste"), m.Lang.Money(inv.BalanceDue, m.Currency), bold: true);
                }

                col.Item().PaddingTop(10).Row(r =>
                {
                    r.RelativeItem().Column(s =>
                    {
                        s.Item().LineHorizontal(0.6f);
                        s.Item().AlignCenter().Text(m.Lang.T("توقيع المستلم", "Received by", "Reçu par")).FontSize(7.5f).FontColor("#555555");
                    });
                });

                var footer = m.Lang.IsAr ? m.Lab?.InvoiceFooterAr : m.Lab?.InvoiceFooterEn;
                if (!string.IsNullOrWhiteSpace(footer))
                    col.Item().AlignCenter().Text(footer).FontSize(7).FontColor("#555555");
            });
        });
    }).GeneratePdf();

    private static void Divider(ColumnDescriptor col) =>
        col.Item().PaddingVertical(1).LineHorizontal(0.6f).LineColor("#111111");

    private static void Pair(ColumnDescriptor col, string label, string value, bool bold = false) =>
        col.Item().Row(r =>
        {
            r.RelativeItem().Text(label).FontColor("#444444");
            var t = r.AutoItem().Text(value);
            if (bold) t.Bold();
        });
}
