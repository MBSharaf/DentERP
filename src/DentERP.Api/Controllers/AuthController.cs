using DentERP.Api.Authorization;
using DentERP.Application.Auth;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace DentERP.Api.Controllers;

[ApiController]
[Route("api/v1/auth")]
[Produces("application/json")]
public sealed class AuthController(IAuthService authService) : ControllerBase
{
    [HttpPost("login")]
    [AllowAnonymous]
    [ProducesResponseType(typeof(AuthResponse), StatusCodes.Status200OK)]
    public async Task<ActionResult<AuthResponse>> Login([FromBody] LoginRequest request, CancellationToken ct) =>
        Ok(await authService.LoginAsync(request, ct));

    [HttpPost("register-lab")]
    [AllowAnonymous]
    [ProducesResponseType(typeof(AuthResponse), StatusCodes.Status201Created)]
    public async Task<ActionResult<AuthResponse>> RegisterLab([FromBody] RegisterLabRequest request, CancellationToken ct)
    {
        var response = await authService.RegisterLabAsync(request, ct);
        return Created("/api/v1/auth/me", response);
    }

    [HttpPost("refresh")]
    [AllowAnonymous]
    [ProducesResponseType(typeof(AuthResponse), StatusCodes.Status200OK)]
    public async Task<ActionResult<AuthResponse>> Refresh([FromBody] RefreshTokenRequest request, CancellationToken ct) =>
        Ok(await authService.RefreshAsync(request, ct));

    [HttpPost("logout")]
    [Authorize]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> Logout([FromBody] LogoutRequest request, CancellationToken ct)
    {
        await authService.LogoutAsync(request, ct);
        return NoContent();
    }

    [HttpGet("me")]
    [Authorize]
    [ProducesResponseType(typeof(CurrentUserDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<CurrentUserDto>> GetMe(CancellationToken ct) =>
        Ok(await authService.GetMeAsync(ct));

    [HttpPost("change-password")]
    [Authorize]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> ChangePassword([FromBody] ChangePasswordRequest request, CancellationToken ct)
    {
        await authService.ChangePasswordAsync(request, ct);
        return NoContent();
    }

    [HttpPost("finance-pin")]
    [Authorize(Policy = PermissionPolicies.LabOwnerOnly)]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> SetFinancePin([FromBody] SetFinancePinRequest request, CancellationToken ct)
    {
        await authService.SetFinancePinAsync(request, ct);
        return NoContent();
    }

    [HttpPost("finance-pin/verify")]
    [Authorize]
    [ProducesResponseType(typeof(FinancePinVerifyResult), StatusCodes.Status200OK)]
    public async Task<ActionResult<FinancePinVerifyResult>> VerifyFinancePin(
        [FromBody] VerifyFinancePinRequest request,
        CancellationToken ct) =>
        Ok(new FinancePinVerifyResult(await authService.VerifyFinancePinAsync(request, ct)));

    public sealed record FinancePinVerifyResult(bool Valid);
}
