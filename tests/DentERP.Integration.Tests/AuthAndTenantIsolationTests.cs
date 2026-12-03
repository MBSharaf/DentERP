using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using DentERP.Application.Auth;
using DentERP.Application.Common;
using DentERP.Application.Staff;
using DentERP.Domain.Enums;
using Microsoft.AspNetCore.Mvc.Testing;

namespace DentERP.Integration.Tests;

public sealed class AuthAndTenantIsolationTests(WebApplicationFactory<Program> factory)
    : IClassFixture<WebApplicationFactory<Program>>
{
    [Fact]
    public async Task RegisterLoginRefreshAndFinancePin_WorksEndToEnd()
    {
        using var client = factory.CreateClient();
        var auth = await ApiTestHelpers.RegisterAndAuthenticateLabAsync(client, "authflow");

        Assert.NotEmpty(auth.AccessToken);
        Assert.NotEmpty(auth.RefreshToken);
        Assert.Equal(AppRoles.LabOwner, auth.User.Role);
        Assert.NotNull(auth.User.TenantId);

        // Refresh rotates token and revokes previous token
        var refreshRes = await client.PostAsJsonAsync("/api/v1/auth/refresh", new RefreshTokenRequest(auth.RefreshToken));
        Assert.Equal(HttpStatusCode.OK, refreshRes.StatusCode);
        var rotated = await refreshRes.Content.ReadFromJsonAsync<AuthResponse>();
        Assert.NotNull(rotated);
        Assert.NotEqual(auth.RefreshToken, rotated.RefreshToken);

        var replayRes = await client.PostAsJsonAsync("/api/v1/auth/refresh", new RefreshTokenRequest(auth.RefreshToken));
        Assert.Equal(HttpStatusCode.Unauthorized, replayRes.StatusCode);

        // Finance PIN setup & verification
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", rotated.AccessToken);
        var setPinRes = await client.PostAsJsonAsync("/api/v1/auth/finance-pin", new SetFinancePinRequest("Password123!", "4829"));
        Assert.Equal(HttpStatusCode.NoContent, setPinRes.StatusCode);

        var okPin = await client.PostAsJsonAsync("/api/v1/auth/finance-pin/verify", new VerifyFinancePinRequest("4829"));
        var okJson = await okPin.Content.ReadFromJsonAsync<PinResult>();
        Assert.True(okJson?.Valid);

        var badPin = await client.PostAsJsonAsync("/api/v1/auth/finance-pin/verify", new VerifyFinancePinRequest("0000"));
        var badJson = await badPin.Content.ReadFromJsonAsync<PinResult>();
        Assert.False(badJson?.Valid);

        // Account password verification for revealing hidden financial figures
        var badPwdRes = await client.PostAsJsonAsync("/api/v1/auth/verify-password", new VerifyPasswordRequest("WrongPass@999"));
        Assert.Equal(HttpStatusCode.Unauthorized, badPwdRes.StatusCode);

        var okPwdRes = await client.PostAsJsonAsync("/api/v1/auth/verify-password", new VerifyPasswordRequest("Password123!"));
        Assert.Equal(HttpStatusCode.OK, okPwdRes.StatusCode);
        var okPwdJson = await okPwdRes.Content.ReadFromJsonAsync<PinResult>();
        Assert.True(okPwdJson?.Valid);
    }

    [Fact]
    public async Task CrossTenantAccess_IsStrictlyBlockedBetweenLaboratories()
    {
        using var clientA = factory.CreateClient();
        using var clientB = factory.CreateClient();

        var labA = await ApiTestHelpers.RegisterAndAuthenticateLabAsync(clientA, "labA");
        var labB = await ApiTestHelpers.RegisterAndAuthenticateLabAsync(clientB, "labB");
        Assert.NotEqual(labA.User.TenantId, labB.User.TenantId);

        // Lab A creates a technician staff member
        var createStaffRes = await clientA.PostAsJsonAsync("/api/v1/lab/staff", new CreateStaffMemberRequest(
            FullName: "Tech Lab A",
            Email: $"tech.{Guid.NewGuid():N}@laba.test",
            Phone: "01111111111",
            Password: "Password123!",
            Role: AppRoles.Technician,
            CanViewPrices: false));
        Assert.Equal(HttpStatusCode.Created, createStaffRes.StatusCode);
        var staffA = await createStaffRes.Content.ReadFromJsonAsync<StaffMemberDto>();
        Assert.NotNull(staffA);
        Assert.False(staffA.CanViewPrices);

        // Lab B cannot see Lab A's staff in list
        var listB = await clientB.GetFromJsonAsync<PagedResult<StaffMemberDto>>("/api/v1/lab/staff");
        Assert.NotNull(listB);
        Assert.DoesNotContain(listB.Items, s => s.Id == staffA.Id);

        // Lab B cannot update or delete Lab A's staff (must get 404, zero leak)
        var updateAttempt = await clientB.PutAsJsonAsync($"/api/v1/lab/staff/{staffA.Id}",
            new UpdateStaffMemberRequest("Hacked", "01000000000", AppRoles.LabManager, true, true));
        Assert.Equal(HttpStatusCode.NotFound, updateAttempt.StatusCode);

        var deleteAttempt = await clientB.DeleteAsync($"/api/v1/lab/staff/{staffA.Id}");
        Assert.Equal(HttpStatusCode.NotFound, deleteAttempt.StatusCode);

        // Lab B's audit log contains zero entries belonging to Lab A
        var auditB = await clientB.GetFromJsonAsync<PagedResult<AuditLogDto>>("/api/v1/lab/audit-logs");
        Assert.NotNull(auditB);
        Assert.All(auditB.Items, log => Assert.Equal(labB.User.TenantId, log.TenantId));
    }

    private sealed record PinResult(bool Valid);
}
