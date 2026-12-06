using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using DentERP.Application.Auth;
using DentERP.Application.Common;
using DentERP.Application.Staff;
using DentERP.Domain.Enums;
using Microsoft.AspNetCore.Mvc.Testing;

namespace DentERP.Integration.Tests;

/// <summary>Lab Owner controls every lab user: who exists, their role, and their individual permissions.</summary>
public sealed class LabUserControlTests(WebApplicationFactory<Program> factory)
    : IClassFixture<WebApplicationFactory<Program>>
{
    private const string StaffPassword = "StaffPass@123";

    [Fact]
    public async Task OnlyLabOwner_CanManageUsers_LabManagerIsForbidden()
    {
        using var owner = factory.CreateClient();
        await ApiTestHelpers.RegisterAndAuthenticateLabAsync(owner, "usrctl");
        var (_, manager) = await CreateAndLoginAsync(owner, AppRoles.LabManager);

        Assert.Equal(HttpStatusCode.Forbidden, (await manager.GetAsync("/api/v1/lab/staff")).StatusCode);
        var create = await manager.PostAsJsonAsync("/api/v1/lab/staff", NewStaff(AppRoles.Technician));
        Assert.Equal(HttpStatusCode.Forbidden, create.StatusCode);

        Assert.Equal(HttpStatusCode.OK, (await owner.GetAsync("/api/v1/lab/staff")).StatusCode);
    }

    [Fact]
    public async Task NewLabRoles_DataEntryAndMilling_CanBeCreated_WithSensibleDefaults()
    {
        using var owner = factory.CreateClient();
        await ApiTestHelpers.RegisterAndAuthenticateLabAsync(owner, "newroles");

        var dataEntry = await CreateAsync(owner, AppRoles.DataEntry);
        Assert.True(dataEntry.Permissions.CanCreateCases);
        Assert.False(dataEntry.Permissions.CanViewFinance);
        Assert.False(dataEntry.Permissions.CanManageBlocks);

        var milling = await CreateAsync(owner, AppRoles.Milling);
        Assert.True(milling.Permissions.CanManageBlocks);
        Assert.True(milling.Permissions.CanLinkCaseBlocks);
        Assert.False(milling.Permissions.CanViewFinance);
    }

    [Fact]
    public async Task OwnerGrantedPermission_IsEnforcedByServer_AndRevocationTakesEffectImmediately()
    {
        using var owner = factory.CreateClient();
        await ApiTestHelpers.RegisterAndAuthenticateLabAsync(owner, "grant");
        var (tech, techClient) = await CreateAndLoginAsync(owner, AppRoles.Technician);

        Assert.Equal(HttpStatusCode.Forbidden, (await techClient.GetAsync("/api/v1/invoices")).StatusCode);

        await UpdatePermissionsAsync(owner, tech, tech.Permissions with { CanViewFinance = true });
        Assert.Equal(HttpStatusCode.OK, (await techClient.GetAsync("/api/v1/invoices")).StatusCode);

        await UpdatePermissionsAsync(owner, tech, tech.Permissions with { CanViewFinance = false });
        Assert.Equal(HttpStatusCode.Forbidden, (await techClient.GetAsync("/api/v1/invoices")).StatusCode);
    }

    [Fact]
    public async Task OwnerRevokedDefaultPermission_BlocksTheRoleDefault()
    {
        using var owner = factory.CreateClient();
        await ApiTestHelpers.RegisterAndAuthenticateLabAsync(owner, "revoke");
        var (accountant, accClient) = await CreateAndLoginAsync(owner, AppRoles.Accountant);

        Assert.Equal(HttpStatusCode.OK, (await accClient.GetAsync("/api/v1/invoices")).StatusCode);
        await UpdatePermissionsAsync(owner, accountant, accountant.Permissions with { CanViewFinance = false });
        Assert.Equal(HttpStatusCode.Forbidden, (await accClient.GetAsync("/api/v1/invoices")).StatusCode);
    }

    [Fact]
    public async Task DeactivatedUser_IsLockedOut_OnTheNextRequest()
    {
        using var owner = factory.CreateClient();
        await ApiTestHelpers.RegisterAndAuthenticateLabAsync(owner, "deact");
        var (staff, staffClient) = await CreateAndLoginAsync(owner, AppRoles.Receptionist);
        Assert.Equal(HttpStatusCode.OK, (await staffClient.GetAsync("/api/v1/cases")).StatusCode);

        var del = await owner.DeleteAsync($"/api/v1/lab/staff/{staff.Id}");
        Assert.Equal(HttpStatusCode.NoContent, del.StatusCode);

        Assert.Equal(HttpStatusCode.Unauthorized, (await staffClient.GetAsync("/api/v1/cases")).StatusCode);
    }

    [Fact]
    public async Task Owner_CanResetAUsersPassword_AndOldSessionsAreRevoked()
    {
        using var owner = factory.CreateClient();
        await ApiTestHelpers.RegisterAndAuthenticateLabAsync(owner, "pwreset");
        var staff = await CreateAsync(owner, AppRoles.DataEntry);

        using var anon = factory.CreateClient();
        var oldLogin = (await (await anon.PostAsJsonAsync("/api/v1/auth/login", new LoginRequest(staff.Email, StaffPassword)))
            .Content.ReadFromJsonAsync<AuthResponse>())!;

        var reset = await owner.PostAsJsonAsync($"/api/v1/lab/staff/{staff.Id}/reset-password",
            new ResetStaffPasswordRequest("BrandNew@789"));
        Assert.Equal(HttpStatusCode.NoContent, reset.StatusCode);

        var refresh = await anon.PostAsJsonAsync("/api/v1/auth/refresh", new RefreshTokenRequest(oldLogin.RefreshToken));
        Assert.Equal(HttpStatusCode.Unauthorized, refresh.StatusCode);
        var newLogin = await anon.PostAsJsonAsync("/api/v1/auth/login", new LoginRequest(staff.Email, "BrandNew@789"));
        Assert.Equal(HttpStatusCode.OK, newLogin.StatusCode);
    }

    [Fact]
    public async Task StaffApi_CannotCreateASecondLabOwner()
    {
        using var owner = factory.CreateClient();
        await ApiTestHelpers.RegisterAndAuthenticateLabAsync(owner, "oneowner");
        var res = await owner.PostAsJsonAsync("/api/v1/lab/staff", NewStaff(AppRoles.LabOwner));
        Assert.Equal(HttpStatusCode.BadRequest, res.StatusCode);
    }

    private static CreateStaffMemberRequest NewStaff(string role) => new(
        $"User {role}", $"{role.ToLowerInvariant()}.{Guid.NewGuid():N}@denterp.test",
        $"011{Random.Shared.Next(10000000, 99999999)}", StaffPassword, role);

    private static async Task<StaffMemberDto> CreateAsync(HttpClient owner, string role)
    {
        var res = await owner.PostAsJsonAsync("/api/v1/lab/staff", NewStaff(role));
        Assert.Equal(HttpStatusCode.Created, res.StatusCode);
        return (await res.Content.ReadFromJsonAsync<StaffMemberDto>())!;
    }

    private async Task<(StaffMemberDto Staff, HttpClient Client)> CreateAndLoginAsync(HttpClient owner, string role)
    {
        var staff = await CreateAsync(owner, role);
        var client = factory.CreateClient();
        var login = await client.PostAsJsonAsync("/api/v1/auth/login", new LoginRequest(staff.Email, StaffPassword));
        login.EnsureSuccessStatusCode();
        var auth = (await login.Content.ReadFromJsonAsync<AuthResponse>())!;
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", auth.AccessToken);
        return (staff, client);
    }

    private static async Task UpdatePermissionsAsync(HttpClient owner, StaffMemberDto staff, UserPermissionsDto perms)
    {
        var res = await owner.PutAsJsonAsync($"/api/v1/lab/staff/{staff.Id}", new UpdateStaffMemberRequest(
            staff.FullName, staff.Phone, staff.Role, perms.CanViewPrices, true, Permissions: perms));
        Assert.Equal(HttpStatusCode.OK, res.StatusCode);
    }
}
