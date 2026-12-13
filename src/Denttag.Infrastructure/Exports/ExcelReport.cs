using Denttag.Application.Common;
using ClosedXML.Excel;

namespace Denttag.Infrastructure.Exports;

/// <summary>How a column's values are written and formatted.</summary>
public enum ExcelColumnKind
{
    Text,
    Integer,
    Money,
    Date,
    YesNo,
}

/// <summary>One column of a table sheet: header, value selector, format, and whether the totals row sums it.</summary>
public sealed record ExcelColumn<T>(string Header, Func<T, object?> Value, ExcelColumnKind Kind = ExcelColumnKind.Text, bool Sum = false);

/// <summary>
/// Builds formatted, right-to-left Excel sheets shared by every export: a title block, a styled header row,
/// frozen panes, an auto-filter, typed number/date/currency formats, sized columns and a totals row.
/// </summary>
public static class ExcelReport
{
    public const string ContentType = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

    private const string MoneyFormat = "#,##0.00 \"ج.م\";[Red]-#,##0.00 \"ج.م\"";
    private const string DateFormat = "yyyy-mm-dd";
    private const int TitleRow = 1;
    private const int SubtitleRow = 2;
    private const int HeaderRow = 4;
    private const double MaxColumnWidth = 48;

    private static readonly XLColor HeaderFill = XLColor.FromHtml("#303841");
    private static readonly XLColor HeaderInk = XLColor.FromHtml("#F5F5F5");
    private static readonly XLColor TotalsFill = XLColor.FromHtml("#E4EFEF");
    private static readonly XLColor Hairline = XLColor.FromHtml("#D5DADF");
    private static readonly XLColor ZebraFill = XLColor.FromHtml("#F7F8F9");

    public static XLWorkbook NewWorkbook()
    {
        var wb = new XLWorkbook { RightToLeft = true };
        wb.Style.Font.FontName = "Arial";
        wb.Style.Font.FontSize = 10;
        return wb;
    }

    /// <summary>Adds a table sheet. Returns the sheet so callers can add notes below it.</summary>
    public static IXLWorksheet AddTable<T>(
        XLWorkbook workbook,
        string sheetName,
        string title,
        string subtitle,
        IReadOnlyList<ExcelColumn<T>> columns,
        IReadOnlyCollection<T> rows,
        string totalsLabel = "الإجمالي")
    {
        var ws = workbook.Worksheets.Add(SafeSheetName(sheetName));
        ws.RightToLeft = true;
        WriteTitle(ws, title, subtitle, columns.Count);

        for (var c = 0; c < columns.Count; c++)
        {
            var cell = ws.Cell(HeaderRow, c + 1);
            cell.Value = columns[c].Header;
        }
        var header = ws.Range(HeaderRow, 1, HeaderRow, columns.Count);
        header.Style.Font.Bold = true;
        header.Style.Font.FontColor = HeaderInk;
        header.Style.Fill.BackgroundColor = HeaderFill;
        header.Style.Alignment.Vertical = XLAlignmentVerticalValues.Center;
        header.Style.Alignment.WrapText = true;
        ws.Row(HeaderRow).Height = 30;

        var r = HeaderRow + 1;
        foreach (var row in rows)
        {
            for (var c = 0; c < columns.Count; c++)
                WriteValue(ws.Cell(r, c + 1), columns[c].Kind, columns[c].Value(row));
            if ((r - HeaderRow) % 2 == 0)
                ws.Range(r, 1, r, columns.Count).Style.Fill.BackgroundColor = ZebraFill;
            r++;
        }

        var lastDataRow = r - 1;
        for (var c = 0; c < columns.Count; c++)
            ApplyColumnFormat(ws.Column(c + 1), columns[c].Kind, HeaderRow + 1, Math.Max(lastDataRow, HeaderRow + 1));

        if (columns.Any(col => col.Sum))
        {
            ws.Cell(r, 1).Value = totalsLabel;
            for (var c = 0; c < columns.Count; c++)
            {
                if (!columns[c].Sum) continue;
                var cell = ws.Cell(r, c + 1);
                cell.FormulaA1 = rows.Count == 0
                    ? "0"
                    : $"SUM({ws.Cell(HeaderRow + 1, c + 1).Address}:{ws.Cell(lastDataRow, c + 1).Address})";
                cell.Style.NumberFormat.Format = columns[c].Kind == ExcelColumnKind.Money ? MoneyFormat : "#,##0";
            }
            var totals = ws.Range(r, 1, r, columns.Count);
            totals.Style.Font.Bold = true;
            totals.Style.Fill.BackgroundColor = TotalsFill;
            totals.Style.Border.TopBorder = XLBorderStyleValues.Medium;
            totals.Style.Border.TopBorderColor = HeaderFill;
        }

        var body = ws.Range(HeaderRow, 1, Math.Max(lastDataRow, HeaderRow), columns.Count);
        body.Style.Border.InsideBorder = XLBorderStyleValues.Thin;
        body.Style.Border.InsideBorderColor = Hairline;
        body.Style.Border.OutsideBorder = XLBorderStyleValues.Thin;
        body.Style.Border.OutsideBorderColor = Hairline;
        if (rows.Count > 0) body.SetAutoFilter();

        ws.SheetView.FreezeRows(HeaderRow);
        SizeColumns(ws, columns.Count);
        ws.PageSetup.PageOrientation = columns.Count > 7 ? XLPageOrientation.Landscape : XLPageOrientation.Portrait;
        ws.PageSetup.FitToPages(1, 0);
        ws.PageSetup.SetRowsToRepeatAtTop(HeaderRow, HeaderRow);
        return ws;
    }

