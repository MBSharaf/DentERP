using System.Text.Json;
using Denttag.Application.Abstractions;
using Denttag.Application.Platform;
using Denttag.Application.Staff;
using Denttag.Domain.Entities;
using Denttag.Domain.Enums;
using Denttag.Domain.Exceptions;
using Denttag.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace Denttag.Infrastructure.Services;

public sealed class NotificationService(
    AppDbContext db,
    ICurrentUser currentUser,
    ITenantContext tenantContext,
    IUserAccessResolver accessResolver) : INotificationService
{
    private static readonly JsonSerializerOptions JsonOpts = new(JsonSerializerDefaults.Web);

    public static readonly string[] CanonicalCategories =
    [
        "Production",
        "Cases",
        "DesignApproval",
        "Doctors",
        "Remakes",
        "Suppliers",
        "Inventory",
        "Financial",
        "System",
    ];

    public static string NormalizeCategory(string? raw) => (raw ?? string.Empty).Trim() switch
    {
        "Case" or "Cases" => "Cases",
        "Production" => "Production",
        "DesignApproval" or "Design" => "DesignApproval",
        "Doctor" or "Doctors" => "Doctors",
        "Remake" or "Remakes" => "Remakes",
        "Supplier" or "Suppliers" or "Outsourcing" => "Suppliers",
        "Inventory" => "Inventory",
        "Financial" or "Billing" or "Grace" => "Financial",
        _ => "System",
    };

    public async Task NotifyUserAsync(
        Guid? tenantId,
        Guid targetUserId,
        string category,
        string severity,
        string titleAr,
        string bodyAr,
        string actionRoute,
        string? entityId = null,
        CancellationToken ct = default)
    {
        var normCat = NormalizeCategory(category);
        db.AppNotifications.Add(new AppNotification
        {
            TenantId = tenantId,
            TargetUserId = targetUserId,
            TargetRole = null,
            Category = string.IsNullOrWhiteSpace(category) ? normCat : category.Trim(),
            Severity = severity,
            TitleAr = Trunc(titleAr, 195),
            BodyAr = Trunc(bodyAr, 590),
            ActionRoute = actionRoute,
            EntityId = entityId,
            RequiresPermission = normCat == "Financial" ? "CanViewFinance" : null,
        });
        await db.SaveChangesAsync(ct);
    }

    public async Task NotifyRoleAsync(
        Guid? tenantId,
        string targetRole,
        string category,
        string severity,
        string titleAr,
        string bodyAr,
        string actionRoute,
        string? entityId = null,
        CancellationToken ct = default)
    {
        var normCat = NormalizeCategory(category);
        db.AppNotifications.Add(new AppNotification
        {
            TenantId = tenantId,
            TargetUserId = null,
            TargetRole = targetRole,
            Category = string.IsNullOrWhiteSpace(category) ? normCat : category.Trim(),
            Severity = severity,
            TitleAr = Trunc(titleAr, 195),
            BodyAr = Trunc(bodyAr, 590),
            ActionRoute = actionRoute,
            EntityId = entityId,
            RequiresPermission = normCat == "Financial" ? "CanViewFinance" : null,
        });
        await db.SaveChangesAsync(ct);
    }

    public Task NotifyPlatformTeamAsync(
        string category,
        string severity,
        string titleAr,
        string bodyAr,
        string actionRoute,
        string? entityId = null,
        CancellationToken ct = default) =>
        NotifyRoleAsync(null, "PlatformTeam", category, severity, titleAr, bodyAr, actionRoute, entityId, ct);

    public async Task NotifyEventAsync(
        Guid tenantId,
        Guid? targetUserId,
        string? targetRole,
        string category,
        string severity,
        string eventType,
        string titleAr,
        string bodyAr,
        string? titleEn = null,
        string? bodyEn = null,
        string? titleFr = null,
        string? bodyFr = null,
        string actionRoute = "",
        string? entityId = null,
        string? dedupeKey = null,
        string? requiresPermission = null,
        CancellationToken ct = default)
    {
        if (!string.IsNullOrWhiteSpace(dedupeKey))
        {
            var key = Trunc(dedupeKey.Trim(), 160);
            var exists = await db.AppNotifications.AsNoTracking()
                .AnyAsync(n => n.TenantId == tenantId && n.DedupeKey == key, ct);
            if (exists) return;
            dedupeKey = key;
        }

        var normCat = NormalizeCategory(category);
        var reqPerm = !string.IsNullOrWhiteSpace(requiresPermission)
            ? Trunc(requiresPermission.Trim(), 64)
            : normCat == "Financial"
                ? "CanViewFinance"
                : null;

        db.AppNotifications.Add(new AppNotification
        {
            TenantId = tenantId,
            TargetUserId = targetUserId,
            TargetRole = targetRole,
            Category = normCat,
            Severity = string.IsNullOrWhiteSpace(severity) ? "Info" : severity.Trim(),
            EventType = string.IsNullOrWhiteSpace(eventType) ? null : Trunc(eventType.Trim(), 80),
            DedupeKey = dedupeKey,
            RequiresPermission = reqPerm,
            TitleAr = Trunc(titleAr, 195),
            BodyAr = Trunc(bodyAr, 590),
            TitleEn = string.IsNullOrWhiteSpace(titleEn) ? null : Trunc(titleEn, 195),
            BodyEn = string.IsNullOrWhiteSpace(bodyEn) ? null : Trunc(bodyEn, 590),
            TitleFr = string.IsNullOrWhiteSpace(titleFr) ? null : Trunc(titleFr, 195),
            BodyFr = string.IsNullOrWhiteSpace(bodyFr) ? null : Trunc(bodyFr, 590),
            ActionRoute = actionRoute ?? string.Empty,
            EntityId = entityId,
        });

        await db.SaveChangesAsync(ct);
    }

    public async Task<NotificationsFeedDto> GetMyNotificationsAsync(
        int take = 30,
        string? category = null,
        bool unreadOnly = false,
        CancellationToken ct = default)
    {
        var uid = currentUser.UserId;
        var role = currentUser.Role;
        var isPlatform = AppRoles.IsPlatformRole(role);
        var tenantId = currentUser.TenantId;

        UserAccessSnapshot? access = null;
        if (!isPlatform && uid.HasValue && role != AppRoles.Doctor)
            access = await accessResolver.GetAsync(uid.Value, ct);

        var perms = access?.Permissions ?? new UserPermissionsDto();

        var q = BuildMyTargetQuery(uid, role, isPlatform, tenantId, perms, asNoTracking: true);

        // Fetch recent candidate rows (enough to compute accurate category counts & filter strictly in-memory by permissions/preferences)
        var candidates = await q
            .OrderByDescending(n => n.CreatedAtUtc)
            .Take(500)
            .ToListAsync(ct);

        HashSet<string>? enabledCats = null;
        var inAppEnabled = true;
        if (!isPlatform && uid.HasValue && tenantId.HasValue)
        {
            var pref = await db.UserNotificationPreferences.AsNoTracking()
                .FirstOrDefaultAsync(p => p.TenantId == tenantId.Value && p.UserId == uid.Value, ct);
            if (pref is not null)
            {
                inAppEnabled = pref.InAppEnabled;
                var list = ParseCategories(pref.EnabledCategoriesJson);
                if (!list.Contains("*", StringComparer.OrdinalIgnoreCase))
                    enabledCats = new HashSet<string>(list.Select(NormalizeCategory), StringComparer.OrdinalIgnoreCase);
            }
        }

        if (!inAppEnabled)
        {
            var zeroCounts = CanonicalCategories.ToDictionary(c => c, _ => 0);
            return new NotificationsFeedDto(0, [], zeroCounts);
        }

        var permitted = candidates
            .Where(n => IsPermittedForCaller(n, isPlatform, role, perms))
            .Where(n => enabledCats is null || enabledCats.Contains(NormalizeCategory(n.Category)))
            .ToList();

        var counts = CanonicalCategories.ToDictionary(c => c, _ => 0);
        var totalUnread = 0;
        foreach (var n in permitted)
        {
            if (n.IsRead) continue;
            totalUnread++;
            var nc = NormalizeCategory(n.Category);
            if (counts.ContainsKey(nc)) counts[nc]++;
        }

        IEnumerable<AppNotification> filtered = permitted;
        if (!string.IsNullOrWhiteSpace(category) && !category.Equals("All", StringComparison.OrdinalIgnoreCase))
        {
            var targetCat = NormalizeCategory(category);
            filtered = filtered.Where(n => NormalizeCategory(n.Category).Equals(targetCat, StringComparison.OrdinalIgnoreCase));
        }

        if (unreadOnly)
            filtered = filtered.Where(n => !n.IsRead);

        var items = filtered
            .Take(Math.Clamp(take, 5, 100))
            .Select(n => new AppNotificationDto(
                n.Id,
                n.Category,
                n.Severity,
                n.TitleAr,
                n.BodyAr,
                n.ActionRoute,
                n.EntityId,
                n.IsRead,
                n.CreatedAtUtc,
                n.TitleEn,
                n.BodyEn,
                n.TitleFr,
                n.BodyFr,
                n.EventType))
            .ToList();

        return new NotificationsFeedDto(totalUnread, items, counts);
    }

    public async Task MarkReadAsync(Guid id, CancellationToken ct = default)
    {
        var uid = currentUser.UserId;
        var role = currentUser.Role;
        var isPlatform = AppRoles.IsPlatformRole(role);
        UserAccessSnapshot? access = null;
        if (!isPlatform && uid.HasValue && role != AppRoles.Doctor)
            access = await accessResolver.GetAsync(uid.Value, ct);

        // Only a notification addressed to the caller (user, role or permission) can be marked read by them.
        var item = await BuildMyTargetQuery(uid, role, isPlatform, currentUser.TenantId, access?.Permissions ?? new UserPermissionsDto(), asNoTracking: false)
            .FirstOrDefaultAsync(n => n.Id == id, ct);
        if (item is null) return;

        if (!item.IsRead)
        {
            item.IsRead = true;
            await db.SaveChangesAsync(ct);
        }
    }

    public async Task MarkAllReadAsync(string? category = null, CancellationToken ct = default)
    {
        var uid = currentUser.UserId;
        var role = currentUser.Role;
        var isPlatform = AppRoles.IsPlatformRole(role);
        var tenantId = currentUser.TenantId;

        UserAccessSnapshot? access = null;
        if (!isPlatform && uid.HasValue && role != AppRoles.Doctor)
            access = await accessResolver.GetAsync(uid.Value, ct);
        var perms = access?.Permissions ?? new UserPermissionsDto();

        var q = BuildMyTargetQuery(uid, role, isPlatform, tenantId, perms, asNoTracking: false)
            .Where(n => !n.IsRead);

        var unreadList = await q.ToListAsync(ct);
        var normTarget = !string.IsNullOrWhiteSpace(category) && !category.Equals("All", StringComparison.OrdinalIgnoreCase)
            ? NormalizeCategory(category)
            : null;

        var changed = false;
        foreach (var n in unreadList)
        {
            if (!IsPermittedForCaller(n, isPlatform, role, perms)) continue;
            if (normTarget is not null && !NormalizeCategory(n.Category).Equals(normTarget, StringComparison.OrdinalIgnoreCase)) continue;
            n.IsRead = true;
            changed = true;
        }

        if (changed) await db.SaveChangesAsync(ct);
    }

    public async Task<NotificationPreferencesDto> GetMyPreferencesAsync(CancellationToken ct = default)
    {
        var uid = currentUser.UserId ?? throw new UnauthorizedAccessException("Authenticated user required.");
        var tenantId = tenantContext.GetRequiredTenantId();

        var pref = await db.UserNotificationPreferences.AsNoTracking()
            .FirstOrDefaultAsync(p => p.TenantId == tenantId && p.UserId == uid, ct);

        if (pref is null)
            return new NotificationPreferencesDto(CanonicalCategories, true, false, false, false);

        var parsed = ParseCategories(pref.EnabledCategoriesJson);
        var cats = parsed.Contains("*", StringComparer.OrdinalIgnoreCase)
            ? CanonicalCategories
            : parsed.Select(NormalizeCategory).Distinct(StringComparer.OrdinalIgnoreCase).ToArray();

        return new NotificationPreferencesDto(
            cats,
            pref.InAppEnabled,
            pref.BrowserPushEnabled,
            pref.EmailEnabled,
            pref.WhatsAppEnabled);
    }

    public async Task<NotificationPreferencesDto> UpdateMyPreferencesAsync(NotificationPreferencesDto prefs, CancellationToken ct = default)
    {
        var uid = currentUser.UserId ?? throw new UnauthorizedAccessException("Authenticated user required.");
        var tenantId = tenantContext.GetRequiredTenantId();

        var entity = await db.UserNotificationPreferences
            .FirstOrDefaultAsync(p => p.TenantId == tenantId && p.UserId == uid, ct);

        if (entity is null)
        {
            entity = new UserNotificationPreference
            {
                TenantId = tenantId,
                UserId = uid,
            };
            db.UserNotificationPreferences.Add(entity);
        }

        var normalized = (prefs.EnabledCategories ?? [])
            .Select(NormalizeCategory)
            .Where(c => CanonicalCategories.Contains(c, StringComparer.OrdinalIgnoreCase))
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .ToArray();

        entity.EnabledCategoriesJson = JsonSerializer.Serialize(normalized, JsonOpts);
        entity.InAppEnabled = prefs.InAppEnabled;
        entity.BrowserPushEnabled = prefs.BrowserPushEnabled;
        entity.EmailEnabled = prefs.EmailEnabled;
        entity.WhatsAppEnabled = prefs.WhatsAppEnabled;

        await db.SaveChangesAsync(ct);

        return new NotificationPreferencesDto(
            normalized,
            entity.InAppEnabled,
            entity.BrowserPushEnabled,
            entity.EmailEnabled,
            entity.WhatsAppEnabled);
    }

    public async Task<SmartReminderRuleDto> GetSmartReminderRulesAsync(CancellationToken ct = default)
    {
        var tenantId = tenantContext.GetRequiredTenantId();
        var rule = await db.SmartReminderRules.AsNoTracking()
            .FirstOrDefaultAsync(r => r.TenantId == tenantId, ct);

        return rule is null
            ? new SmartReminderRuleDto()
            : new SmartReminderRuleDto(
                rule.DesignApprovalFirstHours,
                rule.DesignApprovalSecondHours,
                rule.CaseOverdueReminderHours,
                rule.SupplierOverdueReminderHours,
                rule.LowStockReminderHours,
                rule.ReceivablesOverdueDays,
                rule.IsEnabled);
    }

    public async Task<SmartReminderRuleDto> UpdateSmartReminderRulesAsync(SmartReminderRuleDto rules, CancellationToken ct = default)
    {
        var tenantId = tenantContext.GetRequiredTenantId();
        if (rules.DesignApprovalFirstHours < 1 || rules.DesignApprovalSecondHours <= rules.DesignApprovalFirstHours)
            throw new DomainRuleException("Second design approval reminder hours must be greater than first reminder hours.");

        var entity = await db.SmartReminderRules.FirstOrDefaultAsync(r => r.TenantId == tenantId, ct);
        if (entity is null)
        {
            entity = new SmartReminderRule { TenantId = tenantId };
            db.SmartReminderRules.Add(entity);
        }

        entity.DesignApprovalFirstHours = Math.Clamp(rules.DesignApprovalFirstHours, 1, 720);
        entity.DesignApprovalSecondHours = Math.Clamp(rules.DesignApprovalSecondHours, entity.DesignApprovalFirstHours + 1, 1440);
        entity.CaseOverdueReminderHours = Math.Clamp(rules.CaseOverdueReminderHours, 1, 720);
        entity.SupplierOverdueReminderHours = Math.Clamp(rules.SupplierOverdueReminderHours, 1, 720);
        entity.LowStockReminderHours = Math.Clamp(rules.LowStockReminderHours, 1, 720);
        entity.ReceivablesOverdueDays = Math.Clamp(rules.ReceivablesOverdueDays, 1, 365);
        entity.IsEnabled = rules.IsEnabled;

        await db.SaveChangesAsync(ct);

        return new SmartReminderRuleDto(
            entity.DesignApprovalFirstHours,
            entity.DesignApprovalSecondHours,
            entity.CaseOverdueReminderHours,
            entity.SupplierOverdueReminderHours,
            entity.LowStockReminderHours,
            entity.ReceivablesOverdueDays,
            entity.IsEnabled);
    }

    public async Task<SmartReminderRunSummaryDto> EvaluateSmartRemindersForTenantAsync(Guid tenantId, CancellationToken ct = default)
    {
        using var _ = tenantContext.BeginScope(tenantId);

        var rule = await db.SmartReminderRules.AsNoTracking()
            .FirstOrDefaultAsync(r => r.TenantId == tenantId, ct)
            ?? new SmartReminderRule { TenantId = tenantId };

        if (!rule.IsEnabled)
            return new SmartReminderRunSummaryDto(0, 0, 0, 0, 0);

        var now = DateTimeOffset.UtcNow;
        int designSent = 0, caseOverdueSent = 0, supplierOverdueSent = 0, lowStockSent = 0, receivablesSent = 0;

        // 1. Pending Design Approvals (e.g., 24h & 48h reminders)
        var pendingDesigns = await db.CaseDesigns.AsNoTracking()
            .Include(d => d.Case).ThenInclude(c => c!.Doctor)
            .Where(d => d.TenantId == tenantId
                && d.IsSentToDoctor
                && d.Status == DesignReviewStatus.PendingReview
                && d.SentToDoctorAtUtc != null)
            .ToListAsync(ct);

        foreach (var d in pendingDesigns)
        {
            var elapsedHours = (now - d.SentToDoctorAtUtc!.Value).TotalHours;
            var caseNo = d.Case?.CaseNumber ?? d.CaseId.ToString()[..8];
            var doctorName = d.Case?.Doctor?.FullNameAr ?? "";

            if (elapsedHours >= rule.DesignApprovalFirstHours)
            {
                var key1 = $"smart:design-1:{d.Id}";
                if (!await ExistsDedupeAsync(tenantId, key1, ct))
                {
                    await NotifyEventAsync(
                        tenantId, null, "LabLeadership", "DesignApproval", "Warning", "DesignApprovalReminderFirst",
                        titleAr: $"تذكير: تصميم بانتظار موافقة الطبيب ({rule.DesignApprovalFirstHours} ساعة)",
                        bodyAr: $"الحالة {caseNo} ({doctorName}) - الإصدار v{d.Version} لم يرد عليه الطبيب بعد.",
                        titleEn: $"Reminder: Design awaiting doctor approval ({rule.DesignApprovalFirstHours}h)",
                        bodyEn: $"Case {caseNo} v{d.Version} is still waiting for doctor response.",
                        titleFr: $"Rappel : Conception en attente d'approbation ({rule.DesignApprovalFirstHours}h)",
                        bodyFr: $"Le cas {caseNo} v{d.Version} attend toujours la réponse du dentiste.",
                        actionRoute: "cases",
                        entityId: d.CaseId.ToString(),
                        dedupeKey: key1,
                        ct: ct);
                    designSent++;
                }
            }

            if (elapsedHours >= rule.DesignApprovalSecondHours)
            {
                var key2 = $"smart:design-2:{d.Id}";
                if (!await ExistsDedupeAsync(tenantId, key2, ct))
                {
                    await NotifyEventAsync(
                        tenantId, null, "LabLeadership", "DesignApproval", "Urgent", "DesignApprovalReminderSecond",
                        titleAr: $"تذكير عاجل: تأخر رد الطبيب على التصميم ({rule.DesignApprovalSecondHours} ساعة)",
                        bodyAr: $"الحالة {caseNo} ({doctorName}) - الإصدار v{d.Version} تجاوز {rule.DesignApprovalSecondHours} ساعة دون موافقة.",
                        titleEn: $"Urgent: Design approval overdue ({rule.DesignApprovalSecondHours}h)",
                        bodyEn: $"Case {caseNo} v{d.Version} has been awaiting doctor approval for over {rule.DesignApprovalSecondHours}h.",
                        titleFr: $"Urgent : Approbation en retard ({rule.DesignApprovalSecondHours}h)",
                        bodyFr: $"Le cas {caseNo} v{d.Version} attend une validation depuis plus de {rule.DesignApprovalSecondHours}h.",
                        actionRoute: "cases",
                        entityId: d.CaseId.ToString(),
                        dedupeKey: key2,
                        ct: ct);
                    designSent++;
                }
            }
        }

        // 2. Overdue active cases
        var overdueCases = await db.DentalCases.AsNoTracking()
            .Include(c => c.Stages)
            .Where(c => c.TenantId == tenantId
                && !c.IsDeleted
                && c.Status != CaseStatus.Delivered
                && c.Status != CaseStatus.Cancelled
                && c.Status != CaseStatus.Completed
                && c.Status != CaseStatus.ReadyForDelivery
                && c.DueDateUtc < now)
            .ToListAsync(ct);

        var caseWindowSec = Math.Max(1, rule.CaseOverdueReminderHours) * 3600L;
        foreach (var c in overdueCases)
        {
            var bucket = (long)Math.Floor((now - c.DueDateUtc).TotalSeconds / caseWindowSec);
            var key = $"smart:case-overdue:{c.Id}:{bucket}";
            if (await ExistsDedupeAsync(tenantId, key, ct)) continue;

            var activeStage = c.Stages.OrderBy(s => s.SortOrder)
                .FirstOrDefault(s => s.Status is StageStatus.InProgress or StageStatus.NotStarted or StageStatus.Paused or StageStatus.WaitingApproval);

            var targetUserId = activeStage?.AssignedTechnicianId;
            await NotifyEventAsync(
                tenantId,
                targetUserId,
                targetUserId.HasValue ? null : "LabLeadership",
                "Production",
                "Urgent",
                "CaseOverdueReminder",
                titleAr: $"حالة متأخرة عن موعد التسليم: {c.CaseNumber}",
                bodyAr: $"تجاوزت الحالة {c.CaseNumber} موعد التسليم المحدد ({c.DueDateUtc:yyyy-MM-dd}). المرحلة الحالية: {c.CurrentStageNameAr ?? "—"}.",
                titleEn: $"Overdue case: {c.CaseNumber}",
                bodyEn: $"Case {c.CaseNumber} passed its due date ({c.DueDateUtc:yyyy-MM-dd}). Stage: {c.CurrentStageNameEn ?? "—"}.",
                titleFr: $"Cas en retard : {c.CaseNumber}",
                bodyFr: $"Le cas {c.CaseNumber} a dépassé sa date limite ({c.DueDateUtc:yyyy-MM-dd}).",
                actionRoute: "cases",
                entityId: c.Id.ToString(),
                dedupeKey: key,
                ct: ct);

            if (targetUserId.HasValue)
            {
                await NotifyEventAsync(
                    tenantId,
                    null,
                    "LabLeadership",
                    "Production",
                    "Urgent",
                    "CaseOverdueReminder",
                    titleAr: $"حالة متأخرة عن موعد التسليم: {c.CaseNumber}",
                    bodyAr: $"تجاوزت الحالة {c.CaseNumber} موعد التسليم المحدد ({c.DueDateUtc:yyyy-MM-dd}).",
                    titleEn: $"Overdue case: {c.CaseNumber}",
                    bodyEn: $"Case {c.CaseNumber} passed its due date ({c.DueDateUtc:yyyy-MM-dd}).",
                    titleFr: $"Cas en retard : {c.CaseNumber}",
                    bodyFr: $"Le cas {c.CaseNumber} a dépassé sa date limite ({c.DueDateUtc:yyyy-MM-dd}).",
                    actionRoute: "cases",
                    entityId: c.Id.ToString(),
                    dedupeKey: $"{key}:lead",
                    ct: ct);
            }

            caseOverdueSent++;
        }

        // 3. Overdue external manufacturing orders
        var overdueOut = await db.OutsourcingRequests.AsNoTracking()
            .Where(o => o.TenantId == tenantId
                && o.ExpectedDeliveryDateUtc < now
                && (o.Status == OutsourcingStatus.SentToSupplier
                    || o.Status == OutsourcingStatus.SupplierAcknowledged
                    || o.Status == OutsourcingStatus.InProgress
                    || o.Status == OutsourcingStatus.PartiallyReceived))
            .ToListAsync(ct);

        var supWindowSec = Math.Max(1, rule.SupplierOverdueReminderHours) * 3600L;
        foreach (var o in overdueOut)
        {
            var bucket = (long)Math.Floor((now - o.ExpectedDeliveryDateUtc).TotalSeconds / supWindowSec);
            var key = $"smart:outsourcing-overdue:{o.Id}:{bucket}";
            if (await ExistsDedupeAsync(tenantId, key, ct)) continue;

            await NotifyEventAsync(
                tenantId, null, "LabLeadership", "Suppliers", "Urgent", "SupplierOverdueReminder",
                titleAr: $"تأخر مورد في التصنيع الخارجي: {o.RequestNumber}",
                bodyAr: $"تأخر المورد {o.SupplierNameSnapshot} في تسليم طلب {o.RequestNumber} للحالة {o.CaseNumberSnapshot}.",
                titleEn: $"Supplier delivery overdue: {o.RequestNumber}",
                bodyEn: $"Supplier {o.SupplierNameSnapshot} is overdue for order {o.RequestNumber} (Case {o.CaseNumberSnapshot}).",
                titleFr: $"Retard fournisseur : {o.RequestNumber}",
                bodyFr: $"Le fournisseur {o.SupplierNameSnapshot} est en retard sur la commande {o.RequestNumber}.",
                actionRoute: "outsourcing",
                entityId: o.Id.ToString(),
                dedupeKey: key,
                ct: ct);
            supplierOverdueSent++;
        }

        // 4. Low / Out-of-stock inventory alerts
        var lowItems = await db.InventoryItems.AsNoTracking()
            .Where(i => i.TenantId == tenantId && i.IsActive && i.QuantityOnHand <= i.ReorderLevel)
            .ToListAsync(ct);

        var stockBucket = now.ToUnixTimeSeconds() / (Math.Max(1, rule.LowStockReminderHours) * 3600L);
        foreach (var item in lowItems)
        {
            var isOut = item.QuantityOnHand <= 0m;
            var key = $"smart:stock:{item.Id}:{stockBucket}";
            if (await ExistsDedupeAsync(tenantId, key, ct)) continue;

            await NotifyEventAsync(
                tenantId, null, "LabInventory", "Inventory", isOut ? "Urgent" : "Warning",
                isOut ? "MaterialOutOfStock" : "LowStockAlert",
                titleAr: isOut ? $"نفاد خامة من المخزن: {item.Name}" : $"انخفاض المخزون عن الحد الأدنى: {item.Name}",
                bodyAr: $"الكمية المتاحة {item.QuantityOnHand:0.##} {item.Unit} (حد إعادة الطلب: {item.ReorderLevel:0.##}).",
                titleEn: isOut ? $"Out of stock: {item.Name}" : $"Low stock alert: {item.Name}",
                bodyEn: $"Available {item.QuantityOnHand:0.##} {item.Unit} (reorder level: {item.ReorderLevel:0.##}).",
                titleFr: isOut ? $"Rupture de stock : {item.Name}" : $"Stock faible : {item.Name}",
                bodyFr: $"Disponible : {item.QuantityOnHand:0.##} {item.Unit} (seuil : {item.ReorderLevel:0.##}).",
                actionRoute: "inventory",
                entityId: item.Id.ToString(),
                dedupeKey: key,
                requiresPermission: "CanManageInventory",
                ct: ct);
            lowStockSent++;
        }

        // 5. Overdue doctor receivables (Financial permission required!)
        var cutoff = now.AddDays(-rule.ReceivablesOverdueDays);
        var overdueInvoices = await db.Invoices.AsNoTracking()
            .Include(i => i.Doctor)
            .Where(i => i.TenantId == tenantId
                && i.DocumentType == InvoiceDocumentType.Invoice
                && (i.Status == InvoiceStatus.Issued || i.Status == InvoiceStatus.PartiallyPaid)
                && i.BalanceDue > 0m
                && i.IssueDateUtc <= cutoff)
            .ToListAsync(ct);

        var weekBucket = now.ToUnixTimeSeconds() / (7L * 24L * 3600L);
        foreach (var inv in overdueInvoices)
        {
            var key = $"smart:receivable:{inv.Id}:{weekBucket}";
            if (await ExistsDedupeAsync(tenantId, key, ct)) continue;

            var docName = inv.Doctor?.FullNameAr ?? "";
            await NotifyEventAsync(
                tenantId, null, "LabFinance", "Financial", "Warning", "OverdueReceivable",
                titleAr: $"تأخر تحصيل مستحقات فاتورة {inv.InvoiceNumber}",
                bodyAr: $"د. {docName} عليه رصيد متبقي {inv.BalanceDue:N2} متأخر لأكثر من {rule.ReceivablesOverdueDays} يوماً.",
                titleEn: $"Overdue invoice receivable: {inv.InvoiceNumber}",
                bodyEn: $"Dr. {inv.Doctor?.FullNameEn ?? docName} has {inv.BalanceDue:N2} overdue for >{rule.ReceivablesOverdueDays} days.",
                titleFr: $"Créance échue : facture {inv.InvoiceNumber}",
                bodyFr: $"Dr. {inv.Doctor?.FullNameEn ?? docName} présente un solde de {inv.BalanceDue:N2} en retard.",
                actionRoute: "invoices",
                entityId: inv.Id.ToString(),
                dedupeKey: key,
                requiresPermission: "CanViewFinance",
                ct: ct);
            receivablesSent++;
        }

        return new SmartReminderRunSummaryDto(
            designSent,
            caseOverdueSent,
            supplierOverdueSent,
            lowStockSent,
            receivablesSent);
    }

    private Task<bool> ExistsDedupeAsync(Guid tenantId, string dedupeKey, CancellationToken ct) =>
        db.AppNotifications.AsNoTracking().AnyAsync(n => n.TenantId == tenantId && n.DedupeKey == dedupeKey, ct);

    private IQueryable<AppNotification> BuildMyTargetQuery(
        Guid? uid,
        string role,
        bool isPlatform,
        Guid? tenantId,
        UserPermissionsDto perms,
        bool asNoTracking)
    {
        var q = asNoTracking ? db.AppNotifications.AsNoTracking() : db.AppNotifications.AsQueryable();

        if (isPlatform)
        {
            return q.Where(n =>
                n.TenantId == null &&
                (n.TargetUserId == uid || n.TargetRole == "PlatformTeam" || n.TargetRole == role));
        }

        if (role == AppRoles.Doctor)
        {
            return q.Where(n =>
                n.TenantId == tenantId &&
                n.TargetUserId == uid &&
                (n.Category == "DesignApproval" || n.Category == "Doctors"));
        }

        var isLeadership = role is AppRoles.LabOwner or AppRoles.LabManager or AppRoles.Supervisor;
        var hasFinance = role is AppRoles.LabOwner or AppRoles.LabManager or AppRoles.Accountant || perms.CanViewFinance;
        var hasInventory = role is AppRoles.LabOwner or AppRoles.LabManager or AppRoles.Supervisor || perms.CanManageInventory;

        return q.Where(n =>
            n.TenantId == tenantId &&
            (n.TargetUserId == uid ||
             n.TargetRole == role ||
             n.TargetRole == "LabAll" ||
             (n.TargetRole == "LabLeadership" && isLeadership) ||
             (n.TargetRole == "LabFinance" && hasFinance) ||
             (n.TargetRole == "LabInventory" && hasInventory)));
    }

    private static bool IsPermittedForCaller(
        AppNotification n,
        bool isPlatform,
        string role,
        UserPermissionsDto perms)
    {
        if (isPlatform || role is AppRoles.LabOwner or AppRoles.LabManager)
            return true;

        var normCat = NormalizeCategory(n.Category);
        if (normCat == "Financial" && !perms.CanViewFinance && role != AppRoles.Accountant)
            return false;

        if (string.IsNullOrWhiteSpace(n.RequiresPermission))
            return true;

        return n.RequiresPermission switch
        {
            "CanViewFinance" => perms.CanViewFinance || role == AppRoles.Accountant,
            "CanManageInventory" => perms.CanManageInventory || role == AppRoles.Supervisor,
            "CanManageInvoices" => perms.CanManageInvoices || role == AppRoles.Accountant,
            "CanManageDoctors" => perms.CanManageDoctors,
            "CanViewPrices" => perms.CanViewPrices,
            "CanAssignTechnicians" => perms.CanAssignTechnicians,
            "CanManageCatalog" => perms.CanManageCatalog,
            "LabManagement" => false, // already returned true above for LabOwner/LabManager
            _ => true,
        };
    }

    private static List<string> ParseCategories(string? json)
    {
        if (string.IsNullOrWhiteSpace(json)) return ["*"];
        try
        {
            return JsonSerializer.Deserialize<List<string>>(json, JsonOpts) ?? ["*"];
        }
        catch (JsonException)
        {
            return ["*"];
        }
    }

    private static string Trunc(string s, int max) =>
        string.IsNullOrEmpty(s) ? string.Empty : (s.Length <= max ? s : s[..max]);
}
