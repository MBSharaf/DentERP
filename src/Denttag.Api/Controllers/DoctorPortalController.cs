using Denttag.Api.Authorization;
using Denttag.Application.Common;
using Denttag.Application.Portal;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;

namespace Denttag.Api.Controllers;

/// <summary>Writes a design file as a safe download; HTML files strictly get CSP sandbox so scripts never run in app origin.</summary>
internal static class DesignFileResults
{
    public const long MaxUploadBytes = 55_000_000;

    public static FileStreamResult Download(ControllerBase controller, DesignFile file)
    {
        controller.Response.Headers["X-Content-Type-Options"] = "nosniff";
        if (file.ContentType.Equals("text/html", StringComparison.OrdinalIgnoreCase)
            || file.FileName.EndsWith(".html", StringComparison.OrdinalIgnoreCase)
            || file.FileName.EndsWith(".htm", StringComparison.OrdinalIgnoreCase))
        {
            controller.Response.Headers["Content-Security-Policy"] = "sandbox; default-src 'none'";
        }
        return controller.File(file.Content, file.ContentType, file.FileName);
    }
}

/// <summary>Lab side of design approval/revisions, doctor portal links & settings, and case messaging.</summary>
[ApiController]
[Authorize]
[Produces("application/json")]
public sealed class CaseDesignsController(ICaseDesignService designs) : ControllerBase
{
    // ---- Design Versions & Approval (Lab Side) ----

    [HttpGet("api/v1/cases/{caseId:guid}/designs")]
    [Authorize(Policy = PermissionPolicies.ProductionAccess)]
    public async Task<ActionResult<IReadOnlyList<CaseDesignDto>>> List(Guid caseId, CancellationToken ct) =>
        Ok(await designs.ListForLabAsync(caseId, ct));

    [HttpPost("api/v1/cases/{caseId:guid}/designs")]
    [Authorize(Policy = PermissionPolicies.ProductionAccess)]
    [RequestSizeLimit(DesignFileResults.MaxUploadBytes)]
    [RequestFormLimits(MultipartBodyLengthLimit = DesignFileResults.MaxUploadBytes)]
    public async Task<ActionResult<CaseDesignDto>> Upload(
        Guid caseId,
        IFormFile file,
        [FromForm] string? message,
        [FromForm] bool sendForApproval = true,
        [FromForm] Guid? revisionOfDesignId = null,
        CancellationToken ct = default)
    {
        await using var stream = file.OpenReadStream();
        var created = await designs.UploadFromLabAsync(caseId, file.FileName, stream, file.Length, message, ct, sendForApproval, revisionOfDesignId);
        return Created($"/api/v1/cases/{caseId}/designs/{created.Id}/download", created);
    }

    [HttpPost("api/v1/cases/{caseId:guid}/designs/{designId:guid}/send")]
    [Authorize(Policy = PermissionPolicies.ProductionAccess)]
    public async Task<ActionResult<CaseDesignDto>> SendForApproval(Guid caseId, Guid designId, CancellationToken ct) =>
        Ok(await designs.SendDesignForApprovalAsync(caseId, designId, ct));

    [HttpGet("api/v1/cases/{caseId:guid}/designs/{designId:guid}/download")]
    [Authorize(Policy = PermissionPolicies.ProductionAccess)]
    public async Task<IActionResult> Download(Guid caseId, Guid designId, CancellationToken ct) =>
        DesignFileResults.Download(this, await designs.DownloadForLabAsync(caseId, designId, ct));

    [HttpGet("api/v1/cases/{caseId:guid}/designs/{designId:guid}/reference")]
    [Authorize(Policy = PermissionPolicies.ProductionAccess)]
    public async Task<IActionResult> DownloadReference(Guid caseId, Guid designId, CancellationToken ct) =>
        DesignFileResults.Download(this, await designs.DownloadDesignReferenceForLabAsync(caseId, designId, ct));

