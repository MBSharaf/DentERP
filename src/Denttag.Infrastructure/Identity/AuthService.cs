using System.Security.Cryptography;
using System.Text;
using Denttag.Application.Abstractions;
using Denttag.Application.Auth;
using Denttag.Application.Platform;
using Denttag.Application.Tenants;
using Denttag.Domain.Entities;
using Denttag.Domain.Enums;
using Denttag.Domain.Exceptions;
using Denttag.Infrastructure.Email;
using Denttag.Infrastructure.Persistence;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.Memory;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace Denttag.Infrastructure.Identity;

public sealed class AuthService(
    AppDbContext db,
    UserManager<AppUser> userManager,
    JwtTokenService jwtTokens,
    ICurrentUser currentUser,
    ITenantOnboardingService onboardingService,
    INotificationService notifications,
    IMemoryCache cache,
    IEmailSender emailSender,
    IOptions<EmailOptions> emailOptions,
    ILogger<AuthService> logger,
    Denttag.Application.Pricing.IPlanPricingService pricing) : IAuthService
{
    private const int MaxFinancePinFailures = 5;
    private const int ResetCodeValidMinutes = 30;
    private const int ResetCodeMin = 100000;
    private const int ResetCodeMaxExclusive = 1000000;
    private static readonly TimeSpan FinancePinLockout = TimeSpan.FromMinutes(15);

    private readonly PasswordHasher<Laboratory> _pinHasher = new();

    private static string FinancePinFailuresKey(Guid tenantId) => $"finance-pin-failures:{tenantId}";

    public async Task<AuthResponse> LoginAsync(LoginRequest request, CancellationToken ct = default)
    {
        var login = request.Email.Trim();
        AppUser? user;
        if (login.Contains('@'))
        {
            var normalizedEmail = login.ToUpperInvariant();
            user = await userManager.Users.FirstOrDefaultAsync(u => u.NormalizedEmail == normalizedEmail, ct);
        }
        else
        {
            // Doctor portal: sign in with the mobile number. The same doctor may have a login at several labs,
            // so pick the active account whose password matches.
            var candidates = await userManager.Users
                .Where(u => u.Role == AppRoles.Doctor && u.PhoneNumber == login && u.IsActive)
                .ToListAsync(ct);
            user = null;
            foreach (var candidate in candidates)
            {
                if (await userManager.IsLockedOutAsync(candidate)) continue;
                if (await userManager.CheckPasswordAsync(candidate, request.Password)) { user = candidate; break; }
                await userManager.AccessFailedAsync(candidate);
            }

            if (user is null)
                throw new UnauthorizedAccessException("Invalid mobile number or password.");
        }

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

        // An owner of several labs carries on in the lab they last switched to, not always the home lab.
        var lastLab = await LastSwitchedLabAsync(user, ct);
        if (lastLab is not null)
            return await IssueAuthResponseAsync(user, lastLab, request.DeviceInfo, ct, lastLab.Id);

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

    /// <summary>
    /// The branch an owner last switched to, read from the <c>LabSwitched</c> audit entry; null when the owner
    /// has no branches, last chose the home lab, or that branch is no longer theirs or no longer active.
    /// </summary>
    private async Task<Laboratory?> LastSwitchedLabAsync(AppUser user, CancellationToken ct)
    {
        if (user.Role != AppRoles.LabOwner || !await db.LabOwnerships.AnyAsync(o => o.UserId == user.Id, ct))
            return null;

        var lastId = await db.AuditLogs.AsNoTracking()
            .Where(a => a.ActorUserId == user.Id && a.Action == "LabSwitched")
            .OrderByDescending(a => a.CreatedAtUtc)
            .Select(a => a.TenantId)
            .FirstOrDefaultAsync(ct);
        if (lastId is not { } tenantId || tenantId == user.TenantId || !await LabOwnershipRules.OwnsAsync(db, user, tenantId, ct))
            return null;

        var lab = await db.Laboratories.AsNoTracking().FirstOrDefaultAsync(l => l.Id == tenantId, ct);
        return lab is { IsActive: true } ? lab : null;
    }

    public async Task<AuthResponse> RegisterLabAsync(RegisterLabRequest request, CancellationToken ct = default)
    {
        if (!request.AcceptTerms)
            throw new DomainRuleException("يجب الموافقة على شروط الاستخدام وسياسة الخصوصية لإتمام التسجيل.", "terms_required");

        var provisioned = await onboardingService.ProvisionLabAsync(
            new CreateLabTenantRequest(
                LabNameAr: request.LabNameAr,
                LabNameEn: request.LabNameEn,
                Governorate: request.Governorate,
                City: request.City,
                Address: $"{request.City}, {request.Governorate}",
                PhonePrimary: request.PhonePrimary,
                OwnerFullName: request.OwnerFullName,
                OwnerEmail: request.OwnerEmail,
                OwnerPassword: request.Password,
                AcceptTerms: request.AcceptTerms),
            ct);

        // Self sign-ups wait for the platform team to contact and approve them; the trial starts at approval.
        var lab = await db.Laboratories.FirstAsync(l => l.Id == provisioned.Id, ct);
        lab.MarkPendingApproval();
        await db.SaveChangesAsync(ct);
        await notifications.NotifyPlatformTeamAsync(
            "Tenants", "Info",
            "طلب معمل جديد",
            $"{lab.NameAr} ({lab.Governorate}) سجّل ومستني الموافقة. تليفون: {lab.PhonePrimary}",
            "lab-approvals", lab.Id.ToString(), ct);

        var owner = await userManager.FindByEmailAsync(request.OwnerEmail.Trim());
        if (owner is not null)
            await TrySendVerificationEmailAsync(owner, ct);

        return await LoginAsync(new LoginRequest(request.OwnerEmail, request.Password, "WebOnboarding"), ct);
    }

    public async Task<AuthResponse> RefreshAsync(RefreshTokenRequest request, CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(request.RefreshToken))
            throw new UnauthorizedAccessException("Refresh token is required.");

        var hash = JwtTokenService.HashToken(request.RefreshToken);
        var existing = await db.RefreshTokens.AsNoTracking().FirstOrDefaultAsync(t => t.TokenHash == hash, ct);
        if (existing is null)
            throw new UnauthorizedAccessException("Refresh token is invalid or expired.");

        if (existing.RevokedAtUtc is not null && existing.ReplacedByTokenId is not null)
        {
            // An already-rotated token was presented again: it was copied. Revoke every live session of the user.
            await RevokeAllActiveRefreshTokensAsync(existing.UserId, ct);
            throw new UnauthorizedAccessException("Refresh token reuse detected. All sessions were signed out.");
        }

        if (!existing.IsActive)
            throw new UnauthorizedAccessException("Refresh token is invalid or expired.");

        var user = await userManager.FindByIdAsync(existing.UserId.ToString());
        if (user is null || !user.IsActive)
            throw new UnauthorizedAccessException("User account is inactive.");

        // An owner who switched labs keeps that lab across refreshes while they still own it.
        var activeTenant = existing.TenantId is { } sessionLab && sessionLab != user.TenantId
                           && await LabOwnershipRules.OwnsAsync(db, user, sessionLab, ct)
            ? sessionLab
            : user.TenantId;

        Laboratory? lab = null;
        if (activeTenant.HasValue)
        {
            lab = await db.Laboratories.AsNoTracking()
                .FirstOrDefaultAsync(l => l.Id == activeTenant.Value && l.IsActive, ct);
            if (lab is null)
                throw new UnauthorizedAccessException("Laboratory workspace is inactive.");

            // Same rule as login: non-management staff cannot keep a session alive once the subscription lapsed.
            var isExpiredOrSuspended = lab.SubscriptionStatus == SubscriptionStatus.Suspended ||
                                       lab.SubscriptionEndsAtUtc <= DateTimeOffset.UtcNow;
            if (isExpiredOrSuspended && !AppRoles.CanViewSubscription(user.Role))
                throw new UnauthorizedAccessException("انتهت مدة اشتراك المعمل. يرجى التواصل مع صاحب المعمل أو المسئول لتجديد الاشتراك.");
        }

        // Rotate: claim the old token with a conditional UPDATE so two concurrent refreshes
        // with the same token cannot both succeed.
        var (newRaw, newHash, newExp) = jwtTokens.CreateRefreshToken();
        var replacementId = Guid.NewGuid();
        var now = DateTimeOffset.UtcNow;
        var strategy = db.Database.CreateExecutionStrategy();
        await strategy.ExecuteAsync(async () =>
        {
            await using var tx = await db.Database.BeginTransactionAsync(ct);
            var claimed = await db.RefreshTokens
                .Where(t => t.Id == existing.Id && t.RevokedAtUtc == null)
                .ExecuteUpdateAsync(s => s
                    .SetProperty(t => t.RevokedAtUtc, now)
                    .SetProperty(t => t.ReplacedByTokenId, replacementId), ct);
            if (claimed != 1)
                throw new UnauthorizedAccessException("Refresh token is invalid or expired.");

            db.RefreshTokens.Add(new RefreshToken
            {
                Id = replacementId,
                UserId = user.Id,
                TenantId = activeTenant,
                TokenHash = newHash,
                DeviceInfo = existing.DeviceInfo,
                ExpiresAtUtc = newExp,
            });
            await db.SaveChangesAsync(ct);
            await tx.CommitAsync(ct);
        });

        var (accessToken, accessExp) = jwtTokens.CreateAccessToken(user, activeTenant);
        return new AuthResponse(accessToken, newRaw, accessExp, await MapUserAsync(user, lab, ct, activeTenant));
    }

    private Task<int> RevokeAllActiveRefreshTokensAsync(Guid userId, CancellationToken ct) =>
        db.RefreshTokens
            .Where(t => t.UserId == userId && t.RevokedAtUtc == null)
            .ExecuteUpdateAsync(s => s.SetProperty(t => t.RevokedAtUtc, DateTimeOffset.UtcNow), ct);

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

        // The session's lab comes from the signed token: an owner may have switched to a branch.
        var activeTenant = currentUser.TenantId ?? user.TenantId;
        Laboratory? lab = null;
        if (activeTenant.HasValue)
        {
            lab = await db.Laboratories.AsNoTracking()
                .FirstOrDefaultAsync(l => l.Id == activeTenant.Value, ct);
        }

        return await MapUserAsync(user, lab, ct, activeTenant);
    }

    public async Task<AuthResponse> SwitchLabAsync(SwitchLabRequest request, CancellationToken ct = default)
    {
        var userId = currentUser.UserId ?? throw new UnauthorizedAccessException("Not authenticated.");
        var user = await userManager.FindByIdAsync(userId.ToString())
                   ?? throw new UnauthorizedAccessException("User not found.");
        if (user.Role != AppRoles.LabOwner)
            throw new TenantViolationException("Only a lab owner can switch between labs.");
        if (!await LabOwnershipRules.OwnsAsync(db, user, request.TenantId, ct))
            throw new NotFoundException(nameof(Laboratory), request.TenantId);

        var lab = await db.Laboratories.AsNoTracking().FirstOrDefaultAsync(l => l.Id == request.TenantId, ct)
                  ?? throw new NotFoundException(nameof(Laboratory), request.TenantId);
        if (!lab.IsActive)
            throw new DomainRuleException("المعمل ده متوقف. تواصل مع فريق دنت تاج.", "lab_inactive");

        if (!string.IsNullOrWhiteSpace(request.RefreshToken))
        {
            var hash = JwtTokenService.HashToken(request.RefreshToken);
            await db.RefreshTokens
                .Where(t => t.TokenHash == hash && t.UserId == user.Id && t.RevokedAtUtc == null)
                .ExecuteUpdateAsync(s => s.SetProperty(t => t.RevokedAtUtc, DateTimeOffset.UtcNow), ct);
        }

        db.AuditLogs.Add(new AuditLog
        {
            TenantId = lab.Id,
            ActorUserId = user.Id,
            ActorName = user.FullName,
            ActorRole = user.Role,
            Action = "LabSwitched",
            EntityType = nameof(Laboratory),
            EntityId = lab.Id.ToString(),
        });

        return await IssueAuthResponseAsync(user, lab, request.DeviceInfo, ct, lab.Id);
    }

    public async Task ChangePasswordAsync(ChangePasswordRequest request, CancellationToken ct = default)
    {
        var userId = currentUser.UserId ?? throw new UnauthorizedAccessException("Not authenticated.");
        var user = await userManager.FindByIdAsync(userId.ToString())
                   ?? throw new UnauthorizedAccessException("User not found.");

        var result = await userManager.ChangePasswordAsync(user, request.CurrentPassword, request.NewPassword);
        if (!result.Succeeded)
            throw new DomainRuleException(string.Join("; ", result.Errors.Select(e => e.Description)), "password_change_failed");

        if (user.MustChangePassword)
        {
            user.MustChangePassword = false;
            await userManager.UpdateAsync(user);
        }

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
        cache.Remove(FinancePinFailuresKey(tenantId));
    }

    public async Task<bool> VerifyFinancePinAsync(VerifyFinancePinRequest request, CancellationToken ct = default)
    {
        var tenantId = currentUser.TenantId ?? throw new TenantViolationException("Laboratory context required.");
        var lab = await db.Laboratories.AsNoTracking().FirstOrDefaultAsync(l => l.Id == tenantId, ct)
                  ?? throw new NotFoundException(nameof(Laboratory), tenantId);

        if (string.IsNullOrWhiteSpace(lab.FinancePinHash))
            return true;

        // A 4-digit PIN has only 10,000 values: lock the lab's PIN after repeated failures.
        var key = FinancePinFailuresKey(tenantId);
        var failures = cache.TryGetValue(key, out int count) ? count : 0;
        if (failures >= MaxFinancePinFailures)
            throw new TooManyAttemptsException(
                "تم إيقاف التحقق من الرقم السري للمالية مؤقتاً بسبب محاولات خاطئة متكررة. حاول بعد 15 دقيقة.",
                "finance_pin_locked");

        var result = _pinHasher.VerifyHashedPassword(lab, lab.FinancePinHash, (request.Pin ?? string.Empty).Trim());
        var valid = result is PasswordVerificationResult.Success or PasswordVerificationResult.SuccessRehashNeeded;
        if (valid)
            cache.Remove(key);
        else
            cache.Set(key, failures + 1, FinancePinLockout);
        return valid;
    }

    public async Task<bool> VerifyCurrentPasswordAsync(VerifyPasswordRequest request, CancellationToken ct = default)
    {
        var userId = currentUser.UserId ?? throw new UnauthorizedAccessException("Not authenticated.");
        if (string.IsNullOrWhiteSpace(request.Password))
            return false;

        var user = await userManager.FindByIdAsync(userId.ToString());
        if (user is null || !user.IsActive)
            return false;

        var valid = await userManager.CheckPasswordAsync(user, request.Password);
        db.AuditLogs.Add(new AuditLog
        {
            TenantId = user.TenantId,
            ActorUserId = user.Id,
            ActorName = user.FullName,
            ActorRole = user.Role,
            Action = valid ? "FinancePrivacyUnlocked" : "FinancePrivacyUnlockFailed",
            EntityType = nameof(AppUser),
            EntityId = user.Id.ToString(),
            DetailsJson = $"{{\"valid\":{(valid ? "true" : "false")}}}",
        });
        await db.SaveChangesAsync(ct);
        return valid;
    }

    public async Task RequestPasswordResetAsync(ForgotPasswordRequest request, string? ipAddress, CancellationToken ct = default)
    {
        var email = (request.Email ?? string.Empty).Trim();
        var phone = (request.Phone ?? string.Empty).Trim();
        if (string.IsNullOrWhiteSpace(email))
            throw new DomainRuleException("يرجى إدخال البريد الإلكتروني المسجل.", "reset_fields_required");

        var normalizedEmail = email.ToUpperInvariant();
        var user = await userManager.Users.FirstOrDefaultAsync(u => u.NormalizedEmail == normalizedEmail && u.IsActive, ct);
        // Anti-enumeration: silently succeed if email does not match any active account
        if (user is null)
            return;

        // Cancel older pending requests for this user
        var oldReqs = await db.PasswordResetRequests
            .Where(r => r.UserId == user.Id && (r.Status == PasswordResetRequestStatus.PendingApproval || r.Status == PasswordResetRequestStatus.CodeIssued))
            .ToListAsync(ct);
        foreach (var old in oldReqs)
            old.Status = PasswordResetRequestStatus.Cancelled;

        var resetReq = new PasswordResetRequest
        {
            UserId = user.Id,
            TenantId = user.TenantId,
            UserFullName = user.FullName,
            UserRole = user.Role,
            Email = user.Email ?? email,
            RequestedPhone = phone,
            Status = PasswordResetRequestStatus.PendingApproval,
            ExpiresAtUtc = DateTimeOffset.UtcNow.AddHours(2),
            RequestedIp = ipAddress,
            CreatedAtUtc = DateTimeOffset.UtcNow,
        };

        // With working email the code goes straight to the account's own mailbox; otherwise a manager issues it.
        string? emailedCode = null;
        if (emailSender.IsConfigured)
        {
            emailedCode = RandomNumberGenerator.GetInt32(ResetCodeMin, ResetCodeMaxExclusive).ToString();
            var issuedAt = DateTimeOffset.UtcNow;
            resetReq.CodeHash = JwtTokenService.HashToken($"{resetReq.Id}:{emailedCode}");
            resetReq.Status = PasswordResetRequestStatus.CodeIssued;
            resetReq.IssuedByName = "Email";
            resetReq.IssuedAtUtc = issuedAt;
            resetReq.ExpiresAtUtc = issuedAt.AddMinutes(ResetCodeValidMinutes);
        }

        db.PasswordResetRequests.Add(resetReq);
        db.AuditLogs.Add(new AuditLog
        {
            TenantId = user.TenantId,
            ActorUserId = user.Id,
            ActorName = user.FullName,
            ActorRole = user.Role,
            Action = "PasswordResetRequested",
            EntityType = nameof(PasswordResetRequest),
            EntityId = resetReq.Id.ToString(),
            DetailsJson = $"{{\"email\":\"{resetReq.Email}\",\"phone\":\"{phone}\"}}",
            IpAddress = ipAddress,
        });
        await db.SaveChangesAsync(ct);

        if (emailedCode is not null)
        {
            await emailSender.SendAsync(AuthEmails.PasswordResetCode(resetReq.Email, user.FullName, emailedCode, ResetCodeValidMinutes), ct);
            return;
        }

        if (user.TenantId.HasValue && user.Role != AppRoles.LabOwner)
        {
            await notifications.NotifyRoleAsync(
                user.TenantId,
                AppRoles.LabOwner,
                "System",
                "Warning",
                $"طلب استعادة كلمة مرور — {user.FullName}",
                $"الموظف ({user.Email}) طلب كود استعادة كلمة المرور. راجع الطلب وأصدر له كود مؤقت من شاشة الفريق.",
                "profile",
                resetReq.Id.ToString(),
                ct);
        }
        else
        {
            await notifications.NotifyPlatformTeamAsync(
                "System",
                "Urgent",
                $"طلب استعادة كلمة مرور — {user.FullName}",
                $"الحساب ({user.Email} · {phone}) طلب كود استعادة كلمة المرور. راجع الطلب في مركز الإدارة.",
                "platform-admin",
                resetReq.Id.ToString(),
                ct);
        }
    }

    public async Task<IReadOnlyList<PasswordResetRequestDto>> ListPasswordResetRequestsAsync(CancellationToken ct = default)
    {
        var role = currentUser.Role ?? string.Empty;
        var q = db.PasswordResetRequests.AsNoTracking().AsQueryable();

        if (AppRoles.IsPlatformRole(role))
        {
            // Platform CEO / Admin handles Lab Owners and Platform accounts (and can view any request)
            q = q.Where(r => r.TenantId == null || r.UserRole == AppRoles.LabOwner || role == AppRoles.PlatformAdmin);
        }
        else if (role is AppRoles.LabOwner or AppRoles.LabManager)
        {
            var tenantId = currentUser.TenantId ?? throw new TenantViolationException("Laboratory context required.");
            q = q.Where(r => r.TenantId == tenantId && r.UserRole != AppRoles.LabOwner);
        }
        else
        {
            throw new TenantViolationException("ليست لديك صلاحية استعراض طلبات استعادة كلمة المرور.");
        }

        var items = await q.OrderByDescending(r => r.CreatedAtUtc).Take(60).ToListAsync(ct);
        return items.Select(r => new PasswordResetRequestDto(
            r.Id, r.UserId, r.TenantId, r.UserFullName, r.UserRole, r.Email, r.RequestedPhone,
            r.Status.ToString(), r.FailedAttempts, r.IssuedByName, r.IssuedAtUtc,
            r.ExpiresAtUtc, r.CompletedAtUtc, r.CreatedAtUtc)).ToList();
    }

    public async Task<IssueResetCodeResponse> IssuePasswordResetCodeAsync(Guid requestId, CancellationToken ct = default)
    {
        var role = currentUser.Role ?? string.Empty;
        var req = await db.PasswordResetRequests.FirstOrDefaultAsync(r => r.Id == requestId, ct)
                  ?? throw new NotFoundException(nameof(PasswordResetRequest), requestId);

        if (AppRoles.IsPlatformRole(role))
        {
            if (req.UserRole == AppRoles.PlatformAdmin && role != AppRoles.PlatformAdmin)
                throw new TenantViolationException("فقط الـ CEO يمكنه استعادة حساب CEO.");
        }
        else if (role is AppRoles.LabOwner or AppRoles.LabManager)
        {
            var tenantId = currentUser.TenantId ?? throw new TenantViolationException("Laboratory context required.");
            if (req.TenantId != tenantId || req.UserRole == AppRoles.LabOwner)
                throw new TenantViolationException("يمكنك إصدار كود استعادة لفريق معملك فقط.");
        }
        else
        {
            throw new TenantViolationException("ليست لديك صلاحية إصدار أكواد استعادة كلمة المرور.");
        }

        if (req.Status is PasswordResetRequestStatus.Completed or PasswordResetRequestStatus.Cancelled)
            throw new DomainRuleException("هذا الطلب مغلق أو تم استخدامه بالفعل.", "reset_request_closed");

        var code = RandomNumberGenerator.GetInt32(ResetCodeMin, ResetCodeMaxExclusive).ToString();
        var now = DateTimeOffset.UtcNow;
        req.CodeHash = JwtTokenService.HashToken($"{req.Id}:{code}");
        req.Status = PasswordResetRequestStatus.CodeIssued;
        req.FailedAttempts = 0;
        req.IssuedByUserId = currentUser.UserId;
        req.IssuedByName = currentUser.FullName;
        req.IssuedAtUtc = now;
        req.ExpiresAtUtc = now.AddMinutes(ResetCodeValidMinutes);

        db.AuditLogs.Add(new AuditLog
        {
            TenantId = req.TenantId,
            ActorUserId = currentUser.UserId,
            ActorName = currentUser.FullName,
            ActorRole = role,
            Action = "PasswordResetCodeIssued",
            EntityType = nameof(PasswordResetRequest),
            EntityId = req.Id.ToString(),
            DetailsJson = $"{{\"targetEmail\":\"{req.Email}\",\"expiresAt\":\"{req.ExpiresAtUtc:O}\"}}",
        });

        await db.SaveChangesAsync(ct);

        return new IssueResetCodeResponse(
            req.Id,
            req.Email,
            req.UserFullName,
            code,
            req.ExpiresAtUtc,
            "أرسل هذا الكود (6 أرقام) للمستخدم بعد التأكد من هويته. الكود صالح لمدة 30 دقيقة ولمرة واحدة فقط.");
    }

    public async Task ResetPasswordWithCodeAsync(ResetPasswordWithCodeRequest request, CancellationToken ct = default)
    {
        var email = (request.Email ?? string.Empty).Trim();
        var code = (request.Code ?? string.Empty).Trim();
        if (string.IsNullOrWhiteSpace(email) || code.Length != 6 || !code.All(char.IsDigit))
            throw new DomainRuleException("يرجى إدخال البريد الإلكتروني وكود الاستعادة المكون من 6 أرقام.", "invalid_reset_code");

        var now = DateTimeOffset.UtcNow;
        var req = await db.PasswordResetRequests
            .Where(r => r.Email == email && r.Status == PasswordResetRequestStatus.CodeIssued)
            .OrderByDescending(r => r.IssuedAtUtc)
            .FirstOrDefaultAsync(ct);

        if (req is null || string.IsNullOrWhiteSpace(req.CodeHash))
            throw new DomainRuleException("كود الاستعادة غير صحيح أو لم يتم إصداره بعد.", "invalid_reset_code");

        if (req.ExpiresAtUtc <= now)
        {
            req.Status = PasswordResetRequestStatus.Expired;
            await db.SaveChangesAsync(ct);
            throw new DomainRuleException("انتهت صلاحية كود الاستعادة (30 دقيقة). يرجى طلب كود جديد.", "reset_code_expired");
        }

        if (req.FailedAttempts >= 5)
        {
            req.Status = PasswordResetRequestStatus.Cancelled;
            await db.SaveChangesAsync(ct);
            throw new DomainRuleException("تم إيقاف الكود لتجاوز الحد الأقصى للمحاولات الخاطئة. اطلب كوداً جديداً.", "reset_code_locked");
        }

        var expectedHashBytes = Encoding.UTF8.GetBytes(req.CodeHash);
        var actualHashBytes = Encoding.UTF8.GetBytes(JwtTokenService.HashToken($"{req.Id}:{code}"));
        if (!CryptographicOperations.FixedTimeEquals(expectedHashBytes, actualHashBytes))
        {
            req.FailedAttempts++;
            if (req.FailedAttempts >= 5)
                req.Status = PasswordResetRequestStatus.Cancelled;
            await db.SaveChangesAsync(ct);
            throw new DomainRuleException("كود الاستعادة غير صحيح.", "invalid_reset_code");
        }

        var user = await userManager.FindByIdAsync(req.UserId.ToString())
                   ?? throw new DomainRuleException("الحساب غير موجود.", "user_not_found");

        var identityToken = await userManager.GeneratePasswordResetTokenAsync(user);
        var resetRes = await userManager.ResetPasswordAsync(user, identityToken, request.NewPassword);
        if (!resetRes.Succeeded)
            throw new DomainRuleException(string.Join("; ", resetRes.Errors.Select(e => e.Description)), "password_reset_failed");

        await userManager.ResetAccessFailedCountAsync(user);
        await userManager.SetLockoutEndDateAsync(user, null);

        // Revoke ALL active refresh tokens across devices immediately
        var activeTokens = await db.RefreshTokens
            .Where(t => t.UserId == user.Id && t.RevokedAtUtc == null)
            .ToListAsync(ct);
        foreach (var token in activeTokens)
            token.RevokedAtUtc = now;

        req.Status = PasswordResetRequestStatus.Completed;
        req.CompletedAtUtc = now;
        req.CodeHash = null;

        db.AuditLogs.Add(new AuditLog
        {
            TenantId = user.TenantId,
            ActorUserId = user.Id,
            ActorName = user.FullName,
            ActorRole = user.Role,
            Action = "PasswordResetCompleted",
            EntityType = nameof(PasswordResetRequest),
            EntityId = req.Id.ToString(),
            DetailsJson = $"{{\"email\":\"{user.Email}\",\"revokedSessions\":{activeTokens.Count}}}",
        });

        await db.SaveChangesAsync(ct);
    }

    private async Task<AuthResponse> IssueAuthResponseAsync(
        AppUser user,
        Laboratory? lab,
        string? deviceInfo,
        CancellationToken ct,
        Guid? tenantId = null)
    {
        var activeTenant = tenantId ?? user.TenantId;
        var (accessToken, accessExp) = jwtTokens.CreateAccessToken(user, activeTenant);
        var (rawRefresh, refreshHash, refreshExp) = jwtTokens.CreateRefreshToken();

        db.RefreshTokens.Add(new RefreshToken
        {
            UserId = user.Id,
            TenantId = activeTenant,
            TokenHash = refreshHash,
            DeviceInfo = deviceInfo,
            ExpiresAtUtc = refreshExp,
        });
        await db.SaveChangesAsync(ct);

        return new AuthResponse(accessToken, rawRefresh, accessExp, await MapUserAsync(user, lab, ct, activeTenant));
    }

    private async Task<CurrentUserDto> MapUserAsync(AppUser user, Laboratory? lab, CancellationToken ct, Guid? tenantId = null)
    {
        var ownsSeveralLabs = user.Role == AppRoles.LabOwner &&
                              await db.LabOwnerships.AnyAsync(o => o.UserId == user.Id, ct);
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

            subscription = MapSubscription(lab, latestGrace, recentPayments, await LabPlanPricesEgpAsync(lab.CountryCode, ct));
        }

        return new CurrentUserDto(
            UserId: user.Id,
            TenantId: tenantId ?? user.TenantId,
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
            PlatformPermissions: AppRoles.IsPlatformRole(user.Role) ? user.ResolvePlatformPermissions() : null,
            MustChangePassword: user.MustChangePassword,
            DoctorId: user.DoctorId,
            LabApprovalStatus: lab?.ApprovalStatus,
            LabRejectionReason: lab?.ApprovalRejectionReason,
            // Verification is only asked for when email can actually be delivered.
            EmailConfirmed: user.EmailConfirmed || !emailSender.IsConfigured,
            OwnsSeveralLabs: ownsSeveralLabs);
    }

    public async Task VerifyEmailAsync(VerifyEmailRequest request, CancellationToken ct = default)
    {
        var user = await userManager.FindByIdAsync(request.UserId.ToString());
        if (user is null || string.IsNullOrWhiteSpace(request.Token))
            throw new DomainRuleException("رابط تأكيد البريد غير صحيح.", "invalid_verification_link");
        if (user.EmailConfirmed)
            return;

        var result = await userManager.ConfirmEmailAsync(user, request.Token);
        if (!result.Succeeded)
            throw new DomainRuleException("رابط تأكيد البريد غير صحيح أو انتهت صلاحيته. اطلب رابط جديد من داخل حسابك.", "invalid_verification_link");

        if (user.TenantId.HasValue && user.Role == AppRoles.LabOwner)
        {
            var lab = await db.Laboratories.FirstOrDefaultAsync(l => l.Id == user.TenantId.Value, ct);
            if (lab is not null)
                lab.IsEmailVerified = true;
        }

        db.AuditLogs.Add(new AuditLog
        {
            TenantId = user.TenantId,
            ActorUserId = user.Id,
            ActorName = user.FullName,
            ActorRole = user.Role,
            Action = "EmailVerified",
            EntityType = nameof(AppUser),
            EntityId = user.Id.ToString(),
        });
        await db.SaveChangesAsync(ct);
    }

    public async Task ResendEmailVerificationAsync(CancellationToken ct = default)
    {
        var userId = currentUser.UserId ?? throw new UnauthorizedAccessException("Not authenticated.");
        var user = await userManager.FindByIdAsync(userId.ToString())
                   ?? throw new UnauthorizedAccessException("User not found.");
        if (user.EmailConfirmed)
            return;
        if (!emailSender.IsConfigured)
            throw new DomainRuleException("إرسال البريد غير مفعّل حالياً. تواصل مع فريق دنت تاج.", "email_not_configured");

        await SendVerificationEmailAsync(user, ct);
    }

    private async Task SendVerificationEmailAsync(AppUser user, CancellationToken ct)
    {
        var token = await userManager.GenerateEmailConfirmationTokenAsync(user);
        var baseUrl = emailOptions.Value.PublicAppUrl.TrimEnd('/');
        var link = $"{baseUrl}/?verifyEmail=1&uid={user.Id}&token={Uri.EscapeDataString(token)}";
        await emailSender.SendAsync(AuthEmails.Verification(user.Email ?? string.Empty, user.FullName, link), ct);
    }

    /// <summary>Sign-up must not fail because the mail server hiccuped; the owner can resend from inside the app.</summary>
    private async Task TrySendVerificationEmailAsync(AppUser user, CancellationToken ct)
    {
        if (user.EmailConfirmed || !emailSender.IsConfigured)
            return;
        try
        {
            await SendVerificationEmailAsync(user, ct);
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            logger.LogError(ex, "Could not send the verification email to user {UserId}.", user.Id);
        }
    }

    /// <summary>What the lab would pay for each plan in its own country (EGP only, as checkout takes EGP).</summary>
    private async Task<IReadOnlyDictionary<string, decimal>> LabPlanPricesEgpAsync(string labCountry, CancellationToken ct)
    {
        var prices = new Dictionary<string, decimal>(StringComparer.OrdinalIgnoreCase);
        foreach (var plan in SubscriptionPlanCatalog.PaidPlans)
        {
            var quote = await pricing.ResolveAsync(plan.Code, labCountry, ct);
            if (quote is not null && string.Equals(quote.Currency, PlanPrice.DefaultCurrency, StringComparison.OrdinalIgnoreCase))
                prices[plan.Code] = quote.Amount;
        }
        return prices;
    }

    internal static TenantSubscriptionDto MapSubscription(
        Laboratory lab,
        SubscriptionGraceRequest? latestGrace = null,
        IReadOnlyList<SubscriptionPayment>? paymentHistory = null,
        IReadOnlyDictionary<string, decimal>? labPricesEgp = null)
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

        var offerEndsAtUtc = SubscriptionPlanCatalog.FlashSaleEndsAt(DateTimeOffset.UtcNow);
        var plans = SubscriptionPlanCatalog.PaidPlans
            .Select(p => labPricesEgp is not null && labPricesEgp.TryGetValue(p.Code, out var labPrice) ? p with { PriceEgp = labPrice } : p)
            .Select(p => new SubscriptionPlanDto(
                p.Code, p.NameAr, p.NameEn, p.DurationDays, p.Months, p.PriceEgp, p.SavingsEgp, p.BadgeAr, p.BadgeEn,
                p.BasePriceEgp, p.DiscountPercent, p.PaidMonths, p.FreeMonths, offerEndsAtUtc))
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
