using Denttag.Api.Authorization;
using Denttag.Application.Accounting;
using Denttag.Application.Common;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Denttag.Api.Controllers;

/// <summary>Chart of accounts, cost centers, journal entries and account ledgers.</summary>
[ApiController]
[Route("api/v1/accounting")]
[Authorize(Policy = PermissionPolicies.FinanceAccess)]
[Produces("application/json")]
public sealed class GeneralLedgerController(
    IChartOfAccountsService accounts,
    ICostCenterService costCenters,
    IJournalService journals) : ControllerBase
{
    [HttpGet("accounts")]
    [ProducesResponseType(typeof(IReadOnlyList<LedgerAccountDto>), StatusCodes.Status200OK)]
    public async Task<ActionResult<IReadOnlyList<LedgerAccountDto>>> ListAccounts(CancellationToken ct) =>
        Ok(await accounts.ListAsync(ct));

    [HttpPost("accounts")]
    [ProducesResponseType(typeof(LedgerAccountDto), StatusCodes.Status201Created)]
    public async Task<ActionResult<LedgerAccountDto>> CreateAccount([FromBody] CreateLedgerAccountRequest request, CancellationToken ct)
    {
        var created = await accounts.CreateAsync(request, ct);
        return Created($"/api/v1/accounting/ledger/{created.Code}", created);
    }

    [HttpPut("accounts/{code}")]
    [ProducesResponseType(typeof(LedgerAccountDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<LedgerAccountDto>> UpdateAccount(string code, [FromBody] UpdateLedgerAccountRequest request, CancellationToken ct) =>
        Ok(await accounts.UpdateAsync(code, request, ct));

    [HttpGet("cost-centers")]
    [ProducesResponseType(typeof(IReadOnlyList<CostCenterDto>), StatusCodes.Status200OK)]
    public async Task<ActionResult<IReadOnlyList<CostCenterDto>>> ListCostCenters(CancellationToken ct) =>
        Ok(await costCenters.ListAsync(ct));

    [HttpPost("cost-centers")]
    [ProducesResponseType(typeof(CostCenterDto), StatusCodes.Status201Created)]
    public async Task<ActionResult<CostCenterDto>> CreateCostCenter([FromBody] UpsertCostCenterRequest request, CancellationToken ct)
    {
        var created = await costCenters.CreateAsync(request, ct);
        return Created($"/api/v1/accounting/cost-centers/{created.Id}", created);
    }

    [HttpPut("cost-centers/{id:guid}")]
    [ProducesResponseType(typeof(CostCenterDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<CostCenterDto>> UpdateCostCenter(Guid id, [FromBody] UpsertCostCenterRequest request, CancellationToken ct) =>
        Ok(await costCenters.UpdateAsync(id, request, ct));

    /// <summary>Revenue, expenses and net per cost center for lab-local days from..to (last 30 days by default).</summary>
    [HttpGet("cost-centers/report")]
    [ProducesResponseType(typeof(CostCenterReportDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<CostCenterReportDto>> CostCenterReport([FromQuery] DateOnly? from, [FromQuery] DateOnly? to, CancellationToken ct) =>
        Ok(await costCenters.GetReportAsync(from, to, ct));

    [HttpGet("journals")]
    [ProducesResponseType(typeof(PagedResult<JournalEntryDto>), StatusCodes.Status200OK)]
    public async Task<ActionResult<PagedResult<JournalEntryDto>>> ListJournals(
        [FromQuery] PagedQuery paging,
        [FromQuery] DateOnly? from,
        [FromQuery] DateOnly? to,
        [FromQuery] string? sourceType,
        [FromQuery] string? search,
        CancellationToken ct) =>
        Ok(await journals.ListAsync(paging, new JournalListQuery(from, to, sourceType, search), ct));

    [HttpGet("journals/{id:guid}")]
    [ProducesResponseType(typeof(JournalEntryDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<JournalEntryDto>> GetJournal(Guid id, CancellationToken ct) =>
        Ok(await journals.GetAsync(id, ct));

    /// <summary>Posts a manual journal entry. Debits must equal credits; the period lock applies.</summary>
    [HttpPost("journals")]
    [ProducesResponseType(typeof(JournalEntryDto), StatusCodes.Status201Created)]
    public async Task<ActionResult<JournalEntryDto>> CreateJournal([FromBody] CreateManualJournalRequest request, CancellationToken ct)
    {
        var created = await journals.CreateManualAsync(request, ct);
        return Created($"/api/v1/accounting/journals/{created.Id}", created);
    }

    /// <summary>Reverses a manual entry with an opposite entry dated today. System entries are reversed from their own screens.</summary>
    [HttpPost("journals/{id:guid}/reverse")]
    [ProducesResponseType(typeof(JournalEntryDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<JournalEntryDto>> ReverseJournal(Guid id, [FromBody] ReverseJournalRequest request, CancellationToken ct) =>
        Ok(await journals.ReverseManualAsync(id, request, ct));

    /// <summary>One account's movements, oldest first, with a running balance; drill-down from the trial balance.</summary>
    [HttpGet("ledger/{code}")]
    [ProducesResponseType(typeof(LedgerDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<LedgerDto>> Ledger(
        string code,
        [FromQuery] DateOnly? from,
        [FromQuery] DateOnly? to,
        [FromQuery] Guid? costCenterId,
        [FromQuery] PagedQuery paging,
        CancellationToken ct) =>
        Ok(await journals.GetLedgerAsync(code, from, to, costCenterId, paging, ct));
}
