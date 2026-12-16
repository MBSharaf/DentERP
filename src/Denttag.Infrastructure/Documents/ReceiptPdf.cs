using Denttag.Domain.Entities;
using QuestPDF.Fluent;
using QuestPDF.Helpers;
using QuestPDF.Infrastructure;
using static Denttag.Infrastructure.Documents.PdfKit;

namespace Denttag.Infrastructure.Documents;

/// <summary>
/// A6 Delivery Receipt for an invoice (single or consolidated):
/// Mirrors the clean Case Ticket visual style (WITHOUT internal lab checkboxes),
/// includes synced Doctor Code, Phone, Clinic &amp; Address, Palmer Cross per restoration,
/// Try-In (البروفة) status with send/return dates, and receipt totals.
/// </summary>
internal static class ReceiptPdf
{
    public static byte[] Render(InvoiceDocumentModel m) => Document.Create(doc =>
    {
        doc.Page(page =>
        {
            page.Size(PageSizes.A6);
            page.Margin(6, Unit.Millimetre);
            page.PageColor(Paper);
            page.DefaultTextStyle(Base(8.2f));
            if (m.Lang.IsAr) page.ContentFromRightToLeft();

            page.Content().Column(col =>
            {
                col.Spacing(5);
                var inv = m.Invoice;
                var doctor = inv.Doctor;
                var clinic = doctor?.Clinics.FirstOrDefault(c => c.IsDefault) ?? doctor?.Clinics.FirstOrDefault();
                var clinicAddr = string.Join(m.Lang.IsAr ? "، " : ", ",
                    new[] { clinic?.Address, clinic?.City, clinic?.Governorate }.Where(s => !string.IsNullOrWhiteSpace(s)).Distinct());

                // Header
                col.Item().Row(row =>
                {
                    if (m.Logo is not null)
                    {
                        row.ConstantItem(32).Height(32).Image(m.Logo).FitArea();
                        row.ConstantItem(6);
                    }
                    row.RelativeItem().Column(head =>
                    {
                        head.Item().Text(m.LabName).FontSize(8.5f).Bold().FontColor(InkMuted);
                        if (!string.IsNullOrWhiteSpace(m.Lab?.PhonePrimary))
                            head.Item().Text(m.Lab.PhonePrimary).FontSize(7.2f).FontColor(InkMuted);
                        head.Item().Text(inv.InvoiceNumber).FontSize(13).Bold().FontColor(Charcoal);
                        head.Item().PaddingTop(1).Row(b =>
                        {
                            b.AutoItem().Background(TealInk).CornerRadius(3).PaddingHorizontal(5).PaddingVertical(1)
                                .Text(m.Lang.T("إيصال تسليم", "DELIVERY RECEIPT", "REÇU")).FontSize(7.2f).Bold().FontColor(Paper);
                        });
                    });

                    if (!string.IsNullOrWhiteSpace(doctor?.Code))
                    {
                        row.ConstantItem(64).Background(Zebra).Border(0.75f).BorderColor(Hairline).CornerRadius(4).Padding(4).Column(cb =>
                        {
                            cb.Item().AlignCenter().Text(m.Lang.T("كود الدكتور", "Doctor Code", "Code")).FontSize(6.5f).FontColor(InkMuted);
                            cb.Item().AlignCenter().Text(doctor.Code).FontSize(9f).Bold().FontColor(Charcoal).DirectionFromLeftToRight();
                        });
                    }
                });

                col.Item().LineHorizontal(1.2f).LineColor(Teal);

                // Synced Doctor & Clinic Info
                col.Item().Column(who =>
                {
                    who.Spacing(1.5f);
                    Pair(who, m.Lang.T("الدكتور", "Doctor", "Praticien"), m.DoctorName, bold: true);
                    if (!string.IsNullOrWhiteSpace(doctor?.Phone))
                        Pair(who, m.Lang.T("الهاتف", "Phone", "Tél."), doctor.Phone);
                    if (!string.IsNullOrWhiteSpace(clinic?.Name))
                        Pair(who, m.Lang.T("العيادة", "Clinic", "Cabinet"), clinic.Name);
                    if (!string.IsNullOrWhiteSpace(clinicAddr))
                        Pair(who, m.Lang.T("العنوان", "Address", "Adresse"), clinicAddr);
                    Pair(who, m.Lang.T("التاريخ", "Date", "Date"), m.Lang.Date(inv.IssueDateUtc));
                });

                // Cases with Palmer Cross & Try-In dates (NO internal checkboxes)
                foreach (var group in m.Groups)
                {
                    var c = group.Case;
                    var wentForTryIn = c is not null && (c.HasTryIn || c.TryInStatus != TryInStatus.None || c.TryInSentAtUtc.HasValue);

                    col.Item().Border(0.75f).BorderColor(Hairline).CornerRadius(3).Padding(4.5f).Column(gc =>
                    {
                        gc.Spacing(3);
                        gc.Item().Row(r =>
                        {
                            r.RelativeItem().Text(ShortCaseLabel(group.CaseNumber, group.Patient, m.Display.ShowPatientName)).Bold().FontColor(Charcoal);
                            if (m.Groups.Count > 1)
                                r.AutoItem().Text(m.Lang.Money(group.Total, m.Currency)).FontSize(8f).Bold().FontColor(TealInk);
                        });

                        foreach (var line in group.Lines)
                        {
                            var description = m.Lang.IsAr ? line.DescriptionAr : line.DescriptionEn;
                            if (description.Contains(" — ")) description = description.Split(" — ")[0];

                            gc.Item().Row(lr =>
                            {
                                lr.RelativeItem().Column(ic =>
                                {
                                    ic.Item().Text(description).FontSize(8f).Bold();
                                    ic.Item().Text(t =>
                                    {
                                        if (!string.IsNullOrWhiteSpace(line.ShadeSnapshot))
                                        {
                                            t.Span($"{m.Lang.T("اللون", "Shade", "Teinte")}: ").FontSize(7.2f).FontColor(InkMuted);
                                            t.Span(line.ShadeSnapshot).FontSize(7.2f).Bold();
                                            t.Span("   ");
                                        }
                                        t.Span($"{m.Lang.T("وحدات", "Units", "Unités")}: ").FontSize(7.2f).FontColor(InkMuted);
                                        t.Span($"{line.Quantity:0.##}").FontSize(7.2f).Bold();
                                    });
                                });
                                if (m.Display.ShowTeethFdi && !string.IsNullOrWhiteSpace(line.ToothNumbersSnapshot))
                                    lr.ConstantItem(84).Element(e => PalmerCross(e, line.ToothNumbersSnapshot, fontSize: 7.2f));
                            });
                        }

                        // Try-In status line per case
                        gc.Item().Background(wentForTryIn ? TealTint : Zebra).CornerRadius(3).PaddingHorizontal(4).PaddingVertical(2.5f).Column(ti =>
                        {
                            if (!wentForTryIn)
                            {
                                ti.Item().Text($"{m.Lang.T("بروفة (Try-In)", "Try-In", "Essai")}: {m.Lang.T("لا", "No", "Non")}")
                                    .FontSize(7f).FontColor(InkMuted);
                            }
                            else
                            {
                                var sentStr = c!.TryInSentAtUtc.HasValue ? m.Lang.Date(c.TryInSentAtUtc.Value) : "—";
                                var retStr = c.TryInReturnedAtUtc.HasValue
                                    ? m.Lang.Date(c.TryInReturnedAtUtc.Value)
                                    : m.Lang.T("لم ترجع بعد", "Pending", "En attente");
                                ti.Item().Text(t =>
                                {
                                    t.Span($"{m.Lang.T("بروفة", "Try-In", "Essai")}: ").FontSize(7f).Bold().FontColor(TealInk);
                                    t.Span($"{m.Lang.T("خروج", "Out", "Sortie")} {sentStr}").FontSize(7f).Bold();
                                    t.Span(" · ").FontSize(7f).FontColor(InkMuted);
                                    t.Span($"{m.Lang.T("رجوع", "Return", "Retour")} {retStr}").FontSize(7f).Bold().FontColor(c.TryInReturnedAtUtc.HasValue ? TealInk : Coral);
                                });
                            }
                        });
                    });
                }

                // Totals & Signature
                col.Item().PaddingTop(2).Column(tot =>
                {
                    tot.Spacing(2);
                    if (inv.DiscountAmount > 0m)
                        RowPair(tot, m.Lang.T("الخصم", "Discount", "Remise"), $"- {m.Lang.Money(inv.DiscountAmount, m.Currency)}");
                    tot.Item().Background(Charcoal).CornerRadius(3).PaddingVertical(4.5f).PaddingHorizontal(6).Row(r =>
                    {
                        r.RelativeItem().Text(m.Lang.T("الإجمالي", "TOTAL", "TOTAL")).Bold().FontColor(Paper);
                        r.AutoItem().Text(m.Lang.Money(inv.TotalAmount, m.Currency)).FontSize(9.5f).Bold().FontColor(Paper);
                    });
                    if (inv.PaidAmount > 0m)
                    {
                        RowPair(tot, m.Lang.T("المدفوع", "Paid", "Payé"), m.Lang.Money(inv.PaidAmount, m.Currency));
                        RowPair(tot, m.Lang.T("المتبقي", "Balance", "Reste"), m.Lang.Money(inv.BalanceDue, m.Currency), bold: true);
                    }
                });

                col.Item().PaddingTop(6).Row(r =>
                {
                    r.RelativeItem().Column(s =>
                    {
                        s.Item().LineHorizontal(0.6f).LineColor(Charcoal);
                        s.Item().PaddingTop(2).AlignCenter().Text(m.Lang.T("توقيع استلام العيادة / المندوب", "Received by clinic / courier", "Reçu par le cabinet")).FontSize(7.2f).FontColor(InkMuted);
                    });
                });
            });
        });
    }).GeneratePdf();

    private static void Pair(ColumnDescriptor col, string label, string value, bool bold = false) =>
        col.Item().Text(text =>
        {
            text.Span($"{label}: ").FontColor(InkMuted);
            var v = text.Span(value);
            if (bold) v.Bold();
        });

    private static void RowPair(ColumnDescriptor col, string label, string value, bool bold = false) =>
        col.Item().Row(r =>
        {
            r.RelativeItem().Text(label).FontColor(InkMuted);
            var t = r.AutoItem().Text(value);
            if (bold) t.Bold();
        });
}
