namespace Denttag.Infrastructure.Payments;

/// <summary>
/// Paymob (Egypt) settings. Keys are secrets: set them with <c>dotnet user-secrets</c> in development
/// and environment variables (<c>Paymob__SecretKey</c>, ...) in production. Never commit real values.
/// </summary>
public sealed class PaymobOptions
{
    public const string SectionName = "Paymob";

    /// <summary>Egypt API base. Intention API lives at {ApiBaseUrl}/v1/intention/.</summary>
    public string ApiBaseUrl { get; set; } = "https://accept.paymob.com";

    /// <summary>Hosted Unified Checkout page; the browser is sent here with the public key and client secret.</summary>
    public string CheckoutUrl { get; set; } = "https://accept.paymob.com/unifiedcheckout/";

    /// <summary>Dashboard > Settings > Account info > Secret key (server only).</summary>
    public string SecretKey { get; set; } = string.Empty;

    /// <summary>Dashboard > Settings > Account info > Public key (safe in URLs).</summary>
    public string PublicKey { get; set; } = string.Empty;

    /// <summary>Dashboard > Settings > Account info > HMAC; signs the transaction callbacks.</summary>
    public string HmacSecret { get; set; } = string.Empty;

    /// <summary>
    /// Comma-separated payment integration IDs to offer (card, mobile wallet, ...), from
    /// Dashboard > Developers > Payment integrations. A string so an empty environment variable binds cleanly.
    /// </summary>
    public string IntegrationIds { get; set; } = string.Empty;

    public int[] IntegrationIdList =>
        IntegrationIds.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
            .Select(id => int.TryParse(id, out var parsed) ? parsed : 0)
            .Where(id => id > 0)
            .ToArray();

    /// <summary>Public HTTPS address of the web app, e.g. https://erp.example.com. Callback and return URLs are built from it.</summary>
    public string PublicAppUrl { get; set; } = string.Empty;

    public bool IsConfigured =>
        !string.IsNullOrWhiteSpace(SecretKey)
        && !string.IsNullOrWhiteSpace(PublicKey)
        && !string.IsNullOrWhiteSpace(HmacSecret)
        && IntegrationIdList.Length > 0
        && !string.IsNullOrWhiteSpace(PublicAppUrl);

    public string NotificationUrl => $"{PublicAppUrl.TrimEnd('/')}/api/v1/payments/paymob/webhook";

    public string RedirectionUrl(Guid checkoutId) => $"{PublicAppUrl.TrimEnd('/')}/?checkout={checkoutId}";
}
