using System.Security.Claims;
using Denttag.Domain.Enums;
using Denttag.Infrastructure.Persistence;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Denttag.Api.Middleware;

/// <summary>
/// Blocks operational laboratory API requests with HTTP 402 Payment Required once the 30-day free trial
/// or the paid package expires or is suspended.
/// Auth, subscription billing, admin, system health, and OpenAPI routes remain accessible.
/// </summary>
public sealed class SubscriptionGuardMiddleware(RequestDelegate next)
{
    private static readonly string[] ExemptPrefixes =
    [
        "/health",
        "/scalar",
        "/openapi",
        "/api/v1/system",
        "/api/v1/auth",
        "/api/v1/lab/subscription",
        "/api/v1/lab/announcements",
        "/api/v1/lab/support-tickets",
        "/api/v1/notifications",
        "/api/v1/admin",
        "/api/v1/platform",
    ];

    public async Task InvokeAsync(HttpContext context, AppDbContext db)
    {
        var path = context.Request.Path.Value ?? string.Empty;

        if (!context.User.Identity?.IsAuthenticated == true ||
            ExemptPrefixes.Any(p => path.StartsWith(p, StringComparison.OrdinalIgnoreCase)))
        {
            await next(context);
            return;
        }

        var role = context.User.FindFirstValue(ClaimTypes.Role)
                   ?? context.User.FindFirstValue("role");

        if (AppRoles.IsPlatformRole(role))
        {
            await next(context);
            return;
        }

        var tenantClaim = context.User.FindFirstValue("tenant_id");
        if (!Guid.TryParse(tenantClaim, out var tenantId))
        {
            await next(context);
            return;
        }

        // Reuse the per-request LabGuardSnapshot loaded by LabApprovalGuardMiddleware (0 duplicate SQL queries!)
        var lab = context.Items.TryGetValue(LabApprovalGuardMiddleware.SnapshotItemKey, out var cachedObj) && cachedObj is LabGuardSnapshot cached
            ? cached
            : await db.Laboratories
                .AsNoTracking()
                .Where(l => l.Id == tenantId)
                .Select(l => new LabGuardSnapshot(
                    l.ApprovalStatus,
                    l.IsActive,
                    l.SubscriptionStatus,
                    l.SubscriptionEndsAtUtc,
                    l.MonthlySubscriptionPrice))
                .FirstOrDefaultAsync(context.RequestAborted);

        if (lab is not null &&
            (!lab.IsActive ||
             lab.SubscriptionStatus == SubscriptionStatus.Suspended ||
             lab.SubscriptionEndsAtUtc <= DateTimeOffset.UtcNow))
        {
            context.Response.StatusCode = StatusCodes.Status402PaymentRequired;
            context.Response.ContentType = "application/problem+json";

            var canSeePrice = AppRoles.CanViewSubscription(role);
            var price = lab.MonthlySubscriptionPrice > 0 ? lab.MonthlySubscriptionPrice : 2000m;
            var detail = canSeePrice
                ? $"انتهت مدة الفترة التجريبية أو الاشتراك الشهري للمعمل ({price:0} ج.م / شهر). يرجى تجديد الاشتراك للمتابعة."
                : "مساحة عمل المعمل متوقفة مؤقتاً. يرجى التواصل مع صاحب المعمل أو المسئول.";

            var problem = new ProblemDetails
            {
                Status = StatusCodes.Status402PaymentRequired,
                Title = "Subscription Expired",
                Type = "subscription_expired",
                Detail = detail,
            };

            await context.Response.WriteAsJsonAsync(problem, context.RequestAborted);
            return;
        }

        await next(context);
    }
}
