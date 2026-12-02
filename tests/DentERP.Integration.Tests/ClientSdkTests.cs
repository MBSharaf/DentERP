using DentERP.Client;
using Microsoft.AspNetCore.Mvc.Testing;

namespace DentERP.Integration.Tests;

public sealed class ClientSdkTests(WebApplicationFactory<Program> factory)
    : IClassFixture<WebApplicationFactory<Program>>
{
    [Fact]
    public async Task SharedCSharpClientSdk_AuthenticatesAndLoadsSeededDemoLabCleanly()
    {
        using var http = factory.CreateClient();
        var sdk = new DentErpApiClient(http);

        var auth = await sdk.LoginAsync("owner@nilelab.eg", "DentErp@123", "Integration Test SDK");
        Assert.True(sdk.Session.IsAuthenticated);
        Assert.Equal("معمل النيل الرقمي للتركيبات", auth.User.LabNameAr);

        var dash = await sdk.GetExecutiveDashboardAsync();
        Assert.True(dash.TotalDoctorsCount >= 3);
        Assert.True(dash.ActiveCasesCount >= 1);

        var cases = await sdk.ListCasesAsync();
        Assert.NotEmpty(cases.Items);

        var tb = await sdk.GetTrialBalanceAsync();
        Assert.True(tb.IsBalanced);
    }
}