    /// <summary>Adds a two-column label/value sheet (lab profile, report parameters).</summary>
    public static IXLWorksheet AddKeyValues(XLWorkbook workbook, string sheetName, string title, string subtitle, IEnumerable<(string Label, object? Value)> pairs)
    {
        var ws = workbook.Worksheets.Add(SafeSheetName(sheetName));
        ws.RightToLeft = true;
        WriteTitle(ws, title, subtitle, 2);
        var r = HeaderRow;
        foreach (var (label, value) in pairs)
        {
            ws.Cell(r, 1).Value = label;
            ws.Cell(r, 1).Style.Font.Bold = true;
            ws.Cell(r, 1).Style.Fill.BackgroundColor = TotalsFill;
            WriteValue(ws.Cell(r, 2), value is DateTimeOffset ? ExcelColumnKind.Date : ExcelColumnKind.Text, value);
            r++;
        }
        var range = ws.Range(HeaderRow, 1, Math.Max(r - 1, HeaderRow), 2);
        range.Style.Border.InsideBorder = XLBorderStyleValues.Thin;
        range.Style.Border.OutsideBorder = XLBorderStyleValues.Thin;
        range.Style.Border.InsideBorderColor = Hairline;
        range.Style.Border.OutsideBorderColor = Hairline;
        ws.Column(1).Width = 28;
        ws.Column(2).Width = 50;
        return ws;
    }

    public static byte[] ToBytes(XLWorkbook workbook)
    {
        using var ms = new MemoryStream();
        workbook.SaveAs(ms);
        return ms.ToArray();
    }

    private static void WriteTitle(IXLWorksheet ws, string title, string subtitle, int width)
    {
        var span = Math.Max(width, 2);
        ws.Cell(TitleRow, 1).Value = title;
        ws.Range(TitleRow, 1, TitleRow, span).Merge();
        ws.Cell(TitleRow, 1).Style.Font.FontSize = 15;
        ws.Cell(TitleRow, 1).Style.Font.Bold = true;
        ws.Cell(TitleRow, 1).Style.Font.FontColor = HeaderFill;
        ws.Row(TitleRow).Height = 24;

        ws.Cell(SubtitleRow, 1).Value = subtitle;
        ws.Range(SubtitleRow, 1, SubtitleRow, span).Merge();
        ws.Cell(SubtitleRow, 1).Style.Font.FontColor = XLColor.FromHtml("#5B6673");
    }

    private static void WriteValue(IXLCell cell, ExcelColumnKind kind, object? value)
    {
        switch (value)
        {
            case null:
                cell.Value = Blank.Value;
                return;
            case DateTimeOffset dto:
                // The lab's calendar day, so entries made after midnight Cairo time do not show as the day before.
                cell.Value = LabClock.ToLocalDate(dto).ToDateTime(TimeOnly.MinValue);
                return;
            case DateOnly day:
                cell.Value = day.ToDateTime(TimeOnly.MinValue);
                return;
            case DateTime dt:
                cell.Value = dt;
                return;
            case bool b:
                cell.Value = b ? "نعم" : "لا";
                return;
            case decimal d:
                cell.Value = d;
                return;
            case int i:
                cell.Value = i;
                return;
            case long l:
                cell.Value = l;
                return;
            case double dbl:
                cell.Value = dbl;
                return;
            default:
                // Strings stay text so phone numbers and case codes keep their leading zeros.
                cell.Value = value.ToString() ?? string.Empty;
                cell.Style.NumberFormat.Format = "@";
                return;
        }
    }

    private static void ApplyColumnFormat(IXLColumn column, ExcelColumnKind kind, int firstRow, int lastRow)
    {
        var cells = column.Worksheet.Range(firstRow, column.ColumnNumber(), lastRow, column.ColumnNumber());
        switch (kind)
        {
            case ExcelColumnKind.Money:
                cells.Style.NumberFormat.Format = MoneyFormat;
                break;
            case ExcelColumnKind.Integer:
                cells.Style.NumberFormat.Format = "#,##0";
                cells.Style.Alignment.Horizontal = XLAlignmentHorizontalValues.Center;
                break;
            case ExcelColumnKind.Date:
                cells.Style.NumberFormat.Format = DateFormat;
                cells.Style.Alignment.Horizontal = XLAlignmentHorizontalValues.Center;
                break;
            case ExcelColumnKind.YesNo:
                cells.Style.Alignment.Horizontal = XLAlignmentHorizontalValues.Center;
                break;
        }
    }

    private static void SizeColumns(IXLWorksheet ws, int count)
    {
        for (var c = 1; c <= count; c++)
        {
            var col = ws.Column(c);
            col.AdjustToContents(HeaderRow, ws.LastRowUsed()?.RowNumber() ?? HeaderRow);
            col.Width = Math.Clamp(col.Width + 2, 10, MaxColumnWidth);
        }
    }

    private static string SafeSheetName(string name)
    {
        var cleaned = new string(name.Where(ch => ch is not ('\\' or '/' or '?' or '*' or '[' or ']' or ':')).ToArray());
        return cleaned.Length > 31 ? cleaned[..31] : cleaned;
    }
}
