using System.Diagnostics;
using System.IO;

namespace DentERP.Desktop.Services;

/// <summary>Silently spools generated Dent ERP A4 invoices and 80mm thermal tickets to a local Windows printer.</summary>
public sealed class SilentPrintService
{
    public async Task<string> SaveAndPrintPdfAsync(
        byte[] pdfBytes,
        string suggestedFileName,
        string? printerName = null,
        CancellationToken ct = default)
    {
        var dir = Path.Combine(Path.GetTempPath(), "DentERP", "PrintSpool");
        Directory.CreateDirectory(dir);
        var filePath = Path.Combine(dir, $"{DateTime.UtcNow:yyyyMMddHHmmss}_{suggestedFileName}");
        await File.WriteAllBytesAsync(filePath, pdfBytes, ct);

        var startInfo = new ProcessStartInfo
        {
            FileName = filePath,
            UseShellExecute = true,
            CreateNoWindow = true,
            WindowStyle = ProcessWindowStyle.Hidden,
            Verb = string.IsNullOrWhiteSpace(printerName) ? "print" : "printto",
            Arguments = string.IsNullOrWhiteSpace(printerName) ? string.Empty : $"\"{printerName}\"",
        };

        try
        {
            Process.Start(startInfo);
        }
        catch
        {
            // Fallback: open PDF viewer if no silent shell print handler is registered
            Process.Start(new ProcessStartInfo { FileName = filePath, UseShellExecute = true });
        }

        return filePath;
    }
}
