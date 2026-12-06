using Denttag.Api.Authorization;
using Denttag.Application.Common;
using Denttag.Application.Inventory;
using Denttag.Application.Invoices;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Denttag.Api.Controllers;

[ApiController]
[Route("api/v1/inventory")]
[Authorize(Policy = PermissionPolicies.InventoryAccess)]
[Produces("application/json")]
public sealed class InventoryController(
    IInventoryService inventoryService,
    IDocumentExportService documentExport) : ControllerBase
{
    [HttpGet("overview")]
    [ProducesResponseType(typeof(InventoryOverviewDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<InventoryOverviewDto>> Overview(CancellationToken ct) =>
        Ok(await inventoryService.GetOverviewAsync(ct));

    [HttpGet("export-excel")]
    public async Task<IActionResult> ExportExcel(CancellationToken ct)
    {
        var (bytes, fileName) = await documentExport.ExportInventoryExcelAsync(ct);
        return File(bytes, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", fileName);
    }

    // ---- Suppliers ----

    [HttpGet("suppliers")]
    [ProducesResponseType(typeof(IReadOnlyList<SupplierDto>), StatusCodes.Status200OK)]
    public async Task<ActionResult<IReadOnlyList<SupplierDto>>> ListSuppliers(CancellationToken ct) =>
        Ok(await inventoryService.ListSuppliersAsync(ct));

    [HttpPost("suppliers")]
    [ProducesResponseType(typeof(SupplierDto), StatusCodes.Status201Created)]
    public async Task<ActionResult<SupplierDto>> CreateSupplier([FromBody] UpsertSupplierRequest request, CancellationToken ct)
    {
        var created = await inventoryService.UpsertSupplierAsync(null, request, ct);
        return Created($"/api/v1/inventory/suppliers/{created.Id}", created);
    }

    [HttpPut("suppliers/{id:guid}")]
    [ProducesResponseType(typeof(SupplierDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<SupplierDto>> UpdateSupplier(Guid id, [FromBody] UpsertSupplierRequest request, CancellationToken ct) =>
        Ok(await inventoryService.UpsertSupplierAsync(id, request, ct));

    // ---- Inventory Items (Products) ----

    [HttpGet("items")]
    [ProducesResponseType(typeof(PagedResult<InventoryItemDto>), StatusCodes.Status200OK)]
    public async Task<ActionResult<PagedResult<InventoryItemDto>>> ListItems(
        [FromQuery] PagedQuery query,
        [FromQuery] string? search,
        [FromQuery] string? category,
        [FromQuery] bool lowStockOnly = false,
        CancellationToken ct = default) =>
        Ok(await inventoryService.ListItemsAsync(query, search, category, lowStockOnly, ct));

    [HttpPost("items")]
    [ProducesResponseType(typeof(InventoryItemDto), StatusCodes.Status201Created)]
    public async Task<ActionResult<InventoryItemDto>> CreateItem([FromBody] UpsertInventoryItemRequest request, CancellationToken ct)
    {
        var created = await inventoryService.UpsertItemAsync(null, request, ct);
        return Created($"/api/v1/inventory/items/{created.Id}", created);
    }

    [HttpPut("items/{id:guid}")]
    [ProducesResponseType(typeof(InventoryItemDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<InventoryItemDto>> UpdateItem(Guid id, [FromBody] UpsertInventoryItemRequest request, CancellationToken ct) =>
        Ok(await inventoryService.UpsertItemAsync(id, request, ct));

    [HttpDelete("items/{id:guid}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> DeleteItem(Guid id, CancellationToken ct)
    {
        await inventoryService.DeleteItemAsync(id, ct);
        return NoContent();
    }

    // ---- Material Purchases (Linked to Double-Entry Accounting 5100 / 2300) ----

    [HttpGet("purchases")]
    [ProducesResponseType(typeof(PagedResult<MaterialPurchaseDto>), StatusCodes.Status200OK)]
    public async Task<ActionResult<PagedResult<MaterialPurchaseDto>>> ListPurchases(
        [FromQuery] PagedQuery query,
        [FromQuery] Guid? supplierId,
        CancellationToken ct) =>
        Ok(await inventoryService.ListPurchasesAsync(query, supplierId, ct));

    [HttpPost("purchases")]
    [ProducesResponseType(typeof(MaterialPurchaseDto), StatusCodes.Status201Created)]
    public async Task<ActionResult<MaterialPurchaseDto>> RecordPurchase([FromBody] RecordMaterialPurchaseRequest request, CancellationToken ct)
    {
        var created = await inventoryService.RecordPurchaseAsync(request, ct);
        return Created($"/api/v1/inventory/purchases/{created.Id}", created);
    }

    // ---- Supplier Payments (Reduces Payables 2300) ----

    [HttpGet("supplier-payments")]
    [ProducesResponseType(typeof(PagedResult<SupplierPaymentDto>), StatusCodes.Status200OK)]
    public async Task<ActionResult<PagedResult<SupplierPaymentDto>>> ListSupplierPayments(
        [FromQuery] PagedQuery query,
        [FromQuery] Guid? supplierId,
        CancellationToken ct) =>
        Ok(await inventoryService.ListSupplierPaymentsAsync(query, supplierId, ct));

    [HttpPost("supplier-payments")]
    [ProducesResponseType(typeof(SupplierPaymentDto), StatusCodes.Status201Created)]
    public async Task<ActionResult<SupplierPaymentDto>> RecordSupplierPayment([FromBody] RecordSupplierPaymentRequest request, CancellationToken ct)
    {
        var created = await inventoryService.RecordSupplierPaymentAsync(request, ct);
        return Created($"/api/v1/inventory/supplier-payments/{created.Id}", created);
    }

    // ---- Stock Movements ----

    [HttpGet("movements")]
    [ProducesResponseType(typeof(PagedResult<StockMovementDto>), StatusCodes.Status200OK)]
    public async Task<ActionResult<PagedResult<StockMovementDto>>> ListMovements(
        [FromQuery] PagedQuery query,
        [FromQuery] Guid? itemId,
        CancellationToken ct) =>
        Ok(await inventoryService.ListMovementsAsync(query, itemId, ct));

    [HttpPost("movements")]
    [ProducesResponseType(typeof(StockMovementDto), StatusCodes.Status201Created)]
    public async Task<ActionResult<StockMovementDto>> RecordMovement([FromBody] StockAdjustmentRequest request, CancellationToken ct)
    {
        var created = await inventoryService.RecordStockMovementAsync(request, ct);
        return Created($"/api/v1/inventory/movements/{created.Id}", created);
    }
}
