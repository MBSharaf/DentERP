using Denttag.Api.Authorization;
using Denttag.Application.Accounting;
using Denttag.Application.Common;
using Denttag.Application.Dashboard;
using Denttag.Application.Invoices;
using Denttag.Domain.Entities;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Denttag.Api.Controllers;

[ApiController]
[Route("api/v1/invoices")]
[Authorize(Policy = PermissionPolicies.FinanceAccess)]
[Produces("application/json")]
public sealed class InvoicesController(
    IInvoiceService invoiceService,
    IDocumentExportService documentExport) : ControllerBase
{
    [HttpGet]
    [ProducesResponseType(typeof(PagedResult<InvoiceSummaryDto>), StatusCodes.Status200OK)]
    public async Task<ActionResult<PagedResult<InvoiceSummaryDto>>> List([FromQuery] InvoiceFilterQuery query, CancellationToken ct) =>
        Ok(await invoiceService.ListAsync(query, ct));

    [HttpGet("{id:guid}")]
    [ProducesResponseType(typeof(InvoiceDetailDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<InvoiceDetailDto>> GetById(Guid id, CancellationToken ct) =>
        Ok(await invoiceService.GetByIdAsync(id, ct));

    [HttpPost("single-case")]
    [ProducesResponseType(typeof(InvoiceDetailDto), StatusCodes.Status201Created)]
    public async Task<ActionResult<InvoiceDetailDto>> IssueSingleCase(
        [FromBody] IssueSingleCaseInvoiceRequest request,
        CancellationToken ct)
    {
        var created = await invoiceService.IssueSingleCaseAsync(request, ct);
        return Created($"/api/v1/invoices/{created.Id}", created);
    }

    [HttpPost("consolidated")]
    [ProducesResponseType(typeof(InvoiceDetailDto), StatusCodes.Status201Created)]
    public async Task<ActionResult<InvoiceDetailDto>> IssueConsolidated(
        [FromBody] IssueConsolidatedInvoiceRequest request,
        CancellationToken ct)
    {
        var created = await invoiceService.IssueConsolidatedAsync(request, ct);
        return Created($"/api/v1/invoices/{created.Id}", created);
    }

    [HttpPost("{id:guid}/void")]
    [ProducesResponseType(typeof(InvoiceDetailDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<InvoiceDetailDto>> Void(
        Guid id,
        [FromBody] VoidInvoiceRequest request,
        CancellationToken ct) =>
        Ok(await invoiceService.VoidAsync(id, request, ct));

    [HttpPost("{id:guid}/credit-note")]
    [ProducesResponseType(typeof(InvoiceDetailDto), StatusCodes.Status201Created)]
    public async Task<ActionResult<InvoiceDetailDto>> CreditNote(
        Guid id,
        [FromBody] VoidInvoiceRequest request,
        CancellationToken ct)
    {
        var cn = await invoiceService.IssueCreditNoteAsync(id, request, ct);
        return Created($"/api/v1/invoices/{cn.Id}", cn);
    }

    /// <summary>format=invoice (A4, default) or format=receipt (80mm, lists every case).</summary>
    [HttpGet("{id:guid}/pdf")]
    public async Task<IActionResult> DownloadPdf(
        Guid id,
        [FromQuery] string format = InvoicePdfFormats.Invoice,
        [FromQuery] string lang = "ar",
        CancellationToken ct = default)
    {
        var (bytes, fileName) = await documentExport.RenderInvoicePdfAsync(id, format, lang, ct);
        return File(bytes, "application/pdf", fileName);
    }

    [HttpGet("export-excel")]
    public async Task<IActionResult> ExportExcel(
        [FromQuery] DateTimeOffset? from,
        [FromQuery] DateTimeOffset? to,
        CancellationToken ct = default)
    {
        var (bytes, fileName) = await documentExport.ExportInvoicesExcelAsync(from, to, ct);
        return File(bytes, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", fileName);
    }
}

[ApiController]
[Route("api/v1/payments")]
[Authorize(Policy = PermissionPolicies.FinanceAccess)]
[Produces("application/json")]
public sealed class PaymentsController(IPaymentService paymentService) : ControllerBase
{
    [HttpGet]
    [ProducesResponseType(typeof(PagedResult<PaymentDto>), StatusCodes.Status200OK)]
    public async Task<ActionResult<PagedResult<PaymentDto>>> List(
        [FromQuery] PagedQuery query,
        [FromQuery] Guid? doctorId,
        CancellationToken ct) =>
        Ok(await paymentService.ListAsync(query, doctorId, ct));

    [HttpPost]
    [ProducesResponseType(typeof(PaymentDto), StatusCodes.Status201Created)]
    public async Task<ActionResult<PaymentDto>> Record([FromBody] RecordPaymentRequest request, CancellationToken ct)
    {
        var created = await paymentService.RecordAsync(request, ct);
        return Created($"/api/v1/payments/{created.Id}", created);
    }

    [HttpPost("{id:guid}/reverse")]
    [ProducesResponseType(typeof(PaymentDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<PaymentDto>> Reverse(Guid id, CancellationToken ct) =>
        Ok(await paymentService.ReverseAsync(id, ct));

    /// <summary>Post-dated cheques from doctors, soonest due first.</summary>
    [HttpGet("cheques")]
    [ProducesResponseType(typeof(PagedResult<PaymentDto>), StatusCodes.Status200OK)]
    public async Task<ActionResult<PagedResult<PaymentDto>>> Cheques(
        [FromQuery] PagedQuery query,
        [FromQuery] ChequeStatus? status,
        CancellationToken ct) =>
        Ok(await paymentService.ListChequesAsync(query, status, ct));

    /// <summary>The bank cleared the cheque: the amount moves from cheques under collection to the bank.</summary>
    [HttpPost("{id:guid}/cheque/clear")]
    [ProducesResponseType(typeof(PaymentDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<PaymentDto>> ClearCheque(Guid id, [FromBody] ClearChequeRequest request, CancellationToken ct) =>
        Ok(await paymentService.ClearChequeAsync(id, request, ct));

    /// <summary>The cheque bounced: the payment is undone and the doctor owes the amount again.</summary>
    [HttpPost("{id:guid}/cheque/bounce")]
    [ProducesResponseType(typeof(PaymentDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<PaymentDto>> BounceCheque(Guid id, CancellationToken ct) =>
        Ok(await paymentService.BounceChequeAsync(id, ct));
}

[ApiController]
[Route("api/v1/expenses")]
[Authorize(Policy = PermissionPolicies.FinanceAccess)]
[Produces("application/json")]
public sealed class ExpensesController(IExpenseService expenseService) : ControllerBase
{
    [HttpGet]
    [ProducesResponseType(typeof(PagedResult<ExpenseDto>), StatusCodes.Status200OK)]
    public async Task<ActionResult<PagedResult<ExpenseDto>>> List(
        [FromQuery] PagedQuery query,
        [FromQuery] ExpenseCategory? category,
        [FromQuery] DateTimeOffset? from,
        [FromQuery] DateTimeOffset? to,
        CancellationToken ct) =>
        Ok(await expenseService.ListAsync(query, category, from, to, ct));

    [HttpPost]
    [ProducesResponseType(typeof(ExpenseDto), StatusCodes.Status201Created)]
    public async Task<ActionResult<ExpenseDto>> Create([FromBody] UpsertExpenseRequest request, CancellationToken ct)
    {
        var created = await expenseService.CreateAsync(request, ct);
        return Created($"/api/v1/expenses/{created.Id}", created);
    }

    /// <summary>
    /// Reverses a wrong expense. It stays in the list marked reversed, and a journal entry dated today
    /// puts the money back, so the books of a closed day or period are never rewritten.
    /// </summary>
    [HttpPost("{id:guid}/reverse")]
    [ProducesResponseType(typeof(ExpenseDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<ExpenseDto>> Reverse(Guid id, [FromBody] ReverseExpenseRequest request, CancellationToken ct) =>
        Ok(await expenseService.ReverseAsync(id, request, ct));

    /// <summary>Older clients call DELETE; it reverses the expense without a reason.</summary>
    [HttpDelete("{id:guid}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> Delete(Guid id, CancellationToken ct)
    {
        await expenseService.ReverseAsync(id, new ReverseExpenseRequest(null), ct);
        return NoContent();
    }
}

[ApiController]
[Route("api/v1/accounting")]
[Authorize(Policy = PermissionPolicies.FinanceAccess)]
[Produces("application/json")]
public sealed class AccountingReportsController(
    IFinancialReportService reports,
    IDocumentExportService documentExport) : ControllerBase
{
    [HttpGet("pnl")]
    [ProducesResponseType(typeof(ProfitAndLossDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<ProfitAndLossDto>> ProfitAndLoss(
        [FromQuery] DateTimeOffset? from,
        [FromQuery] DateTimeOffset? to,
        CancellationToken ct) =>
        Ok(await reports.GetProfitAndLossAsync(from, to, ct));

    [HttpGet("aging-receivables")]
    [ProducesResponseType(typeof(AgingReceivablesDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<AgingReceivablesDto>> Aging(CancellationToken ct) =>
        Ok(await reports.GetAgingReceivablesAsync(ct));

    [HttpGet("trial-balance")]
    [ProducesResponseType(typeof(TrialBalanceDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<TrialBalanceDto>> TrialBalance(CancellationToken ct) =>
        Ok(await reports.GetTrialBalanceAsync(ct));

    [HttpGet("export-excel")]
    public async Task<IActionResult> ExportExcel(
        [FromQuery] DateTimeOffset? from,
        [FromQuery] DateTimeOffset? to,
        CancellationToken ct = default)
    {
        var (bytes, fileName) = await documentExport.ExportAccountingExcelAsync(from, to, ct);
        return File(bytes, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", fileName);
    }
}

[ApiController]
[Route("api/v1/dashboard")]
[Authorize]
[Produces("application/json")]
public sealed class DashboardController(IDashboardService dashboardService) : ControllerBase
{
    [HttpGet("executive")]
    [ProducesResponseType(typeof(ExecutiveDashboardDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<ExecutiveDashboardDto>> GetExecutive(
        [FromQuery] string period = "monthly",
        CancellationToken ct = default) =>
        Ok(await dashboardService.GetExecutiveDashboardAsync(period, ct));
}

[ApiController]
[Route("api/v1/accounting/period-lock")]
[Authorize(Policy = PermissionPolicies.FinanceAccess)]
[Produces("application/json")]
public sealed class PeriodLockController(IPeriodLockService periodLock) : ControllerBase
{
    [HttpGet]
    [ProducesResponseType(typeof(PeriodLockDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<PeriodLockDto>> Get(CancellationToken ct) =>
        Ok(await periodLock.GetAsync(ct));

    /// <summary>Locks the books through a past day, or reopens them with a null date. Owner only.</summary>
    [HttpPut]
    [Authorize(Policy = PermissionPolicies.LabOwnerOnly)]
    [ProducesResponseType(typeof(PeriodLockDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<PeriodLockDto>> Set([FromBody] SetPeriodLockRequest request, CancellationToken ct) =>
        Ok(await periodLock.SetAsync(request, ct));
}