    [HttpPost("api/v1/cases/{caseId:guid}/designs/{designId:guid}/comments")]
    [Authorize(Policy = PermissionPolicies.ProductionAccess)]
    [RequestSizeLimit(DesignFileResults.MaxUploadBytes)]
    public async Task<ActionResult<DesignCommentDto>> AddDesignComment(
        Guid caseId,
        Guid designId,
        [FromForm] string comment,
        IFormFile? referenceImage = null,
        CancellationToken ct = default)
    {
        await using var stream = referenceImage?.OpenReadStream();
        var created = await designs.AddDesignCommentFromLabAsync(caseId, designId, comment, stream, referenceImage?.FileName, referenceImage?.Length, ct);
        return Created(string.Empty, created);
    }

    [HttpGet("api/v1/cases/{caseId:guid}/designs/{designId:guid}/comments/{commentId:guid}/attachment")]
    [Authorize(Policy = PermissionPolicies.ProductionAccess)]
    public async Task<IActionResult> DownloadDesignCommentAttachment(Guid caseId, Guid designId, Guid commentId, CancellationToken ct) =>
        DesignFileResults.Download(this, await designs.DownloadDesignCommentAttachmentForLabAsync(caseId, designId, commentId, ct));

    // ---- Lab Case Messaging (Doctor Chat vs Internal Lab Notes) ----

    [HttpGet("api/v1/cases/{caseId:guid}/messages")]
    [Authorize(Policy = PermissionPolicies.ProductionAccess)]
    public async Task<ActionResult<IReadOnlyList<CaseMessageDto>>> ListCaseMessages(
        Guid caseId,
        [FromQuery] bool? internalOnly = null,
        CancellationToken ct = default) =>
        Ok(await designs.ListCaseMessagesForLabAsync(caseId, internalOnly, ct));

    [HttpPost("api/v1/cases/{caseId:guid}/messages")]
    [Authorize(Policy = PermissionPolicies.ProductionAccess)]
    [RequestSizeLimit(DesignFileResults.MaxUploadBytes)]
    public async Task<ActionResult<CaseMessageDto>> SendCaseMessage(
        Guid caseId,
        [FromForm] string? body,
        [FromForm] bool isInternalLabNote = false,
        IFormFile? attachment = null,
        CancellationToken ct = default)
    {
        await using var stream = attachment?.OpenReadStream();
        var created = await designs.SendCaseMessageFromLabAsync(caseId, body ?? string.Empty, isInternalLabNote, stream, attachment?.FileName, attachment?.Length, ct);
        return Created(string.Empty, created);
    }

    [HttpGet("api/v1/cases/{caseId:guid}/messages/{messageId:guid}/attachment")]
    [Authorize(Policy = PermissionPolicies.ProductionAccess)]
    public async Task<IActionResult> DownloadCaseMessageAttachment(Guid caseId, Guid messageId, CancellationToken ct) =>
        DesignFileResults.Download(this, await designs.DownloadCaseMessageAttachmentForLabAsync(caseId, messageId, ct));

    // ---- Doctor Portal Login & Unique Link Management ----

    [HttpGet("api/v1/doctors/{doctorId:guid}/portal-access")]
    [Authorize(Policy = PermissionPolicies.UserManagement)]
    public async Task<ActionResult<DoctorPortalAccessDto>> GetAccess(Guid doctorId, CancellationToken ct) =>
        Ok(await designs.GetPortalAccessAsync(doctorId, ct));

    [HttpPost("api/v1/doctors/{doctorId:guid}/portal-access")]
    [Authorize(Policy = PermissionPolicies.UserManagement)]
    public async Task<ActionResult<DoctorPortalAccessDto>> EnableAccess(Guid doctorId, [FromBody] EnableDoctorPortalRequest request, CancellationToken ct) =>
        Ok(await designs.EnablePortalAccessAsync(doctorId, request, ct));

    [HttpDelete("api/v1/doctors/{doctorId:guid}/portal-access")]
    [Authorize(Policy = PermissionPolicies.UserManagement)]
    public async Task<IActionResult> DisableAccess(Guid doctorId, CancellationToken ct)
    {
        await designs.DisablePortalAccessAsync(doctorId, ct);
        return NoContent();
    }

    [HttpGet("api/v1/doctors/{doctorId:guid}/portal-link")]
    [Authorize(Policy = PermissionPolicies.LabManagement)]
    public async Task<ActionResult<DoctorPortalLinkDto>> GetPortalLink(Guid doctorId, CancellationToken ct) =>
        Ok(await designs.GetPortalLinkAsync(doctorId, ct));

