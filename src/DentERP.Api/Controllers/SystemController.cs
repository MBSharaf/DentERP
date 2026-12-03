using System.Reflection;
using DentERP.Application.System;
using DentERP.Infrastructure.Persistence;
using Microsoft.AspNetCore.Mvc;

namespace DentERP.Api.Controllers;

[ApiController]
[Route("api/v1/system")]
[Produces("application/json")]
public sealed class SystemController(
    AppDbContext dbContext,
    IHostEnvironment environment) : ControllerBase
{
    [HttpGet("info")]
    [ProducesResponseType(typeof(SystemInfoDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<SystemInfoDto>> GetInfo(CancellationToken cancellationToken)
    {
        var canConnect = await dbContext.Database.CanConnectAsync(cancellationToken);
        var version = Assembly.GetExecutingAssembly()
            .GetCustomAttribute<AssemblyInformationalVersionAttribute>()?.InformationalVersion
            ?? "1.0.0";

        return Ok(new SystemInfoDto(
            Product: "Dent ERP",
            Version: environment.IsDevelopment() ? version : "1.0",
            Environment: environment.IsDevelopment() ? environment.EnvironmentName : "Production",
            DatabaseStatus: canConnect ? "Healthy" : "Unreachable",
            UtcNow: DateTimeOffset.UtcNow));
    }
}
