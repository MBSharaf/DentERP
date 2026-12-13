using Denttag.Api.Authorization;
using Denttag.Application.Accounting;
using Denttag.Application.Common;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Denttag.Api.Controllers;

/// <summary>Fixed assets and depreciation.</summary>
[ApiController]
[Route("api/v1/fixed-assets")]
[Authorize(Policy = PermissionPolicies.FinanceAccess)]
[Produces("application/json")]
public sealed class FixedAssetsController(IFixedAssetService assets) : ControllerBase
{
    [HttpGet]
    [ProducesResponseType(typeof(PagedResult<FixedAssetDto>), StatusCodes.Status200OK)]
    public async Task<ActionResult<PagedResult<FixedAssetDto>>> List([FromQuery] PagedQuery query, [FromQuery] bool includeDisposed, CancellationToken ct) =>
        Ok(await assets.ListAsync(query, includeDisposed, ct));

    [HttpPost]
    [ProducesResponseType(typeof(FixedAssetDto), StatusCodes.Status201Created)]
    public async Task<ActionResult<FixedAssetDto>> Create([FromBody] CreateFixedAssetRequest request, CancellationToken ct)
    {
        var created = await assets.CreateAsync(request, ct);
        return Created($"/api/v1/fixed-assets/{created.Id}", created);
    }

    /// <summary>Posts monthly depreciation for every active asset up to the month of throughDate.</summary>
    [HttpPost("depreciation")]
    [ProducesResponseType(typeof(DepreciationRunDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<DepreciationRunDto>> RunDepreciation([FromBody] RunDepreciationRequest request, CancellationToken ct) =>
        Ok(await assets.RunDepreciationAsync(request, ct));

    [HttpPost("{id:guid}/dispose")]
    [ProducesResponseType(typeof(FixedAssetDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<FixedAssetDto>> Dispose(Guid id, [FromBody] DisposeFixedAssetRequest request, CancellationToken ct) =>
        Ok(await assets.DisposeAsync(id, request, ct));
}

/// <summary>Balance sheet and year-end close.</summary>
[ApiController]
[Route("api/v1/accounting")]
[Authorize(Policy = PermissionPolicies.FinanceAccess)]
[Produces("application/json")]
public sealed class FinancialStatementsController(IFinancialStatementService statements) : ControllerBase
{
    /// <summary>Assets, liabilities and equity at the end of a lab-local day (today by default).</summary>
    [HttpGet("balance-sheet")]
    [ProducesResponseType(typeof(BalanceSheetDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<BalanceSheetDto>> BalanceSheet([FromQuery] DateOnly? asOf, CancellationToken ct) =>
        Ok(await statements.GetBalanceSheetAsync(asOf, ct));

    [HttpGet("year-close")]
    [ProducesResponseType(typeof(IReadOnlyList<ClosedYearDto>), StatusCodes.Status200OK)]
    public async Task<ActionResult<IReadOnlyList<ClosedYearDto>>> ClosedYears(CancellationToken ct) =>
        Ok(await statements.ListClosedYearsAsync(ct));

    /// <summary>Closes a finished year into retained earnings. Lab owner only.</summary>
    [HttpPost("year-close")]
    [Authorize(Policy = PermissionPolicies.LabOwnerOnly)]
    [ProducesResponseType(typeof(ClosedYearDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<ClosedYearDto>> CloseYear([FromBody] CloseYearRequest request, CancellationToken ct) =>
        Ok(await statements.CloseYearAsync(request, ct));
}
