using Denttag.Api.Authorization;
using Denttag.Application.Accounting;
using Denttag.Application.Common;
using Denttag.Domain.Entities;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Denttag.Api.Controllers;

/// <summary>The lab's money accounts: balances, transfers between them, opening balances and the daily cash close.</summary>
[ApiController]
[Route("api/v1/treasury")]
[Authorize(Policy = PermissionPolicies.FinanceAccess)]
[Produces("application/json")]
public sealed class TreasuryController(ITreasuryService treasury) : ControllerBase
{
    [HttpGet]
    [ProducesResponseType(typeof(TreasuryOverviewDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<TreasuryOverviewDto>> Overview(CancellationToken ct) =>
        Ok(await treasury.GetOverviewAsync(ct));

    [HttpGet("movements")]
    [ProducesResponseType(typeof(PagedResult<TreasuryMovementDto>), StatusCodes.Status200OK)]
    public async Task<ActionResult<PagedResult<TreasuryMovementDto>>> Movements(
        [FromQuery] PagedQuery query, [FromQuery] TreasuryAccount? account, CancellationToken ct) =>
        Ok(await treasury.ListMovementsAsync(query, account, ct));

    [HttpPost("transfers")]
    [ProducesResponseType(typeof(TreasuryMovementDto), StatusCodes.Status201Created)]
    public async Task<ActionResult<TreasuryMovementDto>> Transfer([FromBody] TreasuryTransferRequest request, CancellationToken ct) =>
        StatusCode(StatusCodes.Status201Created, await treasury.TransferAsync(request, ct));

    [HttpGet("opening-balances")]
    [ProducesResponseType(typeof(OpeningBalancesDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<OpeningBalancesDto>> GetOpeningBalances(CancellationToken ct) =>
        Ok(await treasury.GetOpeningBalancesAsync(ct));

    /// <summary>Only the lab owner sets the balances brought over from before Denttag.</summary>
    [HttpPut("opening-balances")]
    [Authorize(Policy = PermissionPolicies.LabOwnerOnly)]
    [ProducesResponseType(typeof(OpeningBalancesDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<OpeningBalancesDto>> SetOpeningBalances([FromBody] OpeningBalancesRequest request, CancellationToken ct) =>
        Ok(await treasury.SetOpeningBalancesAsync(request, ct));

    [HttpGet("cash-day")]
    [ProducesResponseType(typeof(CashDayPreviewDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<CashDayPreviewDto>> CashDay([FromQuery] DateOnly? date, CancellationToken ct) =>
        Ok(await treasury.PreviewCashDayAsync(date ?? LabClock.Today(), ct));

    [HttpPost("cash-closes")]
    [ProducesResponseType(typeof(CashCloseDto), StatusCodes.Status201Created)]
    public async Task<ActionResult<CashCloseDto>> CloseCashDay([FromBody] CloseCashDayRequest request, CancellationToken ct) =>
        StatusCode(StatusCodes.Status201Created, await treasury.CloseCashDayAsync(request, ct));

    [HttpGet("cash-closes")]
    [ProducesResponseType(typeof(PagedResult<CashCloseDto>), StatusCodes.Status200OK)]
    public async Task<ActionResult<PagedResult<CashCloseDto>>> CashCloses([FromQuery] PagedQuery query, CancellationToken ct) =>
        Ok(await treasury.ListCashClosesAsync(query, ct));
}
