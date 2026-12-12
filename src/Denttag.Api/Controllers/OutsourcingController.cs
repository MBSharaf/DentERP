using System.Text.Json;
using Denttag.Api.Authorization;
using Denttag.Application.Outsourcing;
using Denttag.Domain.Entities;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;

namespace Denttag.Api.Controllers;

[ApiController]
[Authorize]
[Produces("application/json")]
public sealed class OutsourcingController(IOutsourcingService outsourcing) : ControllerBase
{
    private static readonly JsonSerializerOptions JsonOpts = new(JsonSerializerDefaults.Web);

    [HttpGet("api/v1/outsourcing")]
    [Authorize(Policy = PermissionPolicies.ProductionAccess)]
    public async Task<ActionResult<IReadOnlyList<OutsourcingRequestDto>>> List(
        [FromQuery] Guid? caseId = null,
        [FromQuery] Guid? supplierId = null,
        [FromQuery] OutsourcingStatus? status = null,
        [FromQuery] int? page = null,
        [FromQuery] int? pageSize = null,
        CancellationToken ct = default)
    {
        var normPage = page.GetValueOrDefault(1);
        var normSize = pageSize ?? (page.HasValue ? 20 : 200);
        var paged = await outsourcing.ListPagedAsync(normPage, normSize, caseId, supplierId, status, ct);
        Response.Headers["X-Total-Count"] = paged.TotalCount.ToString();
        Response.Headers["X-Page"] = paged.Page.ToString();
        Response.Headers["X-Page-Size"] = paged.PageSize.ToString();
        return Ok(paged.Items);
    }

    [HttpGet("api/v1/outsourcing/{id:guid}")]
    [Authorize(Policy = PermissionPolicies.ProductionAccess)]
    public async Task<ActionResult<OutsourcingRequestDto>> GetById(Guid id, CancellationToken ct) =>
        Ok(await outsourcing.GetByIdAsync(id, ct));

    [HttpPost("api/v1/outsourcing")]
    [Authorize(Policy = PermissionPolicies.StageAssignment)]
    public async Task<ActionResult<OutsourcingRequestDto>> Create([FromBody] CreateOutsourcingRequest request, CancellationToken ct)
    {
        var created = await outsourcing.CreateAsync(request, ct);
        return Created($"/api/v1/outsourcing/{created.Id}", created);
    }

    [HttpPatch("api/v1/outsourcing/{id:guid}/status")]
    [Authorize(Policy = PermissionPolicies.StageAssignment)]
    public async Task<ActionResult<OutsourcingRequestDto>> UpdateStatus(Guid id, [FromBody] UpdateOutsourcingStatusRequest request, CancellationToken ct) =>
        Ok(await outsourcing.UpdateStatusAsync(id, request, ct));

    [HttpPost("api/v1/outsourcing/{id:guid}/files")]
    [Authorize(Policy = PermissionPolicies.ProductionAccess)]
    [RequestSizeLimit(55_000_000)]
    public async Task<ActionResult<OutsourcingRequestDto>> UploadFile(
        Guid id,
        IFormFile file,
        [FromForm] string fileKind = "DesignFile",
        CancellationToken ct = default)
    {
        await using var stream = file.OpenReadStream();
        return Ok(await outsourcing.UploadFileAsync(id, fileKind, file.FileName, stream, file.Length, ct));
    }

    [HttpGet("api/v1/outsourcing/{id:guid}/files/{fileId:guid}/download")]
    [Authorize(Policy = PermissionPolicies.ProductionAccess)]
    public async Task<IActionResult> DownloadFile(Guid id, Guid fileId, CancellationToken ct)
    {
        var (stream, contentType, fileName) = await outsourcing.DownloadFileAsync(id, fileId, ct);
        Response.Headers["X-Content-Type-Options"] = "nosniff";
        return File(stream, contentType, fileName);
    }

