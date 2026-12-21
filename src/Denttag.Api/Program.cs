using System.Threading.RateLimiting;
using Denttag.Api.Authorization;
using Denttag.Api.Middleware;
using Denttag.Application;
using Denttag.Infrastructure;
using Denttag.Infrastructure.Persistence;
using Denttag.Infrastructure.Persistence.Seeders;
using Microsoft.AspNetCore.Http.Features;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Scalar.AspNetCore;

var builder = WebApplication.CreateBuilder(args);

// Production startup security checks — fail fast if secrets are missing or weak
if (builder.Environment.IsProduction())
{
    var jwtKey = builder.Configuration["Jwt:SigningKey"];
    if (string.IsNullOrWhiteSpace(jwtKey) || jwtKey.Length < 32
        || jwtKey.Contains("REPLACE", StringComparison.OrdinalIgnoreCase)
        || jwtKey.Contains("Dev-Only", StringComparison.OrdinalIgnoreCase))
        throw new InvalidOperationException("Production requires a cryptographically strong Jwt:SigningKey (>= 32 chars).");
}

// Error monitoring. Disabled unless Sentry:Dsn is set (env Sentry__Dsn). The lab data includes
// patient names, so no PII, cookies or request bodies are sent; events carry user/tenant ids only.
builder.WebHost.UseSentry(o =>
{
    o.Dsn = builder.Configuration["Sentry:Dsn"] ?? string.Empty;
    o.Environment = builder.Environment.EnvironmentName;
    o.Release = builder.Configuration["Sentry:Release"];
    o.SendDefaultPii = false;
    o.MaxRequestBodySize = Sentry.Extensibility.RequestSize.None;
    o.TracesSampleRate = builder.Configuration.GetValue<double?>("Sentry:TracesSampleRate") ?? 0.1;
});

// Configure Kestrel & multipart upload limits to safely allow 50 MB 3D STL/OBJ/PLY/PDF files (55 MB envelope)
const long MaxUploadEnvelopeBytes = 55L * 1024 * 1024;
builder.WebHost.ConfigureKestrel(options =>
{
    options.AddServerHeader = false;
    options.Limits.MaxRequestBodySize = MaxUploadEnvelopeBytes;
});
builder.Services.Configure<FormOptions>(options =>
{
    options.MultipartBodyLengthLimit = MaxUploadEnvelopeBytes;
    options.ValueLengthLimit = 10 * 1024 * 1024;
});

// Only honour X-Forwarded-* from trusted reverse proxies. Trusting every sender lets a client
// spoof its IP and bypass the per-IP auth rate limiter. Loopback is trusted by default; private
// ranges cover the Nginx container on the Docker network. Override via ReverseProxy:KnownNetworks.
var knownProxyNetworks = builder.Configuration.GetSection("ReverseProxy:KnownNetworks").Get<string[]>()
                         ?? ["10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16"];
builder.Services.Configure<ForwardedHeadersOptions>(options =>
{
    options.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto;
    options.ForwardLimit = 1;
    foreach (var cidr in knownProxyNetworks)
        options.KnownIPNetworks.Add(System.Net.IPNetwork.Parse(cidr));
});

builder.Services.AddApplication();
builder.Services.AddInfrastructure(builder.Configuration);

builder.Services.AddControllers(options => options.Filters.Add<Denttag.Api.Validation.RequestValidationFilter>());
builder.Services.AddProblemDetails();
builder.Services.AddExceptionHandler<DomainExceptionHandler>();
builder.Services.AddOpenApi();
builder.Services.AddAuthorizationBuilder().AddDenttagPolicies();
builder.Services.AddScoped<Microsoft.AspNetCore.Authorization.IAuthorizationHandler, LabPermissionHandler>();

