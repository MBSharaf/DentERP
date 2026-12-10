using System.Security.Claims;
using Denttag.Application.Staff;
using Denttag.Infrastructure.Identity;
using Denttag.Infrastructure.Persistence;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Denttag.Api.Middleware;

/// <summary>
/// Rejects requests from a deactivated AppUser OR a revoked/expired Doctor Portal Link immediately,
/// even while their JWT access token is still within its signature expiry window.
/// </summary>
public sealed class ActiveUserMiddleware(RequestDelegate next)
{
    public async Task InvokeAsync(HttpContext context, IUserAccessResolver accessResolver, AppDbContext db)
    {
        if (context.User.Identity?.IsAuthenticated == true)
        {
            var linkClaim = context.User.FindFirstValue(DentClaimTypes.PortalLinkId);
            if (!string.IsNullOrWhiteSpace(linkClaim))
            {
                if (!Guid.TryParse(linkClaim, out var linkId))
                {
                    await RejectAsync(context, "portal_link_invalid", "رابط بوابة الطبيب غير صالح.");
                    return;
                }

                var now = DateTimeOffset.UtcNow;
                var link = await db.DoctorPortalLinks.IgnoreQueryFilters().AsNoTracking()
                    .Include(l => l.Doctor)
                    .FirstOrDefaultAsync(l => l.Id == linkId, context.RequestAborted);

                if (link is null || !link.IsUsableAt(now) || link.Doctor is null || link.Doctor.IsDeleted || link.Doctor.IsArchived)
                {
                    await RejectAsync(context, "portal_link_revoked", "تم إلغاء رابط بوابة الطبيب أو انتهت صلاحيته.");
                    return;
                }

                await next(context);
                return;
            }

            if (Guid.TryParse(context.User.FindFirstValue(ClaimTypes.NameIdentifier), out var userId))
            {
                var access = await accessResolver.GetAsync(userId, context.RequestAborted);
                if (access is null || !access.IsActive)
                {
                    await RejectAsync(context, "account_disabled", "تم إيقاف هذا الحساب بواسطة صاحب المعمل.");
                    return;
                }
            }
        }

        await next(context);
    }

    private static Task RejectAsync(HttpContext context, string type, string detail)
    {
        context.Response.StatusCode = StatusCodes.Status401Unauthorized;
        return context.Response.WriteAsJsonAsync(new ProblemDetails
        {
            Status = StatusCodes.Status401Unauthorized,
            Title = "Unauthorized",
            Detail = detail,
            Type = type,
        }, options: null, contentType: "application/problem+json", cancellationToken: context.RequestAborted);
    }
}
