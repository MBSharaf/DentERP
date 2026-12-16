using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using Denttag.Application.Auth;
using Denttag.Application.Common;
using Denttag.Application.Milling;
using Denttag.Application.Staff;
using Denttag.Domain.Entities;
using Denttag.Domain.Enums;
using Microsoft.AspNetCore.Mvc.Testing;

namespace Denttag.Integration.Tests;

/// <summary>Milling block stock and case-to-block traceability.</summary>
public sealed class MillingTests(WebApplicationFactory<Program> factory)
    : IClassFixture<WebApplicationFactory<Program>>
{
    private static CreateMillingBlockRequest Katana(string shade = "A2") =>
        new("Katana UTML", BlockTranslucency.Multilayer, 1.2345m, shade, LotNumber: "LOT-778");

    [Fact]
    public async Task CreateBlock_GeneratesUniqueCode_AndStampsDateTime()
    {
        using var owner = factory.CreateClient();
        await ApiTestHelpers.RegisterAndAuthenticateLabAsync(owner, "mill");

        var before = DateTimeOffset.UtcNow.AddSeconds(-5);
        var a = await CreateBlockAsync(owner, Katana());
        var b = await CreateBlockAsync(owner, Katana());

        Assert.NotEqual(a.Code, b.Code);
        Assert.Matches(@"^\d{6}-A2-KATANA-\d{4}$", a.Code);
        Assert.StartsWith(DateTimeOffset.UtcNow.ToString("yyMMdd"), a.Code);
        Assert.True(a.CreatedAtUtc >= before);
        Assert.Equal(1.2345m, a.ScaleFactor);
        Assert.Equal(BlockTranslucency.Multilayer, a.Translucency);
        Assert.Equal(MillingBlockStatus.InStock, a.Status);
    }

    [Fact]
    public async Task ConcurrentBlockCreation_NeverRepeatsACode()
    {
        using var owner = factory.CreateClient();
        var auth = await ApiTestHelpers.RegisterAndAuthenticateLabAsync(owner, "millrace");

        var codes = await Task.WhenAll(Enumerable.Range(0, 10).Select(async _ =>
        {
            using var c = factory.CreateClient();
            c.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", auth.AccessToken);
            return (await CreateBlockAsync(c, Katana())).Code;
        }));

        Assert.Equal(codes.Length, codes.Distinct().Count());
    }

    [Fact]
    public async Task InvalidShadeOrScale_IsRejected()
    {
        using var owner = factory.CreateClient();
        await ApiTestHelpers.RegisterAndAuthenticateLabAsync(owner, "millbad");

        var badShade = await owner.PostAsJsonAsync("/api/v1/milling/blocks", Katana("Q7"));
        Assert.Equal(HttpStatusCode.BadRequest, badShade.StatusCode);
        var badScale = await owner.PostAsJsonAsync("/api/v1/milling/blocks", Katana() with { ScaleFactor = 3m });
        Assert.Equal(HttpStatusCode.BadRequest, badScale.StatusCode);

        // VITA 3D-Master shade (e.g. 3M2, 2L1.5) must be accepted cleanly
        var masterBlock = await CreateBlockAsync(owner, Katana("3M2"));
        Assert.Equal("3M2", masterBlock.VitaShade);
        Assert.Contains("-3M2-", masterBlock.Code);
    }

    [Fact]
    public async Task LinkCaseToBlock_IsTraceableBothWays()
    {
        using var owner = factory.CreateClient();
        await ApiTestHelpers.RegisterAndAuthenticateLabAsync(owner, "trace");
        var (_, dentalCase) = await ApiTestHelpers.CreateDoctorAndCaseAsync(owner);
        var block = await CreateBlockAsync(owner, Katana("A3.5"));

        var link = await owner.PostAsJsonAsync($"/api/v1/milling/blocks/{block.Id}/cases",
            new LinkCaseToBlockRequest(dentalCase.Id, "11", "first unit"));
        Assert.Equal(HttpStatusCode.Created, link.StatusCode);

        var duplicate = await owner.PostAsJsonAsync($"/api/v1/milling/blocks/{block.Id}/cases",
            new LinkCaseToBlockRequest(dentalCase.Id));
        Assert.Equal(HttpStatusCode.Conflict, duplicate.StatusCode);

        // From the case: which block, what shade, which lot.
        var caseBlocks = (await owner.GetFromJsonAsync<List<CaseBlockUsageDto>>($"/api/v1/milling/cases/{dentalCase.Id}/blocks"))!;
        var usage = Assert.Single(caseBlocks);
        Assert.Equal(block.Code, usage.BlockCode);
        Assert.Equal("A3.5", usage.VitaShade);
        Assert.Equal("LOT-778", usage.LotNumber);
        Assert.Equal(dentalCase.CaseNumber, usage.CaseNumber);

        // From the block: every case milled from it.
        var blockCases = (await owner.GetFromJsonAsync<PagedResult<CaseBlockUsageDto>>($"/api/v1/milling/blocks/{block.Id}/cases"))!;
        Assert.Equal(dentalCase.Id, Assert.Single(blockCases.Items).CaseId);

        var refreshed = (await owner.GetFromJsonAsync<MillingBlockDto>($"/api/v1/milling/blocks/{block.Id}"))!;
        Assert.Equal(1, refreshed.CasesCount);
        Assert.Equal(1, refreshed.TotalUnitsMilled);
        Assert.Equal(MillingBlockStatus.InUse, refreshed.Status);

        // Linking a second case without explicit TeethFdi derives milled units automatically from the case items
        var (_, case2) = await ApiTestHelpers.CreateDoctorAndCaseAsync(owner);
        var link2 = await owner.PostAsJsonAsync($"/api/v1/milling/blocks/{block.Id}/cases",
            new LinkCaseToBlockRequest(case2.Id, null, "auto units from case"));
        Assert.Equal(HttpStatusCode.Created, link2.StatusCode);
        var usage2 = (await link2.Content.ReadFromJsonAsync<CaseBlockUsageDto>())!;
        Assert.Equal(case2.Items.Sum(i => i.UnitCount), usage2.UnitsCount);
        Assert.False(string.IsNullOrWhiteSpace(usage2.PrimaryServiceAr));

        var refreshed2 = (await owner.GetFromJsonAsync<MillingBlockDto>($"/api/v1/milling/blocks/{block.Id}"))!;
        Assert.Equal(2, refreshed2.CasesCount);
        Assert.Equal(1 + case2.Items.Sum(i => i.UnitCount), refreshed2.TotalUnitsMilled);
    }

    [Fact]
    public async Task MillingUser_CanManageBlocks_ButNotFinance_AndOtherLabsCannotSeeBlocks()
    {
        using var owner = factory.CreateClient();
        await ApiTestHelpers.RegisterAndAuthenticateLabAsync(owner, "millrole");
        var email = $"milling.{Guid.NewGuid():N}@denttag.test";
        (await owner.PostAsJsonAsync("/api/v1/lab/staff",
            new CreateStaffMemberRequest("خرّاط", email, "01155443322", "Mill@12345", AppRoles.Milling))).EnsureSuccessStatusCode();

        using var mill = factory.CreateClient();
        var auth = (await (await mill.PostAsJsonAsync("/api/v1/auth/login", new LoginRequest(email, "Mill@12345")))
            .Content.ReadFromJsonAsync<AuthResponse>())!;
        mill.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", auth.AccessToken);

        var block = await CreateBlockAsync(mill, Katana());
        Assert.Equal(HttpStatusCode.Forbidden, (await mill.GetAsync("/api/v1/invoices")).StatusCode);

        using var otherLab = factory.CreateClient();
        await ApiTestHelpers.RegisterAndAuthenticateLabAsync(otherLab, "millother");
        Assert.Equal(HttpStatusCode.NotFound, (await otherLab.GetAsync($"/api/v1/milling/blocks/{block.Id}")).StatusCode);
    }

    [Fact]
    public async Task Technician_CannotManageBlocks_ByDefault()
    {
        using var owner = factory.CreateClient();
        await ApiTestHelpers.RegisterAndAuthenticateLabAsync(owner, "millnope");
        var email = $"tech.{Guid.NewGuid():N}@denttag.test";
        (await owner.PostAsJsonAsync("/api/v1/lab/staff",
            new CreateStaffMemberRequest("فني", email, "01155443300", "Tech@12345", AppRoles.Technician))).EnsureSuccessStatusCode();

        using var tech = factory.CreateClient();
        var auth = (await (await tech.PostAsJsonAsync("/api/v1/auth/login", new LoginRequest(email, "Tech@12345")))
            .Content.ReadFromJsonAsync<AuthResponse>())!;
        tech.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", auth.AccessToken);

        Assert.Equal(HttpStatusCode.Forbidden, (await tech.PostAsJsonAsync("/api/v1/milling/blocks", Katana())).StatusCode);
    }

    private static async Task<MillingBlockDto> CreateBlockAsync(HttpClient client, CreateMillingBlockRequest request)
    {
        var res = await client.PostAsJsonAsync("/api/v1/milling/blocks", request);
        Assert.Equal(HttpStatusCode.Created, res.StatusCode);
        return (await res.Content.ReadFromJsonAsync<MillingBlockDto>())!;
    }
}
