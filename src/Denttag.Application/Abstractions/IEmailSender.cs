namespace Denttag.Application.Abstractions;

/// <summary>One outgoing email. <see cref="TextBody"/> is the plain-text twin of <see cref="HtmlBody"/>.</summary>
public sealed record EmailMessage(string To, string Subject, string HtmlBody, string TextBody);

/// <summary>Sends transactional email (verification links, password-reset codes).</summary>
public interface IEmailSender
{
    /// <summary>False when no mail server is set up; callers then fall back to flows that need no email.</summary>
    bool IsConfigured { get; }

    Task SendAsync(EmailMessage message, CancellationToken ct = default);
}
