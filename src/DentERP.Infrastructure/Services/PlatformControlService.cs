using System.Diagnostics;
using System.Globalization;
using System.Text.Json;
using ClosedXML.Excel;
using DentERP.Application.Abstractions;
using DentERP.Application.Auth;
using DentERP.Application.Common;
using DentERP.Application.Platform;
using DentERP.Domain.Entities;
using DentERP.Domain.Enums;
using DentERP.Domain.Exceptions;
using DentERP.Infrastructure.Identity;
using DentERP.Infrastructure.Persistence;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Hosting;

namespace DentERP.Infrastructure.Services;

public sealed class PlatformControlService(
    AppDbContext db,
    UserManager<AppUser> userManager,
    ICurrentUser currentUser,
    IFileStorageService fileStorage,
    INotificationService notifications,
    IConfiguration configuration,
    IHostEnvironment hostEnvironment) : IPlatformControlService
{
    private static readonly JsonSerializerOptions JsonOpts = new(JsonSerializerDefaults.Web);

    private static readonly HashSet<string> HighSeverityAuditActions = new(StringComparer.OrdinalIgnoreCase)
    {
        "SubscriptionUpdated",
        "SubscriptionExtended",
        "PaymentReceiptRejected",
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
        var monthStart = new DateTimeOffset(now.Year, now.Month, 1, 0, 0, 0, TimeSpan.Zero);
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

        // Pure SQL aggregations for SubscriptionPayments & PendingReceipts (zero multi-year table scans into RAM!)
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

        var pendingReceiptStats = await db.SubscriptionPaymentReceipts.AsNoTracking()
            .Where(r => r.Status == PaymentReceiptStatus.Pending)
            .GroupBy(_ => 1)
            .Select(g => new { Count = g.Count(), Amount = g.Sum(r => r.FinalAmountEgp) })
            .FirstOrDefaultAsync(ct);
        var pendingReceiptsCount = pendingReceiptStats?.Count ?? 0;
        var pendingReceiptsAmount = pendingReceiptStats?.Amount ?? 0m;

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
                var monthlyEq = planCode.ToUpperInvariant() switch
                {
                    SubscriptionPlanCatalog.AnnualCode => Math.Round(20_000m / 12m, 2),
                    SubscriptionPlanCatalog.SemiAnnualCode => Math.Round(10_000m / 6m, 2),
                    _ => l.MonthlySubscriptionPrice > 0 ? l.MonthlySubscriptionPrice : 2_000m,
                };
                mrr += monthlyEq;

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
            new(SubscriptionPlanCatalog.MonthlyCode, "الباقة الشهرية (2,000)", planCounts[SubscriptionPlanCatalog.MonthlyCode].Count, planCounts[SubscriptionPlanCatalog.MonthlyCode].Revenue),
            new(SubscriptionPlanCatalog.SemiAnnualCode, "باقة 6 شهور (10,000)", planCounts[SubscriptionPlanCatalog.SemiAnnualCode].Count, planCounts[SubscriptionPlanCatalog.SemiAnnualCode].Revenue),
            new(SubscriptionPlanCatalog.AnnualCode, "الباقة السنوية (20,000)", planCounts[SubscriptionPlanCatalog.AnnualCode].Count, planCounts[SubscriptionPlanCatalog.AnnualCode].Revenue),
        };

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
            a.Action is "SubscriptionUpdated" or "PlatformStaffRevoked" or "PaymentReceiptRejected" ? "High" : "Medium",
            a.Action switch
            {
                "SubscriptionUpdated" => "تعديل يدوي على اشتراك / تاريخ معمل",
                "SubscriptionExtended" => "تمديد اشتراك يدوي من الإدارة",
                "GracePeriodApproved" => "موافقة على مهلة دفع استثنائية",
                "PaymentReceiptRejected" => "رفض إيصال تحويل بنكي / إنستاباي",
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
            PendingReceiptsAmountEgp: pendingReceiptsAmount,
            PendingReceiptsCount: pendingReceiptsCount,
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
        var staffCount = await userManager.Users.AsNoTracking().CountAsync(u => u.TenantId == tenantId, ct);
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

        var receipts = await db.SubscriptionPaymentReceipts.AsNoTracking()
            .Where(r => r.TenantId == tenantId)
            .OrderByDescending(r => r.CreatedAtUtc)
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
            receipts.Select(MapReceipt).ToList(),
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
                    try { bytes += new FileInfo(f).Length; } catch { /* ignore transient lock */ }
                }
                storageUsedMb = Math.Round(bytes / (1024d * 1024d), 2);
            }
        }
        catch { /* non-fatal on restricted FS */ }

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
        catch { /* ignore malformed status file */ }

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

    public async Task<PaymentReceiptDto> SubmitPaymentReceiptAsync(
        SubmitPaymentReceiptInput input,
        Stream? receiptStream,
        string? fileName,
        long? fileLength,
        CancellationToken ct = default)
    {
        if (!AppRoles.CanViewSubscription(currentUser.Role))
            throw new TenantViolationException("فقط صاحب المعمل أو المسئول يمكنه رفع إيصال دفع الاشتراك.");

        var plan = SubscriptionPlanCatalog.FindPaidPlan(input.PlanCode)
                   ?? throw new DomainRuleException("كود الباقة غير صحيح. اختر MONTHLY أو SEMIANNUAL أو ANNUAL.", "invalid_plan");

        if (string.IsNullOrWhiteSpace(input.TransferReference))
            throw new DomainRuleException("يرجى كتابة رقم مرجع التحويل أو اسم المحوّل.", "transfer_reference_required");

        var tenantId = currentUser.TenantId ?? throw new TenantViolationException("Laboratory context required.");
        var lab = await db.Laboratories.FirstOrDefaultAsync(l => l.Id == tenantId, ct)
                  ?? throw new NotFoundException(nameof(Laboratory), tenantId);

        decimal discountEgp = 0m;
        string? appliedPromo = null;
        if (!string.IsNullOrWhiteSpace(input.PromoCode))
        {
            var promoRes = await ValidatePromoForLabAsync(input.PromoCode, plan.Code, ct);
            if (!promoRes.IsValid)
                throw new DomainRuleException(promoRes.ErrorAr ?? "كود الخصم غير صالح.", "invalid_promo");
            discountEgp = promoRes.DiscountAmountEgp;
            appliedPromo = promoRes.Code;
        }

        if (receiptStream is null || string.IsNullOrWhiteSpace(fileName) || (fileLength ?? 0) <= 0)
            throw new DomainRuleException("يرجى إرفاق صورة إيصال التحويل (PNG / JPG / WEBP / PDF) لتأكيد عملية الدفع ومراجعتها خلال 5–10 دقائق.", "receipt_file_required");

        var header = new byte[Math.Min(512, (int)(fileLength ?? 512))];
        var read = await receiptStream.ReadAsync(header, ct);
        if (receiptStream.CanSeek) receiptStream.Position = 0;

        var (ext, mime) = FileSignatureValidator.Validate(fileName, header.AsSpan(0, read), fileLength ?? 0);
        if (ext is not (".png" or ".jpg" or ".jpeg" or ".webp" or ".pdf"))
            throw new DomainRuleException("صيغة الإيصال المسموحة: PNG / JPG / WEBP / PDF فقط.", "invalid_receipt_file");

        var saved = await fileStorage.SaveAsync(tenantId, ext, receiptStream, ct);
        var storageKey = saved.StorageKey;
        var savedFileName = fileName;
        var contentType = mime;

        var finalAmount = Math.Max(0m, plan.PriceEgp - discountEgp);
        var receipt = new SubscriptionPaymentReceipt
        {
            TenantId = lab.Id,
            LabNameAr = lab.NameAr,
            SubmittedByUserId = currentUser.UserId ?? Guid.Empty,
            SubmittedByName = currentUser.FullName,
            PlanCode = plan.Code,
            PlanNameAr = plan.NameAr,
            DurationDays = plan.DurationDays,
            OriginalPriceEgp = plan.PriceEgp,
            PromoCode = appliedPromo,
            DiscountAmountEgp = discountEgp,
            FinalAmountEgp = finalAmount,
            PaymentMethod = string.IsNullOrWhiteSpace(input.PaymentMethod) ? "InstaPay" : input.PaymentMethod.Trim(),
            TransferReference = input.TransferReference.Trim(),
            ReceiptStorageKey = storageKey,
            ReceiptFileName = savedFileName,
            ReceiptContentType = contentType,
            Notes = input.Notes?.Trim(),
            Status = PaymentReceiptStatus.Pending,
        };

        lab.LastRenewalReference = $"قيد المراجعة: {plan.NameAr} ({receipt.PaymentMethod} · {receipt.TransferReference})";
        db.SubscriptionPaymentReceipts.Add(receipt);
        db.AuditLogs.Add(new AuditLog
        {
            TenantId = lab.Id,
            ActorUserId = currentUser.UserId,
            ActorName = currentUser.FullName,
            ActorRole = currentUser.Role ?? AppRoles.LabOwner,
            Action = "PaymentReceiptSubmitted",
            EntityType = nameof(SubscriptionPaymentReceipt),
            EntityId = receipt.Id.ToString(),
            DetailsJson = $"{{\"plan\":\"{plan.Code}\",\"finalEgp\":{finalAmount:0},\"ref\":\"{receipt.TransferReference}\"}}",
        });

        await db.SaveChangesAsync(ct);

        await notifications.NotifyPlatformTeamAsync(
            "Billing",
            "Urgent",
            $"إيصال تحويل جديد للمراجعة — {lab.NameAr}",
            $"رفع معمل «{lab.NameAr}» إيصال تحويل {receipt.PaymentMethod} بمبلغ {finalAmount:0} ج.م لباقة «{plan.NameAr}» (مرجع: {receipt.TransferReference}).",
            "platform-receipts",
            receipt.Id.ToString(),
            ct);

        return MapReceipt(receipt);
    }

    public async Task<IReadOnlyList<PaymentReceiptDto>> ListPaymentReceiptsAsync(string? status = null, CancellationToken ct = default)
    {
        await EnsurePlatformPermissionAsync(
            p => p.CanApprovePayments || p.CanViewCeoAnalytics,
            "ليس لديك صلاحية استعراض طابور إيصالات الدفع.",
            ct);

        var q = db.SubscriptionPaymentReceipts.AsNoTracking();
        if (!string.IsNullOrWhiteSpace(status) && Enum.TryParse<PaymentReceiptStatus>(status, true, out var parsed))
            q = q.Where(r => r.Status == parsed);

        var rows = await q.OrderByDescending(r => r.CreatedAtUtc).Take(150).ToListAsync(ct);
        return rows.Select(MapReceipt).ToList();
    }

    public async Task<IReadOnlyList<PaymentReceiptDto>> ListMyPaymentReceiptsAsync(CancellationToken ct = default)
    {
        if (!AppRoles.CanViewSubscription(currentUser.Role))
            throw new TenantViolationException("Access restricted to Lab Owner or Supervisor.");

        var tenantId = currentUser.TenantId ?? throw new TenantViolationException("Laboratory context required.");
        var rows = await db.SubscriptionPaymentReceipts.AsNoTracking()
            .Where(r => r.TenantId == tenantId)
            .OrderByDescending(r => r.CreatedAtUtc)
            .Take(20)
            .ToListAsync(ct);

        return rows.Select(MapReceipt).ToList();
    }

    public async Task<(Stream Content, string ContentType, string FileName)?> DownloadPaymentReceiptFileAsync(Guid receiptId, CancellationToken ct = default)
    {
        var receipt = await db.SubscriptionPaymentReceipts.AsNoTracking().FirstOrDefaultAsync(r => r.Id == receiptId, ct);
        if (receipt is null || string.IsNullOrWhiteSpace(receipt.ReceiptStorageKey))
            return null;

        if (AppRoles.IsPlatformRole(currentUser.Role))
        {
            await EnsurePlatformPermissionAsync(p => p.CanApprovePayments || p.CanViewCeoAnalytics, "غير مصرح بتحميل الإيصال.", ct);
        }
        else if (currentUser.TenantId != receipt.TenantId || !AppRoles.CanViewSubscription(currentUser.Role))
        {
            throw new TenantViolationException("غير مصرح بتحميل إيصال معمل آخر.");
        }

        var stream = await fileStorage.OpenReadAsync(receipt.ReceiptStorageKey, ct);
        if (stream is null) return null;

        return (stream, receipt.ReceiptContentType ?? "application/octet-stream", receipt.ReceiptFileName ?? "receipt.png");
    }

    public async Task<PaymentReceiptDto> ReviewPaymentReceiptAsync(Guid receiptId, ReviewPaymentReceiptRequest request, CancellationToken ct = default)
    {
        await EnsurePlatformPermissionAsync(
            p => p.CanApprovePayments,
            "ليس لديك صلاحية قبول أو رفض إيصالات الدفع.",
            ct);

        var receipt = await db.SubscriptionPaymentReceipts.FirstOrDefaultAsync(r => r.Id == receiptId, ct)
                      ?? throw new NotFoundException(nameof(SubscriptionPaymentReceipt), receiptId);

        if (receipt.Status != PaymentReceiptStatus.Pending)
            throw new DomainRuleException("تمت مراجعة هذا الإيصال مسبقاً.", "receipt_already_reviewed");

        var lab = await db.Laboratories.FirstOrDefaultAsync(l => l.Id == receipt.TenantId, ct)
                  ?? throw new NotFoundException(nameof(Laboratory), receipt.TenantId);

        var now = DateTimeOffset.UtcNow;
        receipt.ReviewedAtUtc = now;
        receipt.ReviewedByName = currentUser.FullName;
        receipt.ReviewNotes = request.ReviewNotes?.Trim();

        if (request.Approve)
        {
            receipt.Status = PaymentReceiptStatus.Approved;

            var wasEarly = !lab.IsInGracePeriod && lab.SubscriptionEndsAtUtc > now && lab.IsActive && lab.SubscriptionStatus != SubscriptionStatus.Suspended;
            var periodStarts = wasEarly ? lab.SubscriptionEndsAtUtc : now;
            var periodEnds = periodStarts.AddDays(receipt.DurationDays);

            lab.SubscriptionPlanCode = receipt.PlanCode;
            lab.SubscriptionPlan = receipt.PlanNameAr;
            lab.SubscriptionStatus = SubscriptionStatus.Active;
            lab.IsActive = true;
            lab.SubscriptionEndsAtUtc = periodEnds;
            lab.QueuedPlanStartsAtUtc = wasEarly ? periodStarts : null;
            lab.BillingCycleNumber += 1;
            lab.IsInGracePeriod = false;
            lab.GraceDaysGranted = 0;
            lab.GraceUsedInCurrentCycle = false;
            lab.LastRenewalReference = $"{receipt.PlanNameAr} · {receipt.PaymentMethod} ({receipt.TransferReference}) — معتمد";

            if (!string.IsNullOrWhiteSpace(receipt.PromoCode))
            {
                var promo = await db.PromoCodes.FirstOrDefaultAsync(p => p.Code == receipt.PromoCode, ct);
                if (promo is not null) promo.UsedCount += 1;
            }

            db.SubscriptionPayments.Add(new SubscriptionPayment
            {
                TenantId = lab.Id,
                PlanCode = receipt.PlanCode,
                PlanNameAr = receipt.PlanNameAr,
                DurationDays = receipt.DurationDays,
                AmountEgp = receipt.FinalAmountEgp,
                PaymentMethod = receipt.PaymentMethod,
                ReferenceNumber = receipt.TransferReference,
                WasEarlyRenewal = wasEarly,
                PeriodStartsAtUtc = periodStarts,
                PeriodEndsAtUtc = periodEnds,
                PaidByName = $"{receipt.SubmittedByName} (مراجعة: {currentUser.FullName})",
                PaidAtUtc = now,
            });
        }
        else
        {
            if (string.IsNullOrWhiteSpace(request.ReviewNotes))
                throw new DomainRuleException("يرجى كتابة سبب رفض الإيصال ليظهر للمعمل.", "reject_reason_required");

            receipt.Status = PaymentReceiptStatus.Rejected;
            lab.LastRenewalReference = $"مرفوض ({receipt.TransferReference}): {receipt.ReviewNotes}";
        }

        db.AuditLogs.Add(new AuditLog
        {
            TenantId = lab.Id,
            ActorUserId = currentUser.UserId,
            ActorName = currentUser.FullName,
            ActorRole = currentUser.Role ?? AppRoles.PlatformAdmin,
            Action = request.Approve ? "PaymentReceiptApproved" : "PaymentReceiptRejected",
            EntityType = nameof(SubscriptionPaymentReceipt),
            EntityId = receipt.Id.ToString(),
            DetailsJson = $"{{\"lab\":\"{lab.NameAr}\",\"plan\":\"{receipt.PlanCode}\",\"amountEgp\":{receipt.FinalAmountEgp:0},\"ref\":\"{receipt.TransferReference}\"}}",
        });

        await db.SaveChangesAsync(ct);

        await notifications.NotifyRoleAsync(
            lab.Id,
            AppRoles.LabOwner,
            "Billing",
            request.Approve ? "Success" : "Warning",
            request.Approve
                ? $"تم تأكيد الدفع وتفعيل {receipt.PlanNameAr}"
                : $"تم رفض إيصال التحويل ({receipt.TransferReference})",
            request.Approve
                ? $"تمت مراجعة إيصالك بنجاح وتفعيل «{receipt.PlanNameAr}» حتى {lab.SubscriptionEndsAtUtc:yyyy-MM-dd}."
                : $"تم رفض الإيصال رقم {receipt.TransferReference}. السبب: {receipt.ReviewNotes ?? "يرجى مراجعة التحويل أو التواصل مع الدعم الفني."}",
            "lab-billing",
            receipt.Id.ToString(),
            ct);

        return MapReceipt(receipt);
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
        return (ms.ToArray(), $"DentERP-CEO-Collections-{DateTime.UtcNow:yyyyMMdd}.xlsx");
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
        var monthStart = new DateTimeOffset(now.Year, now.Month, 1, 0, 0, 0, TimeSpan.Zero);
        var quarterStart = monthStart.AddMonths(-2);

        var allPayments = await db.SubscriptionPayments.AsNoTracking()
            .OrderByDescending(p => p.PaidAtUtc)
            .ToListAsync(ct);
        var labs = await db.Laboratories.AsNoTracking().ToListAsync(ct);
        var labMap = labs.ToDictionary(l => l.Id, l => l.NameAr);

        var pendingReceipts = await db.SubscriptionPaymentReceipts.AsNoTracking()
            .Where(r => r.Status == PaymentReceiptStatus.Pending)
            .ToListAsync(ct);
        var totalDiscounts = await db.SubscriptionPaymentReceipts.AsNoTracking()
            .Where(r => r.Status == PaymentReceiptStatus.Approved)
            .Select(r => (decimal?)r.DiscountAmountEgp)
            .SumAsync(ct) ?? 0m;

        var filtered = allPayments.AsEnumerable();
        if (fromUtc.HasValue) filtered = filtered.Where(p => p.PaidAtUtc >= fromUtc.Value);
        if (toUtc.HasValue) filtered = filtered.Where(p => p.PaidAtUtc <= toUtc.Value);
        if (!string.IsNullOrWhiteSpace(method))
            filtered = filtered.Where(p => p.PaymentMethod.Contains(method.Trim(), StringComparison.OrdinalIgnoreCase));
        var ledgerSource = filtered.ToList();

        decimal mrr = 0m;
        var planCounts = new Dictionary<string, (int Count, decimal Revenue)>(StringComparer.OrdinalIgnoreCase)
        {
            [SubscriptionPlanCatalog.MonthlyCode] = (0, 0m),
            [SubscriptionPlanCatalog.SemiAnnualCode] = (0, 0m),
            [SubscriptionPlanCatalog.AnnualCode] = (0, 0m),
            [SubscriptionPlanCatalog.TrialCode] = (0, 0m),
        };
        foreach (var l in labs)
        {
            var isExpired = !l.IsActive || l.SubscriptionStatus == SubscriptionStatus.Suspended || l.SubscriptionEndsAtUtc <= now;
            var code = string.IsNullOrWhiteSpace(l.SubscriptionPlanCode)
                ? (l.SubscriptionStatus == SubscriptionStatus.Trial ? SubscriptionPlanCatalog.TrialCode : SubscriptionPlanCatalog.MonthlyCode)
                : l.SubscriptionPlanCode;
            if (!isExpired && l.SubscriptionStatus == SubscriptionStatus.Active)
            {
                mrr += code.ToUpperInvariant() switch
                {
                    SubscriptionPlanCatalog.AnnualCode => 20_000m / 12m,
                    SubscriptionPlanCatalog.SemiAnnualCode => 10_000m / 6m,
                    _ => l.MonthlySubscriptionPrice > 0 ? l.MonthlySubscriptionPrice : 2_000m,
                };
            }
            var planRev = code.ToUpperInvariant() switch
            {
                SubscriptionPlanCatalog.AnnualCode => 20_000m,
                SubscriptionPlanCatalog.SemiAnnualCode => 10_000m,
                SubscriptionPlanCatalog.MonthlyCode => 2_000m,
                _ => 0m,
            };
            if (!planCounts.ContainsKey(code)) planCounts[code] = (0, 0m);
            var cur = planCounts[code];
            planCounts[code] = (cur.Count + 1, cur.Revenue + planRev);
        }

        var methodBreakdown = ledgerSource
            .GroupBy(p => string.IsNullOrWhiteSpace(p.PaymentMethod) ? "Other" : p.PaymentMethod)
            .Select(g => new PaymentMethodBreakdownDto(g.Key, g.Count(), g.Sum(x => x.AmountEgp)))
            .OrderByDescending(x => x.TotalEgp)
            .ToList();

        var planBreakdown = planCounts.Select(kv =>
        {
            var (nameAr, _, _) = SubscriptionPlanCatalog.DescribePlan(kv.Key, 2000m);
            return new PlanBreakdownDto(kv.Key, nameAr, kv.Value.Count, kv.Value.Revenue);
        }).ToList();

        var arMonths = new CultureInfo("ar-EG");
        var enMonths = new CultureInfo("en-US");
        var series = new List<PlatformRevenueMonthDto>();
        for (var i = 5; i >= 0; i--)
        {
            var msStart = monthStart.AddMonths(-i);
            var msEnd = msStart.AddMonths(1);
            var mPays = allPayments.Where(p => p.PaidAtUtc >= msStart && p.PaidAtUtc < msEnd).ToList();
            var newLabs = labs.Count(l => l.CreatedAtUtc >= msStart && l.CreatedAtUtc < msEnd);
            series.Add(new PlatformRevenueMonthDto(
                msStart.ToString("MMM yyyy", arMonths),
                msStart.ToString("MMM yyyy", enMonths),
                mPays.Sum(p => p.AmountEgp),
                newLabs,
                mPays.Count));
        }

        var ledger = ledgerSource.Take(200).Select(p => new PlatformPaymentLedgerItemDto(
            p.Id,
            p.TenantId,
            labMap.GetValueOrDefault(p.TenantId, "معمل غير معروف"),
            p.PlanCode,
            p.PlanNameAr,
            p.AmountEgp,
            p.PaymentMethod,
            p.ReferenceNumber,
            p.WasEarlyRenewal,
            p.PeriodStartsAtUtc,
            p.PeriodEndsAtUtc,
            p.PaidByName,
            p.PaidAtUtc)).ToList();

        return new PlatformFinanceSummaryDto(
            MrrEgp: Math.Round(mrr, 2),
            CashCollectedThisMonthEgp: allPayments.Where(p => p.PaidAtUtc >= monthStart).Sum(p => p.AmountEgp),
            CashCollectedQuarterEgp: allPayments.Where(p => p.PaidAtUtc >= quarterStart).Sum(p => p.AmountEgp),
            CashCollectedAllTimeEgp: allPayments.Sum(p => p.AmountEgp),
            PendingReceiptsAmountEgp: pendingReceipts.Sum(r => r.FinalAmountEgp),
            PendingReceiptsCount: pendingReceipts.Count,
            TotalPromoDiscountsGivenEgp: totalDiscounts,
            ConfirmedPaymentsCount: ledgerSource.Count,
            MethodBreakdown: methodBreakdown,
            PlanBreakdown: planBreakdown,
            MonthlySeries: series,
            Ledger: ledger);
    }

    public async Task<PlatformPaymentConfigDto> GetPaymentConfigAsync(CancellationToken ct = default)
    {
        var cfg = await db.PlatformPaymentConfigs.AsNoTracking().FirstOrDefaultAsync(ct)
                  ?? new PlatformPaymentConfig();

        return new PlatformPaymentConfigDto(
            cfg.CompanyNameAr,
            cfg.InstaPayHandle,
            cfg.InstaPayAccountName,
            cfg.VodafoneCashNumber,
            cfg.BankName,
            cfg.BankAccountNumber,
            cfg.BankIban,
            cfg.ConfirmationSlaAr,
            cfg.SupportWhatsApp,
            cfg.UpdatedAtUtc);
    }

    public async Task<PlatformPaymentConfigDto> UpdatePaymentConfigAsync(UpdatePlatformPaymentConfigRequest request, CancellationToken ct = default)
    {
        await EnsurePlatformPermissionAsync(
            p => p.CanViewCeoAnalytics || p.CanViewFinance,
            "تعديل حسابات التحصيل (إنستاباي / المحفظة / البنك) مقصور على الـ CEO أو مسئول المالية.",
            ct);

        var cfg = await db.PlatformPaymentConfigs.FirstOrDefaultAsync(ct);
        if (cfg is null)
        {
            cfg = new PlatformPaymentConfig();
            db.PlatformPaymentConfigs.Add(cfg);
        }

        cfg.CompanyNameAr = string.IsNullOrWhiteSpace(request.CompanyNameAr) ? cfg.CompanyNameAr : request.CompanyNameAr.Trim();
        cfg.InstaPayHandle = request.InstaPayHandle.Trim();
        cfg.InstaPayAccountName = request.InstaPayAccountName.Trim();
        cfg.VodafoneCashNumber = request.VodafoneCashNumber.Trim();
        cfg.BankName = request.BankName.Trim();
        cfg.BankAccountNumber = request.BankAccountNumber.Trim();
        cfg.BankIban = request.BankIban.Trim();
        cfg.ConfirmationSlaAr = string.IsNullOrWhiteSpace(request.ConfirmationSlaAr)
            ? "يتم مراجعة إيصال التحويل وتأكيد عملية الدفع وتفعيل الباقة خلال 5 إلى 10 دقائق بحد أقصى."
            : request.ConfirmationSlaAr.Trim();
        cfg.SupportWhatsApp = request.SupportWhatsApp.Trim();
        cfg.UpdatedAtUtc = DateTimeOffset.UtcNow;

        db.AuditLogs.Add(new AuditLog
        {
            ActorUserId = currentUser.UserId,
            ActorName = currentUser.FullName,
            ActorRole = currentUser.Role ?? AppRoles.PlatformAdmin,
            Action = "PlatformPaymentConfigUpdated",
            EntityType = nameof(PlatformPaymentConfig),
            EntityId = cfg.Id.ToString(),
            DetailsJson = $"{{\"instapay\":\"{cfg.InstaPayHandle}\",\"wallet\":\"{cfg.VodafoneCashNumber}\"}}",
        });

        await db.SaveChangesAsync(ct);
        return await GetPaymentConfigAsync(ct);
    }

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
            var matchedOwners = await userManager.Users.AsNoTracking()
                .Where(u => u.TenantId != null && u.Role == AppRoles.LabOwner && u.FullName.Contains(term))
                .Select(u => u.TenantId!.Value)
                .ToListAsync(ct);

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

        var receipts = new List<PlatformSearchHitDto>();
        if (perms.CanApprovePayments || perms.CanViewFinance || perms.CanViewCeoAnalytics)
        {
            receipts = await db.SubscriptionPaymentReceipts.AsNoTracking()
                .Where(r =>
                    r.LabNameAr.Contains(term) ||
                    r.TransferReference.Contains(term) ||
                    (r.PromoCode != null && r.PromoCode.Contains(term)))
                .OrderByDescending(r => r.CreatedAtUtc)
                .Take(6)
                .Select(r => new PlatformSearchHitDto(
                    r.Id,
                    $"{r.LabNameAr} — {r.TransferReference}",
                    $"{r.PlanNameAr} · {r.FinalAmountEgp:0} ج.م · {r.PaymentMethod}",
                    "receipt",
                    r.Status.ToString()))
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

        return new PlatformGlobalSearchDto(labs, receipts, tickets, staff);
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

    private static PaymentReceiptDto MapReceipt(SubscriptionPaymentReceipt r) => new(
        r.Id, r.TenantId, r.LabNameAr, r.SubmittedByName, r.PlanCode, r.PlanNameAr,
        r.DurationDays, r.OriginalPriceEgp, r.PromoCode, r.DiscountAmountEgp, r.FinalAmountEgp,
        r.PaymentMethod, r.TransferReference,
        !string.IsNullOrWhiteSpace(r.ReceiptStorageKey), r.ReceiptFileName, r.Notes,
        r.Status.ToString(), r.ReviewNotes, r.ReviewedByName, r.ReviewedAtUtc, r.CreatedAtUtc);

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
