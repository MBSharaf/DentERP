using DentERP.Api.Authorization;
using DentERP.Api.Middleware;
using DentERP.Application;
using DentERP.Infrastructure;
using DentERP.Infrastructure.Persistence;
using DentERP.Infrastructure.Persistence.Seeders;
using Scalar.AspNetCore;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddApplication();
builder.Services.AddInfrastructure(builder.Configuration);

builder.Services.AddControllers();
builder.Services.AddProblemDetails();
builder.Services.AddExceptionHandler<DomainExceptionHandler>();
builder.Services.AddOpenApi();
builder.Services.AddAuthorizationBuilder().AddDentErpPolicies();

builder.Services.AddHealthChecks()
    .AddDbContextCheck<AppDbContext>("sqlserver");

var allowedOrigins = builder.Configuration
    .GetSection("Cors:AllowedOrigins")
    .Get<string[]>() ?? ["http://localhost:5173"];

builder.Services.AddCors(options =>
{
    options.AddPolicy("DentErpClients", policy =>
    {
        policy.WithOrigins(allowedOrigins)
            .AllowAnyHeader()
            .AllowAnyMethod()
            .AllowCredentials();
    });
});

var app = builder.Build();

app.UseExceptionHandler();

if (app.Environment.IsDevelopment())
{
    await DemoDataSeeder.SeedDevelopmentLabsAsync(app.Services);
    app.MapOpenApi();
    app.MapScalarApiReference(options =>
    {
        options.WithTitle("Dent ERP API v1");
    });
}
else
{
    app.UseHttpsRedirection();
}

app.UseCors("DentErpClients");
app.UseAuthentication();
app.UseAuthorization();
app.UseMiddleware<SubscriptionGuardMiddleware>();

app.MapHealthChecks("/health");
app.MapControllers();

app.Run();

public partial class Program;
