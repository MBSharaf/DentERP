using DentERP.Domain.Exceptions;
using Microsoft.AspNetCore.Diagnostics;
using Microsoft.AspNetCore.Mvc;

namespace DentERP.Api.Middleware;

public sealed class DomainExceptionHandler : IExceptionHandler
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
            UnauthorizedAccessException => (StatusCodes.Status401Unauthorized, "Unauthorized", "unauthorized"),
            _ => (0, string.Empty, string.Empty),
        };

        if (status == 0)
            return false;

        httpContext.Response.StatusCode = status;
        var problem = new ProblemDetails
        {
            Status = status,
            Title = title,
            Detail = exception.Message,
            Instance = httpContext.Request.Path,
        };
        problem.Extensions["code"] = code;

        await httpContext.Response.WriteAsJsonAsync(problem, cancellationToken);
        return true;
    }
}
