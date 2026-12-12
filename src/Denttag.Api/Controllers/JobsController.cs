using Denttag.Application.Jobs;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Denttag.Api.Controllers;

[ApiController]
[Route("api/v1/jobs")]
[Authorize]
[Produces("application/json")]
public sealed class JobsController(IBackgroundJobQueue jobs) : ControllerBase
{
    [HttpGet]
    [ProducesResponseType(typeof(IReadOnlyList<BackgroundJobDto>), StatusCodes.Status200OK)]
    public async Task<ActionResult<IReadOnlyList<BackgroundJobDto>>> ListRecent(CancellationToken ct) =>
        Ok(await jobs.ListRecentJobsAsync(ct));

    [HttpGet("{id:guid}")]
    [ProducesResponseType(typeof(BackgroundJobDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<BackgroundJobDto>> GetStatus(Guid id, CancellationToken ct) =>
        Ok(await jobs.GetJobStatusAsync(id, ct));

    [HttpGet("{id:guid}/download")]
    public async Task<IActionResult> Download(Guid id, CancellationToken ct)
    {
        var (stream, contentType, fileName) = await jobs.OpenJobResultAsync(id, ct);
        Response.Headers["X-Content-Type-Options"] = "nosniff";
        return File(stream, contentType, fileName);
    }
}
