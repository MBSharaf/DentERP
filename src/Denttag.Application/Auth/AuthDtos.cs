using Denttag.Domain.Enums;
using Denttag.Application.Platform;
using Denttag.Application.Staff;

namespace Denttag.Application.Auth;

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
    string Password,
    bool AcceptTerms = true);

public sealed record ForgotPasswordRequest(string Email, string? Phone = null);

public sealed record VerifyEmailRequest(Guid UserId, string Token);

public sealed record ResetPasswordWithCodeRequest(string Email, string Code, string NewPassword);

public sealed record PasswordResetRequestDto(
    Guid Id,
    Guid UserId,
    Guid? TenantId,
    string UserFullName,
    string UserRole,
    string Email,
    string RequestedPhone,
    string Status,
    int FailedAttempts,
    string? IssuedByName,
    DateTimeOffset? IssuedAtUtc,
    DateTimeOffset ExpiresAtUtc,
    DateTimeOffset? CompletedAtUtc,
    DateTimeOffset CreatedAtUtc);

public sealed record IssueResetCodeResponse(
    Guid RequestId,
    string Email,
    string UserFullName,
    string OneTimeCode,
    DateTimeOffset ExpiresAtUtc,
    string InstructionsAr);

public sealed record ChangePasswordRequest(string CurrentPassword, string NewPassword);

public sealed record SetFinancePinRequest(string CurrentPassword, string? NewPin);

public sealed record VerifyFinancePinRequest(string Pin);

public sealed record VerifyPasswordRequest(string Password);

public sealed record SubscriptionPlanDto(
    string Code,
    string NameAr,
    string NameEn,
    int DurationDays,
    int Months,
    decimal PriceEgp,
    decimal SavingsEgp,
    string BadgeAr,
    string BadgeEn,
    decimal BasePriceEgp = 0m,
    int DiscountPercent = 0,
    int PaidMonths = 0,
    int FreeMonths = 0,
    DateTimeOffset? OfferEndsAtUtc = null);

public sealed record GraceRequestSummaryDto(
    Guid Id,
    Guid TenantId,
    string LabNameAr,
    string RequestedByName,
    int RequestedDays,
    string Reason,
    string Status,
    int? ApprovedDays,
    string? AdminNotes,
    string? ReviewedByName,
    DateTimeOffset? ReviewedAtUtc,
    DateTimeOffset CreatedAtUtc);

public sealed record SubscriptionPaymentDto(
    Guid Id,
    string PlanCode,
    string PlanNameAr,
    int DurationDays,
    decimal AmountEgp,
    string PaymentMethod,
    string ReferenceNumber,
    bool WasEarlyRenewal,
    DateTimeOffset PeriodStartsAtUtc,
    DateTimeOffset PeriodEndsAtUtc,
    string PaidByName,
    DateTimeOffset PaidAtUtc);

public sealed record TenantSubscriptionDto(
    string PlanCode,
    string PlanName,
    string PlanNameEn,
    decimal CurrentPlanPriceEgp,
    decimal MonthlyPriceEgp,
    string CurrencyCode,
    string Status,
    bool IsTrial,
    bool IsExpired,
    bool IsInGracePeriod,
    int GraceDaysGranted,
    bool GraceUsedInCurrentCycle,
    bool CanRequestGracePeriod,
    bool ShowExpiryWarning,
    DateTimeOffset StartedAtUtc,
    DateTimeOffset EndsAtUtc,
    DateTimeOffset? QueuedPlanStartsAtUtc,
    int DaysRemaining,
    long TotalSecondsRemaining,
    string? LastRenewalReference,
    GraceRequestSummaryDto? LatestGraceRequest = null,
    IReadOnlyList<SubscriptionPlanDto>? AvailablePlans = null,
    IReadOnlyList<SubscriptionPaymentDto>? PaymentHistory = null);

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
    TenantSubscriptionDto? Subscription = null,
    PlatformPermissionsDto? PlatformPermissions = null,
    bool MustChangePassword = false,
    Guid? DoctorId = null,
    LabApprovalStatus? LabApprovalStatus = null,
    string? LabRejectionReason = null,
    bool EmailConfirmed = true,
    bool OwnsSeveralLabs = false);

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

    /// <summary>Moves a multi-lab owner's session to another lab they own.</summary>
    Task<AuthResponse> SwitchLabAsync(Denttag.Application.Tenants.SwitchLabRequest request, CancellationToken ct = default);
    Task ChangePasswordAsync(ChangePasswordRequest request, CancellationToken ct = default);
    Task SetFinancePinAsync(SetFinancePinRequest request, CancellationToken ct = default);
    Task<bool> VerifyFinancePinAsync(VerifyFinancePinRequest request, CancellationToken ct = default);
    Task<bool> VerifyCurrentPasswordAsync(VerifyPasswordRequest request, CancellationToken ct = default);
    Task RequestPasswordResetAsync(ForgotPasswordRequest request, string? ipAddress, CancellationToken ct = default);
    Task ResetPasswordWithCodeAsync(ResetPasswordWithCodeRequest request, CancellationToken ct = default);
    Task<IReadOnlyList<PasswordResetRequestDto>> ListPasswordResetRequestsAsync(CancellationToken ct = default);
    Task<IssueResetCodeResponse> IssuePasswordResetCodeAsync(Guid requestId, CancellationToken ct = default);
    Task VerifyEmailAsync(VerifyEmailRequest request, CancellationToken ct = default);
    Task ResendEmailVerificationAsync(CancellationToken ct = default);
}
