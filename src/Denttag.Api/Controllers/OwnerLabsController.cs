using Denttag.Api.Authorization;
using Denttag.Application.Auth;
using Denttag.Application.Common;
using Denttag.Application.Tenants;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Denttag.Api.Controllers;

/// <summary>
/// An owner who runs several labs. Lives under /api/v1/auth so it keeps working while the current
/// lab waits for approval or its subscription has lapsed: the owner can still move to another lab.
/// </summary>
[ApiController]
[Route("api/v1/auth/labs")]
[Authorize(Policy = PermissionPolicies.LabOwnerOnly)]
[Produces("application/json")]
public sealed class OwnerLabsController(IOwnerLabService labs, IAuthService auth) : ControllerBase
{
    [HttpGet]
    [ProducesResponseType(typeof(PagedResult<OwnedLabDto>), StatusCodes.Status200OK)]
    public async Task<ActionResult<PagedResult<OwnedLabDto>>> List(CancellationToken ct) =>
        Ok(await labs.ListMyLabsAsync(ct));

    [HttpPost]
    [ProducesResponseType(typeof(OwnedLabDto), StatusCodes.Status201Created)]
    public async Task<ActionResult<OwnedLabDto>> AddBranch([FromBody] CreateBranchLabRequest request, CancellationToken ct)
    {
        var lab = await labs.AddBranchAsync(request, ct);
        return Created("/api/v1/auth/labs", lab);
    }

    [HttpPost("switch")]
    [ProducesResponseType(typeof(AuthResponse), StatusCodes.Status200OK)]
    public async Task<ActionResult<AuthResponse>> Switch([FromBody] SwitchLabRequest request, CancellationToken ct) =>
        Ok(await auth.SwitchLabAsync(request, ct));
}
