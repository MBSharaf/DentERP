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
}
