using DentERP.Api.Authorization;
using DentERP.Application.Eta;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace DentERP.Api.Controllers;

[ApiController]
[Route("api/v1/eta")]
[Authorize(Policy = PermissionPolicies.FinanceAccess)]
[Produces("application/json")]
public sealed class EtaController(IEtaService etaService) : ControllerBase
{
    [HttpGet("config")]
    [ProducesResponseType(typeof(EtaConfigDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<EtaConfigDto>> GetConfig(CancellationToken ct) =>
        Ok(await etaService.GetConfigAsync(ct));

    [HttpPut("config")]
    [Authorize(Policy = PermissionPolicies.LabOwnerOnly)]
    [ProducesResponseType(typeof(EtaConfigDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<EtaConfigDto>> UpdateConfig([FromBody] UpdateEtaConfigRequest request, CancellationToken ct) =>
        Ok(await etaService.UpdateConfigAsync(request, ct));

    [HttpGet("documents")]
    [ProducesResponseType(typeof(IReadOnlyList<EtaDocumentDto>), StatusCodes.Status200OK)]
    public async Task<ActionResult<IReadOnlyList<EtaDocumentDto>>> ListDocuments(CancellationToken ct) =>
        Ok(await etaService.ListDocumentsAsync(ct));

    [HttpPost("invoices/{invoiceId:guid}/prepare-canonical")]
    [ProducesResponseType(typeof(EtaPreparedCanonicalDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<EtaPreparedCanonicalDto>> PrepareCanonical(
        Guid invoiceId,
        [FromQuery] string? documentType = null,
        CancellationToken ct = default) =>
        Ok(await etaService.PrepareCanonicalAsync(invoiceId, documentType, ct));

    [HttpPost("invoices/{invoiceId:guid}/submit-signed")]
    [ProducesResponseType(typeof(EtaDocumentDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<EtaDocumentDto>> SubmitSigned(
        Guid invoiceId,
        [FromBody] SubmitSignedEtaRequest request,
        CancellationToken ct) =>
        Ok(await etaService.SubmitSignedAsync(invoiceId, request, ct));

    [HttpGet("documents/{id:guid}/status")]
    [ProducesResponseType(typeof(EtaDocumentDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<EtaDocumentDto>> GetStatus(Guid id, CancellationToken ct) =>
        Ok(await etaService.GetStatusAsync(id, ct));

    [HttpPost("documents/{id:guid}/cancel")]
    [ProducesResponseType(typeof(EtaDocumentDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<EtaDocumentDto>> Cancel(
        Guid id,
        [FromBody] CancelEtaRequest request,
        CancellationToken ct) =>
        Ok(await etaService.CancelDocumentAsync(id, request.Reason, ct));

    public sealed record CancelEtaRequest(string Reason);
}
