using System.Net;
using System.Net.Http.Json;
using Denttag.Application.Cases;
using Denttag.Application.Common;
using Denttag.Domain.Entities;
using Denttag.Domain.Enums;
using Microsoft.AspNetCore.Mvc.Testing;

namespace Denttag.Integration.Tests;

/// <summary>
/// The production board asks for cases still in the lab (received, in production, ready, remake).
/// The server filters them, so delivered cases never push open work off the board's page.
/// </summary>
public sealed class ActiveCasesFilterTests(WebApplicationFactory<Program> factory)
    : IClassFixture<WebApplicationFactory<Program>>
{
    [Fact]
    public async Task ActiveOnly_LeavesOutDeliveredCases()
    {
        using var client = factory.CreateClient();
        await ApiTestHelpers.RegisterAndAuthenticateLabAsync(client, "activeonly");
        var (_, open) = await ApiTestHelpers.CreateDoctorAndCaseAsync(client);
        var (_, delivered) = await ApiTestHelpers.CreateDoctorAndCaseAsync(client);

        var ready = await client.PatchAsJsonAsync($"/api/v1/cases/{delivered.Id}/move-stage", new { targetStage = 0, targetStageCode = "ready" });
        Assert.Equal(HttpStatusCode.OK, ready.StatusCode);
        var deliver = await client.PatchAsJsonAsync($"/api/v1/cases/{delivered.Id}/delivery", new { note = "test" });
        Assert.True(deliver.IsSuccessStatusCode, await deliver.Content.ReadAsStringAsync());

        var all = await client.GetFromJsonAsync<PagedResult<CaseSummaryDto>>("/api/v1/cases?pageSize=50");
        Assert.Contains(all!.Items, c => c.Id == delivered.Id);

        var active = await client.GetFromJsonAsync<PagedResult<CaseSummaryDto>>("/api/v1/cases?pageSize=50&activeOnly=true");
        Assert.NotNull(active);
        Assert.Contains(active.Items, c => c.Id == open.Id);
        Assert.DoesNotContain(active.Items, c => c.Id == delivered.Id);
        Assert.All(active.Items, c => Assert.Contains(c.Status, new[] { CaseStatus.Received, CaseStatus.InProduction, CaseStatus.ReadyForDelivery, CaseStatus.Remake }));
        Assert.Equal(active.Items.Count, active.TotalCount);
    }
}
