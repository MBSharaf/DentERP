using Denttag.Domain.Entities;
using Denttag.Application.Common;
using System.Globalization;
using QRCoder;
using QuestPDF.Fluent;
using QuestPDF.Infrastructure;

namespace Denttag.Infrastructure.Documents;

/// <summary>Language of a rendered document: picks the label and sets reading direction.</summary>
internal sealed record PdfLang(string Code)
{
    public bool IsAr => Code is not ("en" or "fr");
    public bool IsFr => Code == "fr";

    public static PdfLang From(string? code) => new((code ?? "ar").Trim().ToLowerInvariant() switch
    {
        "en" => "en",
        "fr" => "fr",
        _ => "ar",
    });

    public string T(string ar, string en, string? fr = null) => IsAr ? ar : IsFr ? fr ?? en : en;

    private static readonly string[] ArabicMonths =
    [
        "يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو",
        "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر",
    ];

    /// <summary>Dates print on the lab's local (Cairo) calendar day, summer time included.</summary>
    public string Date(DateTimeOffset utc)
    {
        var d = TimeZoneInfo.ConvertTime(utc, LabClock.Zone);
        return IsAr
            ? $"{d.Day} {ArabicMonths[d.Month - 1]} {d.Year}"
            : d.ToString("dd MMM yyyy", CultureInfo.InvariantCulture);
    }

    /// <summary>Day and month only, for dense rows where the year is obvious.</summary>
    public string ShortDate(DateTimeOffset utc)
    {
        var d = TimeZoneInfo.ConvertTime(utc, LabClock.Zone);
        return IsAr ? $"{d.Day} {ArabicMonths[d.Month - 1]}" : d.ToString("dd MMM", CultureInfo.InvariantCulture);
    }

    public string Money(decimal amount, string currency = "EGP") =>
        $"{amount.ToString("#,##0.00", CultureInfo.InvariantCulture)} {(IsAr && currency == "EGP" ? "ج.م" : currency)}";
}

/// <summary>Colours, fonts and small builders shared by every Denttag PDF.</summary>
internal static class PdfKit
{
    public const string ArabicFont = "Noto Sans Arabic";
    public const string LatinFont = "Lato";

    public const string Charcoal = "#303841";
    public const string CharcoalDeep = "#222831";
    public const string Teal = "#76ABAE";
    public const string TealInk = "#3A7578";
    public const string TealTint = "#E4EFEF";
    public const string Paper = "#FFFFFF";
    public const string Zebra = "#F6F8F9";
    public const string Hairline = "#D5DADF";
    public const string InkMuted = "#5B6673";
    public const string Coral = "#C2410C";

    public static TextStyle Base(float size = 10f) =>
        TextStyle.Default.FontFamily(ArabicFont, LatinFont).FontSize(size).FontColor(CharcoalDeep);

    public static byte[] QrPng(string payload, int pixelsPerModule = 8)
    {
        using var generator = new QRCodeGenerator();
        using var data = generator.CreateQrCode(payload, QRCodeGenerator.ECCLevel.M);
        return new PngByteQRCode(data).GetGraphic(pixelsPerModule);
    }

    /// <summary>The curved band under the invoice header: charcoal wave with a teal crest line.</summary>
    public static string HeaderWaveSvg(bool mirrored) =>
        $"""
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 595 46" preserveAspectRatio="none">
          <g{(mirrored ? " transform=\"translate(595,0) scale(-1,1)\"" : string.Empty)}>
            <path d="M0 0 H595 V10 C470 52 330 -6 190 26 C120 42 52 38 0 22 Z" fill="{Teal}"/>
            <path d="M0 0 H595 V4 C470 42 330 -12 190 18 C120 33 52 30 0 15 Z" fill="{Charcoal}"/>
          </g>
        </svg>
        """;

    public static string ShortCaseLabel(string caseNumber, string patient, bool showPatient) =>
        showPatient && !string.IsNullOrWhiteSpace(patient) ? $"{caseNumber} · {patient}" : caseNumber;

