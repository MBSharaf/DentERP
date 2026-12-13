using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Denttag.Application.Auth;
using Denttag.Application.Common;
using Denttag.Application.Doctors;
using Denttag.Application.Platform;
using Denttag.Application.Staff;
using Denttag.Application.Tenants;
using Denttag.Domain.Enums;
using Microsoft.AspNetCore.Mvc.Testing;

namespace Denttag.Integration.Tests;

/// <summary>One owner running several labs: opening a branch, switching the session and keeping the data apart.</summary>
public sealed class MultiLabTests(WebApplicationFactory<Program> factory) : IClassFixture<WebApplicationFactory<Program>>
{
    private static string NewPhone() => $"011{Random.Shared.Next(10000000, 99999999)}";

    [Fact]
    public async Task Owner_OpensBranch_SwitchesBetweenLabs_AndDataStaysApart()
    {
        using var owner = factory.CreateClient();
        var home = await ApiTestHelpers.RegisterAndAuthenticateLabAsync(owner, "multi");
        var homeId = home.User.TenantId!.Value;
        await ApiTestHelpers.CreateDoctorAndCaseAsync(owner);

        var list = await owner.GetFromJsonAsync<PagedResult<OwnedLabDto>>("/api/v1/auth/labs");
        var only = Assert.Single(list!.Items);
        Assert.True(only.IsHome && only.IsCurrent);
        Assert.Equal(1, only.OpenCases);

        Assert.Equal("invalid_egyptian_phone", await ErrorCode(await owner.PostAsJsonAsync("/api/v1/auth/labs",
            new CreateBranchLabRequest("فرع", null, "Giza", "Dokki", "123"))));
        var phone = NewPhone();
        var res = await owner.PostAsJsonAsync("/api/v1/auth/labs", new CreateBranchLabRequest("فرع الدقي", "Dokki Branch", "Giza", "Dokki", phone));
        Assert.True(res.StatusCode == HttpStatusCode.Created, await res.Content.ReadAsStringAsync());
        var branch = (await res.Content.ReadFromJsonAsync<OwnedLabDto>())!;
        Assert.Equal(LabApprovalStatus.PendingApproval, branch.ApprovalStatus);
        Assert.Equal(HttpStatusCode.Conflict, (await owner.PostAsJsonAsync("/api/v1/auth/labs",
            new CreateBranchLabRequest("فرع تاني", null, "Giza", "Dokki", phone))).StatusCode);

        await ApiTestHelpers.ApproveLabAsync(owner, branch.TenantId);
        list = await owner.GetFromJsonAsync<PagedResult<OwnedLabDto>>("/api/v1/auth/labs");
        Assert.Equal([homeId, branch.TenantId], list!.Items.Select(l => l.TenantId).ToArray());

        // Switch to the branch: a fresh session scoped to it, and the old refresh token stops working.
        var switched = await Switch(owner, branch.TenantId, home.RefreshToken);
        Assert.Equal(branch.TenantId, switched.User.TenantId);
        Assert.True(switched.User.OwnsSeveralLabs);
        Assert.Equal(HttpStatusCode.Unauthorized,
            (await owner.PostAsJsonAsync("/api/v1/auth/refresh", new RefreshTokenRequest(home.RefreshToken))).StatusCode);
        Assert.Empty((await owner.GetFromJsonAsync<PagedResult<DoctorSummaryDto>>("/api/v1/doctors"))!.Items);
        Assert.Equal(branch.TenantId, (await owner.GetFromJsonAsync<CurrentUserDto>("/api/v1/auth/me"))!.TenantId);

        // Refreshing keeps the branch.
        var refreshed = await (await owner.PostAsJsonAsync("/api/v1/auth/refresh", new RefreshTokenRequest(switched.RefreshToken)))
            .Content.ReadFromJsonAsync<AuthResponse>();
        Assert.Equal(branch.TenantId, refreshed!.User.TenantId);
        owner.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", refreshed.AccessToken);
        Assert.True((await owner.GetFromJsonAsync<PagedResult<OwnedLabDto>>("/api/v1/auth/labs"))!
            .Items.Single(l => l.TenantId == branch.TenantId).IsCurrent);

        // Back home: the home lab's doctor is there again.
        await Switch(owner, homeId, refreshed.RefreshToken);
        Assert.Single((await owner.GetFromJsonAsync<PagedResult<DoctorSummaryDto>>("/api/v1/doctors"))!.Items);
    }

    [Fact]
    public async Task PlatformScreens_ShowTheOwner_OfABranch()
    {
        using var owner = factory.CreateClient();
        var home = await ApiTestHelpers.RegisterAndAuthenticateLabAsync(owner, "branchowner");
        var res = await owner.PostAsJsonAsync("/api/v1/auth/labs", new CreateBranchLabRequest("فرع المعادي", null, "Cairo", "Maadi", NewPhone()));
        var branch = (await res.Content.ReadFromJsonAsync<OwnedLabDto>())!;

        // The branch has no owner account of its own: the platform finds the owner through the ownership link.
        var profile = await ApiTestHelpers.PlatformAdminGetAsync<TenantProfile360Dto>(owner, $"/api/v1/platform/tenants/{branch.TenantId}/profile-360");
        Assert.Equal(home.User.FullName, profile.OwnerFullName);

        var search = await ApiTestHelpers.PlatformAdminGetAsync<PlatformGlobalSearchDto>(owner, $"/api/v1/platform/search?q={Uri.EscapeDataString(home.User.FullName)}");
        Assert.Contains(search.Labs, l => l.Id == branch.TenantId);
        Assert.Contains(search.Labs, l => l.Id == home.User.TenantId);
    }

