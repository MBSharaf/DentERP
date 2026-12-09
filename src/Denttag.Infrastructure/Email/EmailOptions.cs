namespace Denttag.Infrastructure.Email;

/// <summary>
/// SMTP settings for transactional email. The password is a secret: set it with <c>dotnet user-secrets</c>
/// in development and <c>Email__SmtpPassword</c> in production. Never commit real values.
/// </summary>
public sealed class EmailOptions
{
    public const string SectionName = "Email";
    private const int DefaultSmtpPort = 587;

    public string SmtpHost { get; set; } = string.Empty;
    public int SmtpPort { get; set; } = DefaultSmtpPort;
    public string SmtpUsername { get; set; } = string.Empty;
    public string SmtpPassword { get; set; } = string.Empty;
    public bool EnableSsl { get; set; } = true;

    /// <summary>Sender address, e.g. no-reply@denttag.com.</summary>
    public string FromAddress { get; set; } = string.Empty;
    public string FromName { get; set; } = "دنت تاج · Denttag";

    /// <summary>Public address of the web app, e.g. https://app.denttag.com. Links in emails point here.</summary>
    public string PublicAppUrl { get; set; } = string.Empty;

    public bool IsConfigured => !string.IsNullOrWhiteSpace(SmtpHost) && !string.IsNullOrWhiteSpace(FromAddress);
}
