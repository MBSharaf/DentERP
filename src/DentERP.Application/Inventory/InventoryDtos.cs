using DentERP.Application.Common;
using DentERP.Domain.Entities;

namespace DentERP.Application.Inventory;

public sealed record SupplierDto(
    Guid Id,
    string Name,
    string? Phone,
    string? Address,
    string? Notes,
    decimal OpeningBalance,
    decimal TotalPurchased,
    decimal TotalPaid,
    decimal BalanceOwed,
    int ItemsCount,
    bool IsActive);

public sealed record UpsertSupplierRequest(
    string Name,
    string? Phone = null,
    string? Address = null,
    string? Notes = null,
    decimal OpeningBalance = 0m,
    bool IsActive = true);

public sealed record InventoryItemDto(
    Guid Id,
    string Name,
    string Category,
    string? Sku,
    string Unit,
    Guid? SupplierId,
    string SupplierName,
    decimal UnitCost,
    decimal QuantityOnHand,
    decimal StockValue,
    decimal ReorderLevel,
    bool IsLowStock,
    string? ShadeOrSpec,
    string? BatchNumber,
    DateTimeOffset? ExpiryDateUtc,
    string? Notes,
    bool IsActive);

public sealed record UpsertInventoryItemRequest(
    string Name,
    string Category,
    string Unit,
    decimal UnitCost,
    decimal QuantityOnHand,
    decimal ReorderLevel = 2m,
    Guid? SupplierId = null,
    string? SupplierName = null,
    string? Sku = null,
    string? ShadeOrSpec = null,
    string? BatchNumber = null,
    DateTimeOffset? ExpiryDateUtc = null,
    string? Notes = null,
    bool IsActive = true);

public sealed record MaterialPurchaseLineInput(
    Guid? InventoryItemId,
    string ProductName,
    string Category,
    string Unit,
    decimal Quantity,
    decimal UnitPrice,
    string? ShadeOrSpec = null,
    string? BatchNumber = null,
    DateTimeOffset? ExpiryDateUtc = null);

public sealed record RecordMaterialPurchaseRequest(
    Guid? SupplierId,
    string? SupplierName,
    string? SupplierPhone,
    DateTimeOffset? PurchaseDateUtc,
    string? SupplierInvoiceRef,
    decimal PaidAmount,
    PaymentMethod PaymentMethod,
    string? Notes,
    IReadOnlyList<MaterialPurchaseLineInput> Lines);

public sealed record MaterialPurchaseLineDto(
    Guid Id,
    Guid InventoryItemId,
    string ProductName,
    string Unit,
    decimal Quantity,
    decimal UnitPrice,
    decimal LineTotal);

public sealed record MaterialPurchaseDto(
    Guid Id,
    string PurchaseNumber,
    Guid SupplierId,
    string SupplierName,
    DateTimeOffset PurchaseDateUtc,
    string? SupplierInvoiceRef,
    decimal TotalAmount,
    decimal PaidAmount,
    decimal BalanceDue,
    PaymentMethod PaymentMethod,
    PurchasePaymentStatus PaymentStatus,
    string? Notes,
    IReadOnlyList<MaterialPurchaseLineDto> Lines);

public sealed record RecordSupplierPaymentRequest(
    Guid SupplierId,
    decimal Amount,
    PaymentMethod Method,
    Guid? MaterialPurchaseId = null,
    DateTimeOffset? PaymentDateUtc = null,
    string? ReferenceNumber = null,
    string? Notes = null);

public sealed record SupplierPaymentDto(
    Guid Id,
    string ReceiptNumber,
    Guid SupplierId,
    string SupplierName,
    Guid? MaterialPurchaseId,
    DateTimeOffset PaymentDateUtc,
    PaymentMethod Method,
    decimal Amount,
    string? ReferenceNumber,
    string? Notes);

public sealed record StockAdjustmentRequest(
    Guid InventoryItemId,
    StockMovementType MovementType,
    decimal Quantity,
    string? Reference = null,
    string? Notes = null);

public sealed record StockMovementDto(
    Guid Id,
    Guid InventoryItemId,
    string ProductName,
    StockMovementType MovementType,
    decimal QuantityDelta,
    decimal UnitCost,
    string? Reference,
    string? Notes,
    string ActorName,
    DateTimeOffset CreatedAtUtc);

public sealed record InventoryOverviewDto(
    int TotalProducts,
    int LowStockCount,
    decimal TotalStockValue,
    decimal TotalMaterialsPurchasedThisMonth,
    decimal TotalSupplierPayables,
    int SuppliersCount);

public interface IInventoryService
{
    Task<InventoryOverviewDto> GetOverviewAsync(CancellationToken ct = default);
    Task<IReadOnlyList<SupplierDto>> ListSuppliersAsync(CancellationToken ct = default);
    Task<SupplierDto> UpsertSupplierAsync(Guid? id, UpsertSupplierRequest request, CancellationToken ct = default);
    Task<PagedResult<InventoryItemDto>> ListItemsAsync(PagedQuery query, string? search, string? category, bool lowStockOnly = false, CancellationToken ct = default);
    Task<InventoryItemDto> UpsertItemAsync(Guid? id, UpsertInventoryItemRequest request, CancellationToken ct = default);
    Task DeleteItemAsync(Guid id, CancellationToken ct = default);
    Task<PagedResult<MaterialPurchaseDto>> ListPurchasesAsync(PagedQuery query, Guid? supplierId, CancellationToken ct = default);
    Task<MaterialPurchaseDto> RecordPurchaseAsync(RecordMaterialPurchaseRequest request, CancellationToken ct = default);
    Task<PagedResult<SupplierPaymentDto>> ListSupplierPaymentsAsync(PagedQuery query, Guid? supplierId, CancellationToken ct = default);
    Task<SupplierPaymentDto> RecordSupplierPaymentAsync(RecordSupplierPaymentRequest request, CancellationToken ct = default);
    Task<StockMovementDto> RecordStockMovementAsync(StockAdjustmentRequest request, CancellationToken ct = default);
    Task<PagedResult<StockMovementDto>> ListMovementsAsync(PagedQuery query, Guid? itemId, CancellationToken ct = default);
}
