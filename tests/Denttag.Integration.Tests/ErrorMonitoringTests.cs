using System.Net;
using Microsoft.AspNetCore.Mvc.Testing;

namespace Denttag.Integration.Tests;

/// <summary>Sentry is opt-in: the API must boot and serve with and without a DSN.</summary>
public sealed class ErrorMonitoringTests(WebApplicationFactory<Program> factory)
    : IClassFixture<WebApplicationFactory<Program>>
{
    [Fact]
    public async Task Api_Starts_WithSentryEnabled()
    {
        using var app = factory.WithWebHostBuilder(b =>
            b.UseSetting("Sentry:Dsn", "https://public@o0.ingest.sentry.io/0"));
        using var client = app.CreateClient();

        var res = await client.GetAsync("/health");

        Assert.Equal(HttpStatusCode.OK, res.StatusCode);
        Assert.True(SentrySdk.IsEnabled);
    }
}