    [HttpPost("api/v1/doctors/{doctorId:guid}/portal-link")]
    [Authorize(Policy = PermissionPolicies.LabManagement)]
    public async Task<ActionResult<DoctorPortalLinkDto>> GeneratePortalLink(
        Guid doctorId,
        [FromBody] GeneratePortalLinkRequest? request,
        CancellationToken ct = default) =>
        Ok(await designs.GeneratePortalLinkAsync(doctorId, request ?? new GeneratePortalLinkRequest(), ct));

    [HttpDelete("api/v1/doctors/{doctorId:guid}/portal-link")]
    [Authorize(Policy = PermissionPolicies.LabManagement)]
    public async Task<IActionResult> RevokePortalLink(Guid doctorId, CancellationToken ct)
    {
        await designs.RevokePortalLinkAsync(doctorId, ct);
        return NoContent();
    }

    // ---- Doctor Portal Privacy & Capability Settings ----

    [HttpGet("api/v1/lab/portal-settings")]
    [Authorize(Policy = PermissionPolicies.LabManagement)]
    public async Task<ActionResult<DoctorPortalSettingsDto>> GetPortalSettings([FromQuery] Guid? doctorId = null, CancellationToken ct = default) =>
        Ok(await designs.GetPortalSettingsAsync(doctorId, ct));

    [HttpPut("api/v1/lab/portal-settings")]
    [Authorize(Policy = PermissionPolicies.LabManagement)]
    public async Task<ActionResult<DoctorPortalSettingsDto>> UpdatePortalSettings(
        [FromBody] DoctorPortalSettingsDto request,
        [FromQuery] Guid? doctorId = null,
        CancellationToken ct = default) =>
        Ok(await designs.UpdatePortalSettingsAsync(request, doctorId, ct));
}

/// <summary>Doctor portal: authenticated doctor's own dashboard, cases, timeline, messaging, and design approvals.</summary>
[ApiController]
[Route("api/v1/portal")]
[Authorize(Policy = PermissionPolicies.DoctorPortal)]
[Produces("application/json")]
public sealed class DoctorPortalController(IDoctorPortalService portal) : ControllerBase
{
    public sealed record ExchangeLinkRequest(string Token);

    /// <summary>Exchanges a unique Doctor Portal Link token for a strictly doctor-scoped JWT.</summary>
    [HttpPost("link/exchange")]
    [AllowAnonymous]
    [EnableRateLimiting("auth-strict")]
    public async Task<ActionResult<PortalLinkSessionDto>> ExchangeLink([FromBody] ExchangeLinkRequest request, CancellationToken ct) =>
        Ok(await portal.ExchangePortalLinkAsync(request.Token, ct));

    [HttpGet("dashboard")]
    public async Task<ActionResult<PortalDashboardDto>> Dashboard(CancellationToken ct) =>
        Ok(await portal.GetDashboardAsync(ct));

    [HttpGet("lab-logo")]
    public async Task<IActionResult> LabLogo(CancellationToken ct)
    {
        var asset = await portal.OpenLabLogoAsync(ct);
        if (asset is null) return NotFound();
        return File(asset.Value.Content, asset.Value.ContentType);
    }

    [HttpGet("cases")]
    public async Task<ActionResult<PagedResult<PortalCaseDto>>> MyCases([FromQuery] PortalCaseFilterQuery query, CancellationToken ct) =>
        Ok(await portal.ListMyCasesAsync(query, ct));

    [HttpGet("cases/{caseId:guid}")]
    public async Task<ActionResult<PortalCaseDetailDto>> CaseDetail(Guid caseId, CancellationToken ct) =>
        Ok(await portal.GetCaseDetailAsync(caseId, ct));

    [HttpGet("cases/{caseId:guid}/attachments/{attachmentId:guid}/download")]
    public async Task<IActionResult> DownloadCaseAttachment(Guid caseId, Guid attachmentId, CancellationToken ct) =>
        DesignFileResults.Download(this, await portal.DownloadCaseAttachmentAsync(caseId, attachmentId, ct));

