namespace DentERP.Api.Middleware;

/// <summary>
/// Stamps enterprise HTTP security headers and request correlation IDs on every API response.
/// </summary>
public sealed class SecurityHeadersMiddleware(RequestDelegate next, IHostEnvironment env)
{
    public async Task InvokeAsync(HttpContext context)
    {
        var correlationId = context.Request.Headers["X-Correlation-Id"].FirstOrDefault();
        if (string.IsNullOrWhiteSpace(correlationId) || correlationId.Length > 64)
            correlationId = Guid.NewGuid().ToString("N")[..16];

        context.TraceIdentifier = correlationId;

        context.Response.OnStarting(() =>
        {
            var h = context.Response.Headers;
            h["X-Correlation-Id"] = correlationId;
            h["X-Content-Type-Options"] = "nosniff";
            h["X-Frame-Options"] = "DENY";
            h["Referrer-Policy"] = "strict-origin-when-cross-origin";
            h["Permissions-Policy"] = "camera=(self), microphone=(), geolocation=(), payment=()";
            h["X-XSS-Protection"] = "0";
            h["X-Permitted-Cross-Domain-Policies"] = "none";
            if (!env.IsDevelopment())
                h["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains";
            return Task.CompletedTask;
        });

        await next(context);
    }
}
