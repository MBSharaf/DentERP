using System.Security.Claims;
using DentERP.Domain.Enums;
using Microsoft.AspNetCore.Mvc;

namespace DentERP.Api.Middleware;

/// <summary>
/// Doctor-portal users belong to a lab tenant but must only ever reach the portal and their own account endpoints.
/// This is an allow-list, so new lab endpoints are closed to doctors by default.
/// </summary>
public sealed class DoctorPortalScopeMiddleware(RequestDelegate next)
{
    private static readonly string[] AllowedPrefixes = ["/api/v1/portal", "/api/v1/auth"];

    public async Task InvokeAsync(HttpContext context)
    {
        if (context.User.Identity?.IsAuthenticated == true &&
            context.User.FindFirstValue(ClaimTypes.Role) == AppRoles.Doctor &&
            !AllowedPrefixes.Any(p => context.Request.Path.StartsWithSegments(p, StringComparison.OrdinalIgnoreCase)))
        {
            context.Response.StatusCode = StatusCodes.Status403Forbidden;
            await context.Response.WriteAsJsonAsync(new ProblemDetails
            {
                Status = StatusCodes.Status403Forbidden,
                Title = "Forbidden",
                Detail = "حساب الدكتور متاح له بوابة الدكتور فقط.",
                Type = "doctor_portal_only",
            }, options: null, contentType: "application/problem+json", cancellationToken: context.RequestAborted);
            return;
        }

        await next(context);
    }
}
