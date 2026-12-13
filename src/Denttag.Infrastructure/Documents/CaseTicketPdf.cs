using Denttag.Domain.Entities;
using QuestPDF.Fluent;
using QuestPDF.Helpers;
using QuestPDF.Infrastructure;
using static Denttag.Infrastructure.Documents.PdfKit;

namespace Denttag.Infrastructure.Documents;

/// <summary>
/// The A6 lab ticket that travels with the case on the bench: case number, scannable QR, doctor,
/// patient, dates, each restoration with a Palmer tooth chart, notes and a stage checklist.
/// </summary>
internal static class CaseTicketPdf
{
    private const int MaxNotesLength = 260;

    public static byte[] Render(DentalCase c, string labName, PdfLang lang) => Document.Create(doc =>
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
                col.Spacing(6);

                col.Item().Row(row =>
                {
                    row.RelativeItem().Column(head =>
                    {
                        head.Item().Text(labName).FontSize(8).FontColor(InkMuted);
                        head.Item().Text(c.CaseNumber).FontSize(17).Bold().FontColor(Charcoal);
                        head.Item().PaddingTop(2).Row(badges =>
                        {
                            if (c.IsUrgent) Badge(badges, lang.T("مستعجلة", "URGENT", "URGENT"), Coral);
                            if (c.ParentCaseId.HasValue || c.Status == CaseStatus.Remake) Badge(badges, lang.T("إعادة", "REMAKE", "REFAIT"), Charcoal);
                            if (c.IsMockup) Badge(badges, lang.T("بروفة", "TRY-IN", "ESSAI"), TealInk);
                        });
                    });
                    row.ConstantItem(62).Height(62).Image(QrPng($"DENTTAG:CASE:{c.Id}:{c.CaseNumber}")).FitArea();
                });

                col.Item().LineHorizontal(1.2f).LineColor(Teal);

                col.Item().Column(who =>
                {
                    who.Spacing(2);
                    Pair(who, lang.T("الدكتور", "Doctor", "Praticien"), lang.IsAr ? c.Doctor?.FullNameAr ?? "" : c.Doctor?.FullNameEn ?? c.Doctor?.FullNameAr ?? "", bold: true);
                    if (!string.IsNullOrWhiteSpace(c.Clinic?.Name)) Pair(who, lang.T("العيادة", "Clinic", "Cabinet"), c.Clinic.Name);
                    Pair(who, lang.T("المريض", "Patient", "Patient"), c.PatientName, bold: true);
                });

                col.Item().Row(dates =>
                {
                    DateBox(dates.RelativeItem(), lang.T("استلام", "Received", "Reçu"), lang.Date(c.CreatedAtUtc), highlight: false);
                    dates.ConstantItem(6);
                    DateBox(dates.RelativeItem(), lang.T("تسليم", "Due", "Échéance"), lang.Date(c.DueDateUtc), highlight: true);
                });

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

                var stages = c.Stages.OrderBy(s => s.SortOrder).ToList();
                if (stages.Count > 0)
                {
                    col.Item().Inlined(inline =>
                    {
                        inline.Spacing(5);
                        foreach (var st in stages)
                        {
                            inline.Item().Row(s =>
                            {
                                s.ConstantItem(8).Height(8).Border(0.8f).BorderColor(Charcoal)
                                    .Background(st.Status == StageStatus.Completed ? Charcoal : Paper);
                                s.ConstantItem(3);
                                s.AutoItem().Text(lang.IsAr ? st.StageNameAr : st.StageNameEn).FontSize(7.5f);
                            });
                        }
                    });
                }
            });
        });
    }).GeneratePdf();

    private static void Badge(RowDescriptor row, string text, string color)
    {
        row.AutoItem().Background(color).CornerRadius(3).PaddingHorizontal(5).PaddingVertical(1).Text(text).FontSize(7.5f).Bold().FontColor(Paper);
        row.ConstantItem(4);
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

    /// <summary>Palmer cross: upper/lower jaw split by a horizontal line, patient right/left by a vertical one.</summary>
    private static void PalmerCross(IContainer container, string? teethCsv)
    {
        var q = Palmer.Parse(teethCsv);
        container.ContentFromLeftToRight().AlignMiddle().Table(t =>
        {
            t.ColumnsDefinition(cd => { cd.RelativeColumn(); cd.RelativeColumn(); });
            // The chart is read facing the patient, so it never mirrors with the page direction.
            t.Cell().BorderRight(1).BorderBottom(1).BorderColor(Charcoal).Padding(2).AlignRight().Text(q.UpperRight).FontSize(8).Bold();
            t.Cell().BorderBottom(1).BorderColor(Charcoal).Padding(2).AlignLeft().Text(q.UpperLeft).FontSize(8).Bold();
            t.Cell().BorderRight(1).BorderColor(Charcoal).Padding(2).AlignRight().Text(q.LowerRight).FontSize(8).Bold();
            t.Cell().Padding(2).AlignLeft().Text(q.LowerLeft).FontSize(8).Bold();
        });
    }
}

/// <summary>Groups FDI tooth numbers (permanent and primary, single values or ranges like 11-14) into Palmer quadrants.</summary>
internal static class Palmer
{
    public sealed record Quadrants(string UpperRight, string UpperLeft, string LowerRight, string LowerLeft);

    public static Quadrants Parse(string? csv)
    {
        var ur = new SortedSet<int>();
        var ul = new SortedSet<int>();
        var lr = new SortedSet<int>();
        var ll = new SortedSet<int>();

        foreach (var raw in (csv ?? string.Empty).Split([',', ';', ' ', '·', '/', '|'], StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries))
        {
            var token = raw.TrimStart('#');
            var range = token.Split('-', StringSplitOptions.TrimEntries);
            if (range.Length == 2 && int.TryParse(range[0], out var a) && int.TryParse(range[1], out var b) && Math.Abs(a - b) <= 16)
            {
                for (var n = Math.Min(a, b); n <= Math.Max(a, b); n++) Add(n);
            }
            else if (int.TryParse(token, out var single))
            {
                Add(single);
            }
        }

        return new Quadrants(
            string.Join(" ", ur.Reverse()),
            string.Join(" ", ul),
            string.Join(" ", lr.Reverse()),
            string.Join(" ", ll));

        void Add(int fdi)
        {
            var position = fdi % 10;
            if (position is < 1 or > 8) return;
            switch (fdi / 10)
            {
                case 1 or 5: ur.Add(position); break;
                case 2 or 6: ul.Add(position); break;
                case 4 or 8: lr.Add(position); break;
                case 3 or 7: ll.Add(position); break;
            }
        }
    }
}