    [HttpPost("api/v1/outsourcing/{id:guid}/receive")]
    [Authorize(Policy = PermissionPolicies.ProductionAccess)]
    [RequestSizeLimit(55_000_000)]
    public async Task<ActionResult<OutsourcingRequestDto>> RecordReceipt(
        Guid id,
        [FromForm] string itemsJson,
        [FromForm] decimal actualCost = 0m,
        [FromForm] string? supplierInvoiceNumber = null,
        [FromForm] string? notes = null,
        IFormFile? photo = null,
        CancellationToken ct = default)
    {
        var items = JsonSerializer.Deserialize<List<ReceiveOutsourcingItemInput>>(itemsJson, JsonOpts) ?? [];
        var req = new ReceiveOutsourcingRequest(items, actualCost, supplierInvoiceNumber, notes);
        await using var stream = photo?.OpenReadStream();
        return Ok(await outsourcing.RecordReceiptAsync(id, req, stream, photo?.FileName, photo?.Length, ct));
    }

    [HttpPost("api/v1/outsourcing/{id:guid}/inspect")]
    [Authorize(Policy = PermissionPolicies.StageAssignment)]
    [RequestSizeLimit(55_000_000)]
    public async Task<ActionResult<OutsourcingRequestDto>> RecordInspection(
        Guid id,
        [FromForm] OutsourcingQcResult result,
        [FromForm] OutsourcingRejectionAction rejectionAction = OutsourcingRejectionAction.None,
        [FromForm] string? notes = null,
        IFormFile? photo = null,
        CancellationToken ct = default)
    {
        await using var stream = photo?.OpenReadStream();
        return Ok(await outsourcing.RecordInspectionAsync(id, new InspectOutsourcingRequest(result, rejectionAction, notes), stream, photo?.FileName, photo?.Length, ct));
    }

    [HttpPost("api/v1/outsourcing/{id:guid}/payments")]
    [Authorize(Policy = PermissionPolicies.FinanceAccess)]
    public async Task<ActionResult<OutsourcingRequestDto>> RecordPayment(Guid id, [FromBody] PayOutsourcingRequest request, CancellationToken ct) =>
        Ok(await outsourcing.RecordPaymentAsync(id, request, ct));

    [HttpPost("api/v1/outsourcing/{id:guid}/share-link")]
    [Authorize(Policy = PermissionPolicies.StageAssignment)]
    public async Task<ActionResult<OutsourcingRequestDto>> RegenerateShareLink(
        Guid id,
        [FromBody] GenerateSupplierShareLinkRequest? request,
        CancellationToken ct = default) =>
        Ok(await outsourcing.RegenerateShareLinkAsync(id, request ?? new GenerateSupplierShareLinkRequest(), ct));

    [HttpDelete("api/v1/outsourcing/{id:guid}/share-link")]
    [Authorize(Policy = PermissionPolicies.StageAssignment)]
    public async Task<IActionResult> RevokeShareLink(Guid id, CancellationToken ct)
    {
        await outsourcing.RevokeShareLinkAsync(id, ct);
        return NoContent();
    }

    // ---- Public Supplier Share Endpoints (Strictly Token-Scoped) ----

    public sealed record SupplierAcknowledgeRequest(string? Note = null);

    [HttpGet("api/v1/public/outsourcing/{token}")]
    [AllowAnonymous]
    [EnableRateLimiting("auth-strict")]
    public async Task<ActionResult<PublicSupplierOrderDto>> GetPublicOrder(string token, CancellationToken ct) =>
        Ok(await outsourcing.GetPublicOrderAsync(token, ct));

    [HttpGet("api/v1/public/outsourcing/{token}/files/{fileId:guid}")]
    [AllowAnonymous]
    [EnableRateLimiting("auth-strict")]
    public async Task<IActionResult> DownloadPublicFile(string token, Guid fileId, CancellationToken ct)
    {
        var (stream, contentType, fileName) = await outsourcing.DownloadPublicFileAsync(token, fileId, ct);
        Response.Headers["X-Content-Type-Options"] = "nosniff";
        if (contentType.Equals("text/html", StringComparison.OrdinalIgnoreCase))
            Response.Headers["Content-Security-Policy"] = "sandbox; default-src 'none'";
        return File(stream, contentType, fileName);
    }

    [HttpPost("api/v1/public/outsourcing/{token}/acknowledge")]
    [AllowAnonymous]
    [EnableRateLimiting("auth-strict")]
    public async Task<ActionResult<PublicSupplierOrderDto>> AcknowledgePublicOrder(
        string token,
        [FromBody] SupplierAcknowledgeRequest? request,
        CancellationToken ct = default) =>
        Ok(await outsourcing.AcknowledgePublicOrderAsync(token, request?.Note, ct));
}
