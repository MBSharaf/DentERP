using FluentValidation;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;

namespace Denttag.Api.Validation;

/// <summary>
/// Runs the FluentValidation validator of every action argument that has one, before the action starts.
/// A failure is a 400 ProblemDetails whose <c>detail</c> holds the messages, which is the field the web app shows.
/// </summary>
public sealed class RequestValidationFilter(IServiceProvider services) : IAsyncActionFilter
{
    public const string ErrorCode = "validation_failed";

    public async Task OnActionExecutionAsync(ActionExecutingContext context, ActionExecutionDelegate next)
    {
        var ct = context.HttpContext.RequestAborted;
        var failures = new List<FluentValidation.Results.ValidationFailure>();
        foreach (var argument in context.ActionArguments.Values)
        {
            if (argument is null) continue;
            var validatorType = typeof(IValidator<>).MakeGenericType(argument.GetType());
            if (services.GetService(validatorType) is not IValidator validator) continue;

            var result = await validator.ValidateAsync(new ValidationContext<object>(argument), ct);
            failures.AddRange(result.Errors);
        }

        if (failures.Count == 0)
        {
            await next();
            return;
        }

        context.Result = new BadRequestObjectResult(ToProblem(context.HttpContext, failures));
    }

    private static ValidationProblemDetails ToProblem(HttpContext http, IReadOnlyList<FluentValidation.Results.ValidationFailure> failures)
    {
        var errors = failures
            .GroupBy(f => f.PropertyName)
            .ToDictionary(g => g.Key, g => g.Select(f => f.ErrorMessage).Distinct().ToArray());
        var problem = new ValidationProblemDetails(errors)
        {
            Status = StatusCodes.Status400BadRequest,
            Title = "Validation failed",
            Detail = string.Join(" • ", failures.Select(f => f.ErrorMessage).Distinct()),
            Instance = http.Request.Path,
        };
        problem.Extensions["code"] = ErrorCode;
        problem.Extensions["correlationId"] = http.TraceIdentifier;
        return problem;
    }
}
