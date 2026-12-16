using Denttag.Domain.Entities;
using QuestPDF.Fluent;
using QuestPDF.Helpers;
using QuestPDF.Infrastructure;
using static Denttag.Infrastructure.Documents.PdfKit;

namespace Denttag.Infrastructure.Documents;

/// <summary>
/// A6 Delivery Receipt handed to the doctor/courier with the case:
/// Same clean clinical card design as the internal Case Ticket, WITHOUT internal stage checkboxes/bench text,
/// and WITH full synced doctor/clinic details (Doctor Code, Phone, Clinics, Address) + Try-In (البروفة) status &amp; dates.
/// </summary>
internal static class CaseReceiptPdf
{
    private const int MaxNotesLength = 240;

    public static byte[] Render(
        DentalCase c,
        string labName,
        string? labPhone,
        byte[]? logo,
        PdfLang lang) => Document.Create(doc =>
    {
        doc.Page(page =>
        {
            page.Size(PageSizes.A6);
            page.Margin(6, Unit.Millimetre);
            page.PageColor(Paper);
            page.DefaultTextStyle(Base(8.5f));
            if (lang.IsAr) page.ContentFromRightToLeft();

            page.Content().Column(col =>
            {
                col.Spacing(5.5f);

                // Header matching Case Ticket style — with Doctor Code badge instead of internal bench QR
                col.Item().Row(row =>
                {
                    if (logo is not null)
                    {
                        row.ConstantItem(34).Height(34).Image(logo).FitArea();
                        row.ConstantItem(6);
                    }
                    row.RelativeItem().Column(head =>
                    {
                        head.Item().Text(labName).FontSize(8.5f).Bold().FontColor(InkMuted);
                        if (!string.IsNullOrWhiteSpace(labPhone))
                            head.Item().Text(labPhone).FontSize(7.5f).FontColor(InkMuted);
                        head.Item().PaddingTop(1).Text(c.CaseNumber).FontSize(15).Bold().FontColor(Charcoal);
                        head.Item().PaddingTop(2).Row(badges =>
                        {
                            Badge(badges, lang.T("إيصال تسليم", "RECEIPT", "REÇU"), TealInk);
                            if (c.IsUrgent) Badge(badges, lang.T("مستعجلة", "URGENT", "URGENT"), Coral);
                            if (c.ParentCaseId.HasValue || c.Status == CaseStatus.Remake) Badge(badges, lang.T("إعادة", "REMAKE", "REFAIT"), Charcoal);
                            if (c.HasTryIn || c.IsMockup) Badge(badges, lang.T("بروفة Try-In", "TRY-IN", "ESSAI"), Coral);
                        });
                    });

                    if (!string.IsNullOrWhiteSpace(c.Doctor?.Code))
                    {
                        row.ConstantItem(66).Background(Zebra).Border(0.75f).BorderColor(Hairline).CornerRadius(4).Padding(4).Column(codeBox =>
                        {
                            codeBox.Item().AlignCenter().Text(lang.T("كود الدكتور", "Doctor Code", "Code")).FontSize(6.5f).FontColor(InkMuted);
                            codeBox.Item().AlignCenter().Text(c.Doctor.Code).FontSize(9.5f).Bold().FontColor(Charcoal).DirectionFromLeftToRight();
                        });
                    }
                });

                col.Item().LineHorizontal(1.2f).LineColor(Teal);

                // Full synced Doctor, Clinic, Address, Phone & Patient block
                var clinic = c.Clinic ?? c.Doctor?.Clinics.FirstOrDefault(cl => cl.IsDefault) ?? c.Doctor?.Clinics.FirstOrDefault();
                var fullAddress = string.Join(lang.IsAr ? "، " : ", ",
                    new[] { clinic?.Address, clinic?.City, clinic?.Governorate }.Where(s => !string.IsNullOrWhiteSpace(s)).Distinct());
                if (string.IsNullOrWhiteSpace(fullAddress)) fullAddress = c.PickupAddress;
                var phoneText = !string.IsNullOrWhiteSpace(c.Doctor?.WhatsApp) && c.Doctor?.WhatsApp != c.Doctor?.Phone
                    ? $"{c.Doctor?.Phone} · WA: {c.Doctor?.WhatsApp}"
                    : c.Doctor?.Phone ?? "";

                col.Item().Column(who =>
                {
                    who.Spacing(2);
                    Pair(who, lang.T("الدكتور", "Doctor", "Praticien"),
                        lang.IsAr ? c.Doctor?.FullNameAr ?? "" : c.Doctor?.FullNameEn ?? c.Doctor?.FullNameAr ?? "", bold: true);
                    if (!string.IsNullOrWhiteSpace(phoneText))
                        Pair(who, lang.T("الهاتف", "Phone", "Tél."), phoneText);
                    if (!string.IsNullOrWhiteSpace(clinic?.Name))
                        Pair(who, lang.T("العيادة", "Clinic", "Cabinet"), clinic.Name);
                    if (!string.IsNullOrWhiteSpace(fullAddress))
                        Pair(who, lang.T("العنوان", "Address", "Adresse"), fullAddress);
                    Pair(who, lang.T("المريض", "Patient", "Patient"), c.PatientName, bold: true);
                });

                // Dates row (exact Case Ticket DateBox styling)
                col.Item().Row(dates =>
                {
                    DateBox(dates.RelativeItem(), lang.T("استلام", "Received", "Reçu"), lang.Date(c.CreatedAtUtc), highlight: false);
                    dates.ConstantItem(6);
                    DateBox(dates.RelativeItem(), lang.T("تسليم", "Delivery", "Livraison"), lang.Date(c.DeliveredAtUtc ?? c.DueDateUtc), highlight: true);
                });

                // Restorations with Shade, Units & Palmer Cross
                foreach (var item in c.Items)
                {
                    col.Item().Border(0.75f).BorderColor(Hairline).Padding(5).Row(r =>
                    {
                        r.RelativeItem().Column(ic =>
                        {
                            ic.Item().Text(lang.IsAr ? item.ServiceNameSnapshotAr : item.ServiceNameSnapshotEn).Bold();
                            ic.Item().Text(text =>
                            {
                                text.Span($"{lang.T("اللون", "Shade", "Teinte")}: ").FontColor(InkMuted);
                                text.Span(string.IsNullOrWhiteSpace(item.Shade) ? "—" : item.Shade).Bold();
                                text.Span($"   {lang.T("وحدات", "Units", "Unités")}: ").FontColor(InkMuted);
                                text.Span(item.UnitCount.ToString()).Bold();
                            });
                        });
                        r.ConstantItem(96).Element(e => PalmerCross(e, item.ToothNumbersCsv));
                    });
                }

                // Try-In (البروفة) status & send/return dates block
                var wentForTryIn = c.HasTryIn || c.TryInStatus != TryInStatus.None || c.TryInSentAtUtc.HasValue || c.TryInLogs.Count > 0;
                col.Item().Background(wentForTryIn ? TealTint : Zebra).Border(0.75f).BorderColor(wentForTryIn ? Teal : Hairline).CornerRadius(4).Padding(5).Column(ti =>
                {
                    ti.Spacing(2);
                    ti.Item().Row(hr =>
                    {
                        hr.RelativeItem().Text(lang.T("حالة البروفة (Try-In)", "Try-In Status", "Statut Essai (Try-In)"))
                            .FontSize(7.5f).Bold().FontColor(TealInk);
                        var stateText = !wentForTryIn
                            ? lang.T("لا — لم تخرج بروفة", "No Try-In", "Aucun essai")
                            : c.TryInStatus switch
                            {
                                TryInStatus.SentForTryIn => lang.T("نعم — خرجت بروفة (عند الدكتور)", "Yes — Out for Try-In", "Oui — En essai"),
                                TryInStatus.ReturnedFromTryIn => lang.T("نعم — رجعت للمعمل", "Yes — Returned to Lab", "Oui — Retourné au labo"),
                                TryInStatus.ApprovedAfterTryIn => lang.T("نعم — معتمدة بعد البروفة", "Yes — Approved", "Oui — Approuvé"),
                                _ => lang.T("نعم — بروفة", "Yes — Try-In", "Oui — Essai"),
                            };
                        hr.AutoItem().Text(stateText).FontSize(7.5f).Bold().FontColor(wentForTryIn ? Charcoal : InkMuted);
                    });

                    if (wentForTryIn)
                    {
                        var sentAt = c.TryInSentAtUtc ?? c.TryInLogs.OrderByDescending(l => l.AttemptNumber).FirstOrDefault()?.SentAtUtc;
                        var retAt = c.TryInReturnedAtUtc ?? c.TryInLogs.OrderByDescending(l => l.AttemptNumber).FirstOrDefault()?.ReturnedAtUtc;

                        ti.Item().Row(tr =>
                        {
                            tr.RelativeItem().Text(text =>
                            {
                                text.Span($"{lang.T("خروج البروفة", "Sent Out", "Envoyé")}: ").FontSize(7.5f).FontColor(InkMuted);
                                text.Span(sentAt.HasValue ? lang.Date(sentAt.Value) : "—").FontSize(7.5f).Bold();
                            });
                            tr.RelativeItem().Text(text =>
                            {
                                text.Span($"{lang.T("الرجوع للمعمل", "Returned", "Retourné")}: ").FontSize(7.5f).FontColor(InkMuted);
                                text.Span(retAt.HasValue ? lang.Date(retAt.Value) : lang.T("لم ترجع بعد", "Pending", "En attente"))
                                    .FontSize(7.5f).Bold().FontColor(retAt.HasValue ? TealInk : Coral);
                            });
                        });

                        if (!string.IsNullOrWhiteSpace(c.TryInNotes))
                            ti.Item().Text(c.TryInNotes.Trim()).FontSize(7.2f).FontColor(InkMuted);
                    }
                });

                if (!string.IsNullOrWhiteSpace(c.Notes))
                {
                    var notes = c.Notes.Trim();
                    if (notes.Length > MaxNotesLength) notes = notes[..MaxNotesLength] + "…";
                    col.Item().Background(Zebra).Padding(5).Column(n =>
                    {
                        n.Item().Text(lang.T("ملاحظات", "Notes", "Remarques")).FontSize(7.5f).Bold().FontColor(TealInk);
                        n.Item().Text(notes).FontSize(8);
                    });
                }
            });
        });
    }).GeneratePdf();

    private static void Badge(RowDescriptor row, string text, string color)
    {
        row.AutoItem().Background(color).CornerRadius(3).PaddingHorizontal(5).PaddingVertical(1).Text(text).FontSize(7.2f).Bold().FontColor(Paper);
        row.ConstantItem(3);
    }

    private static void Pair(ColumnDescriptor col, string label, string value, bool bold = false) =>
        col.Item().Text(text =>
        {
            text.Span($"{label}: ").FontColor(InkMuted);
            var v = text.Span(value);
            if (bold) v.Bold();
        });

    private static void DateBox(IContainer container, string label, string value, bool highlight) =>
        container.Background(highlight ? Charcoal : TealTint).CornerRadius(4).Padding(5).Column(d =>
        {
            d.Item().Text(label).FontSize(7.5f).FontColor(highlight ? "#D9DEE3" : TealInk);
            d.Item().Text(value).FontSize(9.5f).Bold().FontColor(highlight ? Paper : Charcoal);
        });
}
