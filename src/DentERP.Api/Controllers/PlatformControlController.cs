using DentERP.Api.Authorization;
using DentERP.Application.Common;
using DentERP.Application.Platform;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace DentERP.Api.Controllers;

[ApiController]
[Route("api/v1/platform")]
[Authorize(Policy = PermissionPolicies.PlatformTeam)]
[Produces("application/json")]
public sealed class PlatformControlController(IPlatformControlService platform) : ControllerBase
{
    [HttpGet("ceo-dashboard")]
    [ProducesResponseType(typeof(CeoDashboardDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<CeoDashboardDto>> GetCeoDashboard(CancellationToken ct) =>
        Ok(await platform.GetCeoDashboardAsync(ct));

    [HttpGet("tenants/{tenantId:guid}/profile-360")]
    [ProducesResponseType(typeof(TenantProfile360Dto), StatusCodes.Status200OK)]
    public async Task<ActionResult<TenantProfile360Dto>> GetTenantProfile360(Guid tenantId, CancellationToken ct) =>
        Ok(await platform.GetTenantProfile360Async(tenantId, ct));

    [HttpGet("payment-receipts")]
    [ProducesResponseType(typeof(IReadOnlyList<PaymentReceiptDto>), StatusCodes.Status200OK)]
    public async Task<ActionResult<IReadOnlyList<PaymentReceiptDto>>> ListPaymentReceipts(
        [FromQuery] string? status,
        CancellationToken ct) =>
        Ok(await platform.ListPaymentReceiptsAsync(status, ct));

    [HttpGet("payment-receipts/{receiptId:guid}/file")]
    [Authorize]
    public async Task<IActionResult> DownloadReceiptFile(Guid receiptId, CancellationToken ct)
    {
        var file = await platform.DownloadPaymentReceiptFileAsync(receiptId, ct);
        return file is null ? NotFound() : File(file.Value.Content, file.Value.ContentType, file.Value.FileName);
    }

    [HttpPost("payment-receipts/{receiptId:guid}/review")]
    [ProducesResponseType(typeof(PaymentReceiptDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<PaymentReceiptDto>> ReviewPaymentReceipt(
        Guid receiptId,
        [FromBody] ReviewPaymentReceiptRequest request,
        CancellationToken ct) =>
        Ok(await platform.ReviewPaymentReceiptAsync(receiptId, request, ct));

    [HttpGet("promo-codes")]
    [ProducesResponseType(typeof(IReadOnlyList<PromoCodeDto>), StatusCodes.Status200OK)]
    public async Task<ActionResult<IReadOnlyList<PromoCodeDto>>> ListPromoCodes(CancellationToken ct) =>
        Ok(await platform.ListPromoCodesAsync(ct));

    [HttpPost("promo-codes")]
    [ProducesResponseType(typeof(PromoCodeDto), StatusCodes.Status201Created)]
    public async Task<ActionResult<PromoCodeDto>> CreatePromoCode([FromBody] UpsertPromoCodeRequest request, CancellationToken ct)
    {
        var created = await platform.CreatePromoCodeAsync(request, ct);
        return Created($"/api/v1/platform/promo-codes/{created.Id}", created);
    }

    public sealed record TogglePromoPayload(bool IsActive);

    [HttpPatch("promo-codes/{id:guid}")]
    [ProducesResponseType(typeof(PromoCodeDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<PromoCodeDto>> TogglePromoCode(Guid id, [FromBody] TogglePromoPayload payload, CancellationToken ct) =>
        Ok(await platform.TogglePromoCodeAsync(id, payload.IsActive, ct));

    [HttpDelete("promo-codes/{id:guid}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> DeletePromoCode(Guid id, CancellationToken ct)
    {
        await platform.DeletePromoCodeAsync(id, ct);
        return NoContent();
    }

    [HttpGet("announcements")]
    [ProducesResponseType(typeof(IReadOnlyList<PlatformAnnouncementDto>), StatusCodes.Status200OK)]
    public async Task<ActionResult<IReadOnlyList<PlatformAnnouncementDto>>> ListAnnouncements(CancellationToken ct) =>
        Ok(await platform.ListAnnouncementsAsync(ct));

    [HttpPost("announcements")]
    [ProducesResponseType(typeof(PlatformAnnouncementDto), StatusCodes.Status201Created)]
    public async Task<ActionResult<PlatformAnnouncementDto>> CreateAnnouncement([FromBody] CreateAnnouncementRequest request, CancellationToken ct)
    {
        var created = await platform.CreateAnnouncementAsync(request, ct);
        return Created($"/api/v1/platform/announcements/{created.Id}", created);
    }

    [HttpDelete("announcements/{id:guid}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> DeleteAnnouncement(Guid id, CancellationToken ct)
    {
        await platform.DeleteAnnouncementAsync(id, ct);
        return NoContent();
    }

    [HttpGet("staff")]
    [ProducesResponseType(typeof(IReadOnlyList<PlatformStaffDto>), StatusCodes.Status200OK)]
    public async Task<ActionResult<IReadOnlyList<PlatformStaffDto>>> ListPlatformStaff(CancellationToken ct) =>
        Ok(await platform.ListPlatformStaffAsync(ct));

    [HttpPost("staff")]
    [ProducesResponseType(typeof(PlatformStaffDto), StatusCodes.Status201Created)]
    public async Task<ActionResult<PlatformStaffDto>> CreatePlatformStaff([FromBody] CreatePlatformStaffRequest request, CancellationToken ct)
    {
        var created = await platform.CreatePlatformStaffAsync(request, ct);
        return Created($"/api/v1/platform/staff/{created.Id}", created);
    }

    [HttpPut("staff/{userId:guid}")]
    [ProducesResponseType(typeof(PlatformStaffDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<PlatformStaffDto>> UpdatePlatformStaff(
        Guid userId,
        [FromBody] UpdatePlatformStaffRequest request,
        CancellationToken ct) =>
        Ok(await platform.UpdatePlatformStaffAsync(userId, request, ct));

    public sealed record RevokeStaffPayload(bool DeactivateAccount = false);

    [HttpPost("staff/{userId:guid}/revoke-sessions")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> RevokePlatformStaffSessions(
        Guid userId,
        [FromBody] RevokeStaffPayload payload,
        CancellationToken ct)
    {
        await platform.RevokePlatformStaffSessionsAsync(userId, payload.DeactivateAccount, ct);
        return NoContent();
    }

    [HttpGet("audit-logs")]
    [ProducesResponseType(typeof(PagedResult<PlatformAuditLogItemDto>), StatusCodes.Status200OK)]
    public async Task<ActionResult<PagedResult<PlatformAuditLogItemDto>>> ListAuditLogs(
        [FromQuery] PagedQuery query,
        [FromQuery] bool alertsOnly = false,
        [FromQuery] string? search = null,
        CancellationToken ct = default) =>
        Ok(await platform.ListPlatformAuditLogsAsync(query, alertsOnly, search, ct));

    [HttpGet("reports/collections-excel")]
    public async Task<IActionResult> ExportCollectionsExcel(CancellationToken ct)
    {
        var (bytes, fileName) = await platform.ExportCollectionsExcelAsync(ct);
        return File(bytes, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", fileName);
    }
}

[ApiController]
[Route("api/v1/lab/announcements")]
[Authorize]
[Produces("application/json")]
public sealed class LabAnnouncementsController(IPlatformControlService platform) : ControllerBase
{
    [HttpGet("active")]
    [ProducesResponseType(typeof(IReadOnlyList<PlatformAnnouncementDto>), StatusCodes.Status200OK)]
    public async Task<ActionResult<IReadOnlyList<PlatformAnnouncementDto>>> GetActive(CancellationToken ct) =>
        Ok(await platform.ListActiveAnnouncementsForMyLabAsync(ct));
}
