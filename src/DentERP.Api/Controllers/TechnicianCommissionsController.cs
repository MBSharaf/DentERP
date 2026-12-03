using DentERP.Api.Authorization;
using DentERP.Application.Staff;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace DentERP.Api.Controllers;

[ApiController]
[Route("api/v1/lab/technician-commissions")]
[Authorize(Policy = PermissionPolicies.FinanceAccess)]
[Produces("application/json")]
public sealed class TechnicianCommissionsController(ITechnicianCommissionService commissions) : ControllerBase
{
    [HttpGet("configs")]
    [ProducesResponseType(typeof(IReadOnlyList<TechnicianCompensationConfigDto>), StatusCodes.Status200OK)]
    public async Task<ActionResult<IReadOnlyList<TechnicianCompensationConfigDto>>> ListConfigs(CancellationToken ct) =>
        Ok(await commissions.ListConfigsAsync(ct));

    [HttpPut("configs/{technicianUserId:guid}")]
    [Authorize(Policy = PermissionPolicies.LabManagement)]
    [ProducesResponseType(typeof(TechnicianCompensationConfigDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<TechnicianCompensationConfigDto>> UpsertConfig(
        Guid technicianUserId,
        [FromBody] UpsertTechnicianCompensationRequest request,
        CancellationToken ct) =>
        Ok(await commissions.UpsertConfigAsync(technicianUserId, request, ct));

    [HttpGet("report")]
    [ProducesResponseType(typeof(TechnicianProductivityReportDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<TechnicianProductivityReportDto>> GetReport(
        [FromQuery] DateTimeOffset? fromUtc,
        [FromQuery] DateTimeOffset? toUtc,
        CancellationToken ct) =>
        Ok(await commissions.GetReportAsync(fromUtc, toUtc, ct));

    [HttpPost("post-expense")]
    [Authorize(Policy = PermissionPolicies.LabManagement)]
    [ProducesResponseType(typeof(TechnicianSettlementDto), StatusCodes.Status201Created)]
    public async Task<ActionResult<TechnicianSettlementDto>> PostExpense(
        [FromBody] PostTechnicianSettlementRequest request,
        CancellationToken ct)
    {
        var settled = await commissions.PostSettlementToExpensesAsync(request, ct);
        return Created($"/api/v1/lab/technician-commissions/report", settled);
    }

    [HttpGet("export-excel")]
    public async Task<IActionResult> ExportExcel(
        [FromQuery] DateTimeOffset? fromUtc,
        [FromQuery] DateTimeOffset? toUtc,
        CancellationToken ct)
    {
        var (bytes, fileName) = await commissions.ExportReportExcelAsync(fromUtc, toUtc, ct);
        return File(bytes, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", fileName);
    }
}
