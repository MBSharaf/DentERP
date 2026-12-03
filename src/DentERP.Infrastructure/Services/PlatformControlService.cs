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

namespace DentERP.Infrastructure.Services;

public sealed class PlatformControlService(
    AppDbContext db,
    UserManager<AppUser> userManager,
    ICurrentUser currentUser,
    IFileStorageService fileStorage) : IPlatformControlService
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

        var labs = await db.Laboratories.AsNoTracking().ToListAsync(ct);
        var payments = await db.SubscriptionPayments.AsNoTracking().ToListAsync(ct);
        var pendingReceipts = await db.SubscriptionPaymentReceipts.AsNoTracking()
            .Where(r => r.Status == PaymentReceiptStatus.Pending)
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

        var cashThisMonth = payments.Where(p => p.PaidAtUtc >= monthStart).Sum(p => p.AmountEgp);
        var cashTotal = payments.Sum(p => p.AmountEgp);
        var pendingReceiptsAmount = pendingReceipts.Sum(r => r.FinalAmountEgp);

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

        // 6-month revenue & growth trend
        var arCulture = new CultureInfo("ar-EG");
        var enCulture = new CultureInfo("en-US");
        var monthlySeries = new List<PlatformRevenueMonthDto>();
        for (var i = 5; i >= 0; i--)
        {
            var mStart = monthStart.AddMonths(-i);
            var mEnd = mStart.AddMonths(1);
            var mPayments = payments.Where(p => p.PaidAtUtc >= mStart && p.PaidAtUtc < mEnd).ToList();
            var mLabs = labs.Count(l => l.CreatedAtUtc >= mStart && l.CreatedAtUtc < mEnd);
            monthlySeries.Add(new PlatformRevenueMonthDto(
                mStart.ToString("MMM yyyy", arCulture),
                mStart.ToString("MMM yyyy", enCulture),
                mPayments.Sum(p => p.AmountEgp),
                mLabs,
                mPayments.Count));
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
            PendingReceiptsCount: pendingReceipts.Count,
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
            lab.PhonePrimary, lab.Email, planCode, planNameAr, status,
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
            graceReqs.Select(AuthService.MapGraceRequest).ToList());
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

        string? storageKey = null;
        string? savedFileName = null;
        string? contentType = null;
        if (receiptStream is not null && !string.IsNullOrWhiteSpace(fileName) && (fileLength ?? 0) > 0)
        {
            var header = new byte[Math.Min(512, (int)(fileLength ?? 512))];
            var read = await receiptStream.ReadAsync(header, ct);
            if (receiptStream.CanSeek) receiptStream.Position = 0;

            var (ext, mime) = FileSignatureValidator.Validate(fileName, header.AsSpan(0, read), fileLength ?? 0);
            if (ext is not (".png" or ".jpg" or ".jpeg" or ".webp" or ".pdf"))
                throw new DomainRuleException("صيغة الإيصال المسموحة: PNG / JPG / WEBP / PDF فقط.", "invalid_receipt_file");

            var saved = await fileStorage.SaveAsync(tenantId, ext, receiptStream, ct);
            storageKey = saved.StorageKey;
            savedFileName = fileName;
            contentType = mime;
        }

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
