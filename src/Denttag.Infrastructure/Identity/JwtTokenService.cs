using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.Tokens;

namespace Denttag.Infrastructure.Identity;

public sealed class JwtOptions
{
    public const string SectionName = "Jwt";
    public string Issuer { get; set; } = "Denttag";
    public string Audience { get; set; } = "Denttag.Clients";
    public string SigningKey { get; set; } = string.Empty;
    public int AccessTokenMinutes { get; set; } = 30;
    public int RefreshTokenDays { get; set; } = 14;
}

public sealed class JwtTokenService(IOptions<JwtOptions> options)
{
    private readonly JwtOptions _options = options.Value;

    public (string AccessToken, DateTimeOffset ExpiresAtUtc) CreateAccessToken(AppUser user, Guid? tenantId = null)
    {
        var activeTenant = tenantId ?? user.TenantId;
        if (string.IsNullOrWhiteSpace(_options.SigningKey) || _options.SigningKey.Length < 32)
            throw new InvalidOperationException("Jwt:SigningKey must be configured with at least 32 characters.");

        var expires = DateTimeOffset.UtcNow.AddMinutes(_options.AccessTokenMinutes);
        var claims = new List<Claim>
        {
            new(JwtRegisteredClaimNames.Sub, user.Id.ToString()),
            new(ClaimTypes.NameIdentifier, user.Id.ToString()),
            new(JwtRegisteredClaimNames.Email, user.Email ?? string.Empty),
            new(ClaimTypes.Email, user.Email ?? string.Empty),
            new(ClaimTypes.Role, user.Role),
            new(DentClaimTypes.FullName, user.FullName),
            new(DentClaimTypes.CanViewPrices, user.CanViewPrices ? "true" : "false"),
            new(JwtRegisteredClaimNames.Jti, Guid.NewGuid().ToString("N")),
        };

        if (activeTenant.HasValue)
        {
            claims.Add(new Claim(DentClaimTypes.TenantId, activeTenant.Value.ToString()));
        }

        var key = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(_options.SigningKey));
        var credentials = new SigningCredentials(key, SecurityAlgorithms.HmacSha256);

        var token = new JwtSecurityToken(
            issuer: _options.Issuer,
            audience: _options.Audience,
            claims: claims,
            notBefore: DateTime.UtcNow,
            expires: expires.UtcDateTime,
            signingCredentials: credentials);

        return (new JwtSecurityTokenHandler().WriteToken(token), expires);
    }

    /// <summary>Issues a strictly scoped JWT for a Doctor opening their unique revocable Doctor Portal Link.</summary>
    public (string AccessToken, DateTimeOffset ExpiresAtUtc) CreateDoctorPortalLinkToken(
        Guid tenantId,
        Guid doctorId,
        Guid portalLinkId,
        string doctorFullName,
        DateTimeOffset? linkExpiresAtUtc)
    {
        if (string.IsNullOrWhiteSpace(_options.SigningKey) || _options.SigningKey.Length < 32)
            throw new InvalidOperationException("Jwt:SigningKey must be configured with at least 32 characters.");

        var defaultExpiry = DateTimeOffset.UtcNow.AddHours(12);
        var expires = linkExpiresAtUtc.HasValue && linkExpiresAtUtc.Value < defaultExpiry
            ? linkExpiresAtUtc.Value
            : defaultExpiry;

        var claims = new List<Claim>
        {
            new(JwtRegisteredClaimNames.Sub, doctorId.ToString()),
            new(ClaimTypes.NameIdentifier, doctorId.ToString()),
            new(ClaimTypes.Role, Domain.Enums.AppRoles.Doctor),
            new(DentClaimTypes.TenantId, tenantId.ToString()),
            new(DentClaimTypes.DoctorId, doctorId.ToString()),
            new(DentClaimTypes.PortalLinkId, portalLinkId.ToString()),
            new(DentClaimTypes.FullName, doctorFullName),
            new(DentClaimTypes.CanViewPrices, "false"),
            new(JwtRegisteredClaimNames.Jti, Guid.NewGuid().ToString("N")),
        };

        var key = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(_options.SigningKey));
        var credentials = new SigningCredentials(key, SecurityAlgorithms.HmacSha256);

        var token = new JwtSecurityToken(
            issuer: _options.Issuer,
            audience: _options.Audience,
            claims: claims,
            notBefore: DateTime.UtcNow,
            expires: expires.UtcDateTime,
            signingCredentials: credentials);

        return (new JwtSecurityTokenHandler().WriteToken(token), expires);
    }

    public (string RawToken, string TokenHash, DateTimeOffset ExpiresAtUtc) CreateRefreshToken()
    {
        var bytes = RandomNumberGenerator.GetBytes(48);
        var raw = Convert.ToBase64String(bytes)
            .Replace('+', '-')
            .Replace('/', '_')
            .TrimEnd('=');
        return (raw, HashToken(raw), DateTimeOffset.UtcNow.AddDays(_options.RefreshTokenDays));
    }

    public static string HashToken(string rawToken)
    {
        var hash = SHA256.HashData(Encoding.UTF8.GetBytes(rawToken));
        return Convert.ToHexString(hash);
    }
}
