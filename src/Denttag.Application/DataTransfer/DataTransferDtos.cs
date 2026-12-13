namespace Denttag.Application.DataTransfer;

public sealed record ExportedFileResult(byte[] Bytes, string ContentType, string FileName);

/// <summary>The lab owner's full, formatted download of the lab: profile, doctors, cases and case lines in one workbook.</summary>
public interface IDataTransferService
{
    Task<ExportedFileResult> ExportLabWorkbookAsync(CancellationToken ct = default);
}
