using System.Security.Claims;
using Denttag.Domain.Entities;
using Denttag.Domain.Exceptions;
using Denttag.Infrastructure.Persistence;
using Microsoft.AspNetCore.Diagnostics;
using Microsoft.AspNetCore.Mvc;

namespace Denttag.Api.Middleware;

public sealed class DomainExceptionHandler(
    ILogger<DomainExceptionHandler> logger,
    IHostEnvironment env) : IExceptionHandler
{
    public async ValueTask<bool> TryHandleAsync(
        HttpContext httpContext,
        Exception exception,
        CancellationToken cancellationToken)
    {
        var (status, title, code) = exception switch
        {
            DomainRuleException dre => (StatusCodes.Status400BadRequest, "Domain validation failed", dre.Code),
            NotFoundException => (StatusCodes.Status404NotFound, "Resource not found", "not_found"),
            ConflictException ce => (StatusCodes.Status409Conflict, "Conflict", ce.Code),
            TenantViolationException => (StatusCodes.Status403Forbidden, "Tenant access violation", "tenant_violation"),
            UnbalancedJournalException => (StatusCodes.Status422UnprocessableEntity, "Unbalanced accounting entry", "unbalanced_journal"),
            ForbiddenAccessException fae => (StatusCodes.Status403Forbidden, "Forbidden", fae.Code),
            TooManyAttemptsException tme => (StatusCodes.Status429TooManyRequests, "Too Many Requests", tme.Code),
            UnauthorizedAccessException => (StatusCodes.Status401Unauthorized, "Unauthorized", "unauthorized"),
            _ => (StatusCodes.Status500InternalServerError, "Internal server error", "internal_error"),
        };

        var correlationId = httpContext.TraceIdentifier;

        if (status == StatusCodes.Status500InternalServerError)
        {
            logger.LogError(exception, "Unhandled exception [{CorrelationId}] on {Method} {Path}",
                correlationId, httpContext.Request.Method, httpContext.Request.Path);

            // Report to Sentry (no-op when Sentry:Dsn is not set). Ids only: no emails or request bodies.
            SentrySdk.CaptureException(exception, scope =>
            {
                scope.SetTag("correlation_id", correlationId);
                var tenant = httpContext.User.FindFirstValue("tenant_id");
                if (!string.IsNullOrEmpty(tenant))
                    scope.SetTag("tenant_id", tenant);
                var user = httpContext.User.FindFirstValue(ClaimTypes.NameIdentifier);
                if (!string.IsNullOrEmpty(user))
                    scope.User = new SentryUser { Id = user };
            });

            // Persist unhandled error in SystemErrorLogs for live CEO monitoring
            try
            {
                using var scope = httpContext.RequestServices.CreateScope();
                var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
                Guid? tenantId = Guid.TryParse(httpContext.User.FindFirstValue("tenant_id"), out var tid) ? tid : null;
                Guid? userId = Guid.TryParse(httpContext.User.FindFirstValue(ClaimTypes.NameIdentifier), out var uid) ? uid : null;
                var email = httpContext.User.FindFirstValue(ClaimTypes.Email);

                db.SystemErrorLogs.Add(new SystemErrorLog
                {
                    CorrelationId = correlationId.Length > 64 ? correlationId[..64] : correlationId,
                    Path = (httpContext.Request.Path.Value ?? string.Empty).Length > 320
                        ? (httpContext.Request.Path.Value ?? string.Empty)[..320]
                        : (httpContext.Request.Path.Value ?? string.Empty),
                    Method = httpContext.Request.Method,
                    StatusCode = status,
                    TenantId = tenantId,
                    UserId = userId,
                    UserEmail = email,
                    ExceptionType = exception.GetType().FullName ?? exception.GetType().Name,
                    Message = exception.Message.Length > 1000 ? exception.Message[..1000] : exception.Message,
                    StackTrace = (exception.StackTrace ?? string.Empty).Length > 4000
                        ? exception.StackTrace![..4000]
                        : exception.StackTrace,
                    IpAddress = httpContext.Connection.RemoteIpAddress?.ToString(),
                    CreatedAtUtc = DateTimeOffset.UtcNow,
                });
                await db.SaveChangesAsync(CancellationToken.None);
            }
            catch (Exception logEx)
            {
                logger.LogWarning(logEx, "Could not persist SystemErrorLog for {CorrelationId}", correlationId);
            }
        }

        httpContext.Response.StatusCode = status;
        var problem = new ProblemDetails
        {
            Status = status,
            Title = title,
            Detail = status == StatusCodes.Status500InternalServerError && !env.IsDevelopment()
                ? $"حدث خطأ غير متوقع في الخادم. كود المتابعة للدعم الفني: {correlationId}"
                : exception.Message,
            Instance = httpContext.Request.Path,
        };
        problem.Extensions["code"] = code;
        problem.Extensions["correlationId"] = correlationId;

        await httpContext.Response.WriteAsJsonAsync(problem, cancellationToken);
        return true;
    }
}
