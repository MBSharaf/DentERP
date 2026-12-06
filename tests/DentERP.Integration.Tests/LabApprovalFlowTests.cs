using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using DentERP.Application.Auth;
using DentERP.Application.Common;
using DentERP.Application.Platform;
using DentERP.Application.Tenants;
using DentERP.Domain.Enums;
using Microsoft.AspNetCore.Mvc.Testing;

namespace DentERP.Integration.Tests;

/// <summary>A self-registered lab waits for the platform to contact and approve it; the trial starts at approval.</summary>
public sealed class LabApprovalFlowTests(WebApplicationFactory<Program> factory)
    : IClassFixture<WebApplicationFactory<Program>>
{
    [Fact]
    public async Task NewLab_IsPending_AndBlocked_UntilThePlatformApprovesIt()
    {
        using var lab = factory.CreateClient();
        var auth = await ApiTestHelpers.RegisterAndAuthenticateLabAsync(lab, "pending", approve: false);
        var labId = auth.User.TenantId!.Value;
        Assert.Equal(LabApprovalStatus.PendingApproval, auth.User.LabApprovalStatus);

        var blocked = await lab.GetAsync("/api/v1/cases");
        Assert.Equal(HttpStatusCode.Forbidden, blocked.StatusCode);
        Assert.Contains("lab_pending_approval", await blocked.Content.ReadAsStringAsync());
        Assert.Equal(HttpStatusCode.OK, (await lab.GetAsync("/api/v1/auth/me")).StatusCode);

        using var admin = await AdminClientAsync();
        var queue = (await admin.GetFromJsonAsync<PagedResult<LabApprovalRequestDto>>("/api/v1/admin/lab-approvals?status=PendingApproval&pageSize=200"))!;
        var request = Assert.Single(queue.Items, r => r.LabId == labId);
        Assert.Equal(auth.User.Email, request.OwnerEmail);

        var feed = (await admin.GetFromJsonAsync<NotificationsFeedDto>("/api/v1/notifications"))!;
        Assert.Contains(feed.Items, n => n.EntityId == labId.ToString());

        var approve = await admin.PostAsJsonAsync($"/api/v1/admin/lab-approvals/{labId}/approve", new ApproveLabRequest("Called the owner"));
        Assert.Equal(HttpStatusCode.OK, approve.StatusCode);

        Assert.Equal(HttpStatusCode.OK, (await lab.GetAsync("/api/v1/cases")).StatusCode);
        var me = (await lab.GetFromJsonAsync<CurrentUserDto>("/api/v1/auth/me"))!;
        Assert.Equal(LabApprovalStatus.Approved, me.LabApprovalStatus);
        Assert.InRange(me.Subscription!.DaysRemaining, 29, 30);
    }

    [Fact]
    public async Task RejectedLab_SeesTheReason_AndStaysBlocked()
    {
        using var lab = factory.CreateClient();
        var auth = await ApiTestHelpers.RegisterAndAuthenticateLabAsync(lab, "rejected", approve: false);
        var labId = auth.User.TenantId!.Value;
        using var admin = await AdminClientAsync();

        var noReason = await admin.PostAsJsonAsync($"/api/v1/admin/lab-approvals/{labId}/reject", new RejectLabRequest(""));
        Assert.Equal(HttpStatusCode.BadRequest, noReason.StatusCode);
        var reject = await admin.PostAsJsonAsync($"/api/v1/admin/lab-approvals/{labId}/reject", new RejectLabRequest("Could not reach the lab"));
        Assert.Equal(HttpStatusCode.OK, reject.StatusCode);

        var me = (await lab.GetFromJsonAsync<CurrentUserDto>("/api/v1/auth/me"))!;
        Assert.Equal(LabApprovalStatus.Rejected, me.LabApprovalStatus);
        Assert.Equal("Could not reach the lab", me.LabRejectionReason);
        var blocked = await lab.GetAsync("/api/v1/cases");
        Assert.Equal(HttpStatusCode.Forbidden, blocked.StatusCode);
        Assert.Contains("lab_rejected", await blocked.Content.ReadAsStringAsync());
    }

    [Fact]
    public async Task OnlyThePlatform_CanApproveLabs()
    {
        using var other = factory.CreateClient();
        await ApiTestHelpers.RegisterAndAuthenticateLabAsync(other, "approver");
        using var pending = factory.CreateClient();
        var auth = await ApiTestHelpers.RegisterAndAuthenticateLabAsync(pending, "victim", approve: false);

        var attempt = await other.PostAsJsonAsync($"/api/v1/admin/lab-approvals/{auth.User.TenantId}/approve", new ApproveLabRequest(null));
        Assert.Equal(HttpStatusCode.Forbidden, attempt.StatusCode);
    }

    private async Task<HttpClient> AdminClientAsync()
    {
        var admin = factory.CreateClient();
        var res = await admin.PostAsJsonAsync("/api/v1/auth/login", new LoginRequest("admin@denterp.eg", "Admin@12345"));
        res.EnsureSuccessStatusCode();
        var auth = (await res.Content.ReadFromJsonAsync<AuthResponse>())!;
        admin.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", auth.AccessToken);
        return admin;
    }
}
