using Denttag.Api.Authorization;
using Denttag.Application.Cases;
using Denttag.Application.Remakes;
using Denttag.Domain.Entities;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Denttag.Api.Controllers;

[ApiController]
[Route("api/v1/remakes")]
[Authorize]
[Produces("application/json")]
public sealed class RemakesController(IRemakeService remakes) : ControllerBase
{
    [HttpGet]
    [Authorize(Policy = PermissionPolicies.ProductionAccess)]
    public async Task<ActionResult<IReadOnlyList<RemakeListItemDto>>> List(
        [FromQuery] DateTimeOffset? fromUtc = null,
        [FromQuery] DateTimeOffset? toUtc = null,
        [FromQuery] Guid? technicianId = null,
        [FromQuery] Guid? departmentId = null,
        [FromQuery] Guid? doctorId = null,
        [FromQuery] RemakeFaultParty? faultParty = null,
        [FromQuery] RemakePaymentType? paymentType = null,
        CancellationToken ct = default) =>
        Ok(await remakes.ListRemakesAsync(fromUtc, toUtc, technicianId, departmentId, doctorId, faultParty, paymentType, ct));

    [HttpPost("/api/v1/cases/{caseId:guid}/advanced-remake")]
    [Authorize(Policy = PermissionPolicies.CaseIntake)]
    public async Task<ActionResult<CaseDetailDto>> CreateAdvancedRemake(
        Guid caseId,
        [FromBody] AdvancedCreateRemakeRequest request,
        CancellationToken ct)
    {
        var created = await remakes.CreateAdvancedRemakeAsync(caseId, request, ct);
        return Created($"/api/v1/cases/{created.Id}", created);
    }

    [HttpGet("reports")]
    [Authorize(Policy = PermissionPolicies.LabManagement)]
    public async Task<ActionResult<RemakeReportDto>> Report(
        [FromQuery] DateTimeOffset? fromUtc = null,
        [FromQuery] DateTimeOffset? toUtc = null,
        CancellationToken ct = default) =>
        Ok(await remakes.GetReportAsync(fromUtc, toUtc, ct));

    [HttpGet("reasons")]
    [Authorize(Policy = PermissionPolicies.ProductionAccess)]
    public async Task<ActionResult<IReadOnlyList<RemakeReasonOptionDto>>> ListReasons(
        [FromQuery] bool includeInactive = false,
        CancellationToken ct = default) =>
        Ok(await remakes.ListReasonsAsync(includeInactive, ct));

    [HttpPost("reasons")]
    [Authorize(Policy = PermissionPolicies.LabManagement)]
    public async Task<ActionResult<RemakeReasonOptionDto>> CreateReason([FromBody] UpsertRemakeReasonRequest request, CancellationToken ct) =>
        Created(string.Empty, await remakes.UpsertReasonAsync(null, request, ct));

    [HttpPut("reasons/{id:guid}")]
    [Authorize(Policy = PermissionPolicies.LabManagement)]
    public async Task<ActionResult<RemakeReasonOptionDto>> UpdateReason(Guid id, [FromBody] UpsertRemakeReasonRequest request, CancellationToken ct) =>
        Ok(await remakes.UpsertReasonAsync(id, request, ct));

    [HttpDelete("reasons/{id:guid}")]
    [Authorize(Policy = PermissionPolicies.LabManagement)]
    public async Task<IActionResult> DeleteReason(Guid id, CancellationToken ct)
    {
        await remakes.DeleteReasonAsync(id, ct);
        return NoContent();
    }
}
