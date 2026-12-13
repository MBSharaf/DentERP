using Denttag.Api.Authorization;
using Denttag.Application.DataTransfer;
using Denttag.Application.Jobs;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Denttag.Api.Controllers;

/// <summary>The lab owner's full lab download: one formatted Excel workbook (lab profile, cases, case lines, doctors).</summary>
[ApiController]
[Route("api/v1/data-transfer")]
[Authorize(Policy = PermissionPolicies.LabOwnerOnly)]
public sealed class DataTransferController(
    IDataTransferService dataTransfer,
    IBackgroundJobQueue backgroundJobs) : ControllerBase
{
    /// <summary>Builds and returns the workbook in this request.</summary>
    [HttpGet("lab-workbook")]
    [ProducesResponseType(typeof(FileContentResult), StatusCodes.Status200OK)]
    public async Task<IActionResult> DownloadLabWorkbook(CancellationToken ct)
    {
        var file = await dataTransfer.ExportLabWorkbookAsync(ct);
        return File(file.Bytes, file.ContentType, file.FileName);
    }

    /// <summary>Builds the workbook in the background; poll <c>/api/v1/jobs/{id}</c> and download when it completes.</summary>
    [HttpPost("lab-workbook/jobs")]
    [ProducesResponseType(typeof(BackgroundJobDto), StatusCodes.Status202Accepted)]
    public async Task<ActionResult<BackgroundJobDto>> EnqueueLabWorkbook(CancellationToken ct)
    {
        var job = await backgroundJobs.EnqueueLabWorkbookAsync(ct);
        return Accepted($"/api/v1/jobs/{job.Id}", job);
    }
}
