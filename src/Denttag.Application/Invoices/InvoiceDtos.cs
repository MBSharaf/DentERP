using Denttag.Application.Common;
using Denttag.Domain.Entities;

namespace Denttag.Application.Invoices;

public sealed record IssueSingleCaseInvoiceRequest(
    Guid CaseId,
    DateTimeOffset? IssueDateUtc = null,
    DateTimeOffset? DueDateUtc = null,
    decimal? DiscountAmount = null,
    decimal? VatRate = null,
    string? Notes = null);

public sealed record IssueConsolidatedInvoiceRequest(
    Guid DoctorId,
    IReadOnlyList<Guid> CaseIds,
    DateTimeOffset? IssueDateUtc = null,
    DateTimeOffset? DueDateUtc = null,
    decimal DiscountAmount = 0m,
    decimal? VatRate = null,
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
    decimal VatRate,
    decimal VatAmount,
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
    decimal VatRate,
    decimal VatAmount,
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

public interface IDocumentExportService
{
    Task<(byte[] Bytes, string FileName)> RenderInvoicePdfAsync(Guid invoiceId, string format = "a4", string lang = "ar", CancellationToken ct = default);
    Task<(byte[] Bytes, string FileName)> RenderCaseJobTicketPdfAsync(Guid caseId, string lang = "ar", CancellationToken ct = default);
    Task<(byte[] Bytes, string FileName)> ExportDoctorCasesExcelAsync(
        Guid doctorId,
        DateTimeOffset? fromDate,
        DateTimeOffset? toDate,
        string? billingState,
        string lang = "ar",
        CancellationToken ct = default);
    Task<(byte[] Bytes, string FileName)> ExportInvoicesExcelAsync(DateTimeOffset? fromDate, DateTimeOffset? toDate, CancellationToken ct = default);
    Task<(byte[] Bytes, string FileName)> ExportInventoryExcelAsync(CancellationToken ct = default);
    Task<(byte[] Bytes, string FileName)> ExportAccountingExcelAsync(DateTimeOffset? fromDate, DateTimeOffset? toDate, CancellationToken ct = default);
}
