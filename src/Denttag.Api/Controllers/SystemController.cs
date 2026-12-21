using System.Reflection;
using Denttag.Application.System;
using Microsoft.AspNetCore.Mvc;

namespace Denttag.Api.Controllers;

[ApiController]
[Route("api/v1/system")]
[Produces("application/json")]
public sealed class SystemController(
    ISystemStatusService systemStatus,
    IHostEnvironment environment) : ControllerBase
{
    [HttpGet("info")]
    [ProducesResponseType(typeof(SystemInfoDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<SystemInfoDto>> GetInfo(CancellationToken cancellationToken)
    {
        var canConnect = await systemStatus.CanReachDatabaseAsync(cancellationToken);
        var version = Assembly.GetExecutingAssembly()
            .GetCustomAttribute<AssemblyInformationalVersionAttribute>()?.InformationalVersion
            ?? "1.0.0";

        return Ok(new SystemInfoDto(
            Product: "Denttag",
            Version: environment.IsDevelopment() ? version : "1.0",
            Environment: environment.IsDevelopment() ? environment.EnvironmentName : "Production",
            DatabaseStatus: canConnect ? "Healthy" : "Unreachable",
            UtcNow: DateTimeOffset.UtcNow));
    }
}
