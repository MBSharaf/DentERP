using System.Net;
using System.Net.Mail;
using System.Net.Mime;
using System.Text;
using Denttag.Application.Abstractions;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace Denttag.Infrastructure.Email;

/// <summary>Sends email over SMTP. Without settings it only logs, so development and tests need no mail server.</summary>
public sealed class SmtpEmailSender(IOptions<EmailOptions> options, ILogger<SmtpEmailSender> logger) : IEmailSender
{
    private readonly EmailOptions _options = options.Value;

    public bool IsConfigured => _options.IsConfigured;

    public async Task SendAsync(EmailMessage message, CancellationToken ct = default)
    {
        if (!IsConfigured)
        {
            logger.LogWarning("Email is not configured; skipped \"{Subject}\" to {To}.", message.Subject, message.To);
            return;
        }

        using var mail = new MailMessage
        {
            From = new MailAddress(_options.FromAddress, _options.FromName, Encoding.UTF8),
            Subject = message.Subject,
            SubjectEncoding = Encoding.UTF8,
            Body = message.TextBody,
            BodyEncoding = Encoding.UTF8,
        };
        mail.To.Add(message.To);
        mail.AlternateViews.Add(AlternateView.CreateAlternateViewFromString(message.HtmlBody, Encoding.UTF8, MediaTypeNames.Text.Html));

        using var smtp = new SmtpClient(_options.SmtpHost, _options.SmtpPort) { EnableSsl = _options.EnableSsl };
        if (!string.IsNullOrWhiteSpace(_options.SmtpUsername))
            smtp.Credentials = new NetworkCredential(_options.SmtpUsername, _options.SmtpPassword);

        await smtp.SendMailAsync(mail, ct);
    }
}