// Enterprise Rate Limiting (strict brute-force protection on Auth + general API guard)
builder.Services.AddRateLimiter(options =>
{
    options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    options.OnRejected = async (ctx, ct) =>
    {
        ctx.HttpContext.Response.ContentType = "application/problem+json";
        await ctx.HttpContext.Response.WriteAsJsonAsync(new ProblemDetails
        {
            Status = StatusCodes.Status429TooManyRequests,
            Title = "Too Many Requests",
            Detail = "تم تجاوز الحد المسموح من المحاولات. يرجى الانتظار دقيقة والمحاولة مرة أخرى.",
            Type = "rate_limit_exceeded",
            Instance = ctx.HttpContext.Request.Path,
        }, ct);
    };

    options.AddPolicy("auth-strict", httpContext =>
    {
        var cfg = httpContext.RequestServices.GetRequiredService<IConfiguration>();
        var env = httpContext.RequestServices.GetRequiredService<IHostEnvironment>();
        var permitLimit = cfg.GetValue<int?>("RateLimiting:AuthStrictPermitLimit")
                          ?? (env.IsDevelopment() ? 120 : 12);
        var ip = httpContext.Connection.RemoteIpAddress?.ToString() ?? "unknown";
        return RateLimitPartition.GetFixedWindowLimiter(
            partitionKey: $"auth:{ip}",
            factory: _ => new FixedWindowRateLimiterOptions
            {
                PermitLimit = permitLimit,
                Window = TimeSpan.FromMinutes(1),
                QueueLimit = 0,
                AutoReplenishment = true,
            });
    });

    options.GlobalLimiter = PartitionedRateLimiter.Create<HttpContext, string>(httpContext =>
    {
        var cfg = httpContext.RequestServices.GetRequiredService<IConfiguration>();
        var env = httpContext.RequestServices.GetRequiredService<IHostEnvironment>();
        var permitLimit = cfg.GetValue<int?>("RateLimiting:GeneralPermitLimit")
                          ?? (env.IsDevelopment() ? 2000 : 400);
        var key = httpContext.User.Identity?.IsAuthenticated == true
            ? $"user:{httpContext.User.FindFirst(System.Security.Claims.ClaimTypes.NameIdentifier)?.Value ?? "auth"}"
            : $"ip:{httpContext.Connection.RemoteIpAddress?.ToString() ?? "anon"}";

        return RateLimitPartition.GetFixedWindowLimiter(
            partitionKey: key,
            factory: _ => new FixedWindowRateLimiterOptions
            {
                PermitLimit = permitLimit,
                Window = TimeSpan.FromMinutes(1),
                QueueLimit = 0,
                AutoReplenishment = true,
            });
    });
});

builder.Services.AddHealthChecks()
    .AddDbContextCheck<AppDbContext>("sqlserver");

var allowedOrigins = builder.Configuration
    .GetSection("Cors:AllowedOrigins")
    .Get<string[]>() ?? (builder.Environment.IsDevelopment() ? ["http://localhost:5173"] : []);

builder.Services.AddCors(options =>
{
    options.AddPolicy("DenttagClients", policy =>
    {
        if (allowedOrigins.Length > 0)
        {
            policy.WithOrigins(allowedOrigins)
                .WithHeaders("Authorization", "Content-Type", "X-Correlation-Id", "X-Requested-With")
                .WithMethods("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS")
                .WithExposedHeaders("Content-Disposition", "X-Correlation-Id", "X-Total-Count", "X-Page", "X-Page-Size")
                .AllowCredentials();
        }
    });
});

var app = builder.Build();

app.UseForwardedHeaders();
// The visitor's country is only needed by the public price list.
app.UseWhen(
    ctx => ctx.Request.Path.StartsWithSegments("/api/v1/pricing"),
    branch => branch.UseMiddleware<Denttag.Api.Middleware.UserLocationMiddleware>());
app.UseMiddleware<SecurityHeadersMiddleware>();
app.UseMiddleware<SlowRequestLoggingMiddleware>();
app.UseExceptionHandler();

if (app.Environment.IsDevelopment())
{
    await DemoDataSeeder.SeedDevelopmentLabsAsync(app.Services, app.Lifetime.ApplicationStopping);
    app.MapOpenApi();
    app.MapScalarApiReference(options =>
    {
        options.WithTitle("Denttag API v1");
    });
}
else
{
    await ProductionPlatformBootstrapper.InitializeAsync(app.Services, app.Configuration, app.Lifetime.ApplicationStopping);
    app.UseHsts();
    app.UseHttpsRedirection();
}

app.UseCors("DenttagClients");
app.UseAuthentication();
app.UseMiddleware<ActiveUserMiddleware>();
app.UseMiddleware<DoctorPortalScopeMiddleware>();
app.UseMiddleware<LabApprovalGuardMiddleware>();
app.UseRateLimiter();
app.UseAuthorization();
app.UseMiddleware<SubscriptionGuardMiddleware>();

app.MapHealthChecks("/health");
app.MapControllers();

app.Run();

public partial class Program;