    [Fact]
    public async Task Branch_ListsItsOwner_AsStaff()
    {
        using var owner = factory.CreateClient();
        var home = await ApiTestHelpers.RegisterAndAuthenticateLabAsync(owner, "branchstaff");
        var res = await owner.PostAsJsonAsync("/api/v1/auth/labs", new CreateBranchLabRequest("فرع الهرم", null, "Giza", "Haram", NewPhone()));
        var branch = (await res.Content.ReadFromJsonAsync<OwnedLabDto>())!;
        await ApiTestHelpers.ApproveLabAsync(owner, branch.TenantId);
        await Switch(owner, branch.TenantId, home.RefreshToken);

        var staff = await owner.GetFromJsonAsync<PagedResult<StaffMemberDto>>("/api/v1/lab/staff");
        var row = Assert.Single(staff!.Items);
        Assert.Equal(home.User.UserId, row.Id);
        Assert.Equal(AppRoles.LabOwner, row.Role);

        var profile = await ApiTestHelpers.PlatformAdminGetAsync<TenantProfile360Dto>(owner, $"/api/v1/platform/tenants/{branch.TenantId}/profile-360");
        Assert.Equal(1, profile.StaffCount);
    }

    [Fact]
    public async Task Login_ReopensTheLabTheOwnerLastWorkedIn()
    {
        using var owner = factory.CreateClient();
        var home = await ApiTestHelpers.RegisterAndAuthenticateLabAsync(owner, "lastlab");
        var res = await owner.PostAsJsonAsync("/api/v1/auth/labs", new CreateBranchLabRequest("فرع الزمالك", null, "Cairo", "Zamalek", NewPhone()));
        var branch = (await res.Content.ReadFromJsonAsync<OwnedLabDto>())!;
        await ApiTestHelpers.ApproveLabAsync(owner, branch.TenantId);
        await Switch(owner, branch.TenantId, home.RefreshToken);

        using var again = factory.CreateClient();
        var login = await (await again.PostAsJsonAsync("/api/v1/auth/login", new LoginRequest(home.User.Email, ApiTestHelpers.DefaultPassword)))
            .Content.ReadFromJsonAsync<AuthResponse>();
        Assert.Equal(branch.TenantId, login!.User.TenantId);
    }

    [Fact]
    public async Task OnlyTheOwner_CanSwitch_AndOnlyToTheirOwnLabs()
    {
        using var owner = factory.CreateClient();
        await ApiTestHelpers.RegisterAndAuthenticateLabAsync(owner, "ownerx");
        using var stranger = factory.CreateClient();
        var strangerLab = await ApiTestHelpers.RegisterAndAuthenticateLabAsync(stranger, "strangerx");

        Assert.Equal(HttpStatusCode.NotFound, (await owner.PostAsJsonAsync("/api/v1/auth/labs/switch",
            new SwitchLabRequest(strangerLab.User.TenantId!.Value))).StatusCode);

        const string password = "Password123!";
        var email = $"acc.{Guid.NewGuid():N}@lab.test";
        (await owner.PostAsJsonAsync("/api/v1/lab/staff",
            new CreateStaffMemberRequest("Accountant", email, "01055556666", password, AppRoles.Accountant, false))).EnsureSuccessStatusCode();
        using var accountant = factory.CreateClient();
        var login = await (await accountant.PostAsJsonAsync("/api/v1/auth/login", new LoginRequest(email, password)))
            .Content.ReadFromJsonAsync<AuthResponse>();
        accountant.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", login!.AccessToken);
        Assert.Equal(HttpStatusCode.Forbidden, (await accountant.GetAsync("/api/v1/auth/labs")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await accountant.PostAsJsonAsync("/api/v1/auth/labs/switch",
            new SwitchLabRequest(login.User.TenantId!.Value))).StatusCode);
    }

    private static async Task<AuthResponse> Switch(HttpClient client, Guid tenantId, string refreshToken)
    {
        var res = await client.PostAsJsonAsync("/api/v1/auth/labs/switch", new SwitchLabRequest(tenantId, refreshToken));
        Assert.True(res.IsSuccessStatusCode, await res.Content.ReadAsStringAsync());
        var auth = (await res.Content.ReadFromJsonAsync<AuthResponse>())!;
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", auth.AccessToken);
        return auth;
    }

    private static async Task<string?> ErrorCode(HttpResponseMessage res)
    {
        Assert.True(res.StatusCode == HttpStatusCode.BadRequest, $"{res.StatusCode}: {await res.Content.ReadAsStringAsync()}");
        using var doc = JsonDocument.Parse(await res.Content.ReadAsStringAsync());
        return doc.RootElement.TryGetProperty("code", out var c) ? c.GetString() : null;
    }
}
