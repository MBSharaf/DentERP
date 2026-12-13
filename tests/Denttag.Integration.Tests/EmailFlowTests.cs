using System.Collections.Concurrent;
using System.Net;
using System.Net.Http.Json;
using System.Text.RegularExpressions;
using Denttag.Application.Abstractions;
using Denttag.Application.Auth;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;

namespace Denttag.Integration.Tests;

/// <summary>The API with a working (captured) mailbox, so tests can read what was emailed.</summary>
public sealed class EmailTestFactory : WebApplicationFactory<Program>
{
    public CapturingEmailSender Outbox { get; } = new();

    protected override void ConfigureWebHost(IWebHostBuilder builder) =>
        builder.ConfigureTestServices(services =>
        {
            services.RemoveAll<IEmailSender>();
            services.AddSingleton<IEmailSender>(Outbox);
        });

    public sealed class CapturingEmailSender : IEmailSender
    {
        private readonly ConcurrentQueue<EmailMessage> _sent = new();

        public bool IsConfigured => true;

        public Task SendAsync(EmailMessage message, CancellationToken ct = default)
        {
            _sent.Enqueue(message);
            return Task.CompletedTask;
        }

        public IReadOnlyList<EmailMessage> To(string email) =>
            _sent.Where(m => string.Equals(m.To, email, StringComparison.OrdinalIgnoreCase)).ToList();
    }
}

public sealed class EmailFlowTests(EmailTestFactory factory) : IClassFixture<EmailTestFactory>
{
    // Matches the verification link in the text body, e.g. "?verifyEmail=1&uid=3f2c...&token=CfDJ8%2B..."
    // and captures the user id and the URL-encoded token; rejects links without both parameters.
    private static readonly Regex VerifyLink = new(@"uid=(?<uid>[0-9a-fA-F-]{36})&token=(?<token>[^\s&]+)", RegexOptions.Compiled);

    // Matches the six-digit code on its own line, e.g. "123456"; rejects longer digit runs.
    // The code sits on a line of its own; matching anywhere in the body also caught six digits
    // that happened to appear in the owner's random test name ("Owner ab123456").
    private static readonly Regex ResetCode = new(@"^(?<code>\d{6})\r?$", RegexOptions.Compiled | RegexOptions.Multiline);

    [Fact]
    public async Task NewLab_GetsAVerificationEmail_AndStaysUnverifiedUntilTheLinkIsUsed()
    {
        using var client = factory.CreateClient();
        var auth = await ApiTestHelpers.RegisterAndAuthenticateLabAsync(client, "verify");
        Assert.False(auth.User.EmailConfirmed);

        var mail = Assert.Single(factory.Outbox.To(auth.User.Email));
        var link = VerifyLink.Match(mail.TextBody);
        Assert.True(link.Success, mail.TextBody);
        Assert.Equal(auth.User.UserId.ToString(), link.Groups["uid"].Value);

        using var anonymous = factory.CreateClient();
        var verified = await anonymous.PostAsJsonAsync("/api/v1/auth/verify-email",
            new VerifyEmailRequest(auth.User.UserId, Uri.UnescapeDataString(link.Groups["token"].Value)));
        Assert.Equal(HttpStatusCode.NoContent, verified.StatusCode);

        var me = await client.GetFromJsonAsync<CurrentUserDto>("/api/v1/auth/me");
        Assert.True(me!.EmailConfirmed);
    }

    [Fact]
    public async Task VerifyEmail_WithAForgedToken_IsRejected()
    {
        using var client = factory.CreateClient();
        var auth = await ApiTestHelpers.RegisterAndAuthenticateLabAsync(client, "forgedmail");

        using var anonymous = factory.CreateClient();
        var res = await anonymous.PostAsJsonAsync("/api/v1/auth/verify-email", new VerifyEmailRequest(auth.User.UserId, "not-a-real-token"));

        Assert.Equal(HttpStatusCode.BadRequest, res.StatusCode);
        var me = await client.GetFromJsonAsync<CurrentUserDto>("/api/v1/auth/me");
        Assert.False(me!.EmailConfirmed);
    }

    [Fact]
    public async Task ResendVerification_SendsAFreshLink()
    {
        using var client = factory.CreateClient();
        var auth = await ApiTestHelpers.RegisterAndAuthenticateLabAsync(client, "resend");

        var res = await client.PostAsync("/api/v1/auth/resend-verification", null);

        Assert.Equal(HttpStatusCode.NoContent, res.StatusCode);
        Assert.Equal(2, factory.Outbox.To(auth.User.Email).Count);
    }

    [Fact]
    public async Task ForgotPassword_EmailsACode_ThatResetsThePassword()
    {
        using var client = factory.CreateClient();
        var auth = await ApiTestHelpers.RegisterAndAuthenticateLabAsync(client, "forgot");
        var email = auth.User.Email;

        using var anonymous = factory.CreateClient();
        var forgot = await anonymous.PostAsJsonAsync("/api/v1/auth/forgot-password", new ForgotPasswordRequest(email));
        forgot.EnsureSuccessStatusCode();
        var body = await forgot.Content.ReadFromJsonAsync<ForgotPasswordResponseProbe>();
        Assert.Equal("Email", body!.Mode);

        var mail = factory.Outbox.To(email).Last();
        var code = ResetCode.Match(mail.TextBody);
        Assert.True(code.Success, mail.TextBody);

        var reset = await anonymous.PostAsJsonAsync("/api/v1/auth/reset-password",
            new ResetPasswordWithCodeRequest(email, code.Groups["code"].Value, "BrandNew@789"));
        Assert.Equal(HttpStatusCode.NoContent, reset.StatusCode);

        var login = await anonymous.PostAsJsonAsync("/api/v1/auth/login", new LoginRequest(email, "BrandNew@789"));
        login.EnsureSuccessStatusCode();
    }

    [Fact]
    public async Task ForgotPassword_ForAnUnknownEmail_LooksTheSame_AndSendsNothing()
    {
        var email = $"nobody.{Guid.NewGuid():N}@denttag.test";
        using var anonymous = factory.CreateClient();

        var forgot = await anonymous.PostAsJsonAsync("/api/v1/auth/forgot-password", new ForgotPasswordRequest(email));

        forgot.EnsureSuccessStatusCode();
        Assert.Empty(factory.Outbox.To(email));
    }

    private sealed record ForgotPasswordResponseProbe(string Message, string Mode);
}
