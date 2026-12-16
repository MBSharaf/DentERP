using Denttag.Api.Authorization;
using Denttag.Application.Cases;
using Denttag.Application.Common;
using Denttag.Application.Invoices;
using Denttag.Domain.Entities;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Denttag.Api.Controllers;

[ApiController]
[Route("api/v1/cases")]
[Authorize]
[Produces("application/json")]
public sealed class CasesController(
    ICaseService caseService,
    ICaseAttachmentService attachmentService,
    IDocumentExportService documentExport,
    IAuthorizationService authorization) : ControllerBase
{
    [HttpGet]
    [ProducesResponseType(typeof(PagedResult<CaseSummaryDto>), StatusCodes.Status200OK)]
    public async Task<ActionResult<PagedResult<CaseSummaryDto>>> List([FromQuery] CaseFilterQuery query, CancellationToken ct) =>
        Ok(await caseService.ListAsync(query, ct));

    [HttpGet("search")]
    [ProducesResponseType(typeof(GlobalSearchResultDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<GlobalSearchResultDto>> Search([FromQuery] string q, CancellationToken ct) =>
        Ok(await caseService.GlobalSearchAsync(q, ct));

    [HttpGet("lab-stages")]
    [ProducesResponseType(typeof(IReadOnlyList<LabProductionStageDto>), StatusCodes.Status200OK)]
    public async Task<ActionResult<IReadOnlyList<LabProductionStageDto>>> ListLabStages(CancellationToken ct) =>
        Ok(await caseService.ListLabStagesAsync(ct));

    [HttpPost("lab-stages")]
    [Authorize(Policy = PermissionPolicies.CaseIntake)]
    [ProducesResponseType(typeof(LabProductionStageDto), StatusCodes.Status201Created)]
    public async Task<ActionResult<LabProductionStageDto>> CreateLabStage(
        [FromBody] CreateLabProductionStageRequest request,
        CancellationToken ct)
    {
        var created = await caseService.CreateLabStageAsync(request, ct);
        return Created($"/api/v1/cases/lab-stages/{created.Id}", created);
    }

    [HttpDelete("lab-stages/{stageId:guid}")]
    [Authorize(Policy = PermissionPolicies.LabManagement)]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> DeleteLabStage(Guid stageId, CancellationToken ct)
    {
        await caseService.DeleteLabStageAsync(stageId, ct);
        return NoContent();
    }

    [HttpGet("try-ins")]
    [ProducesResponseType(typeof(TryInDashboardDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<TryInDashboardDto>> ListTryIns([FromQuery] TryInFilterQuery query, CancellationToken ct) =>
        Ok(await caseService.ListTryInsAsync(query, ct));

    [HttpPost("{id:guid}/try-in/send")]
    [Authorize(Policy = PermissionPolicies.ProductionAccess)]
    [ProducesResponseType(typeof(CaseDetailDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<CaseDetailDto>> SendForTryIn(Guid id, [FromBody] SendCaseForTryInRequest request, CancellationToken ct) =>
        Ok(await caseService.SendForTryInAsync(id, request, ct));

    [HttpPost("{id:guid}/try-in/return")]
    [Authorize(Policy = PermissionPolicies.ProductionAccess)]
    [ProducesResponseType(typeof(CaseDetailDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<CaseDetailDto>> ReturnFromTryIn(Guid id, [FromBody] ReturnCaseFromTryInRequest request, CancellationToken ct) =>
        Ok(await caseService.ReturnFromTryInAsync(id, request, ct));

    [HttpGet("{id:guid}")]
    [ProducesResponseType(typeof(CaseDetailDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<CaseDetailDto>> GetById(Guid id, CancellationToken ct) =>
        Ok(await caseService.GetByIdAsync(id, ct));

    [HttpGet("by-number/{*caseNumber}")]
    [ProducesResponseType(typeof(CaseDetailDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<CaseDetailDto>> GetByNumber(string caseNumber, CancellationToken ct) =>
        Ok(await caseService.GetByNumberAsync(Uri.UnescapeDataString(caseNumber), ct));

    [HttpPost]
    [Authorize(Policy = PermissionPolicies.CaseIntake)]
    [ProducesResponseType(typeof(CaseDetailDto), StatusCodes.Status201Created)]
    public async Task<ActionResult<CaseDetailDto>> Create([FromBody] CreateCaseRequest request, CancellationToken ct)
    {
        // Registering a case and choosing who works on it are separate permissions.
        if (request.InitialTechnicianId is { } techId && techId != Guid.Empty
            && !(await authorization.AuthorizeAsync(User, PermissionPolicies.StageAssignment)).Succeeded)
        {
            return Forbid();
        }

        var created = await caseService.CreateAsync(request, ct);
        return Created($"/api/v1/cases/{created.Id}", created);
    }

    [HttpPut("{id:guid}")]
    [Authorize(Policy = PermissionPolicies.CaseEdit)]
    [ProducesResponseType(typeof(CaseDetailDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<CaseDetailDto>> Update(Guid id, [FromBody] UpdateCaseRequest request, CancellationToken ct) =>
        Ok(await caseService.UpdateAsync(id, request, ct));

    [HttpPatch("{id:guid}/shade-diagram")]
    [Authorize(Policy = PermissionPolicies.ProductionAccess)]
    [ProducesResponseType(typeof(CaseDetailDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<CaseDetailDto>> UpdateShadeDiagram(
        Guid id,
        [FromBody] UpdateShadeDiagramRequest request,
        CancellationToken ct) =>
        Ok(await caseService.UpdateShadeDiagramAsync(id, request, ct));

    [HttpPatch("{id:guid}/stages/{stageId:guid}")]
    [Authorize(Policy = PermissionPolicies.ProductionAccess)]
    [ProducesResponseType(typeof(CaseDetailDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<CaseDetailDto>> UpdateStage(
        Guid id,
        Guid stageId,
        [FromBody] UpdateCaseStageRequest request,
        CancellationToken ct) =>
        Ok(await caseService.UpdateStageAsync(id, stageId, request, ct));

    [HttpPatch("{id:guid}/stages/{stageId:guid}/assign")]
    [Authorize(Policy = PermissionPolicies.StageAssignment)]
    [ProducesResponseType(typeof(CaseDetailDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<CaseDetailDto>> AssignStage(
        Guid id,
        Guid stageId,
        [FromBody] AssignStageRequest request,
        CancellationToken ct) =>
        Ok(await caseService.AssignStageAsync(id, stageId, request, ct));

    [HttpPatch("{id:guid}/move-stage")]
    [Authorize(Policy = PermissionPolicies.StageAssignment)]
    [ProducesResponseType(typeof(CaseDetailDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<CaseDetailDto>> MoveStage(
        Guid id,
        [FromBody] MoveCaseStageRequest request,
        CancellationToken ct) =>
        Ok(await caseService.MoveStageAsync(id, request, ct));

    [HttpPost("{id:guid}/remake")]
    [Authorize(Policy = PermissionPolicies.CaseIntake)]
    [ProducesResponseType(typeof(CaseDetailDto), StatusCodes.Status201Created)]
    public async Task<ActionResult<CaseDetailDto>> Remake(
        Guid id,
        [FromBody] CreateRemakeRequest request,
        CancellationToken ct)
    {
        var remake = await caseService.CreateRemakeAsync(id, request, ct);
        return Created($"/api/v1/cases/{remake.Id}", remake);
    }

    [HttpPatch("{id:guid}/delivery")]
    [Authorize(Policy = PermissionPolicies.ProductionAccess)]
    [ProducesResponseType(typeof(CaseDetailDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<CaseDetailDto>> MarkDelivered(
        Guid id,
        [FromBody] DeliveryNoteRequest? request,
        CancellationToken ct) =>
        Ok(await caseService.MarkDeliveredAsync(id, request?.Note, ct));

    [HttpDelete("{id:guid}")]
    [Authorize(Policy = PermissionPolicies.CaseDelete)]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> Delete(Guid id, CancellationToken ct)
    {
        await caseService.DeleteAsync(id, ct);
        return NoContent();
    }

    // ---- Case Attachments (Phase 4) ----

    [HttpGet("{id:guid}/attachments")]
    [ProducesResponseType(typeof(IReadOnlyList<CaseAttachmentDto>), StatusCodes.Status200OK)]
    public async Task<ActionResult<IReadOnlyList<CaseAttachmentDto>>> ListAttachments(Guid id, CancellationToken ct) =>
        Ok(await attachmentService.ListAsync(id, ct));

    [HttpPost("{id:guid}/attachments")]
    [Authorize(Policy = PermissionPolicies.ProductionAccess)]
    [RequestSizeLimit(55_000_000)]
    [RequestFormLimits(MultipartBodyLengthLimit = 55_000_000)]
    [ProducesResponseType(typeof(CaseAttachmentDto), StatusCodes.Status201Created)]
    public async Task<ActionResult<CaseAttachmentDto>> UploadAttachment(
        Guid id,
        IFormFile file,
        [FromForm] AttachmentCategory category = AttachmentCategory.IntraoralScan,
        [FromForm] ProductionStage? stage = null,
        [FromForm] string? caption = null,
        CancellationToken ct = default)
    {
        await using var stream = file.OpenReadStream();
        var uploaded = await attachmentService.UploadAsync(id, file.FileName, stream, file.Length, category, stage, caption, ct);
        return Created($"/api/v1/cases/{id}/attachments/{uploaded.Id}/download", uploaded);
    }

    [HttpGet("{id:guid}/attachments/{attachmentId:guid}/download")]
    public async Task<IActionResult> DownloadAttachment(Guid id, Guid attachmentId, CancellationToken ct)
    {
        var (stream, contentType, fileName) = await attachmentService.DownloadAsync(id, attachmentId, ct);
        return File(stream, contentType, fileName, enableRangeProcessing: true);
    }

    [HttpDelete("{id:guid}/attachments/{attachmentId:guid}")]
    [Authorize(Policy = PermissionPolicies.CaseIntake)]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> DeleteAttachment(Guid id, Guid attachmentId, CancellationToken ct)
    {
        await attachmentService.DeleteAsync(id, attachmentId, ct);
        return NoContent();
    }

    [HttpGet("{id:guid}/job-ticket.pdf")]
    public async Task<IActionResult> DownloadJobTicket(Guid id, [FromQuery] string lang = "ar", CancellationToken ct = default)
    {
        var (bytes, fileName) = await documentExport.RenderCaseJobTicketPdfAsync(id, lang, ct);
        return File(bytes, "application/pdf", fileName);
    }

    [HttpGet("{id:guid}/receipt.pdf")]
    public async Task<IActionResult> DownloadCaseReceipt(Guid id, [FromQuery] string lang = "ar", CancellationToken ct = default)
    {
        await caseService.GetByIdAsync(id, ct); // 404s for staff limited to their own cases
        var (bytes, fileName) = await documentExport.RenderCaseReceiptPdfAsync(id, lang, ct);
        return File(bytes, "application/pdf", fileName);
    }

    public sealed record DeliveryNoteRequest(string? Note);
}
