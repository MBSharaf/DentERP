namespace Denttag.Application.DataTransfer;

public enum DuplicateHandlingMode
{
    Skip = 0,
    UpdateExisting = 1,
    ImportAsNew = 2,
}

public sealed record CsvPreviewResponse(
    IReadOnlyList<string> Headers,
    int TotalRows,
    IReadOnlyList<Dictionary<string, string>> SampleRows,
    Dictionary<string, string> SuggestedMapping);

public sealed record DoctorImportMapping(
    string? DoctorName,
    string? Phone,
    string? Email,
    string? ClinicName,
    string? Branch,
    string? Address,
    string? Specialization,
    string? DefaultPricing,
    string? Notes,
    string? Status);

public sealed record DoctorImportRowValidation(
    int RowNumber,
    string DoctorName,
    string Phone,
    string? Email,
    string? ClinicName,
    string Status, // Valid | Duplicate | Error
    string? DuplicateReason,
    Guid? ExistingDoctorId,
    IReadOnlyList<string> Errors);

public sealed record DoctorImportValidationSummary(
    int TotalRows,
    int ValidNewCount,
    int DuplicateCount,
    int ErrorCount,
    IReadOnlyList<DoctorImportRowValidation> Rows);

public sealed record DoctorImportErrorItem(int RowNumber, string DoctorName, string Phone, string Error);

public sealed record DoctorImportResultDto(
    int TotalProcessed,
    int ImportedCount,
    int UpdatedCount,
    int SkippedCount,
    int FailedCount,
    IReadOnlyList<DoctorImportErrorItem> Errors,
    string ErrorCsvBase64);

public sealed record DataExportRequest(
    string Entity, // Doctors | Cases | Employees | Suppliers | Inventory | Invoices | Payments | Remakes | ProductionHistory | Departments | Services | Workflows
    string Format = "csv", // csv | xlsx | json
    DateTimeOffset? FromDate = null,
    DateTimeOffset? ToDate = null,
    string? Status = null);

public sealed record ExportedFileResult(byte[] Bytes, string ContentType, string FileName);

public interface IDataTransferService
{
    CsvPreviewResponse PreviewDoctorCsv(Stream csvStream);
    Task<DoctorImportValidationSummary> ValidateDoctorCsvAsync(Stream csvStream, DoctorImportMapping mapping, CancellationToken ct = default);
    Task<DoctorImportResultDto> ExecuteDoctorCsvImportAsync(
        Stream csvStream,
        DoctorImportMapping mapping,
        DuplicateHandlingMode duplicateMode,
        CancellationToken ct = default);
    Task<ExportedFileResult> ExportEntityAsync(DataExportRequest request, CancellationToken ct = default);
    Task<ExportedFileResult> ExportFullTenantZipAsync(CancellationToken ct = default);
}