    /// <summary>Palmer cross: upper/lower jaw split by a horizontal line, patient right/left by a vertical one.</summary>
    public static void PalmerCross(IContainer container, string? teethCsv, float fontSize = 8f)
    {
        var q = Palmer.Parse(teethCsv);
        container.ContentFromLeftToRight().AlignMiddle().Table(t =>
        {
            t.ColumnsDefinition(cd => { cd.RelativeColumn(); cd.RelativeColumn(); });
            // The chart is read facing the patient, so it never mirrors with the page direction.
            t.Cell().BorderRight(1).BorderBottom(1).BorderColor(Charcoal).Padding(2).AlignRight().Text(q.UpperRight).FontSize(fontSize).Bold();
            t.Cell().BorderBottom(1).BorderColor(Charcoal).Padding(2).AlignLeft().Text(q.UpperLeft).FontSize(fontSize).Bold();
            t.Cell().BorderRight(1).BorderColor(Charcoal).Padding(2).AlignRight().Text(q.LowerRight).FontSize(fontSize).Bold();
            t.Cell().Padding(2).AlignLeft().Text(q.LowerLeft).FontSize(fontSize).Bold();
        });
    }

    private const int MaxLinesShrunkToOnePage = 4;

    /// <summary>
    /// Shrinks an A6 slip a little so a case with a few restoration types still prints on one sheet.
    /// Longer cases run onto a second page, because the text would get too small to read.
    /// </summary>
    public static IContainer OnePageWhenShort(IContainer content, int lineCount) =>
        lineCount <= MaxLinesShrunkToOnePage ? content.ScaleToFit() : content;

    /// <summary>One restoration: its name, shade, units, any teeth with their own shade, and its Palmer chart.</summary>
    public static void RestorationBox(IContainer container, CaseItem item, PdfLang lang) =>
        container.Border(0.75f).BorderColor(Hairline).Padding(5).Row(row =>
        {
            row.RelativeItem().Column(details =>
            {
                details.Item().Text(lang.IsAr ? item.ServiceNameSnapshotAr : item.ServiceNameSnapshotEn).Bold();
                details.Item().Text(text =>
                {
                    text.Span($"{lang.T("اللون", "Shade", "Teinte")}: ").FontColor(InkMuted);
                    text.Span(string.IsNullOrWhiteSpace(item.Shade) ? "—" : item.Shade).Bold();
                    text.Span($"   {lang.T("وحدات", "Units", "Unités")}: ").FontColor(InkMuted);
                    text.Span(item.UnitCount.ToString()).Bold();
                });
                if (!string.IsNullOrWhiteSpace(item.ShadeNotes))
                    ShadeNotes(details.Item(), item.ShadeNotes, lang);
            });
            row.ConstantItem(96).Element(chart => PalmerCross(chart, item.ToothNumbersCsv));
        });

    private static void ShadeNotes(IContainer container, string notes, PdfLang lang) => container.Text(text =>
    {
        text.Span($"{lang.T("ألوان خاصة", "Shade notes", "Teintes")}: ").FontColor(InkMuted);
        // "46: A3" reads tooth first, then shade, on an Arabic page too.
        text.Span(notes).Bold().DirectionFromLeftToRight();
    });

    /// <summary>"Label: value" on one line, with the value optionally bold.</summary>
    public static void Pair(ColumnDescriptor col, string label, string value, bool bold = false) =>
        col.Item().Text(text =>
        {
            text.Span($"{label}: ").FontColor(InkMuted);
            var v = text.Span(value);
            if (bold) v.Bold();
        });

    /// <summary>A small dated tile; the highlighted one is dark.</summary>
    public static void DateBox(IContainer container, string label, string value, bool highlight) =>
        container.Background(highlight ? Charcoal : TealTint).CornerRadius(4).Padding(5).Column(d =>
        {
            d.Item().Text(label).FontSize(7.5f).FontColor(highlight ? "#D9DEE3" : TealInk);
            d.Item().Text(value).FontSize(9.5f).Bold().FontColor(highlight ? Paper : Charcoal);
        });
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
