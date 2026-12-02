using System.Net;
using System.Net.Http.Json;
using Microsoft.AspNetCore.Mvc.Testing;

namespace DentERP.Integration.Tests;

public sealed class HealthEndpointTests(WebApplicationFactory<Program> factory)
    : IClassFixture<WebApplicationFactory<Program>>
{
    [Fact]
    public async Task GetHealth_ReturnsHealthy()
    {
        using var client = factory.CreateClient();

        var response = await client.GetAsync("/health");
        var body = await response.Content.ReadAsStringAsync();

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal("Healthy", body);
    }

    [Fact]
    public async Task GetSystemInfo_ReturnsProductMetadataAndHealthyDb()
    {
        using var client = factory.CreateClient();

        var response = await client.GetAsync("/api/v1/system/info");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var payload = await response.Content.ReadFromJsonAsync<SystemInfoResponse>();
        Assert.NotNull(payload);
        Assert.Equal("Dent ERP", payload.Product);
        Assert.Equal("Healthy", payload.DatabaseStatus);
        Assert.NotEmpty(payload.Version);
    }

    [Fact]
    public async Task GetOpenApiV1_IncludesSystemInfoEndpoint()
    {
        using var client = factory.CreateClient();

        var response = await client.GetAsync("/openapi/v1.json");
        var json = await response.Content.ReadAsStringAsync();

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Contains("/api/v1/system/info", json);
    }

    private sealed record SystemInfoResponse(
        string Product,
        string Version,
        string Environment,
        string DatabaseStatus,
        DateTimeOffset UtcNow);
}
