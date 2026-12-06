using Denttag.Api.Authorization;
using Denttag.Application.Common;
using Denttag.Application.Milling;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Denttag.Api.Controllers;

/// <summary>Milling block stock and case-to-block traceability.</summary>
[ApiController]
[Route("api/v1/milling")]
[Authorize]
[Produces("application/json")]
public sealed class MillingController(IMillingService milling) : ControllerBase
{
    [HttpGet("blocks")]
    [Authorize(Policy = PermissionPolicies.BlockLinking)]
    [ProducesResponseType(typeof(PagedResult<MillingBlockDto>), StatusCodes.Status200OK)]
    public async Task<ActionResult<PagedResult<MillingBlockDto>>> ListBlocks([FromQuery] MillingBlockQuery query, CancellationToken ct) =>
        Ok(await milling.ListBlocksAsync(query, ct));

    [HttpGet("blocks/{id:guid}")]
    [Authorize(Policy = PermissionPolicies.BlockLinking)]
    [ProducesResponseType(typeof(MillingBlockDto), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<MillingBlockDto>> GetBlock(Guid id, CancellationToken ct) =>
        Ok(await milling.GetBlockAsync(id, ct));

    [HttpPost("blocks")]
    [Authorize(Policy = PermissionPolicies.BlockManagement)]
    [ProducesResponseType(typeof(MillingBlockDto), StatusCodes.Status201Created)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    public async Task<ActionResult<MillingBlockDto>> CreateBlock([FromBody] CreateMillingBlockRequest request, CancellationToken ct)
    {
        var created = await milling.CreateBlockAsync(request, ct);
        return Created($"/api/v1/milling/blocks/{created.Id}", created);
    }

    [HttpPatch("blocks/{id:guid}/status")]
    [Authorize(Policy = PermissionPolicies.BlockManagement)]
    [ProducesResponseType(typeof(MillingBlockDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<MillingBlockDto>> UpdateStatus(Guid id, [FromBody] UpdateMillingBlockStatusRequest request, CancellationToken ct) =>
        Ok(await milling.UpdateStatusAsync(id, request, ct));

    [HttpGet("blocks/{id:guid}/cases")]
    [Authorize(Policy = PermissionPolicies.BlockLinking)]
    [ProducesResponseType(typeof(PagedResult<CaseBlockUsageDto>), StatusCodes.Status200OK)]
    public async Task<ActionResult<PagedResult<CaseBlockUsageDto>>> ListBlockCases(Guid id, [FromQuery] PagedQuery query, CancellationToken ct) =>
        Ok(await milling.ListBlockCasesAsync(id, query, ct));

    [HttpPost("blocks/{id:guid}/cases")]
    [Authorize(Policy = PermissionPolicies.BlockLinking)]
    [ProducesResponseType(typeof(CaseBlockUsageDto), StatusCodes.Status201Created)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    public async Task<ActionResult<CaseBlockUsageDto>> LinkCase(Guid id, [FromBody] LinkCaseToBlockRequest request, CancellationToken ct)
    {
        var usage = await milling.LinkCaseAsync(id, request, ct);
        return Created($"/api/v1/milling/cases/{usage.CaseId}/blocks", usage);
    }

    [HttpDelete("usages/{usageId:guid}")]
    [Authorize(Policy = PermissionPolicies.BlockManagement)]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> Unlink(Guid usageId, CancellationToken ct)
    {
        await milling.UnlinkAsync(usageId, ct);
        return NoContent();
    }

    /// <summary>Which blocks a case was milled from (shade, lot, supplier) — used when a restoration fractures.</summary>
    [HttpGet("cases/{caseId:guid}/blocks")]
    [Authorize(Policy = PermissionPolicies.ProductionAccess)]
    [ProducesResponseType(typeof(IReadOnlyList<CaseBlockUsageDto>), StatusCodes.Status200OK)]
    public async Task<ActionResult<IReadOnlyList<CaseBlockUsageDto>>> ListCaseBlocks(Guid caseId, CancellationToken ct) =>
        Ok(await milling.ListCaseBlocksAsync(caseId, ct));
}
