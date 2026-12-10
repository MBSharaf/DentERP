using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text;
using Denttag.Application.Auth;
using Denttag.Application.Common;
using Denttag.Application.Platform;
using Denttag.Application.Portal;
using Denttag.Application.Staff;
using Denttag.Domain.Entities;
using Denttag.Domain.Enums;
using Microsoft.AspNetCore.Mvc.Testing;

namespace Denttag.Integration.Tests;

/// <summary>Doctor portal: lab-created doctor logins, own-cases-only visibility, and HTML design approval.</summary>
public sealed class DoctorPortalTests(WebApplicationFactory<Program> factory)
    : IClassFixture<WebApplicationFactory<Program>>
{
    private const string FirstPassword = "Doctor@123";
    private const string NewPassword = "MyOwn@4567";

    [Fact]
    public async Task Doctor_SignsInWithMobile_MustChangePassword_ThenSeesOnlyOwnCases()
    {
        using var owner = factory.CreateClient();
        await ApiTestHelpers.RegisterAndAuthenticateLabAsync(owner, "portal");
        var (doctorA, caseA) = await ApiTestHelpers.CreateDoctorAndCaseAsync(owner);
        var (_, caseB) = await ApiTestHelpers.CreateDoctorAndCaseAsync(owner);
        var phone = await EnablePortalAsync(owner, doctorA.Id);

        using var doctor = factory.CreateClient();
        var auth = await LoginAsync(doctor, phone, FirstPassword);
        Assert.Equal(AppRoles.Doctor, auth.User.Role);
        Assert.True(auth.User.MustChangePassword);

        // Blocked until the first password is changed.
        Assert.Equal(HttpStatusCode.Forbidden, (await doctor.GetAsync("/api/v1/portal/cases")).StatusCode);
        (await doctor.PostAsJsonAsync("/api/v1/auth/change-password", new ChangePasswordRequest(FirstPassword, NewPassword))).EnsureSuccessStatusCode();
        await LoginAsync(doctor, phone, NewPassword);

        var cases = (await doctor.GetFromJsonAsync<PagedResult<PortalCaseDto>>("/api/v1/portal/cases"))!;
        Assert.Equal(caseA.Id, Assert.Single(cases.Items).Id);
        Assert.Equal(HttpStatusCode.NotFound, (await doctor.GetAsync($"/api/v1/portal/cases/{caseB.Id}/designs")).StatusCode);
    }

    [Fact]
    public async Task Doctor_CannotReachAnyLabEndpoint()
    {
        var (_, _, doctor, _) = await SetUpPortalAsync("portalwall");
        foreach (var path in new[] { "/api/v1/cases", "/api/v1/doctors", "/api/v1/invoices", "/api/v1/lab/staff", "/api/v1/milling/blocks" })
            Assert.Equal(HttpStatusCode.Forbidden, (await doctor.GetAsync(path)).StatusCode);
    }

    [Fact]
    public async Task LabDesign_Rejected_RequiresReason_AndLabSeesTheReasonImmediately()
    {
        var (owner, dentalCase, doctor, _) = await SetUpPortalAsync("portalrej");
        var design = await UploadLabDesignAsync(owner, dentalCase.Id);
        Assert.Equal(DesignReviewStatus.PendingReview, design.Status);

        var seen = (await doctor.GetFromJsonAsync<List<CaseDesignDto>>($"/api/v1/portal/cases/{dentalCase.Id}/designs"))!;
        Assert.Equal(design.Id, Assert.Single(seen).Id);

        var noReason = await doctor.PostAsJsonAsync($"/api/v1/portal/designs/{design.Id}/reject", new RejectDesignRequest(" "));
        Assert.Equal(HttpStatusCode.BadRequest, noReason.StatusCode);

        var rejected = await doctor.PostAsJsonAsync($"/api/v1/portal/designs/{design.Id}/reject", new RejectDesignRequest("Margin is short on 11"));
        Assert.Equal(HttpStatusCode.OK, rejected.StatusCode);

        var labView = (await owner.GetFromJsonAsync<List<CaseDesignDto>>($"/api/v1/cases/{dentalCase.Id}/designs"))!;
        var d = Assert.Single(labView);
        Assert.Equal(DesignReviewStatus.Rejected, d.Status);
        Assert.Equal("Margin is short on 11", d.RejectionReason);

        var feed = (await owner.GetFromJsonAsync<NotificationsFeedDto>("/api/v1/notifications"))!;
        Assert.Contains(feed.Items, n => n.EntityId == dentalCase.Id.ToString());

        // A decision is final.
        Assert.Equal(HttpStatusCode.BadRequest, (await doctor.PostAsync($"/api/v1/portal/designs/{design.Id}/approve", null)).StatusCode);
    }

    [Fact]
    public async Task LabDesign_Approved_ShowsApprovedToLab()
    {
        var (owner, dentalCase, doctor, _) = await SetUpPortalAsync("portalok");
        var design = await UploadLabDesignAsync(owner, dentalCase.Id);

        var ok = await doctor.PostAsync($"/api/v1/portal/designs/{design.Id}/approve", null);
        Assert.Equal(HttpStatusCode.OK, ok.StatusCode);

        var d = Assert.Single((await owner.GetFromJsonAsync<List<CaseDesignDto>>($"/api/v1/cases/{dentalCase.Id}/designs"))!);
        Assert.Equal(DesignReviewStatus.Approved, d.Status);
        Assert.NotNull(d.ReviewedAtUtc);
    }

    [Fact]
    public async Task SupportedDesignFormats_AreAccepted_MaliciousBlocked_AndHtmlDownloadsSandboxed()
    {
        var (owner, dentalCase, doctor, _) = await SetUpPortalAsync("portalhtml");

        using var bad = Multipart("malware.exe", "MZ\x90\x00");
        Assert.Equal(HttpStatusCode.BadRequest, (await owner.PostAsync($"/api/v1/cases/{dentalCase.Id}/designs", bad)).StatusCode);

        using var stl = Multipart("scan.stl", "solid dental\nendsolid dental");
        Assert.Equal(HttpStatusCode.Created, (await owner.PostAsync($"/api/v1/cases/{dentalCase.Id}/designs", stl)).StatusCode);

        var design = await UploadLabDesignAsync(owner, dentalCase.Id);
        var download = await doctor.GetAsync($"/api/v1/portal/designs/{design.Id}/download");
        Assert.Equal(HttpStatusCode.OK, download.StatusCode);
        Assert.Equal("attachment", download.Content.Headers.ContentDisposition?.DispositionType);
        Assert.Contains("sandbox", string.Join(";", download.Headers.GetValues("Content-Security-Policy")));
        Assert.Contains("<html", await download.Content.ReadAsStringAsync());
    }

    [Fact]
    public async Task Doctor_CanSendAnHtmlFileToTheLab()
    {
        var (owner, dentalCase, doctor, _) = await SetUpPortalAsync("portalsend");
        using var content = Multipart("my-notes.html", "<html><body>please widen</body></html>");
        var res = await doctor.PostAsync($"/api/v1/portal/cases/{dentalCase.Id}/designs", content);
        Assert.Equal(HttpStatusCode.Created, res.StatusCode);

        var d = Assert.Single((await owner.GetFromJsonAsync<List<CaseDesignDto>>($"/api/v1/cases/{dentalCase.Id}/designs"))!);
        Assert.Equal(DesignDirection.DoctorToLab, d.Direction);
        Assert.Equal(DesignReviewStatus.Shared, d.Status);
        var file = await owner.GetAsync($"/api/v1/cases/{dentalCase.Id}/designs/{d.Id}/download");
        Assert.Contains("please widen", await file.Content.ReadAsStringAsync());
    }

    [Fact]
    public async Task OnlyLabOwner_CanCreateDoctorLogins_AndDisablingLocksTheDoctorOut()
    {
        var (owner, _, doctor, doctorId) = await SetUpPortalAsync("portaladm");

        var managerEmail = $"mgr.{Guid.NewGuid():N}@denttag.test";
        (await owner.PostAsJsonAsync("/api/v1/lab/staff", new CreateStaffMemberRequest("Mgr", managerEmail, "01100000001", "Mgr@12345", AppRoles.LabManager))).EnsureSuccessStatusCode();
        using var manager = factory.CreateClient();
        await LoginAsync(manager, managerEmail, "Mgr@12345");
        var attempt = await manager.PostAsJsonAsync($"/api/v1/doctors/{doctorId}/portal-access", new EnableDoctorPortalRequest("01299998888", FirstPassword));
        Assert.Equal(HttpStatusCode.Forbidden, attempt.StatusCode);

        Assert.Equal(HttpStatusCode.NoContent, (await owner.DeleteAsync($"/api/v1/doctors/{doctorId}/portal-access")).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await doctor.GetAsync("/api/v1/portal/cases")).StatusCode);
    }

    // --- helpers ---

    private async Task<(HttpClient Owner, Denttag.Application.Cases.CaseDetailDto Case, HttpClient Doctor, Guid DoctorId)> SetUpPortalAsync(string prefix)
    {
        var owner = factory.CreateClient();
        await ApiTestHelpers.RegisterAndAuthenticateLabAsync(owner, prefix);
        var (doc, dentalCase) = await ApiTestHelpers.CreateDoctorAndCaseAsync(owner);
        var phone = await EnablePortalAsync(owner, doc.Id);

        var doctor = factory.CreateClient();
        await LoginAsync(doctor, phone, FirstPassword);
        (await doctor.PostAsJsonAsync("/api/v1/auth/change-password", new ChangePasswordRequest(FirstPassword, NewPassword))).EnsureSuccessStatusCode();
        await LoginAsync(doctor, phone, NewPassword);
        return (owner, dentalCase, doctor, doc.Id);
    }

    private static async Task<string> EnablePortalAsync(HttpClient owner, Guid doctorId)
    {
        var phone = $"012{Random.Shared.Next(10000000, 99999999)}";
        var res = await owner.PostAsJsonAsync($"/api/v1/doctors/{doctorId}/portal-access", new EnableDoctorPortalRequest(phone, FirstPassword));
        Assert.Equal(HttpStatusCode.OK, res.StatusCode);
        var access = (await res.Content.ReadFromJsonAsync<DoctorPortalAccessDto>())!;
        Assert.True(access.Enabled);
        return phone;
    }

    private static async Task<AuthResponse> LoginAsync(HttpClient client, string login, string password)
    {
        client.DefaultRequestHeaders.Authorization = null;
        var res = await client.PostAsJsonAsync("/api/v1/auth/login", new LoginRequest(login, password));
        Assert.Equal(HttpStatusCode.OK, res.StatusCode);
        var auth = (await res.Content.ReadFromJsonAsync<AuthResponse>())!;
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", auth.AccessToken);
        return auth;
    }

    private static async Task<CaseDesignDto> UploadLabDesignAsync(HttpClient owner, Guid caseId)
    {
        using var content = Multipart("design-v1.html", "<html><body><h1>Crown 11</h1></body></html>");
        var res = await owner.PostAsync($"/api/v1/cases/{caseId}/designs", content);
        Assert.Equal(HttpStatusCode.Created, res.StatusCode);
        return (await res.Content.ReadFromJsonAsync<CaseDesignDto>())!;
    }

    private static MultipartFormDataContent Multipart(string fileName, string body)
    {
        var form = new MultipartFormDataContent();
        var file = new ByteArrayContent(Encoding.UTF8.GetBytes(body));
        file.Headers.ContentType = new MediaTypeHeaderValue("text/html");
        form.Add(file, "file", fileName);
        return form;
    }
}
