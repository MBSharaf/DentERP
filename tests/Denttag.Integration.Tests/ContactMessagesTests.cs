using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using Denttag.Application.Auth;
using Denttag.Application.Common;
using Denttag.Application.Contact;
using Microsoft.AspNetCore.Mvc.Testing;

namespace Denttag.Integration.Tests;

public sealed class ContactMessagesTests(WebApplicationFactory<Program> factory)
    : IClassFixture<WebApplicationFactory<Program>>
{
    private const string PublicContactUrl = "/api/v1/public/contact";
    private const string PlatformListUrl = "/api/v1/platform/contact-messages?pageSize=100";

    [Fact]
    public async Task AnonymousVisitor_CanSendMessage_AndPlatformAdminCanReadIt()
    {
        var anonymous = factory.CreateClient();
        var name = $"Visitor {Guid.NewGuid():N}"[..20];

        var sent = await anonymous.PostAsJsonAsync(PublicContactUrl, new SubmitContactMessageRequest(
            name, "visitor@lab.eg", "01024549574", "Nile Lab", "Demo", "We would like a demo of Denttag for our lab.", null));
        Assert.Equal(HttpStatusCode.Accepted, sent.StatusCode);

        using var admin = await AdminClientAsync();
        var page = await admin.GetFromJsonAsync<PagedResult<ContactMessageDto>>(PlatformListUrl);
        var message = Assert.Single(page!.Items, m => m.FullName == name);
        Assert.False(message.IsRead);
        Assert.Equal("visitor@lab.eg", message.Email);

        var read = await admin.PatchAsync($"/api/v1/platform/contact-messages/{message.Id}/read", null);
        Assert.Equal(HttpStatusCode.NoContent, read.StatusCode);

        var unread = await admin.GetFromJsonAsync<PagedResult<ContactMessageDto>>(PlatformListUrl + "&unreadOnly=true");
        Assert.DoesNotContain(unread!.Items, m => m.Id == message.Id);
    }

    [Fact]
    public async Task InvalidMessage_ReturnsBadRequestWithCode()
    {
        var anonymous = factory.CreateClient();

        var res = await anonymous.PostAsJsonAsync(PublicContactUrl, new SubmitContactMessageRequest(
            "Ahmed", null, null, null, null, "We would like a demo please.", null));

        Assert.Equal(HttpStatusCode.BadRequest, res.StatusCode);
        Assert.Contains("contact_channel_required", await res.Content.ReadAsStringAsync());
    }

    [Fact]
    public async Task HoneypotFilled_IsAcceptedButNotStored()
    {
        var bot = factory.CreateClient();
        var name = $"Bot {Guid.NewGuid():N}"[..16];

        var res = await bot.PostAsJsonAsync(PublicContactUrl, new SubmitContactMessageRequest(
            name, "bot@spam.example", null, null, null, "Buy cheap followers now!!!", "https://spam.example"));
        Assert.Equal(HttpStatusCode.Accepted, res.StatusCode);

        using var admin = await AdminClientAsync();
        var page = await admin.GetFromJsonAsync<PagedResult<ContactMessageDto>>(PlatformListUrl);
        Assert.DoesNotContain(page!.Items, m => m.FullName == name);
    }

    [Fact]
    public async Task LabOwner_CannotListContactMessages()
    {
        var lab = factory.CreateClient();
        await ApiTestHelpers.RegisterAndAuthenticateLabAsync(lab, "contact");

        var res = await lab.GetAsync(PlatformListUrl);

        Assert.Equal(HttpStatusCode.Forbidden, res.StatusCode);
    }

    private async Task<HttpClient> AdminClientAsync()
    {
        var admin = factory.CreateClient();
        var res = await admin.PostAsJsonAsync("/api/v1/auth/login", new LoginRequest("admin@denttag.eg", "Admin@12345"));
        res.EnsureSuccessStatusCode();
        var auth = (await res.Content.ReadFromJsonAsync<AuthResponse>())!;
        admin.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", auth.AccessToken);
        return admin;
    }
}