    [HttpGet("cases/{caseId:guid}/designs")]
    public async Task<ActionResult<IReadOnlyList<CaseDesignDto>>> Designs(Guid caseId, CancellationToken ct) =>
        Ok(await portal.ListDesignsAsync(caseId, ct));

    [HttpPost("cases/{caseId:guid}/designs")]
    [RequestSizeLimit(DesignFileResults.MaxUploadBytes)]
    [RequestFormLimits(MultipartBodyLengthLimit = DesignFileResults.MaxUploadBytes)]
    public async Task<ActionResult<CaseDesignDto>> SendToLab(Guid caseId, IFormFile file, [FromForm] string? message, CancellationToken ct)
    {
        await using var stream = file.OpenReadStream();
        var created = await portal.UploadToLabAsync(caseId, file.FileName, stream, file.Length, message, ct);
        return Created($"/api/v1/portal/designs/{created.Id}/download", created);
    }

    [HttpGet("designs/{designId:guid}/download")]
    public async Task<IActionResult> Download(Guid designId, CancellationToken ct) =>
        DesignFileResults.Download(this, await portal.DownloadAsync(designId, ct));

    [HttpPost("designs/{designId:guid}/approve")]
    public async Task<ActionResult<CaseDesignDto>> Approve(Guid designId, CancellationToken ct) =>
        Ok(await portal.ApproveAsync(designId, ct));

    [HttpPost("designs/{designId:guid}/reject")]
    public async Task<ActionResult<CaseDesignDto>> Reject(Guid designId, [FromBody] RejectDesignRequest request, CancellationToken ct) =>
        Ok(await portal.RejectAsync(designId, request, ct));

    [HttpPost("designs/{designId:guid}/request-modification")]
    [RequestSizeLimit(DesignFileResults.MaxUploadBytes)]
    public async Task<ActionResult<CaseDesignDto>> RequestModification(
        Guid designId,
        [FromForm] string reason,
        IFormFile? referenceImage = null,
        CancellationToken ct = default)
    {
        await using var stream = referenceImage?.OpenReadStream();
        return Ok(await portal.RequestModificationAsync(designId, reason, stream, referenceImage?.FileName, referenceImage?.Length, ct));
    }

    [HttpPost("designs/{designId:guid}/comments")]
    [RequestSizeLimit(DesignFileResults.MaxUploadBytes)]
    public async Task<ActionResult<DesignCommentDto>> AddDesignComment(
        Guid designId,
        [FromForm] string comment,
        IFormFile? referenceImage = null,
        CancellationToken ct = default)
    {
        await using var stream = referenceImage?.OpenReadStream();
        var created = await portal.AddDesignCommentAsync(designId, comment, stream, referenceImage?.FileName, referenceImage?.Length, ct);
        return Created(string.Empty, created);
    }

    [HttpGet("designs/{designId:guid}/comments/{commentId:guid}/attachment")]
    public async Task<IActionResult> DownloadDesignCommentAttachment(Guid designId, Guid commentId, CancellationToken ct) =>
        DesignFileResults.Download(this, await portal.DownloadDesignCommentAttachmentAsync(designId, commentId, ct));

    [HttpGet("cases/{caseId:guid}/messages")]
    public async Task<ActionResult<IReadOnlyList<CaseMessageDto>>> ListMessages(Guid caseId, CancellationToken ct) =>
        Ok(await portal.ListMessagesAsync(caseId, ct));

    [HttpPost("cases/{caseId:guid}/messages")]
    [RequestSizeLimit(DesignFileResults.MaxUploadBytes)]
    public async Task<ActionResult<CaseMessageDto>> SendMessage(
        Guid caseId,
        [FromForm] string? body,
        IFormFile? attachment = null,
        CancellationToken ct = default)
    {
        await using var stream = attachment?.OpenReadStream();
        var created = await portal.SendMessageAsync(caseId, body ?? string.Empty, stream, attachment?.FileName, attachment?.Length, ct);
        return Created(string.Empty, created);
    }

    [HttpGet("cases/{caseId:guid}/messages/{messageId:guid}/attachment")]
    public async Task<IActionResult> DownloadMessageAttachment(Guid caseId, Guid messageId, CancellationToken ct) =>
        DesignFileResults.Download(this, await portal.DownloadMessageAttachmentAsync(caseId, messageId, ct));
}
