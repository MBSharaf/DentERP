using DentERP.Application.Abstractions;
using DentERP.Application.Auth;
using DentERP.Application.Tenants;
using DentERP.Domain.Entities;
using DentERP.Domain.Enums;
using DentERP.Domain.Exceptions;
using DentERP.Infrastructure.Persistence;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace DentERP.Infrastructure.Identity;

public sealed class AuthService(
    AppDbContext db,
    UserManager<AppUser> userManager,
    JwtTokenService jwtTokens,
    ICurrentUser currentUser,
    ITenantOnboardingService onboardingService) : IAuthService
{
    private readonly PasswordHasher<Laboratory> _pinHasher = new();

    public async Task<AuthResponse> LoginAsync(LoginRequest request, CancellationToken ct = default)
    {
        var normalizedEmail = request.Email.Trim().ToUpperInvariant();
        var user = await userManager.Users.FirstOrDefaultAsync(
            u => u.NormalizedEmail == normalizedEmail, ct);

        if (user is null || !user.IsActive)
            throw new UnauthorizedAccessException("Invalid email or password.");

        if (await userManager.IsLockedOutAsync(user))
            throw new UnauthorizedAccessException("Account temporarily locked due to repeated failed attempts.");

        if (!await userManager.CheckPasswordAsync(user, request.Password))
        {
            await userManager.AccessFailedAsync(user);
            throw new UnauthorizedAccessException("Invalid email or password.");
        }

        await userManager.ResetAccessFailedCountAsync(user);

        Laboratory? lab = null;
        if (user.TenantId.HasValue)
        {
            lab = await db.Laboratories.AsNoTracking()
                .FirstOrDefaultAsync(l => l.Id == user.TenantId.Value, ct);
            if (lab is null)
                throw new UnauthorizedAccessException("This laboratory workspace does not exist.");

            var isExpiredOrSuspended = !lab.IsActive ||
                                       lab.SubscriptionStatus == SubscriptionStatus.Suspended ||
                                       lab.SubscriptionEndsAtUtc <= DateTimeOffset.UtcNow;

            // Non-management staff (Technicians/Accountants/Receptionists) are strictly blocked from signing in when expired.
            // LabOwner/LabManager/Supervisor are permitted into the Paywall-only session so they can pay or request 1-time grace.
            if (isExpiredOrSuspended && !AppRoles.CanViewSubscription(user.Role))
                throw new UnauthorizedAccessException("انتهت مدة اشتراك المعمل. يرجى التواصل مع صاحب المعمل أو المسئول لتجديد الاشتراك.");
        }

        return await IssueAuthResponseAsync(user, lab, request.DeviceInfo, ct);
    }

    public async Task<AuthResponse> RegisterLabAsync(RegisterLabRequest request, CancellationToken ct = default)
    {
        await onboardingService.ProvisionLabAsync(
            new CreateLabTenantRequest(
                LabNameAr: request.LabNameAr,
                LabNameEn: request.LabNameEn,
                Governorate: request.Governorate,
                City: request.City,
                Address: $"{request.City}, {request.Governorate}",
                PhonePrimary: request.PhonePrimary,
                OwnerFullName: request.OwnerFullName,
                OwnerEmail: request.OwnerEmail,
                OwnerPassword: request.Password),
            ct);

        return await LoginAsync(new LoginRequest(request.OwnerEmail, request.Password, "WebOnboarding"), ct);
    }

    public async Task<AuthResponse> RefreshAsync(RefreshTokenRequest request, CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(request.RefreshToken))
            throw new UnauthorizedAccessException("Refresh token is required.");

        var hash = JwtTokenService.HashToken(request.RefreshToken);
        var existing = await db.RefreshTokens.FirstOrDefaultAsync(t => t.TokenHash == hash, ct);
        if (existing is null || !existing.IsActive)
            throw new UnauthorizedAccessException("Refresh token is invalid or expired.");

        var user = await userManager.FindByIdAsync(existing.UserId.ToString());
        if (user is null || !user.IsActive)
            throw new UnauthorizedAccessException("User account is inactive.");

        Laboratory? lab = null;
        if (user.TenantId.HasValue)
        {
            lab = await db.Laboratories.AsNoTracking()
                .FirstOrDefaultAsync(l => l.Id == user.TenantId.Value && l.IsActive, ct);
            if (lab is null)
                throw new UnauthorizedAccessException("Laboratory workspace is inactive.");
        }

        // Rotate refresh token atomically
        var (newRaw, newHash, newExp) = jwtTokens.CreateRefreshToken();
        var replacement = new RefreshToken
        {
            UserId = user.Id,
            TenantId = user.TenantId,
            TokenHash = newHash,
            DeviceInfo = existing.DeviceInfo,
            ExpiresAtUtc = newExp,
        };
        existing.RevokedAtUtc = DateTimeOffset.UtcNow;
        existing.ReplacedByTokenId = replacement.Id;

        db.RefreshTokens.Add(replacement);
        await db.SaveChangesAsync(ct);

        var (accessToken, accessExp) = jwtTokens.CreateAccessToken(user);
        return new AuthResponse(accessToken, newRaw, accessExp, await MapUserAsync(user, lab, ct));
    }

    public async Task LogoutAsync(LogoutRequest request, CancellationToken ct = default)
    {
        if (!string.IsNullOrWhiteSpace(request.RefreshToken))
        {
            var hash = JwtTokenService.HashToken(request.RefreshToken);
            var existing = await db.RefreshTokens.FirstOrDefaultAsync(t => t.TokenHash == hash, ct);
            if (existing is not null && existing.RevokedAtUtc is null)
            {
                existing.RevokedAtUtc = DateTimeOffset.UtcNow;
                await db.SaveChangesAsync(ct);
            }
        }
    }

    public async Task<CurrentUserDto> GetMeAsync(CancellationToken ct = default)
    {
        var userId = currentUser.UserId ?? throw new UnauthorizedAccessException("Not authenticated.");
        var user = await userManager.FindByIdAsync(userId.ToString())
                   ?? throw new UnauthorizedAccessException("User not found.");

        Laboratory? lab = null;
        if (user.TenantId.HasValue)
        {
            lab = await db.Laboratories.AsNoTracking()
                .FirstOrDefaultAsync(l => l.Id == user.TenantId.Value, ct);
        }

        return await MapUserAsync(user, lab, ct);
    }

    public async Task ChangePasswordAsync(ChangePasswordRequest request, CancellationToken ct = default)
    {
        var userId = currentUser.UserId ?? throw new UnauthorizedAccessException("Not authenticated.");
        var user = await userManager.FindByIdAsync(userId.ToString())
                   ?? throw new UnauthorizedAccessException("User not found.");

        var result = await userManager.ChangePasswordAsync(user, request.CurrentPassword, request.NewPassword);
        if (!result.Succeeded)
            throw new DomainRuleException(string.Join("; ", result.Errors.Select(e => e.Description)), "password_change_failed");

        // Revoke active refresh tokens on password change
        var activeTokens = await db.RefreshTokens
            .Where(t => t.UserId == user.Id && t.RevokedAtUtc == null)
            .ToListAsync(ct);
        foreach (var token in activeTokens)
            token.RevokedAtUtc = DateTimeOffset.UtcNow;

        await db.SaveChangesAsync(ct);
    }

    public async Task SetFinancePinAsync(SetFinancePinRequest request, CancellationToken ct = default)
    {
        var userId = currentUser.UserId ?? throw new UnauthorizedAccessException("Not authenticated.");
        var tenantId = currentUser.TenantId ?? throw new TenantViolationException("Laboratory context required.");

        var user = await userManager.FindByIdAsync(userId.ToString())
                   ?? throw new UnauthorizedAccessException("User not found.");
        if (!await userManager.CheckPasswordAsync(user, request.CurrentPassword))
            throw new DomainRuleException("Current password is incorrect.", "invalid_password");

        var lab = await db.Laboratories.FirstOrDefaultAsync(l => l.Id == tenantId, ct)
                  ?? throw new NotFoundException(nameof(Laboratory), tenantId);

        if (string.IsNullOrWhiteSpace(request.NewPin))
        {
            lab.FinancePinHash = null;
            lab.FinancePinSetAtUtc = null;
        }
        else
        {
            var pin = request.NewPin.Trim();
            if (pin.Length is < 4 or > 6 || !pin.All(char.IsDigit))
                throw new DomainRuleException("Finance PIN must be 4 to 6 digits.", "invalid_finance_pin");

            lab.FinancePinHash = _pinHasher.HashPassword(lab, pin);
            lab.FinancePinSetAtUtc = DateTimeOffset.UtcNow;
        }

        await db.SaveChangesAsync(ct);
    }

    public async Task<bool> VerifyFinancePinAsync(VerifyFinancePinRequest request, CancellationToken ct = default)
    {
        var tenantId = currentUser.TenantId ?? throw new TenantViolationException("Laboratory context required.");
        var lab = await db.Laboratories.AsNoTracking().FirstOrDefaultAsync(l => l.Id == tenantId, ct)
                  ?? throw new NotFoundException(nameof(Laboratory), tenantId);

        if (string.IsNullOrWhiteSpace(lab.FinancePinHash))
            return true;

        var result = _pinHasher.VerifyHashedPassword(lab, lab.FinancePinHash, request.Pin.Trim());
        return result is PasswordVerificationResult.Success or PasswordVerificationResult.SuccessRehashNeeded;
    }

    private async Task<AuthResponse> IssueAuthResponseAsync(
        AppUser user,
        Laboratory? lab,
        string? deviceInfo,
        CancellationToken ct)
    {
        var (accessToken, accessExp) = jwtTokens.CreateAccessToken(user);
        var (rawRefresh, refreshHash, refreshExp) = jwtTokens.CreateRefreshToken();

        db.RefreshTokens.Add(new RefreshToken
        {
            UserId = user.Id,
            TenantId = user.TenantId,
            TokenHash = refreshHash,
            DeviceInfo = deviceInfo,
            ExpiresAtUtc = refreshExp,
        });
        await db.SaveChangesAsync(ct);

        return new AuthResponse(accessToken, rawRefresh, accessExp, await MapUserAsync(user, lab, ct));
    }

    private async Task<CurrentUserDto> MapUserAsync(AppUser user, Laboratory? lab, CancellationToken ct)
    {
        var perms = user.ResolvePermissions();
        TenantSubscriptionDto? subscription = null;
        if (lab is not null && AppRoles.CanViewSubscription(user.Role))
        {
            var latestGrace = await db.SubscriptionGraceRequests
                .AsNoTracking()
                .Where(g => g.TenantId == lab.Id)
                .OrderByDescending(g => g.CreatedAtUtc)
                .FirstOrDefaultAsync(ct);

            var recentPayments = await db.SubscriptionPayments
                .AsNoTracking()
                .Where(p => p.TenantId == lab.Id)
                .OrderByDescending(p => p.PaidAtUtc)
                .Take(10)
                .ToListAsync(ct);

            subscription = MapSubscription(lab, latestGrace, recentPayments);
        }

        return new CurrentUserDto(
            UserId: user.Id,
            TenantId: user.TenantId,
            LabNameAr: lab?.NameAr,
            LabNameEn: lab?.NameEn,
            FullName: user.FullName,
            Email: user.Email ?? string.Empty,
            Phone: user.PhoneNumber ?? string.Empty,
            Role: user.Role,
            CanViewPrices: perms.CanViewPrices,
            HasFinancePin: !string.IsNullOrWhiteSpace(lab?.FinancePinHash),
            PreferredLang: user.PreferredLang,
            PreferredTheme: user.PreferredTheme,
            SpecialtyLabel: user.SpecialtyLabel,
            AllowedStagesCsv: user.AllowedStagesCsv,
            AllowedCategoriesCsv: user.AllowedCategoriesCsv,
            Permissions: perms,
            Subscription: subscription,
            PlatformPermissions: AppRoles.IsPlatformRole(user.Role) ? user.ResolvePlatformPermissions() : null);
    }

    internal static TenantSubscriptionDto MapSubscription(
        Laboratory lab,
        SubscriptionGraceRequest? latestGrace = null,
        IReadOnlyList<SubscriptionPayment>? paymentHistory = null)
    {
        var now = DateTimeOffset.UtcNow;
        var remaining = lab.SubscriptionEndsAtUtc - now;
        var isExpired = !lab.IsActive || lab.SubscriptionStatus == SubscriptionStatus.Suspended || remaining <= TimeSpan.Zero;
        var totalSeconds = isExpired ? 0L : (long)Math.Floor(remaining.TotalSeconds);
        var daysRemaining = isExpired ? 0 : (int)Math.Ceiling(remaining.TotalDays);
        var isInGrace = lab.IsInGracePeriod && !isExpired;
        var status = lab.SubscriptionStatus == SubscriptionStatus.Suspended || !lab.IsActive
            ? "Suspended"
            : isExpired
                ? "Expired"
                : isInGrace
                    ? "GracePeriod"
                    : lab.SubscriptionStatus.ToString();

        var startedAt = lab.TrialStartedAtUtc == default ? lab.CreatedAtUtc : lab.TrialStartedAtUtc;
        var monthlyPrice = lab.MonthlySubscriptionPrice > 0 ? lab.MonthlySubscriptionPrice : 2000m;
        var planCode = string.IsNullOrWhiteSpace(lab.SubscriptionPlanCode)
            ? (lab.SubscriptionStatus == SubscriptionStatus.Trial ? SubscriptionPlanCatalog.TrialCode : SubscriptionPlanCatalog.MonthlyCode)
            : lab.SubscriptionPlanCode;
        var (planNameAr, planNameEn, currentPlanPrice) = SubscriptionPlanCatalog.DescribePlan(planCode, monthlyPrice);

        // One-time grace period rule: can request ONLY if NOT used in current cycle and no pending request exists for current cycle
        var hasPendingGrace = latestGrace is not null &&
                              latestGrace.BillingCycleNumber == lab.BillingCycleNumber &&
                              latestGrace.Status == GraceRequestStatus.Pending;
        var canRequestGrace = !lab.GraceUsedInCurrentCycle && !hasPendingGrace;

        // Show daily 7-day notification & popup when <= 7 days remain (or during grace period)
        var showExpiryWarning = !isExpired && (daysRemaining <= 7 || isInGrace);

        var plans = SubscriptionPlanCatalog.PaidPlans
            .Select(p => new SubscriptionPlanDto(
                p.Code, p.NameAr, p.NameEn, p.DurationDays, p.Months, p.PriceEgp, p.SavingsEgp, p.BadgeAr, p.BadgeEn))
            .ToList();

        var graceDto = latestGrace is null ? null : MapGraceRequest(latestGrace);
        var paymentsDto = (paymentHistory ?? [])
            .Select(p => new SubscriptionPaymentDto(
                p.Id, p.PlanCode, p.PlanNameAr, p.DurationDays, p.AmountEgp,
                p.PaymentMethod, p.ReferenceNumber, p.WasEarlyRenewal,
                p.PeriodStartsAtUtc, p.PeriodEndsAtUtc, p.PaidByName, p.PaidAtUtc))
            .ToList();

        return new TenantSubscriptionDto(
            PlanCode: planCode,
            PlanName: planNameAr,
            PlanNameEn: planNameEn,
            CurrentPlanPriceEgp: currentPlanPrice,
            MonthlyPriceEgp: monthlyPrice,
            CurrencyCode: string.IsNullOrWhiteSpace(lab.CurrencyCode) ? "EGP" : lab.CurrencyCode,
            Status: status,
            IsTrial: lab.SubscriptionStatus == SubscriptionStatus.Trial && !isInGrace,
            IsExpired: isExpired,
            IsInGracePeriod: isInGrace,
            GraceDaysGranted: lab.GraceDaysGranted,
            GraceUsedInCurrentCycle: lab.GraceUsedInCurrentCycle,
            CanRequestGracePeriod: canRequestGrace,
            ShowExpiryWarning: showExpiryWarning,
            StartedAtUtc: startedAt,
            EndsAtUtc: lab.SubscriptionEndsAtUtc,
            QueuedPlanStartsAtUtc: lab.QueuedPlanStartsAtUtc > now ? lab.QueuedPlanStartsAtUtc : null,
            DaysRemaining: daysRemaining,
            TotalSecondsRemaining: totalSeconds,
            LastRenewalReference: lab.LastRenewalReference,
            LatestGraceRequest: graceDto,
            AvailablePlans: plans,
            PaymentHistory: paymentsDto);
    }

    internal static GraceRequestSummaryDto MapGraceRequest(SubscriptionGraceRequest g) => new(
        g.Id,
        g.TenantId,
        g.LabNameAr,
        g.RequestedByName,
        g.RequestedDays,
        g.Reason,
        g.Status.ToString(),
        g.ApprovedDays,
        g.AdminNotes,
        g.ReviewedByName,
        g.ReviewedAtUtc,
        g.CreatedAtUtc);
}
