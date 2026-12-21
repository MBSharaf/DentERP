using Denttag.Api.Middleware;
using Denttag.Application.System;
using Denttag.Infrastructure.Persistence;
using Denttag.Infrastructure.Persistence.Interceptors;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.Routing;
using Microsoft.AspNetCore.Routing.Patterns;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace Denttag.Integration.Tests;

/// <summary>
/// Slow requests and slow SQL are written to the log as warnings, so the first busy weeks show
/// which screen is slow before anyone complains. Fast ones are not logged.
/// </summary>
public sealed class SlowPerformanceLoggingTests(WebApplicationFactory<Program> factory) : IClassFixture<WebApplicationFactory<Program>>
{
    private const int SlowWorkMs = 60;

    [Fact]
    public async Task SlowRequest_IsLoggedWithItsRouteTemplate_NotItsQueryString()
    {
        var logger = new CapturingLogger<SlowRequestLoggingMiddleware>();
        var middleware = new SlowRequestLoggingMiddleware(
            async _ => await Task.Delay(SlowWorkMs),
            Options.Create(new PerformanceMonitoringOptions { SlowRequestMs = 10 }),
            logger);
        var context = ContextFor("GET", "/api/v1/cases/{id:guid}", "?q=Mona");

        await middleware.InvokeAsync(context);

        var entry = Assert.Single(logger.Entries);
        Assert.Equal(LogLevel.Warning, entry.Level);
        Assert.Contains("GET /api/v1/cases/{id:guid}", entry.Message);
        Assert.Contains("200", entry.Message);
        Assert.DoesNotContain("Mona", entry.Message);
    }

    [Fact]
    public async Task FastRequest_IsNotLogged()
    {
        var logger = new CapturingLogger<SlowRequestLoggingMiddleware>();
        var middleware = new SlowRequestLoggingMiddleware(
            _ => Task.CompletedTask,
            Options.Create(new PerformanceMonitoringOptions { SlowRequestMs = 10_000 }),
            logger);

        await middleware.InvokeAsync(ContextFor("GET", "/api/v1/cases", ""));

        Assert.Empty(logger.Entries);
    }

    [Fact]
    public async Task EveryResponse_CarriesItsServerTime_ForTheBrowserDevTools()
    {
        var response = await factory.CreateClient().GetAsync("/health");

        Assert.True(response.Headers.TryGetValues("Server-Timing", out var values));
        Assert.StartsWith("app;dur=", values.Single());
    }

    [Fact]
    public async Task SlowQuery_IsLoggedWithItsSql_ButNoParameterValues()
    {
        var logger = new CapturingLogger<SlowQueryInterceptor>();
        using var scope = factory.Services.CreateScope();
        var connectionString = scope.ServiceProvider.GetRequiredService<AppDbContext>().Database.GetConnectionString();
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseSqlServer(connectionString)
            .AddInterceptors(new SlowQueryInterceptor(Options.Create(new PerformanceMonitoringOptions { SlowQueryMs = 0 }), logger))
            .Options;
        await using var db = new AppDbContext(options);

        var secretName = "Patient-Secret-Name";
        await db.Doctors.IgnoreQueryFilters().AsNoTracking().Where(d => d.FullNameAr == secretName).CountAsync();

        var entry = Assert.Single(logger.Entries, e => e.Message.Contains("Doctors"));
        Assert.Equal(LogLevel.Warning, entry.Level);
        Assert.DoesNotContain(secretName, entry.Message);
    }

    [Fact]
    public async Task FastQuery_IsNotLogged()
    {
        var logger = new CapturingLogger<SlowQueryInterceptor>();
        using var scope = factory.Services.CreateScope();
        var connectionString = scope.ServiceProvider.GetRequiredService<AppDbContext>().Database.GetConnectionString();
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseSqlServer(connectionString)
            .AddInterceptors(new SlowQueryInterceptor(Options.Create(new PerformanceMonitoringOptions { SlowQueryMs = 60_000 }), logger))
            .Options;
        await using var db = new AppDbContext(options);

        await db.Doctors.IgnoreQueryFilters().AsNoTracking().CountAsync();

        Assert.Empty(logger.Entries);
    }

    private static DefaultHttpContext ContextFor(string method, string routeTemplate, string query)
    {
        var context = new DefaultHttpContext();
        context.Request.Method = method;
        context.Request.Path = "/api/v1/cases/3f2504e0-4f89-11d3-9a0c-0305e82c3301";
        context.Request.QueryString = new QueryString(query);
        context.Response.StatusCode = StatusCodes.Status200OK;
        var endpoint = new RouteEndpoint(_ => Task.CompletedTask, RoutePatternFactory.Parse(routeTemplate), 0, EndpointMetadataCollection.Empty, "test");
        context.SetEndpoint(endpoint);
        return context;
    }

    private sealed class CapturingLogger<T> : ILogger<T>
    {
        public List<(LogLevel Level, string Message)> Entries { get; } = [];

        public IDisposable? BeginScope<TState>(TState state) where TState : notnull => null;

        public bool IsEnabled(LogLevel logLevel) => true;

        public void Log<TState>(LogLevel logLevel, EventId eventId, TState state, Exception? exception, Func<TState, Exception?, string> formatter)
        {
            lock (Entries) Entries.Add((logLevel, formatter(state, exception)));
        }
    }
}
