using Denttag.Application.Common;
using Denttag.Domain.Entities;

namespace Denttag.Application.Invoices;

public sealed record IssueSingleCaseInvoiceRequest(
    Guid CaseId,
    DateTimeOffset? IssueDateUtc = null,
    DateTimeOffset? DueDateUtc = null,
    decimal? DiscountAmount = null,
    string? Notes = null);

public sealed record IssueConsolidatedInvoiceRequest(
    Guid DoctorId,
    IReadOnlyList<Guid> CaseIds,
    DateTimeOffset? IssueDateUtc = null,
    DateTimeOffset? DueDateUtc = null,
    decimal DiscountAmount = 0m,
    string? Notes = null);

public sealed record VoidInvoiceRequest(string Reason);

public sealed record InvoiceLineDto(
    Guid Id,
    Guid? CaseId,
    string CaseNumber,
    string PatientName,
    string DescriptionAr,
    string DescriptionEn,
    string ToothNumbers,
    string Shade,
    decimal Quantity,
    decimal UnitPrice,
    decimal DiscountAmount,
    decimal LineTotal);

public sealed record InvoiceSummaryDto(
    Guid Id,
    string InvoiceNumber,
    InvoiceMode InvoiceMode,
    InvoiceDocumentType DocumentType,
    Guid DoctorId,
    string DoctorNameAr,
    string DoctorNameEn,
    DateTimeOffset IssueDateUtc,
    DateTimeOffset DueDateUtc,
    InvoiceStatus Status,
    decimal TotalAmount,
    decimal PaidAmount,
    decimal BalanceDue,
    int LineCount);

public sealed record InvoiceDetailDto(
    Guid Id,
    string InvoiceNumber,
    InvoiceMode InvoiceMode,
    InvoiceDocumentType DocumentType,
    Guid? ReferencedInvoiceId,
    Guid DoctorId,
    string DoctorNameAr,
    string DoctorNameEn,
    DateTimeOffset IssueDateUtc,
    DateTimeOffset DueDateUtc,
    InvoiceStatus Status,
    decimal Subtotal,
    decimal DiscountAmount,
    decimal TotalAmount,
    decimal PaidAmount,
    decimal BalanceDue,
    string LabProfileSnapshotJson,
    string? Notes,
    string? VoidReason,
    IReadOnlyList<InvoiceLineDto> Lines);

public sealed class InvoiceFilterQuery : PagedQuery
{
    public string? Q { get; set; }
    public Guid? DoctorId { get; set; }
    public InvoiceStatus? Status { get; set; }
    public DateTimeOffset? FromDate { get; set; }
    public DateTimeOffset? ToDate { get; set; }
}

public interface IInvoiceService
{
    Task<PagedResult<InvoiceSummaryDto>> ListAsync(InvoiceFilterQuery query, CancellationToken ct = default);
    Task<InvoiceDetailDto> GetByIdAsync(Guid id, CancellationToken ct = default);
    Task<InvoiceDetailDto> IssueSingleCaseAsync(IssueSingleCaseInvoiceRequest request, CancellationToken ct = default);
    Task<InvoiceDetailDto> IssueConsolidatedAsync(IssueConsolidatedInvoiceRequest request, CancellationToken ct = default);
    Task<InvoiceDetailDto> VoidAsync(Guid id, VoidInvoiceRequest request, CancellationToken ct = default);
    Task<InvoiceDetailDto> IssueCreditNoteAsync(Guid originalInvoiceId, VoidInvoiceRequest request, CancellationToken ct = default);
}

/// <summary>The two printable forms of an invoice: the A4 invoice and the 80mm receipt that lists the cases.</summary>
public static class InvoicePdfFormats
{
    public const string Invoice = "invoice";
    public const string Receipt = "receipt";

    /// <summary>"thermal80" and "slip" are the receipt's old names, still accepted from saved links.</summary>
    public static bool IsReceipt(string? format) =>
        format?.Trim().ToLowerInvariant() is Receipt or "thermal80" or "slip";
}

public interface IDocumentExportService
{
    Task<(byte[] Bytes, string FileName)> RenderInvoicePdfAsync(Guid invoiceId, string format = InvoicePdfFormats.Invoice, string lang = "ar", CancellationToken ct = default);
    Task<(byte[] Bytes, string FileName)> RenderCaseJobTicketPdfAsync(Guid caseId, string lang = "ar", CancellationToken ct = default);
    Task<(byte[] Bytes, string FileName)> RenderCaseReceiptPdfAsync(Guid caseId, string lang = "ar", CancellationToken ct = default);
    Task<(byte[] Bytes, string FileName)> ExportDoctorCasesExcelAsync(
        Guid doctorId,
        DateTimeOffset? fromDate,
        DateTimeOffset? toDate,
        string? billingState,
        string lang = "ar",
        CancellationToken ct = default);
    /// <summary>All doctors with their case counts and balances, plus every clinic branch.</summary>
    Task<(byte[] Bytes, string FileName)> ExportDoctorsExcelAsync(bool includeArchived, CancellationToken ct = default);
    Task<(byte[] Bytes, string FileName)> ExportInvoicesExcelAsync(DateTimeOffset? fromDate, DateTimeOffset? toDate, CancellationToken ct = default);
    Task<(byte[] Bytes, string FileName)> ExportInventoryExcelAsync(CancellationToken ct = default);
    Task<(byte[] Bytes, string FileName)> ExportAccountingExcelAsync(DateTimeOffset? fromDate, DateTimeOffset? toDate, CancellationToken ct = default);
}
