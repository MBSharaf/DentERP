using Microsoft.Extensions.Logging;
using System.Diagnostics;
using System.Globalization;
using System.Text.Json;
using ClosedXML.Excel;
using Denttag.Application.Abstractions;
using Denttag.Application.Auth;
using Denttag.Application.Common;
using Denttag.Application.Platform;
using Denttag.Domain.Entities;
using Denttag.Domain.Enums;
using Denttag.Domain.Exceptions;
using Denttag.Infrastructure.Identity;
using Denttag.Infrastructure.Persistence;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Hosting;

namespace Denttag.Infrastructure.Services;

public sealed class PlatformControlService(
    AppDbContext db,
    UserManager<AppUser> userManager,
    ICurrentUser currentUser,
    IFileStorageService fileStorage,
    INotificationService notifications,
    IConfiguration configuration,
    IHostEnvironment hostEnvironment,
    ILogger<PlatformControlService> logger) : IPlatformControlService
{
    private static readonly JsonSerializerOptions JsonOpts = new(JsonSerializerDefaults.Web);

    private static readonly HashSet<string> HighSeverityAuditActions = new(StringComparer.OrdinalIgnoreCase)
    {
        "SubscriptionUpdated",
        "SubscriptionExtended",
        "SubscriptionPaymentRejected",
        "GracePeriodApproved",
        "PlatformStaffCreated",
        "PlatformStaffUpdated",
        "PlatformStaffRevoked",
        "PromoCodeCreated",
        "PromoCodeDeleted",
    };

    private async Task<PlatformPermissionsDto> GetCallerPlatformPermissionsAsync(CancellationToken ct)
    {
        if (!AppRoles.IsPlatformRole(currentUser.Role))
            throw new TenantViolationException("Platform staff authorization is required.");

        if (currentUser.Role == AppRoles.PlatformAdmin)
            return AppUser.DefaultPlatformPermissionsForRole(AppRoles.PlatformAdmin);

        var uid = currentUser.UserId ?? throw new UnauthorizedAccessException("Not authenticated.");
        var user = await userManager.FindByIdAsync(uid.ToString())
                   ?? throw new UnauthorizedAccessException("User not found.");
        if (!user.IsActive)
            throw new UnauthorizedAccessException("Your platform account has been deactivated.");

        return user.ResolvePlatformPermissions();
    }

    private async Task EnsurePlatformPermissionAsync(Func<PlatformPermissionsDto, bool> check, string message, CancellationToken ct)
    {
        var perms = await GetCallerPlatformPermissionsAsync(ct);
        if (!check(perms))
            throw new TenantViolationException(message);
    }

    public async Task<CeoDashboardDto> GetCeoDashboardAsync(CancellationToken ct = default)
    {
        await EnsurePlatformPermissionAsync(
            p => p.CanViewCeoAnalytics,
            "صلاحية عرض لوحة الـ CEO والأرباح مقصورة على صاحب المشروع أو من لديه الصلاحية.",
            ct);

        var now = DateTimeOffset.UtcNow;
        var monthStart = LabClock.StartOfMonthUtc(now);
        var sixMonthsAgo = monthStart.AddMonths(-5);

        // Slim SQL projection on Laboratories (never pull branding JSON blobs across 5,000+ labs!)
        var labs = await db.Laboratories.AsNoTracking()
            .Select(l => new
            {
                l.Id,
                l.NameAr,
                l.PhonePrimary,
                l.Governorate,
                l.IsActive,
                l.SubscriptionStatus,
                l.SubscriptionPlanCode,
                l.MonthlySubscriptionPrice,
                l.SubscriptionEndsAtUtc,
                l.IsInGracePeriod,
                l.BillingCycleNumber,
                l.CreatedAtUtc,
            })
            .ToListAsync(ct);

        // Pure SQL aggregations for SubscriptionPayments (zero multi-year table scans into RAM!)
        var cashTotal = await db.SubscriptionPayments.AsNoTracking()
            .Select(p => (decimal?)p.AmountEgp).SumAsync(ct) ?? 0m;
        var cashThisMonth = await db.SubscriptionPayments.AsNoTracking()
            .Where(p => p.PaidAtUtc >= monthStart)
            .Select(p => (decimal?)p.AmountEgp).SumAsync(ct) ?? 0m;
        var paymentSeriesRows = await db.SubscriptionPayments.AsNoTracking()
            .Where(p => p.PaidAtUtc >= sixMonthsAgo)
            .GroupBy(p => new { p.PaidAtUtc.Year, p.PaidAtUtc.Month })
            .Select(g => new { g.Key.Year, g.Key.Month, Sum = g.Sum(x => x.AmountEgp), Count = g.Count() })
            .ToListAsync(ct);

        var pendingGraceCount = await db.SubscriptionGraceRequests.AsNoTracking()
            .CountAsync(g => g.Status == GraceRequestStatus.Pending, ct);

        var casesPerLab = await db.DentalCases.AsNoTracking()
            .GroupBy(c => c.TenantId)
            .Select(g => new { TenantId = g.Key, Count = g.Count() })
            .ToDictionaryAsync(x => x.TenantId, x => x.Count, ct);

        var totalCases = casesPerLab.Values.Sum();
        var casesThisMonth = await db.DentalCases.AsNoTracking().CountAsync(c => c.CreatedAtUtc >= monthStart, ct);
        var totalInvoices = await db.Invoices.AsNoTracking().CountAsync(ct);
        var totalStorageBytes = await db.CaseAttachments.AsNoTracking()
            .Select(a => (long?)a.SizeBytes)
            .SumAsync(ct) ?? 0L;

        var platformStaffCount = await userManager.Users.AsNoTracking()
            .CountAsync(u => AppRoles.PlatformRoles.Contains(u.Role), ct);
        var activePromoCount = await db.PromoCodes.AsNoTracking()
            .CountAsync(p => p.IsActive && (p.ExpiresAtUtc == null || p.ExpiresAtUtc > now), ct);

        decimal mrr = 0m;
        int activePaid = 0, activeTrial = 0, inGrace = 0, expiredOrSuspended = 0, everPaid = 0;
        var planCounts = new Dictionary<string, (int Count, decimal Revenue)>(StringComparer.OrdinalIgnoreCase)
        {
            [SubscriptionPlanCatalog.TrialCode] = (0, 0m),
            [SubscriptionPlanCatalog.MonthlyCode] = (0, 0m),
            [SubscriptionPlanCatalog.QuarterlyCode] = (0, 0m),
            [SubscriptionPlanCatalog.SemiAnnualCode] = (0, 0m),
            [SubscriptionPlanCatalog.AnnualCode] = (0, 0m),
        };

        var atRiskLabs = new List<AtRiskLabDto>();

        foreach (var l in labs)
        {
            var isExpired = !l.IsActive || l.SubscriptionStatus == SubscriptionStatus.Suspended || l.SubscriptionEndsAtUtc <= now;
            var daysLeft = isExpired ? 0 : (int)Math.Ceiling((l.SubscriptionEndsAtUtc - now).TotalDays);
            var planCode = string.IsNullOrWhiteSpace(l.SubscriptionPlanCode)
                ? (l.SubscriptionStatus == SubscriptionStatus.Trial ? SubscriptionPlanCatalog.TrialCode : SubscriptionPlanCatalog.MonthlyCode)
                : l.SubscriptionPlanCode;

            if (l.BillingCycleNumber > 0 || l.SubscriptionStatus == SubscriptionStatus.Active)
                everPaid++;

            if (isExpired)
            {
                expiredOrSuspended++;
            }
            else if (l.IsInGracePeriod)
            {
                inGrace++;
                atRiskLabs.Add(new AtRiskLabDto(
                    l.Id, l.NameAr, l.PhonePrimary, l.Governorate,
                    "InGracePeriod",
                    $"في فترة مهلة دعم فني — متبقي {daysLeft} يوم فقط",
                    daysLeft,
                    casesPerLab.GetValueOrDefault(l.Id),
                    l.SubscriptionEndsAtUtc));
            }
            else if (l.SubscriptionStatus == SubscriptionStatus.Trial)
            {
                activeTrial++;
                var labCases = casesPerLab.GetValueOrDefault(l.Id);
                if (daysLeft <= 7)
                {
                    atRiskLabs.Add(new AtRiskLabDto(
                        l.Id, l.NameAr, l.PhonePrimary, l.Governorate,
                        "ExpiringSoon",
                        $"الفترة التجريبية تنتهي خلال {daysLeft} يوم",
                        daysLeft, labCases, l.SubscriptionEndsAtUtc));
                }
                else if (labCases == 0 && (now - l.CreatedAtUtc).TotalDays >= 2)
                {
                    atRiskLabs.Add(new AtRiskLabDto(
                        l.Id, l.NameAr, l.PhonePrimary, l.Governorate,
                        "InactiveTrial",
                        "معمل تجريبي بدون أي حالات مسجلة — يحتاج متابعة دعم فني",
                        daysLeft, 0, l.SubscriptionEndsAtUtc));
                }
            }
            else
            {
                activePaid++;
                mrr += SubscriptionPlanCatalog.MonthlyEquivalentEgp(planCode, l.MonthlySubscriptionPrice);

                if (daysLeft <= 7)
                {
                    atRiskLabs.Add(new AtRiskLabDto(
                        l.Id, l.NameAr, l.PhonePrimary, l.Governorate,
                        "ExpiringSoon",
                        $"اشتراك مدفوع ينتهي خلال {daysLeft} يوم",
                        daysLeft, casesPerLab.GetValueOrDefault(l.Id), l.SubscriptionEndsAtUtc));
                }
            }

            if (!isExpired && planCounts.TryGetValue(planCode, out var cur))
            {
                var planRev = planCode == SubscriptionPlanCatalog.TrialCode
                    ? 0m
                    : SubscriptionPlanCatalog.DescribePlan(planCode, l.MonthlySubscriptionPrice).PriceEgp;
                planCounts[planCode] = (cur.Count + 1, cur.Revenue + planRev);
            }
        }

        var conversionPct = labs.Count > 0 ? Math.Round((decimal)everPaid / labs.Count * 100m, 1) : 0m;
        var churnDenom = activePaid + expiredOrSuspended;
        var churnPct = churnDenom > 0 ? Math.Round((decimal)expiredOrSuspended / churnDenom * 100m, 1) : 0m;

        var planBreakdown = new List<PlanBreakdownDto>
        {
            new(SubscriptionPlanCatalog.TrialCode, "فترة تجريبية مجانية", planCounts[SubscriptionPlanCatalog.TrialCode].Count, 0m),
            BreakdownRow(SubscriptionPlanCatalog.MonthlyCode, "الباقة الشهرية (قديمة)"),
        };
        planBreakdown.AddRange(SubscriptionPlanCatalog.PaidPlans.Select(p => BreakdownRow(p.Code, $"{p.NameAr} ({p.PriceEgp:N0})")));

        PlanBreakdownDto BreakdownRow(string code, string label) =>
            new(code, label, planCounts[code].Count, planCounts[code].Revenue);

        // 6-month revenue & growth trend (SQL-aggregated payments!)
        var arCulture = new CultureInfo("ar-EG");
        var enCulture = new CultureInfo("en-US");
        var monthlySeries = new List<PlatformRevenueMonthDto>();
        for (var i = 5; i >= 0; i--)
        {
            var mStart = monthStart.AddMonths(-i);
            var mEnd = mStart.AddMonths(1);
            var mPay = paymentSeriesRows.FirstOrDefault(p => p.Year == mStart.Year && p.Month == mStart.Month);
            var mLabs = labs.Count(l => l.CreatedAtUtc >= mStart && l.CreatedAtUtc < mEnd);
            monthlySeries.Add(new PlatformRevenueMonthDto(
                mStart.ToString("MMM yyyy", arCulture),
                mStart.ToString("MMM yyyy", enCulture),
                mPay?.Sum ?? 0m,
                mLabs,
                mPay?.Count ?? 0));
        }

        // Security & Audit Alerts (last 30 days sensitive platform actions)
        var alertSince = now.AddDays(-30);
        var recentSensitiveLogs = await db.AuditLogs.AsNoTracking()
            .Where(a => a.CreatedAtUtc >= alertSince && HighSeverityAuditActions.Contains(a.Action))
            .OrderByDescending(a => a.CreatedAtUtc)
            .Take(12)
            .ToListAsync(ct);

        var alerts = recentSensitiveLogs.Select(a => new CeoSecurityAlertDto(
            a.Id,
            a.Action is "SubscriptionUpdated" or "PlatformStaffRevoked" or "SubscriptionPaymentRejected" ? "High" : "Medium",
            a.Action switch
            {
                "SubscriptionUpdated" => "تعديل يدوي على اشتراك / تاريخ معمل",
                "SubscriptionExtended" => "تمديد اشتراك يدوي من الإدارة",
                "GracePeriodApproved" => "موافقة على مهلة دفع استثنائية",
                "SubscriptionPaymentRejected" => "دفعة اشتراك اترفضت (التحويل مش موجود)",
                "PlatformStaffCreated" => "إضافة موظف جديد لإدارة المنصة",
                "PlatformStaffUpdated" => "تعديل صلاحيات موظف منصة",
                "PlatformStaffRevoked" => "طرد جلسات / إيقاف موظف منصة",
                "PromoCodeCreated" => "إنشاء كوبون خصم جديد",
                "PromoCodeDeleted" => "حذف كوبون خصم",
                _ => a.Action,
            },
            a.DetailsJson,
            a.ActorName,
            a.ActorRole,
            a.CreatedAtUtc)).ToList();

        return new CeoDashboardDto(
            MrrEgp: Math.Round(mrr, 2),
            CashCollectedThisMonthEgp: cashThisMonth,
            CashCollectedTotalEgp: cashTotal,
            PendingGraceRequestsCount: pendingGraceCount,
            TotalLabsCount: labs.Count,
            ActivePaidLabsCount: activePaid,
            ActiveTrialLabsCount: activeTrial,
            InGracePeriodCount: inGrace,
            ExpiredOrSuspendedCount: expiredOrSuspended,
            TrialToPaidConversionPct: conversionPct,
            ChurnRatePct: churnPct,
            TotalCasesPlatform: totalCases,
            CasesThisMonthPlatform: casesThisMonth,
            TotalInvoicesPlatform: totalInvoices,
            TotalStorageBytes: totalStorageBytes,
            PlatformStaffCount: platformStaffCount,
            ActivePromoCodesCount: activePromoCount,
            PlanBreakdown: planBreakdown,
            MonthlySeries: monthlySeries,
            AtRiskLabs: atRiskLabs.OrderBy(x => x.DaysRemaining).Take(15).ToList(),
            SecurityAlerts: alerts);
    }

    public async Task<TenantProfile360Dto> GetTenantProfile360Async(Guid tenantId, CancellationToken ct = default)
    {
        await EnsurePlatformPermissionAsync(
            p => p.CanManageTenants || p.CanViewCeoAnalytics || p.CanApproveGraceRequests || p.CanApprovePayments,
            "ليس لديك صلاحية عرض ملف المعمل التفصيلي.",
            ct);

        var lab = await db.Laboratories.AsNoTracking().FirstOrDefaultAsync(l => l.Id == tenantId, ct)
                  ?? throw new NotFoundException(nameof(Laboratory), tenantId);

        var ownerUser = await userManager.Users.AsNoTracking()
            .Where(u => u.TenantId == tenantId && u.Role == AppRoles.LabOwner)
            .OrderBy(u => u.CreatedAtUtc)
            .FirstOrDefaultAsync(ct);
        if (ownerUser is null)
        {
            // A branch opened by an existing owner has no owner account of its own.
            var branchOwnerId = await db.LabOwnerships.AsNoTracking()
                .Where(o => o.TenantId == tenantId)
                .Select(o => (Guid?)o.UserId)
                .FirstOrDefaultAsync(ct);
            if (branchOwnerId is not null)
                ownerUser = await userManager.Users.AsNoTracking().FirstOrDefaultAsync(u => u.Id == branchOwnerId, ct);
        }

        var now = DateTimeOffset.UtcNow;
        var isExpired = !lab.IsActive || lab.SubscriptionStatus == SubscriptionStatus.Suspended || lab.SubscriptionEndsAtUtc <= now;
        var daysLeft = isExpired ? 0 : (int)Math.Ceiling((lab.SubscriptionEndsAtUtc - now).TotalDays);
        var status = !lab.IsActive || lab.SubscriptionStatus == SubscriptionStatus.Suspended
            ? "Suspended"
            : isExpired
                ? "Expired"
                : lab.IsInGracePeriod
                    ? "GracePeriod"
                    : lab.SubscriptionStatus.ToString();

        var doctorsCount = await db.Doctors.AsNoTracking().CountAsync(d => d.TenantId == tenantId, ct);
        var branchOwnerIds = await db.LabOwnerships.AsNoTracking().Where(o => o.TenantId == tenantId).Select(o => o.UserId).ToListAsync(ct);
        var staffCount = await userManager.Users.AsNoTracking().CountAsync(u => u.TenantId == tenantId || branchOwnerIds.Contains(u.Id), ct);
        var totalCases = await db.DentalCases.AsNoTracking().CountAsync(c => c.TenantId == tenantId, ct);
        var activeCases = await db.DentalCases.AsNoTracking().CountAsync(
            c => c.TenantId == tenantId && c.Status != CaseStatus.Delivered && c.Status != CaseStatus.Completed && c.Status != CaseStatus.Cancelled, ct);
        var totalInvoices = await db.Invoices.AsNoTracking().CountAsync(i => i.TenantId == tenantId, ct);
        var storageBytes = await db.CaseAttachments.AsNoTracking()
            .Where(a => a.TenantId == tenantId)
            .Select(a => (long?)a.SizeBytes)
            .SumAsync(ct) ?? 0L;

        var lastCaseDate = await db.DentalCases.AsNoTracking()
            .Where(c => c.TenantId == tenantId)
            .MaxAsync(c => (DateTimeOffset?)c.CreatedAtUtc, ct);

        var payments = await db.SubscriptionPayments.AsNoTracking()
            .Where(p => p.TenantId == tenantId)
            .OrderByDescending(p => p.PaidAtUtc)
            .Take(20)
            .Select(p => new SubscriptionPaymentDto(
                p.Id, p.PlanCode, p.PlanNameAr, p.DurationDays, p.AmountEgp,
                p.PaymentMethod, p.ReferenceNumber, p.WasEarlyRenewal,
                p.PeriodStartsAtUtc, p.PeriodEndsAtUtc, p.PaidByName, p.PaidAtUtc))
            .ToListAsync(ct);

        var checkouts = await db.SubscriptionCheckouts.AsNoTracking()
            .Where(c => c.TenantId == tenantId)
            .OrderByDescending(c => c.CreatedAtUtc)
            .Take(20)
            .ToListAsync(ct);

        var graceReqs = await db.SubscriptionGraceRequests.AsNoTracking()
            .Where(g => g.TenantId == tenantId)
            .OrderByDescending(g => g.CreatedAtUtc)
            .Take(10)
            .ToListAsync(ct);

        var planCode = string.IsNullOrWhiteSpace(lab.SubscriptionPlanCode) ? SubscriptionPlanCatalog.TrialCode : lab.SubscriptionPlanCode;
        var (planNameAr, _, _) = SubscriptionPlanCatalog.DescribePlan(planCode, lab.MonthlySubscriptionPrice);

        return new TenantProfile360Dto(
            lab.Id, lab.Slug, lab.NameAr, lab.NameEn, lab.Governorate, lab.City, lab.Address,
            lab.PhonePrimary, lab.Email,
            ownerUser?.FullName ?? "غير مسجل",
            ownerUser?.Email ?? lab.Email,
            ownerUser?.PhoneNumber ?? lab.PhonePrimary,
            planCode, planNameAr, status,
            lab.MonthlySubscriptionPrice > 0 ? lab.MonthlySubscriptionPrice : 2000m,
            isExpired, lab.IsInGracePeriod && !isExpired, lab.GraceUsedInCurrentCycle, daysLeft,
            lab.TrialStartedAtUtc == default ? lab.CreatedAtUtc : lab.TrialStartedAtUtc,
            lab.SubscriptionEndsAtUtc,
            lab.QueuedPlanStartsAtUtc > now ? lab.QueuedPlanStartsAtUtc : null,
            lab.LastRenewalReference,
            lab.IsActive,
            lab.CreatedAtUtc,
            doctorsCount, staffCount, totalCases, activeCases, totalInvoices,
            storageBytes, lastCaseDate,
            payments,
            checkouts.Select(c => Payments.SubscriptionCheckoutService.MapStatus(c, null)).ToList(),
            graceReqs.Select(AuthService.MapGraceRequest).ToList(),
            lab.IsPhoneVerified,
            lab.IsEmailVerified,
            lab.TermsAcceptedAtUtc,
            lab.TermsVersion);
    }

    public async Task<TenantProfile360Dto> VerifyLabContactAsync(
        Guid tenantId,
        VerifyLabContactRequest request,
        CancellationToken ct = default)
    {
        await EnsurePlatformPermissionAsync(p => p.CanManageTenants, "ليست لديك صلاحية توثيق بيانات المعامل.", ct);
        var lab = await db.Laboratories.FirstOrDefaultAsync(l => l.Id == tenantId, ct)
                  ?? throw new NotFoundException(nameof(Laboratory), tenantId);

        lab.IsPhoneVerified = request.IsPhoneVerified;
        lab.IsEmailVerified = request.IsEmailVerified;

        db.AuditLogs.Add(new AuditLog
        {
            TenantId = lab.Id,
            ActorUserId = currentUser.UserId,
            ActorName = currentUser.FullName,
            ActorRole = currentUser.Role ?? AppRoles.PlatformAdmin,
            Action = "LabContactVerified",
            EntityType = nameof(Laboratory),
            EntityId = lab.Id.ToString(),
            DetailsJson = $"{{\"phoneVerified\":{request.IsPhoneVerified.ToString().ToLowerInvariant()},\"emailVerified\":{request.IsEmailVerified.ToString().ToLowerInvariant()}}}",
        });
        await db.SaveChangesAsync(ct);
        return await GetTenantProfile360Async(tenantId, ct);
    }

    public async Task<SystemHealthReportDto> GetSystemHealthAsync(CancellationToken ct = default)
    {
        if (currentUser.Role != AppRoles.PlatformAdmin)
            throw new TenantViolationException("شاشة صحة النظام وسجل الأخطاء حصرية لصاحب المشروع (CEO) فقط.");

        var sw = Stopwatch.StartNew();
        var dbHealthy = await db.Database.CanConnectAsync(ct);
        sw.Stop();

        var now = DateTimeOffset.UtcNow;
        var since24h = now.AddHours(-24);
        var since7d = now.AddDays(-7);

        var totalLabs = await db.Laboratories.AsNoTracking().CountAsync(ct);
        var totalUsers = await db.Users.AsNoTracking().CountAsync(ct);
        var totalCases = await db.DentalCases.IgnoreQueryFilters().AsNoTracking().LongCountAsync(ct);
        var errors24h = await db.SystemErrorLogs.AsNoTracking().CountAsync(e => e.CreatedAtUtc >= since24h, ct);
        var errors7d = await db.SystemErrorLogs.AsNoTracking().CountAsync(e => e.CreatedAtUtc >= since7d, ct);

        var recentErrors = await db.SystemErrorLogs.AsNoTracking()
            .OrderByDescending(e => e.CreatedAtUtc)
            .Take(30)
            .Select(e => new SystemErrorLogDto(
                e.Id, e.CorrelationId, e.Path, e.Method, e.StatusCode,
                e.TenantId, e.UserEmail, e.ExceptionType, e.Message, e.CreatedAtUtc))
            .ToListAsync(ct);

        var storageRoot = configuration["Storage:RootPath"]
            ?? Path.Combine(hostEnvironment.ContentRootPath, "..", "..", "storage");
        var resolvedStorage = Path.GetFullPath(storageRoot);

        double diskFreeGb = 0;
        double diskTotalGb = 0;
        double storageUsedMb = 0;
        try
        {
            var rootPath = Path.GetPathRoot(resolvedStorage);
            if (!string.IsNullOrEmpty(rootPath))
            {
                var drive = new DriveInfo(rootPath);
                if (drive.IsReady)
                {
                    diskFreeGb = Math.Round(drive.AvailableFreeSpace / (1024d * 1024d * 1024d), 2);
                    diskTotalGb = Math.Round(drive.TotalSize / (1024d * 1024d * 1024d), 2);
                }
            }
            if (Directory.Exists(resolvedStorage))
            {
                long bytes = 0;
                foreach (var f in Directory.EnumerateFiles(resolvedStorage, "*", SearchOption.AllDirectories))
                {
                    try { bytes += new FileInfo(f).Length; }
                    catch (IOException) { /* file removed or locked while counting */ }
                }
                storageUsedMb = Math.Round(bytes / (1024d * 1024d), 2);
            }
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException or ArgumentException)
        {
            logger.LogWarning(ex, "Storage size could not be read from {StoragePath}", resolvedStorage);
        }

        DateTimeOffset? lastBackupAt = null;
        string? lastBackupFile = null;
        long? lastBackupSize = null;
        try
        {
            string[] candidates =
            [
                Path.Combine(resolvedStorage, "backups", "last-backup.json"),
                Path.Combine(hostEnvironment.ContentRootPath, "..", "..", "deploy", "last-backup.json"),
            ];
            foreach (var path in candidates)
            {
                if (!File.Exists(path)) continue;
                using var doc = JsonDocument.Parse(await File.ReadAllTextAsync(path, ct));
                if (doc.RootElement.TryGetProperty("timestampUtc", out var ts) && DateTimeOffset.TryParse(ts.GetString(), out var parsedTs))
                    lastBackupAt = parsedTs;
                if (doc.RootElement.TryGetProperty("fileName", out var fn))
                    lastBackupFile = fn.GetString();
                if (doc.RootElement.TryGetProperty("sizeBytes", out var sz) && sz.TryGetInt64(out var parsedSz))
                    lastBackupSize = parsedSz;
                break;
            }
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException or JsonException)
        {
            logger.LogWarning(ex, "The last-backup status file could not be read");
        }

        var secSummary = "JWT + Refresh Rotation + PBKDF2 + Rate Limiting + Security Headers + Multi-Tenant Global Filters + 50MB Magic-Byte Upload Guard";

        return new SystemHealthReportDto(
            hostEnvironment.EnvironmentName,
            dbHealthy,
            Math.Round(sw.Elapsed.TotalMilliseconds, 1),
            diskFreeGb,
            diskTotalGb,
            storageUsedMb,
            totalLabs,
            totalUsers,
            totalCases,
            errors24h,
            errors7d,
            lastBackupAt,
            lastBackupFile,
            lastBackupSize,
            secSummary,
            recentErrors);
    }

    public async Task<IReadOnlyList<PromoCodeDto>> ListPromoCodesAsync(CancellationToken ct = default)
    {
        await EnsurePlatformPermissionAsync(p => p.CanManagePromoCodes || p.CanViewCeoAnalytics, "غير مصرح بعرض الكوبونات.", ct);
        var rows = await db.PromoCodes.AsNoTracking().OrderByDescending(p => p.CreatedAtUtc).ToListAsync(ct);
        return rows.Select(MapPromo).ToList();
    }

    public async Task<PromoCodeDto> CreatePromoCodeAsync(UpsertPromoCodeRequest request, CancellationToken ct = default)
    {
        await EnsurePlatformPermissionAsync(p => p.CanManagePromoCodes, "ليس لديك صلاحية إنشاء كوبونات الخصم.", ct);

        var code = request.Code.Trim().ToUpperInvariant();
        if (code.Length < 3)
            throw new DomainRuleException("كود الخصم يجب أن يكون 3 أحرف على الأقل.");
        if (request.DiscountValue <= 0)
            throw new DomainRuleException("قيمة الخصم يجب أن تكون أكبر من صفر.");
        if (request.DiscountType == PromoDiscountType.Percentage && request.DiscountValue > 90)
            throw new DomainRuleException("نسبة الخصم لا يمكن أن تتجاوز 90%.");
        if (await db.PromoCodes.AnyAsync(p => p.Code == code, ct))
            throw new ConflictException($"كود الخصم '{code}' موجود بالفعل.");

        var entity = new PromoCode
        {
            Code = code,
            Description = request.Description.Trim(),
            DiscountType = request.DiscountType,
            DiscountValue = request.DiscountValue,
            ApplicablePlanCode = string.IsNullOrWhiteSpace(request.ApplicablePlanCode) ? null : request.ApplicablePlanCode.Trim().ToUpperInvariant(),
            MaxRedemptions = request.MaxRedemptions is > 0 ? request.MaxRedemptions : null,
            ExpiresAtUtc = request.ExpiresAtUtc,
            IsActive = request.IsActive,
            CreatedByName = currentUser.FullName,
        };

        db.PromoCodes.Add(entity);
        db.AuditLogs.Add(new AuditLog
        {
            ActorUserId = currentUser.UserId,
            ActorName = currentUser.FullName,
            ActorRole = currentUser.Role ?? AppRoles.PlatformAdmin,
            Action = "PromoCodeCreated",
            EntityType = nameof(PromoCode),
            EntityId = entity.Id.ToString(),
            DetailsJson = $"{{\"code\":\"{code}\",\"value\":{entity.DiscountValue:0}}}",
        });
        await db.SaveChangesAsync(ct);
        return MapPromo(entity);
    }

    public async Task<PromoCodeDto> TogglePromoCodeAsync(Guid id, bool isActive, CancellationToken ct = default)
    {
        await EnsurePlatformPermissionAsync(p => p.CanManagePromoCodes, "ليس لديك صلاحية تعديل الكوبونات.", ct);
        var entity = await db.PromoCodes.FirstOrDefaultAsync(p => p.Id == id, ct)
                     ?? throw new NotFoundException(nameof(PromoCode), id);
        entity.IsActive = isActive;
        await db.SaveChangesAsync(ct);
        return MapPromo(entity);
    }

    public async Task DeletePromoCodeAsync(Guid id, CancellationToken ct = default)
    {
        await EnsurePlatformPermissionAsync(p => p.CanManagePromoCodes, "ليس لديك صلاحية حذف الكوبونات.", ct);
        var entity = await db.PromoCodes.FirstOrDefaultAsync(p => p.Id == id, ct)
                     ?? throw new NotFoundException(nameof(PromoCode), id);
        db.PromoCodes.Remove(entity);
        db.AuditLogs.Add(new AuditLog
        {
            ActorUserId = currentUser.UserId,
            ActorName = currentUser.FullName,
            ActorRole = currentUser.Role ?? AppRoles.PlatformAdmin,
            Action = "PromoCodeDeleted",
            EntityType = nameof(PromoCode),
            EntityId = entity.Id.ToString(),
            DetailsJson = $"{{\"code\":\"{entity.Code}\"}}",
        });
        await db.SaveChangesAsync(ct);
    }

    public async Task<PromoValidationResultDto> ValidatePromoForLabAsync(string code, string planCode, CancellationToken ct = default)
    {
        var plan = SubscriptionPlanCatalog.FindPaidPlan(planCode);
        if (plan is null)
            return new PromoValidationResultDto(false, "الباقة غير صالحة.", null, 0m, 0m, 0m);

        var normalized = code.Trim().ToUpperInvariant();
        var promo = await db.PromoCodes.AsNoTracking().FirstOrDefaultAsync(p => p.Code == normalized, ct);
        if (promo is null || !promo.IsActive)
            return new PromoValidationResultDto(false, "كود الخصم غير موجود أو غير مفعّل.", null, plan.PriceEgp, 0m, plan.PriceEgp);

        if (promo.ExpiresAtUtc is not null && promo.ExpiresAtUtc <= DateTimeOffset.UtcNow)
            return new PromoValidationResultDto(false, "انتهت صلاحية كود الخصم.", null, plan.PriceEgp, 0m, plan.PriceEgp);

        if (promo.MaxRedemptions is not null && promo.UsedCount >= promo.MaxRedemptions.Value)
            return new PromoValidationResultDto(false, "تم استنفاد الحد الأقصى لاستخدام كود الخصم.", null, plan.PriceEgp, 0m, plan.PriceEgp);

        if (!string.IsNullOrWhiteSpace(promo.ApplicablePlanCode) &&
            !string.Equals(promo.ApplicablePlanCode, plan.Code, StringComparison.OrdinalIgnoreCase))
            return new PromoValidationResultDto(false, $"هذا الكود صالح فقط لباقة {promo.ApplicablePlanCode}.", null, plan.PriceEgp, 0m, plan.PriceEgp);

        var discount = promo.DiscountType == PromoDiscountType.Percentage
            ? Math.Round(plan.PriceEgp * (promo.DiscountValue / 100m), 2)
            : Math.Min(plan.PriceEgp, promo.DiscountValue);
        var finalPrice = Math.Max(0m, plan.PriceEgp - discount);

        return new PromoValidationResultDto(true, null, promo.Code, plan.PriceEgp, discount, finalPrice);
    }

    public async Task<IReadOnlyList<PlatformAnnouncementDto>> ListAnnouncementsAsync(CancellationToken ct = default)
    {
        await EnsurePlatformPermissionAsync(p => p.CanSendBroadcasts || p.CanViewCeoAnalytics, "غير مصرح بعرض الإعلانات.", ct);
        var rows = await db.PlatformAnnouncements.AsNoTracking()
            .OrderByDescending(a => a.CreatedAtUtc)
            .Take(50)
            .ToListAsync(ct);
        return rows.Select(MapAnnouncement).ToList();
    }

    public async Task<IReadOnlyList<PlatformAnnouncementDto>> ListActiveAnnouncementsForMyLabAsync(CancellationToken ct = default)
    {
        var tenantId = currentUser.TenantId;
        var now = DateTimeOffset.UtcNow;
        var rows = await db.PlatformAnnouncements.AsNoTracking()
            .Where(a => a.IsActive &&
                        (a.ExpiresAtUtc == null || a.ExpiresAtUtc > now) &&
                        (a.TargetTenantId == null || a.TargetTenantId == tenantId))
            .OrderByDescending(a => a.CreatedAtUtc)
            .Take(5)
            .ToListAsync(ct);
        return rows.Select(MapAnnouncement).ToList();
    }

    public async Task<PlatformAnnouncementDto> CreateAnnouncementAsync(CreateAnnouncementRequest request, CancellationToken ct = default)
    {
        await EnsurePlatformPermissionAsync(p => p.CanSendBroadcasts, "ليس لديك صلاحية إرسال إشعارات للمعامل.", ct);
        if (string.IsNullOrWhiteSpace(request.Title) || string.IsNullOrWhiteSpace(request.Message))
            throw new DomainRuleException("العنوان ونص الإشعار مطلوبان.");

        string? targetName = null;
        if (request.TargetTenantId.HasValue)
        {
            var lab = await db.Laboratories.AsNoTracking().FirstOrDefaultAsync(l => l.Id == request.TargetTenantId.Value, ct)
                      ?? throw new NotFoundException(nameof(Laboratory), request.TargetTenantId.Value);
            targetName = lab.NameAr;
        }

        var entity = new PlatformAnnouncement
        {
            Title = request.Title.Trim(),
            Message = request.Message.Trim(),
            Severity = request.Severity is "Success" or "Warning" ? request.Severity : "Info",
            TargetTenantId = request.TargetTenantId,
            TargetLabNameAr = targetName,
            ExpiresAtUtc = request.ExpiresAtUtc,
            IsActive = true,
            CreatedByName = currentUser.FullName,
        };

        db.PlatformAnnouncements.Add(entity);
        db.AuditLogs.Add(new AuditLog
        {
            TenantId = request.TargetTenantId,
            ActorUserId = currentUser.UserId,
            ActorName = currentUser.FullName,
            ActorRole = currentUser.Role ?? AppRoles.PlatformAdmin,
            Action = "BroadcastSent",
            EntityType = nameof(PlatformAnnouncement),
            EntityId = entity.Id.ToString(),
            DetailsJson = $"{{\"title\":\"{entity.Title}\",\"target\":\"{targetName ?? "ALL"}\"}}",
        });

        await db.SaveChangesAsync(ct);
        return MapAnnouncement(entity);
    }

    public async Task DeleteAnnouncementAsync(Guid id, CancellationToken ct = default)
    {
        await EnsurePlatformPermissionAsync(p => p.CanSendBroadcasts, "ليس لديك صلاحية حذف الإشعارات.", ct);
        var entity = await db.PlatformAnnouncements.FirstOrDefaultAsync(a => a.Id == id, ct)
                     ?? throw new NotFoundException(nameof(PlatformAnnouncement), id);
        db.PlatformAnnouncements.Remove(entity);
        await db.SaveChangesAsync(ct);
    }

    public async Task<IReadOnlyList<PlatformStaffDto>> ListPlatformStaffAsync(CancellationToken ct = default)
    {
        await EnsurePlatformPermissionAsync(p => p.CanManagePlatformStaff, "إدارة فريق المنصة مقصورة على الـ CEO ومن يملك الصلاحية.", ct);
        var users = await userManager.Users.AsNoTracking()
            .Where(u => AppRoles.PlatformRoles.Contains(u.Role))
            .OrderBy(u => u.CreatedAtUtc)
            .ToListAsync(ct);

        return users.Select(MapPlatformStaff).ToList();
    }

    public async Task<PlatformStaffDto> CreatePlatformStaffAsync(CreatePlatformStaffRequest request, CancellationToken ct = default)
    {
        await EnsurePlatformPermissionAsync(p => p.CanManagePlatformStaff, "ليس لديك صلاحية إضافة موظفي المنصة.", ct);

        if (!AppRoles.IsPlatformRole(request.Role))
            throw new DomainRuleException("الدور غير مسموح. الأدوار المتاحة: PlatformAdmin, PlatformOps, PlatformBilling, PlatformSupport فقط.");

        // Only CEO (PlatformAdmin) can create another PlatformAdmin
        if (request.Role == AppRoles.PlatformAdmin && currentUser.Role != AppRoles.PlatformAdmin)
            throw new TenantViolationException("فقط صاحب المشروع (CEO) يمكنه إنشاء حساب PlatformAdmin.");

        var normalizedEmail = request.Email.Trim().ToUpperInvariant();
        if (await userManager.Users.AnyAsync(u => u.NormalizedEmail == normalizedEmail, ct))
            throw new ConflictException($"البريد '{request.Email}' مسجل بالفعل.");

        var perms = request.Permissions ?? AppUser.DefaultPlatformPermissionsForRole(request.Role);
        perms = perms with { MaxGraceApprovalDays = Math.Clamp(perms.MaxGraceApprovalDays, 1, 7) };

        var user = new AppUser
        {
            TenantId = null,
            UserName = request.Email.Trim(),
            Email = request.Email.Trim(),
            PhoneNumber = request.Phone.Trim(),
            FullName = request.FullName.Trim(),
            Role = request.Role,
            CanViewPrices = true,
            EmailConfirmed = true,
            IsActive = true,
            PermissionsJson = JsonSerializer.Serialize(perms, JsonOpts),
        };

        var result = await userManager.CreateAsync(user, request.Password);
        if (!result.Succeeded)
            throw new DomainRuleException(string.Join("; ", result.Errors.Select(e => e.Description)), "platform_staff_create_failed");

        db.AuditLogs.Add(new AuditLog
        {
            ActorUserId = currentUser.UserId,
            ActorName = currentUser.FullName,
            ActorRole = currentUser.Role ?? AppRoles.PlatformAdmin,
            Action = "PlatformStaffCreated",
            EntityType = nameof(AppUser),
            EntityId = user.Id.ToString(),
            DetailsJson = $"{{\"email\":\"{user.Email}\",\"role\":\"{user.Role}\"}}",
        });
        await db.SaveChangesAsync(ct);

        return MapPlatformStaff(user);
    }

    public async Task<PlatformStaffDto> UpdatePlatformStaffAsync(Guid userId, UpdatePlatformStaffRequest request, CancellationToken ct = default)
    {
        await EnsurePlatformPermissionAsync(p => p.CanManagePlatformStaff, "ليس لديك صلاحية تعديل موظفي المنصة.", ct);

        var user = await userManager.FindByIdAsync(userId.ToString())
                   ?? throw new NotFoundException(nameof(AppUser), userId);

        if (!AppRoles.IsPlatformRole(user.Role) || !AppRoles.IsPlatformRole(request.Role))
            throw new DomainRuleException("الدور غير صالح لموظفي المنصة.");

        if (user.Role == AppRoles.PlatformAdmin && currentUser.Role != AppRoles.PlatformAdmin)
            throw new TenantViolationException("لا يمكن تعديل حساب صاحب المشروع (CEO).");

        if (user.Id == currentUser.UserId && !request.IsActive)
            throw new DomainRuleException("لا يمكنك إيقاف حسابك الشخصي أثناء تسجيل الدخول.");

        user.FullName = request.FullName.Trim();
        user.PhoneNumber = request.Phone.Trim();
        user.Role = request.Role;
        user.IsActive = request.IsActive;

        var perms = request.Permissions ?? AppUser.DefaultPlatformPermissionsForRole(request.Role);
        perms = perms with { MaxGraceApprovalDays = Math.Clamp(perms.MaxGraceApprovalDays, 1, 7) };
        user.PermissionsJson = JsonSerializer.Serialize(perms, JsonOpts);

        await userManager.UpdateAsync(user);

        // If deactivated, immediately revoke all active sessions!
        if (!user.IsActive)
        {
            var tokens = await db.RefreshTokens.Where(t => t.UserId == user.Id && t.RevokedAtUtc == null).ToListAsync(ct);
            foreach (var t in tokens) t.RevokedAtUtc = DateTimeOffset.UtcNow;
        }

        db.AuditLogs.Add(new AuditLog
        {
            ActorUserId = currentUser.UserId,
            ActorName = currentUser.FullName,
            ActorRole = currentUser.Role ?? AppRoles.PlatformAdmin,
            Action = "PlatformStaffUpdated",
            EntityType = nameof(AppUser),
            EntityId = user.Id.ToString(),
            DetailsJson = $"{{\"email\":\"{user.Email}\",\"role\":\"{user.Role}\",\"isActive\":{(user.IsActive ? "true" : "false")}}}",
        });
        await db.SaveChangesAsync(ct);

        return MapPlatformStaff(user);
    }

    public async Task RevokePlatformStaffSessionsAsync(Guid userId, bool deactivateAccount, CancellationToken ct = default)
    {
        await EnsurePlatformPermissionAsync(p => p.CanManagePlatformStaff, "ليس لديك صلاحية طرد جلسات موظفي المنصة.", ct);

        var user = await userManager.FindByIdAsync(userId.ToString())
                   ?? throw new NotFoundException(nameof(AppUser), userId);

        if (user.Id == currentUser.UserId)
            throw new DomainRuleException("لا يمكنك إيقاف جلستك الحالية من هنا.");

        if (deactivateAccount)
        {
            user.IsActive = false;
            await userManager.UpdateAsync(user);
        }

        var tokens = await db.RefreshTokens.Where(t => t.UserId == user.Id && t.RevokedAtUtc == null).ToListAsync(ct);
        foreach (var t in tokens) t.RevokedAtUtc = DateTimeOffset.UtcNow;

        db.AuditLogs.Add(new AuditLog
        {
            ActorUserId = currentUser.UserId,
            ActorName = currentUser.FullName,
            ActorRole = currentUser.Role ?? AppRoles.PlatformAdmin,
            Action = "PlatformStaffRevoked",
            EntityType = nameof(AppUser),
            EntityId = user.Id.ToString(),
            DetailsJson = $"{{\"email\":\"{user.Email}\",\"deactivated\":{(deactivateAccount ? "true" : "false")},\"tokensRevoked\":{tokens.Count}}}",
        });
        await db.SaveChangesAsync(ct);
    }

    public async Task<PagedResult<PlatformAuditLogItemDto>> ListPlatformAuditLogsAsync(
        PagedQuery query,
        bool alertsOnly = false,
        string? search = null,
        CancellationToken ct = default)
    {
        await EnsurePlatformPermissionAsync(p => p.CanViewAuditLogs, "ليس لديك صلاحية عرض سجل الرقابة (Audit Log).", ct);

        var q = db.AuditLogs.AsNoTracking();
        if (alertsOnly)
            q = q.Where(a => HighSeverityAuditActions.Contains(a.Action));

        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim();
            q = q.Where(a =>
                a.ActorName.Contains(term) ||
                a.Action.Contains(term) ||
                a.EntityType.Contains(term) ||
                a.DetailsJson.Contains(term));
        }

        var total = await q.CountAsync(ct);
        var rows = await q
            .OrderByDescending(a => a.CreatedAtUtc)
            .Skip(query.Skip)
            .Take(query.NormalizedPageSize)
            .ToListAsync(ct);

        var tenantIds = rows.Where(r => r.TenantId.HasValue).Select(r => r.TenantId!.Value).Distinct().ToList();
        var labNames = await db.Laboratories.AsNoTracking()
            .Where(l => tenantIds.Contains(l.Id))
            .ToDictionaryAsync(l => l.Id, l => l.NameAr, ct);

        var items = rows.Select(a => new PlatformAuditLogItemDto(
            a.Id,
            a.TenantId,
            a.TenantId.HasValue ? labNames.GetValueOrDefault(a.TenantId.Value) : "المنصة (Platform)",
            a.ActorName,
            a.ActorRole,
            a.Action,
            a.EntityType,
            a.EntityId,
            a.DetailsJson,
            HighSeverityAuditActions.Contains(a.Action),
            a.CreatedAtUtc)).ToList();

        return PagedResult<PlatformAuditLogItemDto>.Create(items, query.NormalizedPage, query.NormalizedPageSize, total);
    }

    public async Task<(byte[] Bytes, string FileName)> ExportCollectionsExcelAsync(CancellationToken ct = default)
    {
        await EnsurePlatformPermissionAsync(p => p.CanExportReports || p.CanViewCeoAnalytics, "ليس لديك صلاحية تصدير تقارير التحصيل.", ct);

        var payments = await db.SubscriptionPayments.AsNoTracking()
            .OrderByDescending(p => p.PaidAtUtc)
            .ToListAsync(ct);
        var labs = await db.Laboratories.AsNoTracking()
            .OrderByDescending(l => l.CreatedAtUtc)
            .ToListAsync(ct);
        var labMap = labs.ToDictionary(l => l.Id, l => l.NameAr);

        using var wb = new XLWorkbook();

        // Sheet 1: Subscription Collections Ledger
        var ws1 = wb.Worksheets.Add("تحصيلات الاشتراكات");
        ws1.RightToLeft = true;
        string[] h1 = ["التاريخ", "المعمل", "الباقة", "المدة (يوم)", "المبلغ (ج.م)", "طريقة الدفع", "المرجع", "دفع مبكر", "بداية المدة", "نهاية المدة", "بواسطة"];
        for (var c = 0; c < h1.Length; c++)
        {
            ws1.Cell(1, c + 1).Value = h1[c];
            ws1.Cell(1, c + 1).Style.Font.Bold = true;
            ws1.Cell(1, c + 1).Style.Fill.BackgroundColor = XLColor.FromHtml("#303841");
            ws1.Cell(1, c + 1).Style.Font.FontColor = XLColor.White;
        }

        for (var i = 0; i < payments.Count; i++)
        {
            var p = payments[i];
            var r = i + 2;
            ws1.Cell(r, 1).Value = p.PaidAtUtc.ToString("yyyy-MM-dd HH:mm");
            ws1.Cell(r, 2).Value = labMap.GetValueOrDefault(p.TenantId, p.TenantId.ToString());
            ws1.Cell(r, 3).Value = p.PlanNameAr;
            ws1.Cell(r, 4).Value = p.DurationDays;
            ws1.Cell(r, 5).Value = p.AmountEgp;
            ws1.Cell(r, 6).Value = p.PaymentMethod;
            ws1.Cell(r, 7).Value = p.ReferenceNumber;
            ws1.Cell(r, 8).Value = p.WasEarlyRenewal ? "نعم" : "لا";
            ws1.Cell(r, 9).Value = p.PeriodStartsAtUtc.ToString("yyyy-MM-dd");
            ws1.Cell(r, 10).Value = p.PeriodEndsAtUtc.ToString("yyyy-MM-dd");
            ws1.Cell(r, 11).Value = p.PaidByName;
        }
        ws1.Columns().AdjustToContents();

        // Sheet 2: Active Labs Summary
        var ws2 = wb.Worksheets.Add("ملخص المعامل");
        ws2.RightToLeft = true;
        string[] h2 = ["المعمل", "المحافظة", "الهاتف", "الباقة الحالية", "الحالة", "تاريخ الانتهاء", "آخر مرجع"];
        for (var c = 0; c < h2.Length; c++)
        {
            ws2.Cell(1, c + 1).Value = h2[c];
            ws2.Cell(1, c + 1).Style.Font.Bold = true;
            ws2.Cell(1, c + 1).Style.Fill.BackgroundColor = XLColor.FromHtml("#3A7578");
            ws2.Cell(1, c + 1).Style.Font.FontColor = XLColor.White;
        }

        for (var i = 0; i < labs.Count; i++)
        {
            var l = labs[i];
            var r = i + 2;
            ws2.Cell(r, 1).Value = l.NameAr;
            ws2.Cell(r, 2).Value = l.Governorate;
            ws2.Cell(r, 3).Value = l.PhonePrimary;
            ws2.Cell(r, 4).Value = l.SubscriptionPlan;
            ws2.Cell(r, 5).Value = l.SubscriptionStatus.ToString();
            ws2.Cell(r, 6).Value = l.SubscriptionEndsAtUtc.ToString("yyyy-MM-dd");
            ws2.Cell(r, 7).Value = l.LastRenewalReference ?? "—";
        }
        ws2.Columns().AdjustToContents();

        using var ms = new MemoryStream();
        wb.SaveAs(ms);
        return (ms.ToArray(), $"Denttag-CEO-Collections-{DateTime.UtcNow:yyyyMMdd}.xlsx");
    }

    // =========================================================================
    // PLATFORM FINANCIAL SYSTEM & COMPANY PAYMENT CHANNELS
    // =========================================================================
    public async Task<PlatformFinanceSummaryDto> GetPlatformFinanceAsync(
        DateTimeOffset? fromUtc = null,
        DateTimeOffset? toUtc = null,
        string? method = null,
        CancellationToken ct = default)
    {
        await EnsurePlatformPermissionAsync(
            p => p.CanViewFinance || p.CanApprovePayments || p.CanViewCeoAnalytics,
            "ليس لديك صلاحية عرض النظام المالي وتحصيلات المنصة.",
            ct);

        var now = DateTimeOffset.UtcNow;
        var monthStart = LabClock.StartOfMonthUtc(now);
        var quarterStart = monthStart.AddMonths(-2);
        var payments = db.SubscriptionPayments.AsNoTracking();

        // Every total is summed in SQL; only the latest ledger rows and one small row per lab leave the database.
        var totalDiscounts = await db.SubscriptionCheckouts.AsNoTracking()
            .Where(c => c.Status == CheckoutStatus.Paid)
            .SumAsync(c => (decimal?)c.DiscountEgp, ct) ?? 0m;

        var filtered = payments;
        if (fromUtc.HasValue) filtered = filtered.Where(p => p.PaidAtUtc >= fromUtc.Value);
        if (toUtc.HasValue) filtered = filtered.Where(p => p.PaidAtUtc <= toUtc.Value);
        if (!string.IsNullOrWhiteSpace(method))
        {
            var methodTerm = method.Trim();
            filtered = filtered.Where(p => p.PaymentMethod.Contains(methodTerm));
        }

        var methodBreakdown = (await filtered
                .GroupBy(p => p.PaymentMethod)
                .Select(g => new { Method = g.Key, Count = g.Count(), Total = g.Sum(x => x.AmountEgp) })
                .ToListAsync(ct))
            .Select(x => new PaymentMethodBreakdownDto(string.IsNullOrWhiteSpace(x.Method) ? "Other" : x.Method, x.Count, x.Total))
            .OrderByDescending(x => x.TotalEgp)
            .ToList();

        var labs = await db.Laboratories.AsNoTracking()
            .Select(l => new LabPlanSnapshot(l.IsActive, l.SubscriptionStatus, l.SubscriptionEndsAtUtc, l.SubscriptionPlanCode, l.MonthlySubscriptionPrice))
            .ToListAsync(ct);
        var (mrr, planBreakdown) = BuildPlanBreakdown(labs, now);

        return new PlatformFinanceSummaryDto(
            MrrEgp: Math.Round(mrr, 2),
            CashCollectedThisMonthEgp: await SumPaymentsAsync(payments.Where(p => p.PaidAtUtc >= monthStart), ct),
            CashCollectedQuarterEgp: await SumPaymentsAsync(payments.Where(p => p.PaidAtUtc >= quarterStart), ct),
            CashCollectedAllTimeEgp: await SumPaymentsAsync(payments, ct),
            TotalPromoDiscountsGivenEgp: totalDiscounts,
            ConfirmedPaymentsCount: await filtered.CountAsync(ct),
            MethodBreakdown: methodBreakdown,
            PlanBreakdown: planBreakdown,
            MonthlySeries: await BuildRevenueSeriesAsync(monthStart, ct),
            Ledger: await LoadPaymentLedgerAsync(filtered, ct));
    }

    private const int FinanceLedgerRows = 200;
    private const int FinanceSeriesMonths = 6;

    private sealed record LabPlanSnapshot(
        bool IsActive, SubscriptionStatus Status, DateTimeOffset EndsAtUtc, string? PlanCode, decimal MonthlyPrice);

    private static Task<decimal> SumPaymentsAsync(IQueryable<SubscriptionPayment> source, CancellationToken ct) =>
        source.SumAsync(p => p.AmountEgp, ct);

    private static (decimal Mrr, IReadOnlyList<PlanBreakdownDto> Plans) BuildPlanBreakdown(
        IReadOnlyList<LabPlanSnapshot> labs, DateTimeOffset now)
    {
        var mrr = 0m;
        var planCounts = new Dictionary<string, (int Count, decimal Revenue)>(StringComparer.OrdinalIgnoreCase)
        {
            [SubscriptionPlanCatalog.MonthlyCode] = (0, 0m),
            [SubscriptionPlanCatalog.QuarterlyCode] = (0, 0m),
            [SubscriptionPlanCatalog.SemiAnnualCode] = (0, 0m),
            [SubscriptionPlanCatalog.AnnualCode] = (0, 0m),
            [SubscriptionPlanCatalog.TrialCode] = (0, 0m),
        };
        foreach (var lab in labs)
        {
            var code = string.IsNullOrWhiteSpace(lab.PlanCode)
                ? (lab.Status == SubscriptionStatus.Trial ? SubscriptionPlanCatalog.TrialCode : SubscriptionPlanCatalog.MonthlyCode)
                : lab.PlanCode;
            var isCurrent = lab.IsActive && lab.Status == SubscriptionStatus.Active && lab.EndsAtUtc > now;
            if (isCurrent)
                mrr += SubscriptionPlanCatalog.MonthlyEquivalentEgp(code, lab.MonthlyPrice);

            var (count, revenue) = planCounts.GetValueOrDefault(code);
            planCounts[code] = (count + 1, revenue + (SubscriptionPlanCatalog.FindAnyPlan(code)?.PriceEgp ?? 0m));
        }

        var plans = planCounts.Select(kv =>
        {
            var (nameAr, _, _) = SubscriptionPlanCatalog.DescribePlan(kv.Key, 2000m);
            return new PlanBreakdownDto(kv.Key, nameAr, kv.Value.Count, kv.Value.Revenue);
        }).ToList();
        return (mrr, plans);
    }

    /// <summary>Cash and new labs for each of the last six months, grouped by month in SQL.</summary>
    private async Task<IReadOnlyList<PlatformRevenueMonthDto>> BuildRevenueSeriesAsync(DateTimeOffset monthStart, CancellationToken ct)
    {
        var seriesStart = monthStart.AddMonths(-(FinanceSeriesMonths - 1));
        var cashByMonth = await db.SubscriptionPayments.AsNoTracking()
            .Where(p => p.PaidAtUtc >= seriesStart)
            .GroupBy(p => new { p.PaidAtUtc.Year, p.PaidAtUtc.Month })
            .Select(g => new { g.Key.Year, g.Key.Month, Total = g.Sum(p => p.AmountEgp), Count = g.Count() })
            .ToListAsync(ct);
        var labsByMonth = await db.Laboratories.AsNoTracking()
            .Where(l => l.CreatedAtUtc >= seriesStart)
            .GroupBy(l => new { l.CreatedAtUtc.Year, l.CreatedAtUtc.Month })
            .Select(g => new { g.Key.Year, g.Key.Month, Count = g.Count() })
            .ToListAsync(ct);

        var arMonths = new CultureInfo("ar-EG");
        var enMonths = new CultureInfo("en-US");
        return Enumerable.Range(0, FinanceSeriesMonths).Select(i =>
        {
            var month = seriesStart.AddMonths(i);
            var cash = cashByMonth.FirstOrDefault(c => c.Year == month.Year && c.Month == month.Month);
            var newLabs = labsByMonth.FirstOrDefault(c => c.Year == month.Year && c.Month == month.Month)?.Count ?? 0;
            return new PlatformRevenueMonthDto(
                month.ToString("MMM yyyy", arMonths),
                month.ToString("MMM yyyy", enMonths),
                cash?.Total ?? 0m,
                newLabs,
                cash?.Count ?? 0);
        }).ToList();
    }

    private async Task<IReadOnlyList<PlatformPaymentLedgerItemDto>> LoadPaymentLedgerAsync(
        IQueryable<SubscriptionPayment> filtered, CancellationToken ct) =>
        await filtered
            .OrderByDescending(p => p.PaidAtUtc)
            .Take(FinanceLedgerRows)
            .Select(p => new PlatformPaymentLedgerItemDto(
                p.Id,
                p.TenantId,
                db.Laboratories.Where(l => l.Id == p.TenantId).Select(l => l.NameAr).FirstOrDefault() ?? "معمل غير معروف",
                p.PlanCode,
                p.PlanNameAr,
                p.AmountEgp,
                p.PaymentMethod,
                p.ReferenceNumber,
                p.WasEarlyRenewal,
                p.PeriodStartsAtUtc,
                p.PeriodEndsAtUtc,
                p.PaidByName,
                p.PaidAtUtc))
            .ToListAsync(ct);

    // =========================================================================
    // SUPPORT TICKETS DESK (LAB SUBMISSION + PLATFORM ADMIN / CEO HANDLING)
    // =========================================================================
    public async Task<SupportTicketDetailDto> CreateSupportTicketAsync(
        CreateSupportTicketInput input,
        Stream? attachmentStream,
        string? fileName,
        long? fileLength,
        CancellationToken ct = default)
    {
        var tenantId = currentUser.TenantId ?? throw new TenantViolationException("Laboratory context required.");
        if (string.IsNullOrWhiteSpace(input.Subject) || string.IsNullOrWhiteSpace(input.Description))
            throw new DomainRuleException("يرجى كتابة عنوان ووصف المشكلة أو الطلب للدعم الفني.");

        var lab = await db.Laboratories.AsNoTracking().FirstOrDefaultAsync(l => l.Id == tenantId, ct)
                  ?? throw new NotFoundException(nameof(Laboratory), tenantId);

        string? storageKey = null;
        string? savedName = null;
        string? mime = null;
        if (attachmentStream is not null && !string.IsNullOrWhiteSpace(fileName) && (fileLength ?? 0) > 0)
        {
            var header = new byte[Math.Min(512, (int)(fileLength ?? 512))];
            var read = await attachmentStream.ReadAsync(header, ct);
            if (attachmentStream.CanSeek) attachmentStream.Position = 0;

            var (ext, contentType) = FileSignatureValidator.Validate(fileName, header.AsSpan(0, read), fileLength ?? 0);
            var stored = await fileStorage.SaveAsync(tenantId, ext, attachmentStream, ct);
            storageKey = stored.StorageKey;
            savedName = Path.GetFileName(fileName);
            mime = contentType;
        }

        var count = await db.SupportTickets.CountAsync(ct);
        var ticketNo = $"TKT-{DateTimeOffset.UtcNow:yyyyMM}-{(count + 1):D4}";
        var sender = currentUser.UserId.HasValue
            ? await userManager.FindByIdAsync(currentUser.UserId.Value.ToString())
            : null;

        var ticket = new SupportTicket
        {
            TicketNumber = ticketNo,
            TenantId = lab.Id,
            LabNameAr = string.IsNullOrWhiteSpace(input.LabNameOverride) ? lab.NameAr : input.LabNameOverride.Trim(),
            CreatedByUserId = currentUser.UserId ?? Guid.Empty,
            CreatedByName = currentUser.FullName,
            CreatedByPhone = sender?.PhoneNumber ?? lab.PhonePrimary,
            Category = string.IsNullOrWhiteSpace(input.Category) ? "Technical" : input.Category.Trim(),
            Priority = input.Priority,
            Subject = input.Subject.Trim(),
            Description = input.Description.Trim(),
            AttachmentStorageKey = storageKey,
            AttachmentFileName = savedName,
            AttachmentContentType = mime,
            Status = SupportTicketStatus.Open,
        };

        db.SupportTickets.Add(ticket);
        await db.SaveChangesAsync(ct);

        await notifications.NotifyPlatformTeamAsync(
            "Support",
            input.Priority == SupportTicketPriority.Urgent ? "Urgent" : "Warning",
            $"تذكرة دعم جديدة {ticket.TicketNumber} — {ticket.LabNameAr}",
            $"{ticket.Subject} (بواسطة {ticket.CreatedByName})",
            "platform-tickets",
            ticket.Id.ToString(),
            ct);

        return MapTicketDetail(ticket);
    }

    public async Task<IReadOnlyList<SupportTicketSummaryDto>> ListMyLabTicketsAsync(CancellationToken ct = default)
    {
        var tenantId = currentUser.TenantId ?? throw new TenantViolationException("Laboratory context required.");
        var rows = await db.SupportTickets.AsNoTracking()
            .Include(t => t.Replies)
            .Where(t => t.TenantId == tenantId)
            .OrderByDescending(t => t.UpdatedAtUtc)
            .Take(100)
            .ToListAsync(ct);

        return rows.Select(MapTicketSummary).ToList();
    }

    public async Task<IReadOnlyList<SupportTicketSummaryDto>> ListAllPlatformTicketsAsync(string? status = null, string? search = null, CancellationToken ct = default)
    {
        await EnsurePlatformPermissionAsync(
            p => p.CanManageSupportTickets || p.CanManageTenants || p.CanViewCeoAnalytics,
            "ليس لديك صلاحية استعراض تذاكر الدعم الفني.",
            ct);

        var q = db.SupportTickets.AsNoTracking().Include(t => t.Replies).AsQueryable();
        if (!string.IsNullOrWhiteSpace(status) && Enum.TryParse<SupportTicketStatus>(status, true, out var parsed))
            q = q.Where(t => t.Status == parsed);
        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim();
            q = q.Where(t =>
                t.TicketNumber.Contains(term) ||
                t.LabNameAr.Contains(term) ||
                t.Subject.Contains(term) ||
                t.CreatedByName.Contains(term));
        }

        var rows = await q.OrderByDescending(t => t.UpdatedAtUtc).Take(150).ToListAsync(ct);
        return rows.Select(MapTicketSummary).ToList();
    }

    public async Task<SupportTicketDetailDto> GetSupportTicketAsync(Guid ticketId, CancellationToken ct = default)
    {
        var ticket = await db.SupportTickets.AsNoTracking()
                         .Include(t => t.Replies)
                         .FirstOrDefaultAsync(t => t.Id == ticketId, ct)
                     ?? throw new NotFoundException(nameof(SupportTicket), ticketId);

        if (AppRoles.IsPlatformRole(currentUser.Role))
        {
            await EnsurePlatformPermissionAsync(p => p.CanManageSupportTickets || p.CanManageTenants || p.CanViewCeoAnalytics, "غير مصرح.", ct);
        }
        else if (currentUser.TenantId != ticket.TenantId)
        {
            throw new TenantViolationException("غير مصرح بالوصول لتذكرة معمل آخر.");
        }

        return MapTicketDetail(ticket);
    }

    public async Task<(Stream Content, string ContentType, string FileName)?> DownloadTicketAttachmentAsync(Guid ticketId, CancellationToken ct = default)
    {
        var ticket = await db.SupportTickets.AsNoTracking().FirstOrDefaultAsync(t => t.Id == ticketId, ct);
        if (ticket is null || string.IsNullOrWhiteSpace(ticket.AttachmentStorageKey)) return null;

        if (!AppRoles.IsPlatformRole(currentUser.Role) && currentUser.TenantId != ticket.TenantId)
            throw new TenantViolationException("غير مصرح.");

        var stream = await fileStorage.OpenReadAsync(ticket.AttachmentStorageKey, ct);
        return stream is null ? null : (stream, ticket.AttachmentContentType ?? "application/octet-stream", ticket.AttachmentFileName ?? "attachment");
    }

    public async Task<SupportTicketDetailDto> ReplyToTicketAsync(Guid ticketId, ReplySupportTicketRequest request, CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(request.Message))
            throw new DomainRuleException("يرجى كتابة نص الرد.");

        var ticket = await db.SupportTickets
                         .Include(t => t.Replies)
                         .FirstOrDefaultAsync(t => t.Id == ticketId, ct)
                     ?? throw new NotFoundException(nameof(SupportTicket), ticketId);

        var isPlatform = AppRoles.IsPlatformRole(currentUser.Role);
        if (isPlatform)
        {
            await EnsurePlatformPermissionAsync(p => p.CanManageSupportTickets || p.CanManageTenants || p.CanViewCeoAnalytics, "غير مصرح بالرد على التذاكر.", ct);
        }
        else if (currentUser.TenantId != ticket.TenantId)
        {
            throw new TenantViolationException("غير مصرح بالرد على تذكرة معمل آخر.");
        }

        var now = DateTimeOffset.UtcNow;
        var reply = new SupportTicketReply
        {
            TicketId = ticket.Id,
            AuthorUserId = currentUser.UserId ?? Guid.Empty,
            AuthorName = currentUser.FullName,
            AuthorRole = currentUser.Role ?? string.Empty,
            IsFromPlatform = isPlatform,
            Message = request.Message.Trim(),
            CreatedAtUtc = now,
        };
        db.SupportTicketReplies.Add(reply);
        ticket.Replies.Add(reply);
        ticket.UpdatedAtUtc = now;

        if (isPlatform)
        {
            ticket.AssignedToName ??= currentUser.FullName;
            if (request.NewStatus.HasValue)
            {
                ticket.Status = request.NewStatus.Value;
                if (ticket.Status is SupportTicketStatus.Resolved or SupportTicketStatus.Closed)
                    ticket.ResolvedAtUtc = now;
            }
            else if (ticket.Status == SupportTicketStatus.Open)
            {
                ticket.Status = SupportTicketStatus.InProgress;
            }
        }
        else if (ticket.Status is SupportTicketStatus.Resolved or SupportTicketStatus.Closed)
        {
            ticket.Status = SupportTicketStatus.Open;
        }

        await db.SaveChangesAsync(ct);

        if (isPlatform)
        {
            await notifications.NotifyUserAsync(
                ticket.TenantId,
                ticket.CreatedByUserId,
                "Support",
                "Info",
                $"رد من الدعم الفني على {ticket.TicketNumber}",
                reply.Message,
                "lab-support",
                ticket.Id.ToString(),
                ct);
        }
        else
        {
            await notifications.NotifyPlatformTeamAsync(
                "Support",
                "Info",
                $"رد جديد من معمل «{ticket.LabNameAr}» على {ticket.TicketNumber}",
                reply.Message,
                "platform-tickets",
                ticket.Id.ToString(),
                ct);
        }

        return MapTicketDetail(ticket);
    }

    public async Task<SupportTicketDetailDto> UpdateTicketStatusAsync(Guid ticketId, SupportTicketStatus status, CancellationToken ct = default)
    {
        await EnsurePlatformPermissionAsync(p => p.CanManageSupportTickets || p.CanManageTenants || p.CanViewCeoAnalytics, "غير مصرح.", ct);

        var ticket = await db.SupportTickets.Include(t => t.Replies).FirstOrDefaultAsync(t => t.Id == ticketId, ct)
                     ?? throw new NotFoundException(nameof(SupportTicket), ticketId);

        ticket.Status = status;
        ticket.AssignedToName ??= currentUser.FullName;
        ticket.UpdatedAtUtc = DateTimeOffset.UtcNow;
        if (status is SupportTicketStatus.Resolved or SupportTicketStatus.Closed)
            ticket.ResolvedAtUtc = DateTimeOffset.UtcNow;

        await db.SaveChangesAsync(ct);

        await notifications.NotifyUserAsync(
            ticket.TenantId,
            ticket.CreatedByUserId,
            "Support",
            status == SupportTicketStatus.Resolved ? "Success" : "Info",
            $"تحديث حالة التذكرة {ticket.TicketNumber}",
            $"أصبحت حالة طلبك «{ticket.Subject}»: {status}",
            "lab-support",
            ticket.Id.ToString(),
            ct);

        return MapTicketDetail(ticket);
    }

    // =========================================================================
    // PLATFORM GLOBAL SEARCH (STRICTLY RESPECTING PERMISSIONS)
    // =========================================================================
    public async Task<PlatformGlobalSearchDto> GlobalSearchPlatformAsync(string query, CancellationToken ct = default)
    {
        var perms = await GetCallerPlatformPermissionsAsync(ct);
        var term = (query ?? string.Empty).Trim();
        if (term.Length == 0)
            return new PlatformGlobalSearchDto([], [], [], []);

        var labs = new List<PlatformSearchHitDto>();
        if (perms.CanManageTenants || perms.CanViewCeoAnalytics || perms.CanApproveGraceRequests || perms.CanApprovePayments || perms.CanManageSupportTickets)
        {
            var matchedOwnerUsers = await userManager.Users.AsNoTracking()
                .Where(u => u.TenantId != null && u.Role == AppRoles.LabOwner && u.FullName.Contains(term))
                .Select(u => new { u.Id, TenantId = u.TenantId!.Value })
                .ToListAsync(ct);
            var ownerIds = matchedOwnerUsers.Select(o => o.Id).ToList();
            // Include the branches each matched owner opened from their home lab.
            var matchedOwners = matchedOwnerUsers.Select(o => o.TenantId)
                .Concat(await db.LabOwnerships.AsNoTracking()
                    .Where(o => ownerIds.Contains(o.UserId))
                    .Select(o => o.TenantId)
                    .ToListAsync(ct))
                .Distinct()
                .ToList();

            labs = await db.Laboratories.AsNoTracking()
                .Where(l =>
                    l.NameAr.Contains(term) ||
                    l.NameEn.Contains(term) ||
                    l.PhonePrimary.Contains(term) ||
                    l.Governorate.Contains(term) ||
                    matchedOwners.Contains(l.Id))
                .OrderByDescending(l => l.CreatedAtUtc)
                .Take(8)
                .Select(l => new PlatformSearchHitDto(
                    l.Id,
                    l.NameAr,
                    $"{l.Governorate} · {l.PhonePrimary} · {l.SubscriptionPlan}",
                    "lab",
                    l.SubscriptionStatus.ToString()))
                .ToListAsync(ct);
        }

        var payments = new List<PlatformSearchHitDto>();
        if (perms.CanApprovePayments || perms.CanViewFinance || perms.CanViewCeoAnalytics)
        {
            payments = await db.SubscriptionPayments.AsNoTracking()
                .Where(p => p.ReferenceNumber.Contains(term) || p.PaidByName.Contains(term))
                .OrderByDescending(p => p.PaidAtUtc)
                .Take(6)
                .Join(db.Laboratories.AsNoTracking(), p => p.TenantId, l => l.Id, (p, l) => new PlatformSearchHitDto(
                    p.Id,
                    l.NameAr + " — " + p.ReferenceNumber,
                    p.PlanNameAr + " · " + p.PaymentMethod,
                    "payment",
                    null))
                .ToListAsync(ct);
        }

        var tickets = new List<PlatformSearchHitDto>();
        if (perms.CanManageSupportTickets || perms.CanManageTenants || perms.CanViewCeoAnalytics)
        {
            tickets = await db.SupportTickets.AsNoTracking()
                .Where(t =>
                    t.TicketNumber.Contains(term) ||
                    t.Subject.Contains(term) ||
                    t.LabNameAr.Contains(term) ||
                    t.CreatedByName.Contains(term))
                .OrderByDescending(t => t.UpdatedAtUtc)
                .Take(6)
                .Select(t => new PlatformSearchHitDto(
                    t.Id,
                    $"{t.TicketNumber} — {t.Subject}",
                    $"{t.LabNameAr} · {t.CreatedByName}",
                    "ticket",
                    t.Status.ToString()))
                .ToListAsync(ct);
        }

        var staff = new List<PlatformSearchHitDto>();
        if (perms.CanManagePlatformStaff)
        {
            staff = await userManager.Users.AsNoTracking()
                .Where(u => AppRoles.PlatformRoles.Contains(u.Role) &&
                            (u.FullName.Contains(term) || (u.Email != null && u.Email.Contains(term))))
                .Take(5)
                .Select(u => new PlatformSearchHitDto(u.Id, u.FullName, u.Email ?? string.Empty, "staff", u.Role))
                .ToListAsync(ct);
        }

        return new PlatformGlobalSearchDto(labs, payments, tickets, staff);
    }

    private static SupportTicketSummaryDto MapTicketSummary(SupportTicket t) => new(
        t.Id, t.TicketNumber, t.TenantId, t.LabNameAr, t.CreatedByName, t.CreatedByPhone,
        t.Category, t.Priority, t.Subject, t.Status, t.AssignedToName,
        !string.IsNullOrWhiteSpace(t.AttachmentStorageKey),
        t.Replies?.Count ?? 0,
        t.CreatedAtUtc, t.UpdatedAtUtc);

    private static SupportTicketDetailDto MapTicketDetail(SupportTicket t) => new(
        t.Id, t.TicketNumber, t.TenantId, t.LabNameAr, t.CreatedByName, t.CreatedByPhone,
        t.Category, t.Priority, t.Subject, t.Description,
        !string.IsNullOrWhiteSpace(t.AttachmentStorageKey), t.AttachmentFileName,
        t.Status, t.AssignedToName, t.ResolvedAtUtc, t.CreatedAtUtc, t.UpdatedAtUtc,
        (t.Replies ?? []).OrderBy(r => r.CreatedAtUtc)
            .Select(r => new SupportTicketReplyDto(r.Id, r.AuthorName, r.AuthorRole, r.IsFromPlatform, r.Message, r.CreatedAtUtc))
            .ToList());

    private static PromoCodeDto MapPromo(PromoCode p) => new(
        p.Id, p.Code, p.Description, p.DiscountType, p.DiscountValue,
        p.ApplicablePlanCode, p.MaxRedemptions, p.UsedCount, p.ExpiresAtUtc,
        p.IsActive, p.CreatedByName, p.CreatedAtUtc);

    private static PlatformAnnouncementDto MapAnnouncement(PlatformAnnouncement a) => new(
        a.Id, a.Title, a.Message, a.Severity, a.TargetTenantId, a.TargetLabNameAr,
        a.IsActive, a.ExpiresAtUtc, a.CreatedByName, a.CreatedAtUtc);

    private static PlatformStaffDto MapPlatformStaff(AppUser u) => new(
        u.Id, u.FullName, u.Email ?? string.Empty, u.PhoneNumber ?? string.Empty,
        u.Role, u.IsActive, u.ResolvePlatformPermissions(), u.CreatedAtUtc);
}
