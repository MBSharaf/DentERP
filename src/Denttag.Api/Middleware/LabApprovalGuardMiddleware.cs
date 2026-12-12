using System.Security.Claims;
using Denttag.Domain.Enums;
using Denttag.Infrastructure.Persistence;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Denttag.Api.Middleware;

internal sealed record LabGuardSnapshot(
    LabApprovalStatus ApprovalStatus,
    bool IsActive,
    SubscriptionStatus SubscriptionStatus,
    DateTimeOffset SubscriptionEndsAtUtc,
    decimal MonthlySubscriptionPrice);

/// <summary>
/// A self-registered lab can sign in but cannot use the system until the platform approves it.
/// Lab users get 403 lab_pending_approval / lab_rejected everywhere except sign-in and their own profile.
/// Fetches the minimal guard columns once per HTTP request and shares them with SubscriptionGuardMiddleware
/// via HttpContext.Items, eliminating a duplicate Laboratories SQL round-trip on every API request.
/// </summary>
public sealed class LabApprovalGuardMiddleware(RequestDelegate next)
{
    internal const string SnapshotItemKey = "Denttag.LabGuardSnapshot";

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

        var snapshot = await db.Laboratories.AsNoTracking()
            .Where(l => l.Id == tenantId)
            .Select(l => new LabGuardSnapshot(
                l.ApprovalStatus,
                l.IsActive,
                l.SubscriptionStatus,
                l.SubscriptionEndsAtUtc,
                l.MonthlySubscriptionPrice))
            .FirstOrDefaultAsync(context.RequestAborted);

        if (snapshot is not null)
            context.Items[SnapshotItemKey] = snapshot;

        if (snapshot is null || snapshot.ApprovalStatus == LabApprovalStatus.Approved)
        {
            await next(context);
            return;
        }

        var rejected = snapshot.ApprovalStatus == LabApprovalStatus.Rejected;
        context.Response.StatusCode = StatusCodes.Status403Forbidden;
        context.Response.ContentType = "application/problem+json";
        await context.Response.WriteAsJsonAsync(new ProblemDetails
        {
            Status = StatusCodes.Status403Forbidden,
            Type = rejected ? "lab_rejected" : "lab_pending_approval",
            Title = rejected ? "Lab Rejected" : "Lab Pending Approval",
            Detail = rejected
                ? "طلب تسجيل المعمل اترفض. تواصل مع فريق دنت تاج."
                : "طلب تسجيل المعمل وصلنا وفريق دنت تاج هيتواصل معاك قريب للموافقة عليه.",
        }, context.RequestAborted);
    }
}
