using Denttag.Domain.Entities;

namespace Denttag.Application.Outsourcing;

public sealed record OutsourcingItemInput(
    Guid? CaseItemId,
    string ToothNumbersCsv,
    string ServiceName,
    string Material,
    string Shade,
    int QuantitySent,
    decimal UnitEstimatedCost);

public sealed record CreateOutsourcingRequest(
    Guid CaseId,
    Guid SupplierId,
    IReadOnlyList<OutsourcingItemInput> Items,
    IReadOnlyList<Guid>? CaseAttachmentIds,
    IReadOnlyList<Guid>? CaseDesignIds,
    string TechnicalInstructions,
    DateTimeOffset ExpectedDeliveryDateUtc,
    decimal EstimatedCost,
    decimal AgreedCost,
    string? Notes = null,
    Guid? ResumeStageId = null,
    bool GenerateShareLink = true,
    int? ShareExpiryDays = 14);

public sealed record UpdateOutsourcingStatusRequest(
    OutsourcingStatus Status,
    string? Notes = null,
    decimal? AgreedCost = null,
    string? SupplierInvoiceNumber = null);

public sealed record ReceiveOutsourcingItemInput(Guid OutsourcingItemId, int QuantityReceived);

public sealed record ReceiveOutsourcingRequest(
    IReadOnlyList<ReceiveOutsourcingItemInput> Items,
    decimal ActualCost,
    string? SupplierInvoiceNumber = null,
    string? Notes = null);

public sealed record InspectOutsourcingRequest(
    OutsourcingQcResult Result,
    OutsourcingRejectionAction RejectionAction = OutsourcingRejectionAction.None,
    string? Notes = null);

public sealed record PayOutsourcingRequest(
    decimal Amount,
    PaymentMethod Method,
    string? ReferenceNumber = null,
    string? Notes = null);

public sealed record GenerateSupplierShareLinkRequest(int? ExpiresInDays = 14);

public sealed record OutsourcingItemDto(
    Guid Id,
    Guid? CaseItemId,
    string ToothNumbersCsv,
    string ServiceName,
    string Material,
    string Shade,
    int QuantitySent,
    int QuantityReceived,
    int QuantityRemaining,
    int QuantityApproved,
    int QuantityRejected,
    decimal UnitEstimatedCost,
    decimal UnitActualCost);

public sealed record OutsourcingFileDto(
    Guid Id,
    string FileKind,
    string FileName,
    string ContentType,
    long SizeBytes,
    string UploadedByName,
    DateTimeOffset CreatedAtUtc);

public sealed record OutsourcingReceiptDto(
    Guid Id,
    DateTimeOffset ReceivedAtUtc,
    string ReceivedByName,
    int TotalQuantityReceived,
    decimal ActualCost,
    string? Notes,
    string ItemsJson,
    bool HasPhoto,
    string? PhotoFileName);

public sealed record OutsourcingInspectionDto(
    Guid Id,
    OutsourcingQcResult Result,
    OutsourcingRejectionAction RejectionAction,
    string InspectorName,
    string? Notes,
    bool HasPhoto,
    string? PhotoFileName,
    DateTimeOffset InspectedAtUtc);

public sealed record OutsourcingHistoryDto(
    Guid Id,
    OutsourcingStatus FromStatus,
    OutsourcingStatus ToStatus,
    string ActorName,
    string? Notes,
    DateTimeOffset CreatedAtUtc);

public sealed record OutsourcingPaymentDto(
    Guid Id,
    string ReceiptNumber,
    decimal Amount,
    PaymentMethod Method,
    string? ReferenceNumber,
    string? Notes,
    string PaidByName,
    DateTimeOffset PaymentDateUtc);

