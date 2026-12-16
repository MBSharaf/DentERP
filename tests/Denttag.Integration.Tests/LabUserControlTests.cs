using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using Denttag.Application.Auth;
using Denttag.Application.Cases;
using Denttag.Application.Doctors;
using Denttag.Application.Services;
using Denttag.Application.Common;
using Denttag.Application.Staff;
using Denttag.Domain.Entities;
using Denttag.Domain.Enums;
using Microsoft.AspNetCore.Mvc.Testing;

namespace Denttag.Integration.Tests;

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
    public async Task CaseEditAndDelete_RestrictedToOwnerAndManager_UnlessOwnerDelegatesPermission()
    {
        using var owner = factory.CreateClient();
        await ApiTestHelpers.RegisterAndAuthenticateLabAsync(owner, "casedel");

        var (_, managerClient) = await CreateAndLoginAsync(owner, AppRoles.LabManager);
        var (recStaff, recClient) = await CreateAndLoginAsync(owner, AppRoles.Receptionist);

        var (_, case1) = await ApiTestHelpers.CreateDoctorAndCaseAsync(owner);
        var (_, case2) = await ApiTestHelpers.CreateDoctorAndCaseAsync(owner);

        var editPayload = new UpdateCaseRequest(
            ClinicId: case1.ClinicId,
            PatientName: "مريض معدّل",
            ImpressionMode: ImpressionMode.IntraoralDigitalScan,
            DeliveryMethod: DeliveryMethod.LabCourier,
            PickupAddress: "المعادي الجديد",
            DueDateUtc: DateTimeOffset.UtcNow.AddDays(5),
            IsUrgent: true,
            Notes: "Updated notes",
            DiscountAmount: 0m,
            Items: [new CaseItemInput(case1.Items[0].LabServiceId, "11, 12, 21", "3M2")]);

        // 1. Receptionist CANNOT edit or delete by default
        Assert.Equal(HttpStatusCode.Forbidden, (await recClient.PutAsJsonAsync($"/api/v1/cases/{case1.Id}", editPayload)).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await recClient.DeleteAsync($"/api/v1/cases/{case1.Id}")).StatusCode);

        // 2. LabManager CAN edit and delete by default
        var mgrEdit = await managerClient.PutAsJsonAsync($"/api/v1/cases/{case1.Id}", editPayload);
        Assert.Equal(HttpStatusCode.OK, mgrEdit.StatusCode);
        var updated = (await mgrEdit.Content.ReadFromJsonAsync<CaseDetailDto>())!;
        Assert.Equal("مريض معدّل", updated.PatientName);
        Assert.Equal("3M2", updated.Items[0].Shade);
        Assert.Equal(3, updated.Items[0].UnitCount);

        // 3. LabManager CANNOT delegate permissions (UserManagement is LabOwner only)
        var mgrGrant = await managerClient.PutAsJsonAsync($"/api/v1/lab/staff/{recStaff.Id}",
            new UpdateStaffMemberRequest(recStaff.FullName, recStaff.Phone, recStaff.Role, recStaff.CanViewPrices, true,
                Permissions: recStaff.Permissions with { CanEditCases = true, CanDeleteCases = true }));
        Assert.Equal(HttpStatusCode.Forbidden, mgrGrant.StatusCode);

        // 4. LabOwner delegates CanEditCases + CanDeleteCases to Receptionist -> succeeds immediately
        await UpdatePermissionsAsync(owner, recStaff, recStaff.Permissions with { CanEditCases = true, CanDeleteCases = true });
        var recEdit = await recClient.PutAsJsonAsync($"/api/v1/cases/{case2.Id}", editPayload with { PatientName = "معدّل بالصلاحية" });
        Assert.Equal(HttpStatusCode.OK, recEdit.StatusCode);
        var recDel = await recClient.DeleteAsync($"/api/v1/cases/{case2.Id}");
        Assert.Equal(HttpStatusCode.NoContent, recDel.StatusCode);

        // 5. Revoking CanDeleteCases blocks Receptionist on the very next call
        await UpdatePermissionsAsync(owner, recStaff, recStaff.Permissions with { CanEditCases = false, CanDeleteCases = false });
        Assert.Equal(HttpStatusCode.Forbidden, (await recClient.DeleteAsync($"/api/v1/cases/{case1.Id}")).StatusCode);

        // 6. Owner deletes case1 cleanly
        Assert.Equal(HttpStatusCode.NoContent, (await owner.DeleteAsync($"/api/v1/cases/{case1.Id}")).StatusCode);
    }

    [Fact]
    public async Task StaffApi_CannotCreateASecondLabOwner()
    {
        using var owner = factory.CreateClient();
        await ApiTestHelpers.RegisterAndAuthenticateLabAsync(owner, "oneowner");
        var res = await owner.PostAsJsonAsync("/api/v1/lab/staff", NewStaff(AppRoles.LabOwner));
        Assert.Equal(HttpStatusCode.BadRequest, res.StatusCode);
    }

    [Fact]
    public async Task AssigningATechnicianAtIntake_RequiresTheAssignPermission()
    {
        using var owner = factory.CreateClient();
        await ApiTestHelpers.RegisterAndAuthenticateLabAsync(owner, "intaketech");
        var tech = await CreateAsync(owner, AppRoles.Technician);
        var (_, dataEntry) = await CreateAndLoginAsync(owner, AppRoles.DataEntry);

        var docRes = await owner.PostAsJsonAsync("/api/v1/doctors", new UpsertDoctorRequest(
            FullNameAr: "د. تجربة التعيين", Phone: $"010{Random.Shared.Next(10000000, 99999999)}",
            InitialClinicName: "عيادة", InitialClinicAddress: "القاهرة"));
        docRes.EnsureSuccessStatusCode();
        var doctor = (await docRes.Content.ReadFromJsonAsync<DoctorDetailDto>())!;
        var service = (await owner.GetFromJsonAsync<List<LabServiceDto>>("/api/v1/lab/services"))!
            .First(s => s.UnitType == ServiceUnitType.PerTooth);

        CreateCaseRequest NewCase(Guid? technicianId) => new(
            DoctorId: doctor.Id, ClinicId: null, PatientName: "مريض", ImpressionMode: ImpressionMode.IntraoralDigitalScan,
            DeliveryMethod: DeliveryMethod.LabCourier, PickupAddress: "القاهرة", DueDateUtc: DateTimeOffset.UtcNow.AddDays(3),
            IsUrgent: false, IsMockup: false, Notes: "", DiscountAmount: 0m, AdvanceDepositAmount: 0m,
            Items: [new CaseItemInput(service.Id, "11", "A2")], Stages: [ProductionStage.Design],
            InitialTechnicianId: technicianId);

        // Data entry may register cases, but not pick who works on them.
        Assert.Equal(HttpStatusCode.Forbidden, (await dataEntry.PostAsJsonAsync("/api/v1/cases", NewCase(tech.Id))).StatusCode);
        Assert.Equal(HttpStatusCode.Created, (await dataEntry.PostAsJsonAsync("/api/v1/cases", NewCase(null))).StatusCode);

        var ownerRes = await owner.PostAsJsonAsync("/api/v1/cases", NewCase(tech.Id));
        Assert.Equal(HttpStatusCode.Created, ownerRes.StatusCode);
        var created = (await ownerRes.Content.ReadFromJsonAsync<CaseDetailDto>())!;
        Assert.Equal(tech.Id, created.Stages.First().AssignedTechnicianId);
    }

    private static CreateStaffMemberRequest NewStaff(string role) => new(
        $"User {role}", $"{role.ToLowerInvariant()}.{Guid.NewGuid():N}@denttag.test",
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
