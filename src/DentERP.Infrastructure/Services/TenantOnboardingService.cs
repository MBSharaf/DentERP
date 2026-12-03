using System.Text.RegularExpressions;
using DentERP.Application.Abstractions;
using DentERP.Application.Auth;
using DentERP.Application.Common;
using DentERP.Application.Platform;
using DentERP.Application.Tenants;
using DentERP.Domain.Entities;
using DentERP.Domain.Enums;
using DentERP.Domain.Exceptions;
using DentERP.Infrastructure.Identity;
using DentERP.Infrastructure.Persistence;
using DentERP.Infrastructure.Persistence.Seeders;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace DentERP.Infrastructure.Services;

public sealed partial class TenantOnboardingService(
    AppDbContext db,
    UserManager<AppUser> userManager,
    ITenantContext tenantContext,
    ICurrentUser currentUser,
    INotificationService notifications,
    IEnumerable<ITenantDataSeeder> seeders) : ITenantOnboardingService
{
    private async Task<PlatformPermissionsDto> RequirePlatformPermissionsAsync(
        Func<PlatformPermissionsDto, bool> check,
        string errorMessage,
        CancellationToken ct)
    {
        if (!AppRoles.IsPlatformRole(currentUser.Role))
            throw new TenantViolationException("Platform staff authorization is required.");

        if (currentUser.Role == AppRoles.PlatformAdmin)
        {
            var adminPerms = AppUser.DefaultPlatformPermissionsForRole(AppRoles.PlatformAdmin);
            if (!check(adminPerms))
                throw new TenantViolationException(errorMessage);
            return adminPerms;
        }

        var uid = currentUser.UserId ?? throw new UnauthorizedAccessException("Not authenticated.");
        var user = await userManager.FindByIdAsync(uid.ToString())
                   ?? throw new UnauthorizedAccessException("User not found.");
        if (!user.IsActive)
            throw new UnauthorizedAccessException("Your platform account has been deactivated.");

        var perms = user.ResolvePlatformPermissions();
        if (!check(perms))
            throw new TenantViolationException(errorMessage);
        return perms;
    }

    public async Task<LabTenantSummaryDto> ProvisionLabAsync(CreateLabTenantRequest request, CancellationToken ct = default)
    {
        if (currentUser.UserId is not null && AppRoles.IsPlatformRole(currentUser.Role))
        {
            await RequirePlatformPermissionsAsync(
                p => p.CanManageTenants,
                "ليست لديك صلاحية إنشاء معامل جديدة من لوحة التحكم.",
                ct);
        }
        if (string.IsNullOrWhiteSpace(request.LabNameAr))
            throw new DomainRuleException("Arabic laboratory name is required.");

        var nameEn = string.IsNullOrWhiteSpace(request.LabNameEn) ? request.LabNameAr.Trim() : request.LabNameEn.Trim();

        var isSelfRegistration = currentUser.UserId is null;
        if (isSelfRegistration && !request.AcceptTerms)
            throw new DomainRuleException("يجب الموافقة على شروط الاستخدام وسياسة الخصوصية قبل التسجيل.", "terms_required");

        var normalizedEmail = request.OwnerEmail.Trim().ToUpperInvariant();
        if (await userManager.Users.AnyAsync(u => u.NormalizedEmail == normalizedEmail, ct))
            throw new ConflictException($"البريد الإلكتروني '{request.OwnerEmail}' مسجل بالفعل في معمل آخر.", "duplicate_email");

        var normalizedPhone = EgyptianPhoneNormalizer.TryNormalize(request.PhonePrimary);
        if (isSelfRegistration && !EgyptianPhoneNormalizer.IsValidEgyptianMobile(request.PhonePrimary))
            throw new DomainRuleException("يرجى إدخال رقم موبايل مصري صحيح (مثال: 010xxxxxxxx أو 011 / 012 / 015).", "invalid_egyptian_phone");

        if (!string.IsNullOrEmpty(normalizedPhone) &&
            await db.Laboratories.AnyAsync(l => l.NormalizedPhonePrimary == normalizedPhone, ct))
        {
            throw new ConflictException(
                "رقم الموبايل مسجل بالفعل لمعمل آخر (لا يمكن تكرار الفترة التجريبية المجانية بنفس رقم الموبايل).",
                "duplicate_phone");
        }

        var baseSlug = Slugify(nameEn);
        var slug = baseSlug;
        var suffix = 1;
        while (await db.Laboratories.AnyAsync(l => l.Slug == slug, ct))
        {
            slug = $"{baseSlug}-{suffix++}";
        }

        var now = DateTimeOffset.UtcNow;
        var trialDays = Math.Max(1, request.TrialDays);
        var monthlyPrice = request.MonthlyPriceEgp > 0 ? request.MonthlyPriceEgp : 2000m;

        var lab = new Laboratory
        {
            Slug = slug,
            NameAr = request.LabNameAr.Trim(),
            NameEn = nameEn,
            Governorate = request.Governorate.Trim(),
            City = request.City.Trim(),
            Address = request.Address.Trim(),
            PhonePrimary = request.PhonePrimary.Trim(),
            NormalizedPhonePrimary = normalizedPhone,
            IsPhoneVerified = !isSelfRegistration,
            IsEmailVerified = !isSelfRegistration,
            TermsAcceptedAtUtc = request.AcceptTerms ? now : null,
            TermsVersion = request.AcceptTerms ? "2026-12-v1" : null,
            Email = request.OwnerEmail.Trim(),
            SubscriptionPlanCode = SubscriptionPlanCatalog.TrialCode,
            SubscriptionPlan = "فترة تجريبية مجانية (شهر)",
            MonthlySubscriptionPrice = monthlyPrice,
            SubscriptionStatus = SubscriptionStatus.Trial,
            TrialStartedAtUtc = now,
            SubscriptionEndsAtUtc = now.AddDays(trialDays),
            BillingCycleNumber = 0,
            IsInGracePeriod = false,
            GraceDaysGranted = 0,
            GraceUsedInCurrentCycle = false,
            IsActive = true,
        };

        using (tenantContext.BeginScope(lab.Id, isPlatformAdmin: true))
        {
            db.Laboratories.Add(lab);
            await db.SaveChangesAsync(ct);

            var owner = new AppUser
            {
                TenantId = lab.Id,
                UserName = request.OwnerEmail.Trim(),
                Email = request.OwnerEmail.Trim(),
                PhoneNumber = request.PhonePrimary.Trim(),
                FullName = request.OwnerFullName.Trim(),
                Role = AppRoles.LabOwner,
                CanViewPrices = true,
                EmailConfirmed = true,
                IsActive = true,
            };

            var createResult = await userManager.CreateAsync(owner, request.OwnerPassword);
            if (!createResult.Succeeded)
            {
                db.Laboratories.Remove(lab);
                await db.SaveChangesAsync(ct);
                throw new DomainRuleException(
                    string.Join("; ", createResult.Errors.Select(e => e.Description)),
                    "owner_creation_failed");
            }

            foreach (var seeder in seeders.OrderBy(s => s.Order))
            {
                await seeder.SeedAsync(lab.Id, ct);
            }
        }

        return MapSummary(lab);
    }

    public async Task<PagedResult<LabTenantSummaryDto>> ListTenantsAsync(
        PagedQuery query,
        string? search,
        CancellationToken ct = default)
    {
        await RequirePlatformPermissionsAsync(
            p => p.CanManageTenants || p.CanViewCeoAnalytics || p.CanSendBroadcasts || p.CanApprovePayments || p.CanApproveGraceRequests,
            "ليست لديك صلاحية عرض قائمة المعامل.",
            ct);

        var q = db.Laboratories.AsNoTracking();
        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim();
            q = q.Where(l =>
                l.NameAr.Contains(term) ||
                l.NameEn.Contains(term) ||
                l.Slug.Contains(term) ||
                l.PhonePrimary.Contains(term));
        }

        var total = await q.CountAsync(ct);
        var labs = await q
            .OrderByDescending(l => l.CreatedAtUtc)
            .Skip(query.Skip)
            .Take(query.NormalizedPageSize)
            .ToListAsync(ct);

        var items = labs.Select(MapSummary).ToList();
        return PagedResult<LabTenantSummaryDto>.Create(items, query.NormalizedPage, query.NormalizedPageSize, total);
    }

    public async Task<LabTenantSummaryDto> UpdateSubscriptionAsync(
        Guid tenantId,
        UpdateTenantSubscriptionRequest request,
        CancellationToken ct = default)
    {
        await RequirePlatformPermissionsAsync(
            p => p.CanManageTenants,
            "تعديل حالة المعمل أو الاشتراك يدوياً يتطلب صلاحية إدارة المعامل (Ops / CEO).",
            ct);

        var lab = await db.Laboratories.FirstOrDefaultAsync(l => l.Id == tenantId, ct)
                  ?? throw new NotFoundException(nameof(Laboratory), tenantId);

        if (!string.IsNullOrWhiteSpace(request.SubscriptionPlanCode))
            lab.SubscriptionPlanCode = request.SubscriptionPlanCode.Trim().ToUpperInvariant();

        lab.SubscriptionPlan = string.IsNullOrWhiteSpace(request.SubscriptionPlan) ? lab.SubscriptionPlan : request.SubscriptionPlan.Trim();
        lab.SubscriptionStatus = request.SubscriptionStatus;
        lab.SubscriptionEndsAtUtc = request.SubscriptionEndsAtUtc;
        lab.IsActive = request.IsActive;
        if (request.MonthlyPriceEgp is > 0)
            lab.MonthlySubscriptionPrice = request.MonthlyPriceEgp.Value;
        if (request.RenewalReference is not null)
            lab.LastRenewalReference = request.RenewalReference.Trim();

        // If admin explicitly expired or suspended a lab, clear active grace indicator cleanly (keeping GraceUsedInCurrentCycle intact!)
        if (request.SubscriptionEndsAtUtc <= DateTimeOffset.UtcNow || request.SubscriptionStatus == SubscriptionStatus.Suspended)
            lab.IsInGracePeriod = false;

        db.AuditLogs.Add(new AuditLog
        {
            TenantId = lab.Id,
            ActorUserId = currentUser.UserId,
            ActorName = currentUser.FullName,
            ActorRole = currentUser.Role ?? AppRoles.PlatformAdmin,
            Action = "SubscriptionUpdated",
            EntityType = nameof(Laboratory),
            EntityId = lab.Id.ToString(),
            DetailsJson = $"{{\"status\":\"{lab.SubscriptionStatus}\",\"endsAtUtc\":\"{lab.SubscriptionEndsAtUtc:O}\"}}",
        });

        await db.SaveChangesAsync(ct);
        return MapSummary(lab);
    }

    public async Task<TenantSubscriptionDto> GetMySubscriptionAsync(CancellationToken ct = default)
    {
        if (!AppRoles.CanViewSubscription(currentUser.Role))
            throw new TenantViolationException("Only the Lab Owner or Manager/Supervisor can view subscription billing details.");

        var tenantId = currentUser.TenantId ?? throw new TenantViolationException("Laboratory context required.");
        var lab = await db.Laboratories.AsNoTracking()
                      .FirstOrDefaultAsync(l => l.Id == tenantId, ct)
                  ?? throw new NotFoundException(nameof(Laboratory), tenantId);

        return await BuildSubscriptionDtoAsync(lab, ct);
    }

    /// <summary>
    /// Pays and activates one of the 3 packages (Monthly 2,000 / 6-Month 10,000 / Annual 20,000 EGP).
    /// When paid BEFORE current period expires, stacks the new package cleanly starting at the end of the remaining time
    /// so the lab never loses a single day and never experiences any lock or downtime!
    /// </summary>
    public async Task<TenantSubscriptionDto> PayAndActivatePackageAsync(PaySubscriptionPackageRequest request, CancellationToken ct = default)
    {
        if (!AppRoles.CanViewSubscription(currentUser.Role))
            throw new TenantViolationException("Only the Lab Owner or Manager/Supervisor can pay for subscriptions.");

        var plan = SubscriptionPlanCatalog.FindPaidPlan(request.PlanCode)
                   ?? throw new DomainRuleException("Invalid subscription package code. Choose MONTHLY, SEMIANNUAL, or ANNUAL.", "invalid_plan");

        var tenantId = currentUser.TenantId ?? throw new TenantViolationException("Laboratory context required.");
        var lab = await db.Laboratories.FirstOrDefaultAsync(l => l.Id == tenantId, ct)
                  ?? throw new NotFoundException(nameof(Laboratory), tenantId);

        var now = DateTimeOffset.UtcNow;
        var wasEarly = !lab.IsInGracePeriod && lab.SubscriptionEndsAtUtc > now && lab.SubscriptionStatus != SubscriptionStatus.Suspended && lab.IsActive;
        var periodStarts = wasEarly ? lab.SubscriptionEndsAtUtc : now;
        var periodEnds = periodStarts.AddDays(plan.DurationDays);

        var method = string.IsNullOrWhiteSpace(request.PaymentMethod) ? "InstaPay" : request.PaymentMethod.Trim();
        var refNo = string.IsNullOrWhiteSpace(request.TransferReference)
            ? $"PAY-{now:yyyyMMddHHmmss}"
            : request.TransferReference.Trim();

        lab.SubscriptionPlanCode = plan.Code;
        lab.SubscriptionPlan = plan.NameAr;
        lab.SubscriptionStatus = SubscriptionStatus.Active;
        lab.IsActive = true;
        lab.SubscriptionEndsAtUtc = periodEnds;
        lab.QueuedPlanStartsAtUtc = wasEarly ? periodStarts : null;

        // Real payment starts a fresh paid billing cycle and resets grace period state
        lab.BillingCycleNumber += 1;
        lab.IsInGracePeriod = false;
        lab.GraceDaysGranted = 0;
        lab.GraceUsedInCurrentCycle = false;
        lab.LastRenewalReference = $"{plan.NameAr} · {method} ({refNo}) — {plan.PriceEgp:0} EGP";

        db.SubscriptionPayments.Add(new SubscriptionPayment
        {
            TenantId = lab.Id,
            PlanCode = plan.Code,
            PlanNameAr = plan.NameAr,
            DurationDays = plan.DurationDays,
            AmountEgp = plan.PriceEgp,
            PaymentMethod = method,
            ReferenceNumber = refNo,
            WasEarlyRenewal = wasEarly,
            PeriodStartsAtUtc = periodStarts,
            PeriodEndsAtUtc = periodEnds,
            PaidByName = currentUser.FullName,
            PaidAtUtc = now,
        });

        db.AuditLogs.Add(new AuditLog
        {
            TenantId = lab.Id,
            ActorUserId = currentUser.UserId,
            ActorName = currentUser.FullName,
            ActorRole = currentUser.Role ?? AppRoles.LabOwner,
            Action = "SubscriptionPaid",
            EntityType = nameof(Laboratory),
            EntityId = lab.Id.ToString(),
            DetailsJson = $"{{\"plan\":\"{plan.Code}\",\"amountEgp\":{plan.PriceEgp:0},\"wasEarly\":{(wasEarly ? "true" : "false")},\"endsAtUtc\":\"{periodEnds:O}\"}}",
        });

        await db.SaveChangesAsync(ct);

        await notifications.NotifyPlatformTeamAsync(
            "Billing",
            "Success",
            $"تجديد اشتراك — {lab.NameAr}",
            $"قام معمل «{lab.NameAr}» بتفعيل {plan.NameAr} بمبلغ {plan.PriceEgp:0} ج.م.",
            "platform-finance",
            lab.Id.ToString(),
            ct);

        return await BuildSubscriptionDtoAsync(lab, ct);
    }

    public async Task<TenantSubscriptionDto> SubmitRenewalReferenceAsync(RenewSubscriptionRequest request, CancellationToken ct = default)
    {
        if (!AppRoles.CanViewSubscription(currentUser.Role))
            throw new TenantViolationException("Only the Lab Owner or Manager can submit subscription renewal requests.");

        var tenantId = currentUser.TenantId ?? throw new TenantViolationException("Laboratory context required.");
        var lab = await db.Laboratories.FirstOrDefaultAsync(l => l.Id == tenantId, ct)
                  ?? throw new NotFoundException(nameof(Laboratory), tenantId);

        var plan = SubscriptionPlanCatalog.FindPaidPlan(request.PlanCode);
        var months = plan?.Months ?? Math.Clamp(request.Months, 1, 12);
        var amount = plan?.PriceEgp ?? (months * (lab.MonthlySubscriptionPrice > 0 ? lab.MonthlySubscriptionPrice : 2000m));
        var method = string.IsNullOrWhiteSpace(request.PaymentMethod) ? "InstaPay" : request.PaymentMethod.Trim();
        var refText = string.IsNullOrWhiteSpace(request.TransferReference)
            ? $"Pending: {method} ({months}m · {amount:0} EGP)"
            : $"{method} · {request.TransferReference.Trim()} ({months}m · {amount:0} EGP)";

        lab.LastRenewalReference = refText.Length > 195 ? refText[..195] : refText;

        db.AuditLogs.Add(new AuditLog
        {
            TenantId = lab.Id,
            ActorUserId = currentUser.UserId,
            ActorName = currentUser.FullName,
            ActorRole = currentUser.Role ?? AppRoles.LabOwner,
            Action = "SubscriptionRenewalRequested",
            EntityType = nameof(Laboratory),
            EntityId = lab.Id.ToString(),
            DetailsJson = $"{{\"months\":{months},\"amountEgp\":{amount:0},\"method\":\"{method}\"}}",
        });

        await db.SaveChangesAsync(ct);
        return await BuildSubscriptionDtoAsync(lab, ct);
    }

    /// <summary>
    /// Allows LabOwner/LabManager/Supervisor to submit a ONE-TIME support grace-period request (1 to 7 days max).
    /// Strictly refuses any second grace request in the same billing cycle!
    /// </summary>
    public async Task<TenantSubscriptionDto> RequestGracePeriodAsync(RequestGracePeriodInput request, CancellationToken ct = default)
    {
        if (!AppRoles.CanViewSubscription(currentUser.Role))
            throw new TenantViolationException("Only the Lab Owner or Manager/Supervisor can request a support grace period.");

        if (request.RequestedDays is < 1 or > 7)
            throw new DomainRuleException("مدة المهلة المطلوبة يجب أن تكون بين 1 و 7 أيام بحد أقصى.", "invalid_grace_days");

        if (string.IsNullOrWhiteSpace(request.Reason))
            throw new DomainRuleException("يرجى كتابة سبب طلب المهلة للدعم الفني.", "grace_reason_required");

        var tenantId = currentUser.TenantId ?? throw new TenantViolationException("Laboratory context required.");
        var lab = await db.Laboratories.FirstOrDefaultAsync(l => l.Id == tenantId, ct)
                  ?? throw new NotFoundException(nameof(Laboratory), tenantId);

        if (lab.GraceUsedInCurrentCycle)
            throw new DomainRuleException(
                "تم استهلاك المهلة الاستثنائية مسبقاً لهذه الفترة ولا يمكن طلب أي مهلة أخرى. يرجى سداد قيمة الاشتراك للمتابعة.",
                "grace_already_used");

        var hasPending = await db.SubscriptionGraceRequests.AnyAsync(
            g => g.TenantId == lab.Id && g.BillingCycleNumber == lab.BillingCycleNumber && g.Status == GraceRequestStatus.Pending, ct);
        if (hasPending)
            throw new ConflictException("يوجد بالفعل طلب مهلة قيد المراجعة لدى الدعم الفني.", "grace_request_pending");

        var graceReq = new SubscriptionGraceRequest
        {
            TenantId = lab.Id,
            LabNameAr = lab.NameAr,
            RequestedByUserId = currentUser.UserId ?? Guid.Empty,
            RequestedByName = currentUser.FullName,
            BillingCycleNumber = lab.BillingCycleNumber,
            RequestedDays = request.RequestedDays,
            Reason = request.Reason.Trim(),
            Status = GraceRequestStatus.Pending,
        };

        db.SubscriptionGraceRequests.Add(graceReq);
        db.AuditLogs.Add(new AuditLog
        {
            TenantId = lab.Id,
            ActorUserId = currentUser.UserId,
            ActorName = currentUser.FullName,
            ActorRole = currentUser.Role ?? AppRoles.LabOwner,
            Action = "GracePeriodRequested",
            EntityType = nameof(SubscriptionGraceRequest),
            EntityId = graceReq.Id.ToString(),
            DetailsJson = $"{{\"requestedDays\":{request.RequestedDays}}}",
        });

        await db.SaveChangesAsync(ct);

        await notifications.NotifyPlatformTeamAsync(
            "Grace",
            "Warning",
            $"طلب مهلة جديد — {lab.NameAr}",
            $"طلب معمل «{lab.NameAr}» مهلة دفع لمدة {request.RequestedDays} يوم: {request.Reason.Trim()}",
            "platform-grace",
            graceReq.Id.ToString(),
            ct);

        return await BuildSubscriptionDtoAsync(lab, ct);
    }

    public async Task<IReadOnlyList<GraceRequestSummaryDto>> ListGraceRequestsAsync(string? status = null, CancellationToken ct = default)
    {
        await RequirePlatformPermissionsAsync(
            p => p.CanApproveGraceRequests || p.CanManageTenants || p.CanViewCeoAnalytics,
            "ليست لديك صلاحية عرض طلبات المهلة.",
            ct);

        var q = db.SubscriptionGraceRequests.AsNoTracking();
        if (!string.IsNullOrWhiteSpace(status) && Enum.TryParse<GraceRequestStatus>(status, true, out var parsed))
            q = q.Where(g => g.Status == parsed);

        var rows = await q.OrderByDescending(g => g.CreatedAtUtc).Take(100).ToListAsync(ct);
        return rows.Select(AuthService.MapGraceRequest).ToList();
    }

    public async Task<GraceRequestSummaryDto> ReviewGraceRequestAsync(Guid requestId, ReviewGracePeriodInput request, CancellationToken ct = default)
    {
        var perms = await RequirePlatformPermissionsAsync(
            p => p.CanApproveGraceRequests,
            "ليست لديك صلاحية قبول أو رفض طلبات المهلة.",
            ct);

        var graceReq = await db.SubscriptionGraceRequests.FirstOrDefaultAsync(g => g.Id == requestId, ct)
                       ?? throw new NotFoundException(nameof(SubscriptionGraceRequest), requestId);

        if (graceReq.Status != GraceRequestStatus.Pending)
            throw new DomainRuleException("تمت مراجعة هذا الطلب مسبقاً.", "grace_already_reviewed");

        var lab = await db.Laboratories.FirstOrDefaultAsync(l => l.Id == graceReq.TenantId, ct)
                  ?? throw new NotFoundException(nameof(Laboratory), graceReq.TenantId);

        var now = DateTimeOffset.UtcNow;
        graceReq.ReviewedAtUtc = now;
        graceReq.ReviewedByName = currentUser.FullName;
        graceReq.AdminNotes = request.AdminNotes?.Trim();

        if (request.Approve)
        {
            var isCeo = currentUser.Role == AppRoles.PlatformAdmin;

            // CEO (PlatformAdmin) can grant exceptional grace (>7 days, up to 365 days) even if normal cycle grace was used!
            if (lab.GraceUsedInCurrentCycle && !isCeo)
                throw new DomainRuleException("هذا المعمل استهلك مهلة الدعم الفني بالفعل في هذه الدورة.", "grace_already_used");

            var requestedApproved = request.ApprovedDays ?? graceReq.RequestedDays;
            if (requestedApproved < 1)
                throw new DomainRuleException("عدد أيام المهلة يجب أن يكون يوماً واحداً على الأقل.", "invalid_grace_days");

            if (!isCeo && requestedApproved > 7)
                throw new TenantViolationException("منح مهلة أطول من 7 أيام (استثناء خاص) مقصور على صاحب المشروع (CEO) فقط.");

            var approvedDays = isCeo ? Math.Clamp(requestedApproved, 1, 365) : Math.Clamp(requestedApproved, 1, 7);
            if (!isCeo && approvedDays > perms.MaxGraceApprovalDays)
                throw new TenantViolationException(
                    $"الحد الأقصى المصرح لك به لمنح مهلة هو {perms.MaxGraceApprovalDays} أيام فقط. يرجى تصعيد الطلب للأدمن أو صاحب المشروع.");

            graceReq.Status = GraceRequestStatus.Approved;
            graceReq.ApprovedDays = approvedDays;

            // Restore lab immediately at full operational capacity for the exact approved grace period
            var baseTime = lab.SubscriptionEndsAtUtc > now ? lab.SubscriptionEndsAtUtc : now;
            lab.SubscriptionEndsAtUtc = baseTime.AddDays(approvedDays);
            lab.IsActive = true;
            if (lab.SubscriptionStatus == SubscriptionStatus.Suspended)
                lab.SubscriptionStatus = SubscriptionStatus.PastDue;
            lab.IsInGracePeriod = true;
            lab.GraceDaysGranted = approvedDays;
            lab.GraceUsedInCurrentCycle = true;
            lab.LastRenewalReference = approvedDays > 7
                ? $"مهلة استثنائية من الـ CEO: {approvedDays} يوم ({now:yyyy-MM-dd})"
                : $"مهلة دعم فني: {approvedDays} يوم (معتمدة بتاريخ {now:yyyy-MM-dd})";
        }
        else
        {
            graceReq.Status = GraceRequestStatus.Rejected;
        }

        db.AuditLogs.Add(new AuditLog
        {
            TenantId = lab.Id,
            ActorUserId = currentUser.UserId,
            ActorName = currentUser.FullName,
            ActorRole = currentUser.Role ?? AppRoles.PlatformAdmin,
            Action = request.Approve ? "GracePeriodApproved" : "GracePeriodRejected",
            EntityType = nameof(SubscriptionGraceRequest),
            EntityId = graceReq.Id.ToString(),
            DetailsJson = $"{{\"approvedDays\":{graceReq.ApprovedDays ?? 0},\"ceoException\":{(graceReq.ApprovedDays > 7 ? "true" : "false")}}}",
        });

        await db.SaveChangesAsync(ct);

        await notifications.NotifyRoleAsync(
            lab.Id,
            AppRoles.LabOwner,
            "Grace",
            request.Approve ? "Success" : "Warning",
            request.Approve
                ? $"تمت الموافقة على مهلة {graceReq.ApprovedDays} يوم"
                : "تم رفض طلب المهلة",
            request.Approve
                ? $"تمت الموافقة على منح معملك مهلة لمدة {graceReq.ApprovedDays} يوم وعاد النظام للعمل بكامل كفاءته."
                : $"لم تتم الموافقة على طلب المهلة. {(string.IsNullOrWhiteSpace(request.AdminNotes) ? "يرجى تجديد الاشتراك للمتابعة." : request.AdminNotes)}",
            "lab-billing",
            graceReq.Id.ToString(),
            ct);

        return AuthService.MapGraceRequest(graceReq);
    }

    public async Task<LabTenantSummaryDto> ExtendSubscriptionMonthsAsync(
        Guid tenantId,
        int months,
        string? reference = null,
        string? planCode = null,
        CancellationToken ct = default)
    {
        await RequirePlatformPermissionsAsync(
            p => p.CanManageTenants || p.CanApprovePayments,
            "تفعيل أو تمديد الباقات يدوياً يتطلب صلاحية إدارة المعامل أو التحصيل.",
            ct);

        var lab = await db.Laboratories.FirstOrDefaultAsync(l => l.Id == tenantId, ct)
                  ?? throw new NotFoundException(nameof(Laboratory), tenantId);

        var plan = SubscriptionPlanCatalog.FindPaidPlan(planCode)
                   ?? (months >= 12 ? SubscriptionPlanCatalog.FindPaidPlan(SubscriptionPlanCatalog.AnnualCode)
                       : months >= 6 ? SubscriptionPlanCatalog.FindPaidPlan(SubscriptionPlanCatalog.SemiAnnualCode)
                       : SubscriptionPlanCatalog.FindPaidPlan(SubscriptionPlanCatalog.MonthlyCode))!;

        var durationDays = planCode is not null ? plan.DurationDays : Math.Clamp(months, 1, 24) * 30;
        var amount = planCode is not null ? plan.PriceEgp : Math.Clamp(months, 1, 24) * (lab.MonthlySubscriptionPrice > 0 ? lab.MonthlySubscriptionPrice : 2000m);

        var now = DateTimeOffset.UtcNow;
        var wasEarly = !lab.IsInGracePeriod && lab.SubscriptionEndsAtUtc > now && lab.IsActive && lab.SubscriptionStatus != SubscriptionStatus.Suspended;
        var periodStarts = wasEarly ? lab.SubscriptionEndsAtUtc : now;
        var periodEnds = periodStarts.AddDays(durationDays);

        lab.SubscriptionPlanCode = plan.Code;
        lab.SubscriptionPlan = plan.NameAr;
        lab.SubscriptionEndsAtUtc = periodEnds;
        lab.QueuedPlanStartsAtUtc = wasEarly ? periodStarts : null;
        lab.SubscriptionStatus = SubscriptionStatus.Active;
        lab.IsActive = true;
        lab.BillingCycleNumber += 1;
        lab.IsInGracePeriod = false;
        lab.GraceDaysGranted = 0;
        lab.GraceUsedInCurrentCycle = false;
        if (lab.MonthlySubscriptionPrice <= 0) lab.MonthlySubscriptionPrice = 2000m;

        var refText = string.IsNullOrWhiteSpace(reference)
            ? $"{plan.NameAr} ({amount:0} EGP) — Admin {now:yyyy-MM-dd}"
            : reference.Trim();
        lab.LastRenewalReference = refText;

        db.SubscriptionPayments.Add(new SubscriptionPayment
        {
            TenantId = lab.Id,
            PlanCode = plan.Code,
            PlanNameAr = plan.NameAr,
            DurationDays = durationDays,
            AmountEgp = amount,
            PaymentMethod = "AdminActivation",
            ReferenceNumber = refText,
            WasEarlyRenewal = wasEarly,
            PeriodStartsAtUtc = periodStarts,
            PeriodEndsAtUtc = periodEnds,
            PaidByName = currentUser.FullName,
            PaidAtUtc = now,
        });

        db.AuditLogs.Add(new AuditLog
        {
            TenantId = lab.Id,
            ActorUserId = currentUser.UserId,
            ActorName = currentUser.FullName,
            ActorRole = currentUser.Role ?? AppRoles.PlatformAdmin,
            Action = "SubscriptionExtended",
            EntityType = nameof(Laboratory),
            EntityId = lab.Id.ToString(),
            DetailsJson = $"{{\"plan\":\"{plan.Code}\",\"days\":{durationDays},\"amountEgp\":{amount:0},\"newEndsAtUtc\":\"{periodEnds:O}\"}}",
        });

        await db.SaveChangesAsync(ct);
        return MapSummary(lab);
    }

    private async Task<TenantSubscriptionDto> BuildSubscriptionDtoAsync(Laboratory lab, CancellationToken ct)
    {
        var latestGrace = await db.SubscriptionGraceRequests
            .AsNoTracking()
            .Where(g => g.TenantId == lab.Id)
            .OrderByDescending(g => g.CreatedAtUtc)
            .FirstOrDefaultAsync(ct);

        var payments = await db.SubscriptionPayments
            .AsNoTracking()
            .Where(p => p.TenantId == lab.Id)
            .OrderByDescending(p => p.PaidAtUtc)
            .Take(10)
            .ToListAsync(ct);

        return AuthService.MapSubscription(lab, latestGrace, payments);
    }

    private static LabTenantSummaryDto MapSummary(Laboratory l)
    {
        var now = DateTimeOffset.UtcNow;
        var remaining = l.SubscriptionEndsAtUtc - now;
        var isExpired = !l.IsActive || l.SubscriptionStatus == SubscriptionStatus.Suspended || remaining <= TimeSpan.Zero;
        var days = isExpired ? 0 : (int)Math.Ceiling(remaining.TotalDays);
        var started = l.TrialStartedAtUtc == default ? l.CreatedAtUtc : l.TrialStartedAtUtc;
        var planCode = string.IsNullOrWhiteSpace(l.SubscriptionPlanCode)
            ? (l.SubscriptionStatus == SubscriptionStatus.Trial ? SubscriptionPlanCatalog.TrialCode : SubscriptionPlanCatalog.MonthlyCode)
            : l.SubscriptionPlanCode;
        var (planNameAr, _, _) = SubscriptionPlanCatalog.DescribePlan(planCode, l.MonthlySubscriptionPrice);

        return new(
            l.Id,
            l.Slug,
            l.NameAr,
            l.NameEn,
            l.Governorate,
            l.PhonePrimary,
            planCode,
            planNameAr,
            l.MonthlySubscriptionPrice > 0 ? l.MonthlySubscriptionPrice : 2000m,
            l.SubscriptionStatus,
            started,
            l.SubscriptionEndsAtUtc,
            isExpired,
            l.IsInGracePeriod && !isExpired,
            l.GraceUsedInCurrentCycle,
            days,
            l.LastRenewalReference,
            l.IsActive,
            l.CreatedAtUtc);
    }

    private static string Slugify(string value)
    {
        var lower = value.Trim().ToLowerInvariant();
        var cleaned = NonSlugChars().Replace(lower, "-").Trim('-');
        return string.IsNullOrWhiteSpace(cleaned) ? $"lab-{Guid.NewGuid():N}"[..12] : cleaned[..Math.Min(cleaned.Length, 60)];
    }

    [GeneratedRegex("[^a-z0-9]+")]
    private static partial Regex NonSlugChars();
}
