using Denttag.Application.Platform;
using Denttag.Application.Tenants;
using Microsoft.AspNetCore.Mvc.Testing;

namespace Denttag.Integration.Tests;

/// <summary>A lab that signs up is recorded against the policies version shown to it.</summary>
public sealed class LegalTermsTests(WebApplicationFactory<Program> factory) : IClassFixture<WebApplicationFactory<Program>>
{
    [Fact]
    public async Task NewLab_RecordsTheCurrentTermsVersion()
    {
        using var client = factory.CreateClient();
        var auth = await ApiTestHelpers.RegisterAndAuthenticateLabAsync(client, "terms");

        var profile = await ApiTestHelpers.PlatformAdminGetAsync<TenantProfile360Dto>(
            client, $"/api/v1/platform/tenants/{auth.User.TenantId}/profile-360");

        Assert.Equal(LegalTerms.CurrentVersion, profile.TermsVersion);
        Assert.NotNull(profile.TermsAcceptedAtUtc);
    }
}
