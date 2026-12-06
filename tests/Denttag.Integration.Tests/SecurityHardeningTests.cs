using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using Denttag.Application.Auth;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Configuration;

namespace Denttag.Integration.Tests;

/// <summary>
/// Regression tests for the security review findings: spoofed X-Forwarded-For bypassing auth rate limits,
/// brute-forcible finance PIN, and refresh-token replay not revoking the rotated token family.
/// </summary>
public sealed class SecurityHardeningTests(WebApplicationFactory<Program> factory)
    : IClassFixture<WebApplicationFactory<Program>>
{
    [Fact]
    public async Task AuthRateLimit_CannotBeBypassed_BySpoofingXForwardedFor()
    {
        using var limited = factory.WithWebHostBuilder(b =>
        {
            b.ConfigureAppConfiguration((_, cfg) => cfg.AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["RateLimiting:AuthStrictPermitLimit"] = "3",
            }));
            // TestServer leaves RemoteIpAddress null; give the caller a real public IP like Kestrel would.
            b.ConfigureServices(s => s.AddTransient<IStartupFilter, PublicClientIpStartupFilter>());
        });
        using var client = limited.CreateClient();

        var statuses = new List<HttpStatusCode>();
        for (var i = 0; i < 5; i++)
        {
            using var req = new HttpRequestMessage(HttpMethod.Post, "/api/v1/auth/login")
            {
                Content = JsonContent.Create(new LoginRequest($"nobody.{Guid.NewGuid():N}@denttag.test", "WrongPass@1", "test")),
            };
            // An attacker rotates a fake client IP on every request.
            req.Headers.Add("X-Forwarded-For", $"203.0.113.{i + 1}");
            statuses.Add((await client.SendAsync(req)).StatusCode);
        }

        Assert.True(statuses.Contains(HttpStatusCode.TooManyRequests), string.Join(",", statuses));
    }

    [Fact]
    public async Task FinancePinVerify_LocksOut_AfterFiveWrongAttempts_EvenForCorrectPin()
    {
        using var client = factory.CreateClient();
        await ApiTestHelpers.RegisterAndAuthenticateLabAsync(client, "pinlock");

        var setPin = await client.PostAsJsonAsync("/api/v1/auth/finance-pin", new SetFinancePinRequest("Password123!", "4829"));
        Assert.Equal(HttpStatusCode.NoContent, setPin.StatusCode);

        for (var i = 0; i < 5; i++)
        {
            var bad = await client.PostAsJsonAsync("/api/v1/auth/finance-pin/verify", new VerifyFinancePinRequest("0000"));
            Assert.Equal(HttpStatusCode.OK, bad.StatusCode);
        }

        var locked = await client.PostAsJsonAsync("/api/v1/auth/finance-pin/verify", new VerifyFinancePinRequest("4829"));
        Assert.Equal(HttpStatusCode.TooManyRequests, locked.StatusCode);
    }

    [Fact]
    public async Task RefreshTokenReplay_RevokesTheWholeRotatedFamily()
    {
        using var client = factory.CreateClient();
        var auth = await ApiTestHelpers.RegisterAndAuthenticateLabAsync(client, "replay");
        client.DefaultRequestHeaders.Authorization = null;

        var first = await client.PostAsJsonAsync("/api/v1/auth/refresh", new RefreshTokenRequest(auth.RefreshToken));
        Assert.Equal(HttpStatusCode.OK, first.StatusCode);
        var rotated = (await first.Content.ReadFromJsonAsync<AuthResponse>())!;

        // A stolen copy of the original token is replayed.
        var replay = await client.PostAsJsonAsync("/api/v1/auth/refresh", new RefreshTokenRequest(auth.RefreshToken));
        Assert.Equal(HttpStatusCode.Unauthorized, replay.StatusCode);

        // Replay detection must also kill the token the legitimate holder received.
        var afterReplay = await client.PostAsJsonAsync("/api/v1/auth/refresh", new RefreshTokenRequest(rotated.RefreshToken));
        Assert.Equal(HttpStatusCode.Unauthorized, afterReplay.StatusCode);
    }

    [Fact]
    public async Task ConcurrentRefresh_WithSameToken_IssuesAtMostOneNewToken()
    {
        using var client = factory.CreateClient();
        var auth = await ApiTestHelpers.RegisterAndAuthenticateLabAsync(client, "refrace");

        var results = await Task.WhenAll(Enumerable.Range(0, 8).Select(async _ =>
        {
            using var c = factory.CreateClient();
            return (await c.PostAsJsonAsync("/api/v1/auth/refresh", new RefreshTokenRequest(auth.RefreshToken))).StatusCode;
        }));

        Assert.True(results.Count(s => s == HttpStatusCode.OK) <= 1, string.Join(",", results));
        Assert.DoesNotContain(results, s => (int)s >= 500);
    }
}

internal sealed class PublicClientIpStartupFilter : IStartupFilter
{
    public Action<IApplicationBuilder> Configure(Action<IApplicationBuilder> next) => app =>
    {
        app.Use((ctx, nxt) =>
        {
            ctx.Connection.RemoteIpAddress = IPAddress.Parse("198.51.100.7");
            return nxt(ctx);
        });
        next(app);
    };
}
