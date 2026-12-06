using System.Security.Claims;
using DentERP.Domain.Enums;
using DentERP.Infrastructure.Persistence;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace DentERP.Api.Middleware;

/// <summary>
/// A self-registered lab can sign in but cannot use the system until the platform approves it.
/// Lab users get 403 lab_pending_approval / lab_rejected everywhere except sign-in and their own profile.
/// </summary>
public sealed class LabApprovalGuardMiddleware(RequestDelegate next)
{
    private static readonly string[] ExemptPrefixes =
    [
        "/health",
        "/scalar",
        "/openapi",
        "/api/v1/system",
        "/api/v1/auth",
        "/api/v1/admin",
        "/api/v1/platform",
    ];

    public async Task InvokeAsync(HttpContext context, AppDbContext db)
    {
        var path = context.Request.Path.Value ?? string.Empty;
        if (context.User.Identity?.IsAuthenticated != true ||
            ExemptPrefixes.Any(p => path.StartsWith(p, StringComparison.OrdinalIgnoreCase)))
        {
            await next(context);
            return;
        }

        var role = context.User.FindFirstValue(ClaimTypes.Role) ?? context.User.FindFirstValue("role");
        if (AppRoles.IsPlatformRole(role) || !Guid.TryParse(context.User.FindFirstValue("tenant_id"), out var tenantId))
        {
            await next(context);
            return;
        }

        var status = await db.Laboratories.AsNoTracking()
            .Where(l => l.Id == tenantId)
            .Select(l => (LabApprovalStatus?)l.ApprovalStatus)
            .FirstOrDefaultAsync(context.RequestAborted);

        if (status is null or LabApprovalStatus.Approved)
        {
            await next(context);
            return;
        }

        var rejected = status == LabApprovalStatus.Rejected;
        context.Response.StatusCode = StatusCodes.Status403Forbidden;
        context.Response.ContentType = "application/problem+json";
        await context.Response.WriteAsJsonAsync(new ProblemDetails
        {
            Status = StatusCodes.Status403Forbidden,
            Type = rejected ? "lab_rejected" : "lab_pending_approval",
            Title = rejected ? "Lab Rejected" : "Lab Pending Approval",
            Detail = rejected
                ? "طلب تسجيل المعمل اترفض. تواصل مع فريق Dent ERP."
                : "طلب تسجيل المعمل وصلنا وفريق Dent ERP هيتواصل معاك قريب للموافقة عليه.",
        }, context.RequestAborted);
    }
}
