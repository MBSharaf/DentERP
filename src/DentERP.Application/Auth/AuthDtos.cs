using DentERP.Application.Staff;

namespace DentERP.Application.Auth;

public sealed record LoginRequest(string Email, string Password, string? DeviceInfo = null);

public sealed record RefreshTokenRequest(string RefreshToken);

public sealed record LogoutRequest(string? RefreshToken = null);

public sealed record RegisterLabRequest(
    string LabNameAr,
    string LabNameEn,
    string Governorate,
    string City,
    string PhonePrimary,
    string OwnerFullName,
    string OwnerEmail,
    string Password);

public sealed record ChangePasswordRequest(string CurrentPassword, string NewPassword);

public sealed record SetFinancePinRequest(string CurrentPassword, string? NewPin);

public sealed record VerifyFinancePinRequest(string Pin);

public sealed record TenantSubscriptionDto(
    string PlanName,
    decimal MonthlyPriceEgp,
    string CurrencyCode,
    string Status,
    bool IsTrial,
    bool IsExpired,
    DateTimeOffset StartedAtUtc,
    DateTimeOffset EndsAtUtc,
    int DaysRemaining,
    long TotalSecondsRemaining,
    string? LastRenewalReference);

public sealed record CurrentUserDto(
    Guid UserId,
    Guid? TenantId,
    string? LabNameAr,
    string? LabNameEn,
    string FullName,
    string Email,
    string Phone,
    string Role,
    bool CanViewPrices,
    bool HasFinancePin,
    string PreferredLang,
    string PreferredTheme,
    string SpecialtyLabel,
    string AllowedStagesCsv,
    string AllowedCategoriesCsv,
    UserPermissionsDto Permissions,
    TenantSubscriptionDto? Subscription = null);

public sealed record AuthResponse(
    string AccessToken,
    string RefreshToken,
    DateTimeOffset AccessTokenExpiresAtUtc,
    CurrentUserDto User);

public interface IAuthService
{
    Task<AuthResponse> LoginAsync(LoginRequest request, CancellationToken ct = default);
    Task<AuthResponse> RegisterLabAsync(RegisterLabRequest request, CancellationToken ct = default);
    Task<AuthResponse> RefreshAsync(RefreshTokenRequest request, CancellationToken ct = default);
    Task LogoutAsync(LogoutRequest request, CancellationToken ct = default);
    Task<CurrentUserDto> GetMeAsync(CancellationToken ct = default);
    Task ChangePasswordAsync(ChangePasswordRequest request, CancellationToken ct = default);
    Task SetFinancePinAsync(SetFinancePinRequest request, CancellationToken ct = default);
    Task<bool> VerifyFinancePinAsync(VerifyFinancePinRequest request, CancellationToken ct = default);
}
