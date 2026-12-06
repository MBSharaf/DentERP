using DentERP.Api.Authorization;
using DentERP.Application.Common;
using DentERP.Application.Portal;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace DentERP.Api.Controllers;

/// <summary>Writes a design file as a download that the browser must never run inside the app's origin.</summary>
internal static class DesignFileResults
{
    public const long MaxUploadBytes = 21_000_000;

    public static FileStreamResult Download(ControllerBase controller, DesignFile file)
    {
        // Treat the HTML as an untrusted document: if a browser renders it anyway, scripts and same-origin access are disabled.
        controller.Response.Headers["Content-Security-Policy"] = "sandbox; default-src 'none'";
        controller.Response.Headers["X-Content-Type-Options"] = "nosniff";
        return controller.File(file.Content, "text/html", file.FileName);
    }
}

/// <summary>Lab side of design exchange and doctor portal access (owner only).</summary>
[ApiController]
[Authorize]
[Produces("application/json")]
public sealed class CaseDesignsController(ICaseDesignService designs) : ControllerBase
{
    [HttpGet("api/v1/cases/{caseId:guid}/designs")]
    [Authorize(Policy = PermissionPolicies.ProductionAccess)]
    [ProducesResponseType(typeof(IReadOnlyList<CaseDesignDto>), StatusCodes.Status200OK)]
    public async Task<ActionResult<IReadOnlyList<CaseDesignDto>>> List(Guid caseId, CancellationToken ct) =>
        Ok(await designs.ListForLabAsync(caseId, ct));

    [HttpPost("api/v1/cases/{caseId:guid}/designs")]
    [Authorize(Policy = PermissionPolicies.ProductionAccess)]
    [RequestSizeLimit(DesignFileResults.MaxUploadBytes)]
    [RequestFormLimits(MultipartBodyLengthLimit = DesignFileResults.MaxUploadBytes)]
    [ProducesResponseType(typeof(CaseDesignDto), StatusCodes.Status201Created)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    public async Task<ActionResult<CaseDesignDto>> Upload(Guid caseId, IFormFile file, [FromForm] string? message, CancellationToken ct)
    {
        await using var stream = file.OpenReadStream();
        var created = await designs.UploadFromLabAsync(caseId, file.FileName, stream, file.Length, message, ct);
        return Created($"/api/v1/cases/{caseId}/designs/{created.Id}/download", created);
    }

    [HttpGet("api/v1/cases/{caseId:guid}/designs/{designId:guid}/download")]
    [Authorize(Policy = PermissionPolicies.ProductionAccess)]
    [Produces("text/html")]
    public async Task<IActionResult> Download(Guid caseId, Guid designId, CancellationToken ct) =>
        DesignFileResults.Download(this, await designs.DownloadForLabAsync(caseId, designId, ct));

    [HttpGet("api/v1/doctors/{doctorId:guid}/portal-access")]
    [Authorize(Policy = PermissionPolicies.UserManagement)]
    [ProducesResponseType(typeof(DoctorPortalAccessDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<DoctorPortalAccessDto>> GetAccess(Guid doctorId, CancellationToken ct) =>
        Ok(await designs.GetPortalAccessAsync(doctorId, ct));

    [HttpPost("api/v1/doctors/{doctorId:guid}/portal-access")]
    [Authorize(Policy = PermissionPolicies.UserManagement)]
    [ProducesResponseType(typeof(DoctorPortalAccessDto), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    public async Task<ActionResult<DoctorPortalAccessDto>> EnableAccess(Guid doctorId, [FromBody] EnableDoctorPortalRequest request, CancellationToken ct) =>
        Ok(await designs.EnablePortalAccessAsync(doctorId, request, ct));

    [HttpDelete("api/v1/doctors/{doctorId:guid}/portal-access")]
    [Authorize(Policy = PermissionPolicies.UserManagement)]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> DisableAccess(Guid doctorId, CancellationToken ct)
    {
        await designs.DisablePortalAccessAsync(doctorId, ct);
        return NoContent();
    }
}

/// <summary>Doctor portal: the signed-in doctor's own cases and design approvals.</summary>
[ApiController]
[Route("api/v1/portal")]
[Authorize(Policy = PermissionPolicies.DoctorPortal)]
[Produces("application/json")]
public sealed class DoctorPortalController(IDoctorPortalService portal) : ControllerBase
{
    [HttpGet("cases")]
    [ProducesResponseType(typeof(PagedResult<PortalCaseDto>), StatusCodes.Status200OK)]
    public async Task<ActionResult<PagedResult<PortalCaseDto>>> MyCases([FromQuery] PagedQuery query, CancellationToken ct) =>
        Ok(await portal.ListMyCasesAsync(query, ct));

    [HttpGet("cases/{caseId:guid}/designs")]
    [ProducesResponseType(typeof(IReadOnlyList<CaseDesignDto>), StatusCodes.Status200OK)]
    public async Task<ActionResult<IReadOnlyList<CaseDesignDto>>> Designs(Guid caseId, CancellationToken ct) =>
        Ok(await portal.ListDesignsAsync(caseId, ct));

    [HttpPost("cases/{caseId:guid}/designs")]
    [RequestSizeLimit(DesignFileResults.MaxUploadBytes)]
    [RequestFormLimits(MultipartBodyLengthLimit = DesignFileResults.MaxUploadBytes)]
    [ProducesResponseType(typeof(CaseDesignDto), StatusCodes.Status201Created)]
    public async Task<ActionResult<CaseDesignDto>> SendToLab(Guid caseId, IFormFile file, [FromForm] string? message, CancellationToken ct)
    {
        await using var stream = file.OpenReadStream();
        var created = await portal.UploadToLabAsync(caseId, file.FileName, stream, file.Length, message, ct);
        return Created($"/api/v1/portal/designs/{created.Id}/download", created);
    }

    [HttpGet("designs/{designId:guid}/download")]
    [Produces("text/html")]
    public async Task<IActionResult> Download(Guid designId, CancellationToken ct) =>
        DesignFileResults.Download(this, await portal.DownloadAsync(designId, ct));

    [HttpPost("designs/{designId:guid}/approve")]
    [ProducesResponseType(typeof(CaseDesignDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<CaseDesignDto>> Approve(Guid designId, CancellationToken ct) =>
        Ok(await portal.ApproveAsync(designId, ct));

    /// <summary>Rejecting requires a reason; the lab sees it immediately.</summary>
    [HttpPost("designs/{designId:guid}/reject")]
    [ProducesResponseType(typeof(CaseDesignDto), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    public async Task<ActionResult<CaseDesignDto>> Reject(Guid designId, [FromBody] RejectDesignRequest request, CancellationToken ct) =>
        Ok(await portal.RejectAsync(designId, request, ct));
}
