using Denttag.Api.Authorization;
using Denttag.Application.Accounting;
using Denttag.Application.Common;
using Denttag.Application.Doctors;
using Denttag.Application.Invoices;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Denttag.Api.Controllers;

[ApiController]
[Route("api/v1/doctors")]
[Authorize]
[Produces("application/json")]
public sealed class DoctorsController(
    IDoctorService doctorService,
    IDocumentExportService documentExport,
    IFinancialReportService financialReports) : ControllerBase
{
    [HttpGet]
    [ProducesResponseType(typeof(PagedResult<DoctorSummaryDto>), StatusCodes.Status200OK)]
    public async Task<ActionResult<PagedResult<DoctorSummaryDto>>> List(
        [FromQuery] PagedQuery query,
        [FromQuery] string? search,
        [FromQuery] bool includeArchived = false,
        CancellationToken ct = default) =>
        Ok(await doctorService.ListAsync(query, search, includeArchived, ct));

    [HttpGet("{id:guid}")]
    [ProducesResponseType(typeof(DoctorDetailDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<DoctorDetailDto>> GetById(Guid id, CancellationToken ct) =>
        Ok(await doctorService.GetByIdAsync(id, ct));

    [HttpGet("by-code/{*code}")]
    [ProducesResponseType(typeof(DoctorDetailDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<DoctorDetailDto>> GetByCode(string code, CancellationToken ct) =>
        Ok(await doctorService.GetByCodeAsync(Uri.UnescapeDataString(code), ct));

    [HttpPost]
    [Authorize(Policy = PermissionPolicies.CaseIntake)]
    [ProducesResponseType(typeof(DoctorDetailDto), StatusCodes.Status201Created)]
    public async Task<ActionResult<DoctorDetailDto>> Create([FromBody] UpsertDoctorRequest request, CancellationToken ct)
    {
        var created = await doctorService.CreateAsync(request, ct);
        return Created($"/api/v1/doctors/{created.Id}", created);
    }

    [HttpPut("{id:guid}")]
    [Authorize(Policy = PermissionPolicies.LabManagement)]
    [ProducesResponseType(typeof(DoctorDetailDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<DoctorDetailDto>> Update(Guid id, [FromBody] UpsertDoctorRequest request, CancellationToken ct) =>
        Ok(await doctorService.UpdateAsync(id, request, ct));

    [HttpDelete("{id:guid}")]
    [Authorize(Policy = PermissionPolicies.LabManagement)]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> Delete(Guid id, CancellationToken ct)
    {
        await doctorService.DeleteAsync(id, ct);
        return NoContent();
    }

    [HttpPost("{id:guid}/clinics")]
    [Authorize(Policy = PermissionPolicies.CaseIntake)]
    [ProducesResponseType(typeof(DoctorClinicDto), StatusCodes.Status201Created)]
    public async Task<ActionResult<DoctorClinicDto>> AddClinic(
        Guid id,
        [FromBody] UpsertDoctorClinicRequest request,
        CancellationToken ct)
    {
        var created = await doctorService.AddClinicAsync(id, request, ct);
        return Created($"/api/v1/doctors/{id}/clinics/{created.Id}", created);
    }

    [HttpDelete("{id:guid}/clinics/{clinicId:guid}")]
    [Authorize(Policy = PermissionPolicies.LabManagement)]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> DeleteClinic(Guid id, Guid clinicId, CancellationToken ct)
    {
        await doctorService.DeleteClinicAsync(id, clinicId, ct);
        return NoContent();
    }

    [HttpGet("{id:guid}/prices")]
    [ProducesResponseType(typeof(IReadOnlyList<DoctorServicePriceDto>), StatusCodes.Status200OK)]
    public async Task<ActionResult<IReadOnlyList<DoctorServicePriceDto>>> GetPrices(Guid id, CancellationToken ct) =>
        Ok(await doctorService.GetPriceListAsync(id, ct));

    [HttpPut("{id:guid}/prices")]
    [Authorize(Policy = PermissionPolicies.LabManagement)]
    [ProducesResponseType(typeof(IReadOnlyList<DoctorServicePriceDto>), StatusCodes.Status200OK)]
    public async Task<ActionResult<IReadOnlyList<DoctorServicePriceDto>>> SetPrices(
        Guid id,
        [FromBody] SetDoctorPricesRequest request,
        CancellationToken ct) =>
        Ok(await doctorService.SetPriceListAsync(id, request, ct));

    /// <summary>Every doctor with case counts and balances, plus a sheet of all clinic branches.</summary>
    [HttpGet("export-excel")]
    [Authorize(Policy = PermissionPolicies.FinanceAccess)]
    public async Task<IActionResult> ExportDoctorsExcel([FromQuery] bool includeArchived = false, CancellationToken ct = default)
    {
        var (bytes, fileName) = await documentExport.ExportDoctorsExcelAsync(includeArchived, ct);
        return File(bytes, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", fileName);
    }

    [HttpGet("{id:guid}/cases/export-excel")]
    [Authorize(Policy = PermissionPolicies.FinanceAccess)]
    public async Task<IActionResult> ExportCasesExcel(
        Guid id,
        [FromQuery] DateTimeOffset? fromDate,
        [FromQuery] DateTimeOffset? toDate,
        [FromQuery] string? billingState,
        [FromQuery] string lang = "ar",
        CancellationToken ct = default)
    {
        var (bytes, fileName) = await documentExport.ExportDoctorCasesExcelAsync(id, fromDate, toDate, billingState, lang, ct);
        return File(bytes, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", fileName);
    }

    [HttpGet("{id:guid}/statement")]
    [Authorize(Policy = PermissionPolicies.FinanceAccess)]
    [ProducesResponseType(typeof(DoctorStatementDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<DoctorStatementDto>> GetStatement(
        Guid id,
        [FromQuery] DateTimeOffset? from,
        [FromQuery] DateTimeOffset? to,
        CancellationToken ct) =>
        Ok(await financialReports.GetDoctorStatementAsync(id, from, to, ct));
}
