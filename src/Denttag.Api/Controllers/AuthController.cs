using Denttag.Api.Authorization;
using Denttag.Application.Abstractions;
using Denttag.Application.Auth;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;

namespace Denttag.Api.Controllers;

[ApiController]
[Route("api/v1/auth")]
[Produces("application/json")]
public sealed class AuthController(IAuthService authService, IEmailSender emailSender) : ControllerBase
{
    [HttpPost("login")]
    [AllowAnonymous]
    [EnableRateLimiting("auth-strict")]
    [ProducesResponseType(typeof(AuthResponse), StatusCodes.Status200OK)]
    public async Task<ActionResult<AuthResponse>> Login([FromBody] LoginRequest request, CancellationToken ct) =>
        Ok(await authService.LoginAsync(request, ct));

    [HttpPost("register-lab")]
    [AllowAnonymous]
    [EnableRateLimiting("auth-strict")]
    [ProducesResponseType(typeof(AuthResponse), StatusCodes.Status201Created)]
    public async Task<ActionResult<AuthResponse>> RegisterLab([FromBody] RegisterLabRequest request, CancellationToken ct)
    {
        var response = await authService.RegisterLabAsync(request, ct);
        return Created("/api/v1/auth/me", response);
    }

    [HttpPost("forgot-password")]
    [AllowAnonymous]
    [EnableRateLimiting("auth-strict")]
    [ProducesResponseType(typeof(ForgotPasswordResponse), StatusCodes.Status200OK)]
    public async Task<ActionResult<ForgotPasswordResponse>> ForgotPassword([FromBody] ForgotPasswordRequest request, CancellationToken ct)
    {
        var ip = HttpContext.Connection.RemoteIpAddress?.ToString();
        await authService.RequestPasswordResetAsync(request, ip, ct);
        // The reply depends only on the server setup, never on whether the email exists (no account enumeration).
        return Ok(emailSender.IsConfigured
            ? new ForgotPasswordResponse(
                "لو البريد ده مسجل عندنا، بعتنالك عليه كود من 6 أرقام صالح 30 دقيقة. افتح بريدك (وراجع الـ Spam).",
                "Email")
            : new ForgotPasswordResponse(
                "إذا كان البريد الإلكتروني مسجلاً لدينا فقد تم إرسال طلب استعادة كلمة المرور فوراً للإدارة/صاحب المعمل لإصدار كود الاستعادة المؤقت (6 أرقام).",
                "Supervised"));
    }

    [HttpPost("verify-email")]
    [AllowAnonymous]
    [EnableRateLimiting("auth-strict")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> VerifyEmail([FromBody] VerifyEmailRequest request, CancellationToken ct)
    {
        await authService.VerifyEmailAsync(request, ct);
        return NoContent();
    }

    [HttpPost("resend-verification")]
    [Authorize]
    [EnableRateLimiting("auth-strict")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> ResendVerification(CancellationToken ct)
    {
        await authService.ResendEmailVerificationAsync(ct);
        return NoContent();
    }

    [HttpPost("reset-password")]
    [AllowAnonymous]
    [EnableRateLimiting("auth-strict")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> ResetPassword([FromBody] ResetPasswordWithCodeRequest request, CancellationToken ct)
    {
        await authService.ResetPasswordWithCodeAsync(request, ct);
        return NoContent();
    }

    [HttpGet("reset-requests")]
    [Authorize]
    [ProducesResponseType(typeof(IReadOnlyList<PasswordResetRequestDto>), StatusCodes.Status200OK)]
    public async Task<ActionResult<IReadOnlyList<PasswordResetRequestDto>>> ListResetRequests(CancellationToken ct) =>
        Ok(await authService.ListPasswordResetRequestsAsync(ct));

    [HttpPost("reset-requests/{requestId:guid}/issue-code")]
    [Authorize]
    [ProducesResponseType(typeof(IssueResetCodeResponse), StatusCodes.Status200OK)]
    public async Task<ActionResult<IssueResetCodeResponse>> IssueResetCode(Guid requestId, CancellationToken ct) =>
        Ok(await authService.IssuePasswordResetCodeAsync(requestId, ct));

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
    [EnableRateLimiting("auth-strict")]
    [ProducesResponseType(typeof(FinancePinVerifyResult), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status429TooManyRequests)]
    public async Task<ActionResult<FinancePinVerifyResult>> VerifyFinancePin(
        [FromBody] VerifyFinancePinRequest request,
        CancellationToken ct) =>
        Ok(new FinancePinVerifyResult(await authService.VerifyFinancePinAsync(request, ct)));

    [HttpPost("verify-password")]
    [Authorize]
    [EnableRateLimiting("auth-strict")]
    [ProducesResponseType(typeof(FinancePinVerifyResult), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    public async Task<ActionResult<FinancePinVerifyResult>> VerifyPassword(
        [FromBody] VerifyPasswordRequest request,
        CancellationToken ct)
    {
        var valid = await authService.VerifyCurrentPasswordAsync(request, ct);
        if (!valid)
            return Unauthorized(new ProblemDetails
            {
                Title = "Invalid password",
                Detail = "كلمة المرور غير صحيحة — الأرقام المالية ما زالت مخفية.",
                Status = StatusCodes.Status401Unauthorized,
            });
        return Ok(new FinancePinVerifyResult(true));
    }

    public sealed record FinancePinVerifyResult(bool Valid);
    public sealed record ForgotPasswordResponse(string Message, string Mode);
}
