using System.Text.Json;
using Denttag.Api.Authorization;
using Denttag.Application.DataTransfer;
using Denttag.Application.Jobs;
using Denttag.Domain.Exceptions;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Denttag.Api.Controllers;

[ApiController]
[Route("api/v1/data-transfer")]
[Authorize]
public sealed class DataTransferController(
    IDataTransferService dataTransfer,
    IBackgroundJobQueue backgroundJobs) : ControllerBase
{
    private static readonly JsonSerializerOptions JsonOpts = new(JsonSerializerDefaults.Web);

    [HttpPost("doctors/preview")]
    [Authorize(Policy = PermissionPolicies.LabManagement)]
    [RequestSizeLimit(10_485_760)]
    [ProducesResponseType(typeof(CsvPreviewResponse), StatusCodes.Status200OK)]
    public ActionResult<CsvPreviewResponse> PreviewDoctorsCsv(IFormFile file)
    {
        ValidateCsvUpload(file);
        using var stream = file.OpenReadStream();
        return Ok(dataTransfer.PreviewDoctorCsv(stream));
    }

    [HttpPost("doctors/validate")]
    [Authorize(Policy = PermissionPolicies.LabManagement)]
    [RequestSizeLimit(10_485_760)]
    [ProducesResponseType(typeof(DoctorImportValidationSummary), StatusCodes.Status200OK)]
    public async Task<ActionResult<DoctorImportValidationSummary>> ValidateDoctorsCsv(
        IFormFile file,
        [FromForm] string mappingJson,
        CancellationToken ct)
    {
        ValidateCsvUpload(file);
        var mapping = DeserializeMapping(mappingJson);
        await using var stream = file.OpenReadStream();
        return Ok(await dataTransfer.ValidateDoctorCsvAsync(stream, mapping, ct));
    }

    [HttpPost("doctors/import")]
    [Authorize(Policy = PermissionPolicies.LabManagement)]
    [RequestSizeLimit(10_485_760)]
    [ProducesResponseType(typeof(DoctorImportResultDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<DoctorImportResultDto>> ImportDoctorsCsv(
        IFormFile file,
        [FromForm] string mappingJson,
        [FromForm] DuplicateHandlingMode duplicateMode = DuplicateHandlingMode.Skip,
        CancellationToken ct = default)
    {
        ValidateCsvUpload(file);
        var mapping = DeserializeMapping(mappingJson);
        await using var stream = file.OpenReadStream();
        return Ok(await dataTransfer.ExecuteDoctorCsvImportAsync(stream, mapping, duplicateMode, ct));
    }

    [HttpGet("export")]
    [Authorize(Roles = "LabOwner,LabManager,Supervisor,Accountant,Receptionist,Technician,DataEntry,Milling,Courier")]
    public async Task<IActionResult> ExportEntity(
        [FromQuery] string entity,
        [FromQuery] string format = "csv",
        [FromQuery] DateTimeOffset? fromDate = null,
        [FromQuery] DateTimeOffset? toDate = null,
        [FromQuery] string? status = null,
        CancellationToken ct = default)
    {
        var result = await dataTransfer.ExportEntityAsync(
            new DataExportRequest(entity, format, fromDate, toDate, status), ct);
        return File(result.Bytes, result.ContentType, result.FileName);
    }

    [HttpGet("full-tenant-zip")]
    [Authorize(Policy = PermissionPolicies.LabOwnerOnly)]
    public async Task<IActionResult> ExportFullTenantZip(CancellationToken ct)
    {
        var result = await dataTransfer.ExportFullTenantZipAsync(ct);
        return File(result.Bytes, result.ContentType, result.FileName);
    }

    /// <summary>Offload full laboratory ZIP archive generation to the asynchronous background job queue.</summary>
    [HttpPost("full-tenant-zip/jobs")]
    [Authorize(Policy = PermissionPolicies.LabOwnerOnly)]
    [ProducesResponseType(typeof(BackgroundJobDto), StatusCodes.Status202Accepted)]
    public async Task<ActionResult<BackgroundJobDto>> EnqueueFullTenantZip(CancellationToken ct)
    {
        var job = await backgroundJobs.EnqueueFullTenantZipAsync(ct);
        return Accepted($"/api/v1/jobs/{job.Id}", job);
    }

    /// <summary>Offload a large entity data export (CSV/XLSX) to the asynchronous background job queue.</summary>
    [HttpPost("export/jobs")]
    [Authorize(Roles = "LabOwner,LabManager,Supervisor,Accountant,Receptionist,Technician,DataEntry,Milling,Courier")]
    [ProducesResponseType(typeof(BackgroundJobDto), StatusCodes.Status202Accepted)]
    public async Task<ActionResult<BackgroundJobDto>> EnqueueExportEntity(
        [FromBody] DataExportRequest request,
        CancellationToken ct = default)
    {
        var job = await backgroundJobs.EnqueueEntityExportAsync(request, ct);
        return Accepted($"/api/v1/jobs/{job.Id}", job);
    }

    private static void ValidateCsvUpload(IFormFile? file)
    {
        if (file is null || file.Length == 0)
            throw new DomainRuleException("CSV file is required.", "empty_file");
        var ext = Path.GetExtension(file.FileName)?.ToLowerInvariant();
        if (ext is not (".csv" or ".txt"))
            throw new DomainRuleException("Only UTF-8 CSV files (.csv) are accepted.", "invalid_csv_extension");
    }

    private static DoctorImportMapping DeserializeMapping(string mappingJson)
    {
        if (string.IsNullOrWhiteSpace(mappingJson))
            throw new DomainRuleException("Column mapping JSON is required.", "mapping_required");
        return JsonSerializer.Deserialize<DoctorImportMapping>(mappingJson, JsonOpts)
               ?? throw new DomainRuleException("Invalid column mapping JSON.", "invalid_mapping");
    }
}