public sealed record OutsourcingRequestDto(
    Guid Id,
    string RequestNumber,
    Guid CaseId,
    string CaseNumber,
    Guid SupplierId,
    string SupplierName,
    string? SupplierPhone,
    string TechnicalInstructions,
    string? Notes,
    DateTimeOffset ExpectedDeliveryDateUtc,
    bool IsOverdue,
    decimal EstimatedCost,
    decimal AgreedCost,
    decimal ActualCost,
    string? SupplierInvoiceNumber,
    decimal PaidAmount,
    decimal RemainingAmount,
    PurchasePaymentStatus PaymentStatus,
    OutsourcingStatus Status,
    bool AccountingPosted,
    string? ShareToken,
    DateTimeOffset? ShareExpiresAtUtc,
    bool ShareRevoked,
    string CreatedByName,
    DateTimeOffset CreatedAtUtc,
    IReadOnlyList<OutsourcingItemDto> Items,
    IReadOnlyList<OutsourcingFileDto> Files,
    IReadOnlyList<OutsourcingReceiptDto> Receipts,
    IReadOnlyList<OutsourcingInspectionDto> Inspections,
    IReadOnlyList<OutsourcingHistoryDto> History,
    IReadOnlyList<OutsourcingPaymentDto> Payments);

/// <summary>Strictly scoped public payload shown to an external supplier via their secure link (zero patient/doctor/lab-pricing leaks).</summary>
public sealed record PublicSupplierOrderDto(
    string RequestNumber,
    string LabNameAr,
    string LabNameEn,
    string? LabPhone,
    string? LabWhatsApp,
    string SupplierName,
    OutsourcingStatus Status,
    string TechnicalInstructions,
    DateTimeOffset ExpectedDeliveryDateUtc,
    IReadOnlyList<PublicSupplierOrderItemDto> Items,
    IReadOnlyList<OutsourcingFileDto> Files);

public sealed record PublicSupplierOrderItemDto(
    string ToothNumbersCsv,
    string ServiceName,
    string Material,
    string Shade,
    int QuantitySent,
    int QuantityReceived);

public interface IOutsourcingService
{
    Task<IReadOnlyList<OutsourcingRequestDto>> ListAsync(Guid? caseId = null, Guid? supplierId = null, OutsourcingStatus? status = null, CancellationToken ct = default);
    Task<Common.PagedResult<OutsourcingRequestDto>> ListPagedAsync(int page, int pageSize, Guid? caseId = null, Guid? supplierId = null, OutsourcingStatus? status = null, CancellationToken ct = default);
    Task<OutsourcingRequestDto> GetByIdAsync(Guid id, CancellationToken ct = default);
    Task<OutsourcingRequestDto> CreateAsync(CreateOutsourcingRequest request, CancellationToken ct = default);
    Task<OutsourcingRequestDto> UpdateStatusAsync(Guid id, UpdateOutsourcingStatusRequest request, CancellationToken ct = default);
    Task<OutsourcingRequestDto> UploadFileAsync(Guid id, string fileKind, string fileName, Stream content, long length, CancellationToken ct = default);
    Task<(Stream Content, string ContentType, string FileName)> DownloadFileAsync(Guid id, Guid fileId, CancellationToken ct = default);
    Task<OutsourcingRequestDto> RecordReceiptAsync(Guid id, ReceiveOutsourcingRequest request, Stream? photoStream, string? photoName, long? photoLen, CancellationToken ct = default);
    Task<OutsourcingRequestDto> RecordInspectionAsync(Guid id, InspectOutsourcingRequest request, Stream? photoStream, string? photoName, long? photoLen, CancellationToken ct = default);
    Task<OutsourcingRequestDto> RecordPaymentAsync(Guid id, PayOutsourcingRequest request, CancellationToken ct = default);
    Task<OutsourcingRequestDto> RegenerateShareLinkAsync(Guid id, GenerateSupplierShareLinkRequest request, CancellationToken ct = default);
    Task RevokeShareLinkAsync(Guid id, CancellationToken ct = default);

    // Public supplier endpoints (strict token validation)
    Task<PublicSupplierOrderDto> GetPublicOrderAsync(string token, CancellationToken ct = default);
    Task<(Stream Content, string ContentType, string FileName)> DownloadPublicFileAsync(string token, Guid fileId, CancellationToken ct = default);
    Task<PublicSupplierOrderDto> AcknowledgePublicOrderAsync(string token, string? note, CancellationToken ct = default);
}
