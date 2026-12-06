using System.Net;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;
using Sentry.AspNetCore;

namespace Denttag.Integration.Tests;

/// <summary>Sentry is opt-in: the API must boot and serve with and without a DSN.</summary>
public sealed class ErrorMonitoringTests(WebApplicationFactory<Program> factory)
    : IClassFixture<WebApplicationFactory<Program>>
{
    [Fact]
    public async Task Api_Starts_WithSentryEnabled()
    {
        const string dsn = "https://public@o0.ingest.sentry.io/0";
        using var app = factory.WithWebHostBuilder(b => b.UseSetting("Sentry:Dsn", dsn));
        using var client = app.CreateClient();

        var res = await client.GetAsync("/health");

        Assert.Equal(HttpStatusCode.OK, res.StatusCode);
        // SentrySdk.IsEnabled is process-global and other test hosts (no DSN) reset it,
        // so assert this host's own options instead.
        var options = app.Services.GetRequiredService<IOptions<SentryAspNetCoreOptions>>().Value;
        Assert.Equal(dsn, options.Dsn);
        Assert.False(options.SendDefaultPii);
    }
}
