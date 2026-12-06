using System.Security.Claims;
using Denttag.Application.Staff;
using Microsoft.AspNetCore.Mvc;

namespace Denttag.Api.Middleware;

/// <summary>
/// Rejects requests from a user the Lab Owner has deactivated, even while their access token is still valid.
/// </summary>
public sealed class ActiveUserMiddleware(RequestDelegate next)
{
    public async Task InvokeAsync(HttpContext context, IUserAccessResolver accessResolver)
    {
        if (context.User.Identity?.IsAuthenticated == true &&
            Guid.TryParse(context.User.FindFirstValue(ClaimTypes.NameIdentifier), out var userId))
        {
            var access = await accessResolver.GetAsync(userId, context.RequestAborted);
            if (access is null || !access.IsActive)
            {
                context.Response.StatusCode = StatusCodes.Status401Unauthorized;
                await context.Response.WriteAsJsonAsync(new ProblemDetails
                {
                    Status = StatusCodes.Status401Unauthorized,
                    Title = "Account disabled",
                    Detail = "تم إيقاف هذا الحساب بواسطة صاحب المعمل.",
                    Type = "account_disabled",
                }, options: null, contentType: "application/problem+json", cancellationToken: context.RequestAborted);
                return;
            }
        }

        await next(context);
    }
}
