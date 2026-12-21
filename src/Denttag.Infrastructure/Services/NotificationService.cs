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
        var notification = BuildNotification(
            tenantId, targetUserId, targetRole, category, severity, eventType, titleAr, bodyAr,
            titleEn, bodyEn, titleFr, bodyFr, actionRoute, entityId, dedupeKey, requiresPermission);
        if (notification.DedupeKey is { } key && await ExistsDedupeAsync(tenantId, key, ct))
            return;

        db.AppNotifications.Add(notification);
        await db.SaveChangesAsync(ct);
    }

    private const int DedupeKeyLength = 160;

    /// <summary>The notification row an event produces; no database work, so a sweep can add many and save once.</summary>
    private static AppNotification BuildNotification(
        Guid tenantId, Guid? targetUserId, string? targetRole, string category, string severity, string eventType,
        string titleAr, string bodyAr, string? titleEn = null, string? bodyEn = null, string? titleFr = null, string? bodyFr = null,
        string actionRoute = "", string? entityId = null, string? dedupeKey = null, string? requiresPermission = null)
    {
        var normCat = NormalizeCategory(category);
        var reqPerm = !string.IsNullOrWhiteSpace(requiresPermission)
            ? Trunc(requiresPermission.Trim(), 64)
            : normCat == "Financial" ? "CanViewFinance" : null;

        return new AppNotification
        {
            TenantId = tenantId,
            TargetUserId = targetUserId,
            TargetRole = targetRole,
            Category = normCat,
            Severity = string.IsNullOrWhiteSpace(severity) ? "Info" : severity.Trim(),
            EventType = string.IsNullOrWhiteSpace(eventType) ? null : Trunc(eventType.Trim(), 80),
            DedupeKey = string.IsNullOrWhiteSpace(dedupeKey) ? null : Trunc(dedupeKey.Trim(), DedupeKeyLength),
            RequiresPermission = reqPerm,
            TitleAr = Trunc(titleAr, 195),
            BodyAr = Trunc(bodyAr, 590),
            TitleEn = string.IsNullOrWhiteSpace(titleEn) ? null : Trunc(titleEn, 195),
            BodyEn = string.IsNullOrWhiteSpace(bodyEn) ? null : Trunc(bodyEn, 590),
            TitleFr = string.IsNullOrWhiteSpace(titleFr) ? null : Trunc(titleFr, 195),
            BodyFr = string.IsNullOrWhiteSpace(bodyFr) ? null : Trunc(bodyFr, 590),
            ActionRoute = actionRoute ?? string.Empty,
            EntityId = entityId,
        };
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
        var candidates = new List<ReminderCandidate>();
        candidates.AddRange(await DesignApprovalRemindersAsync(tenantId, rule, now, ct));
        candidates.AddRange(await OverdueCaseRemindersAsync(tenantId, rule, now, ct));
        candidates.AddRange(await OverdueSupplierRemindersAsync(tenantId, rule, now, ct));
        candidates.AddRange(await LowStockRemindersAsync(tenantId, rule, now, ct));
        candidates.AddRange(await OverdueReceivableRemindersAsync(tenantId, rule, now, ct));

        // One lookup for every key instead of one per reminder, then one save for the whole sweep.
        var alreadySent = await LoadSentDedupeKeysAsync(tenantId, candidates.Select(c => c.Notification.DedupeKey!).ToList(), ct);
        var fresh = candidates
            .Where(c => !alreadySent.Contains(c.Notification.DedupeKey!) && (c.RequiresFreshKey is null || !alreadySent.Contains(c.RequiresFreshKey)))
            .ToList();
        if (fresh.Count > 0)
        {
            db.AppNotifications.AddRange(fresh.Select(c => c.Notification));
            await db.SaveChangesAsync(ct);
        }

        int Sent(ReminderKind kind) => fresh.Count(c => c.CountsAs == kind);
        return new SmartReminderRunSummaryDto(
            Sent(ReminderKind.Design),
            Sent(ReminderKind.OverdueCase),
            Sent(ReminderKind.OverdueSupplier),
            Sent(ReminderKind.LowStock),
            Sent(ReminderKind.Receivable));
    }

    private enum ReminderKind { Design, OverdueCase, OverdueSupplier, LowStock, Receivable }

    /// <summary>
    /// A reminder that may be sent. It is skipped when its key was already used, and, when
    /// <see cref="RequiresFreshKey"/> is set, also when that other reminder was already sent.
    /// <see cref="CountsAs"/> is null for follow-up copies that are not counted.
    /// </summary>
    private sealed record ReminderCandidate(AppNotification Notification, ReminderKind? CountsAs, string? RequiresFreshKey = null);

    private const long SecondsPerHour = 3600L;
    private const long SecondsPerWeek = 7L * 24L * SecondsPerHour;
    private const int DedupeLookupBatch = 1000;

    private async Task<HashSet<string>> LoadSentDedupeKeysAsync(Guid tenantId, IReadOnlyList<string> keys, CancellationToken ct)
    {
        var sent = new HashSet<string>(StringComparer.Ordinal);
        foreach (var batch in keys.Distinct().Chunk(DedupeLookupBatch))
        {
            var found = await db.AppNotifications.AsNoTracking()
                .Where(n => n.TenantId == tenantId && n.DedupeKey != null && batch.Contains(n.DedupeKey))
                .Select(n => n.DedupeKey!)
                .ToListAsync(ct);
            sent.UnionWith(found);
        }
        return sent;
    }

    /// <summary>A first and a second reminder for designs the doctor has not answered.</summary>
    private async Task<List<ReminderCandidate>> DesignApprovalRemindersAsync(Guid tenantId, SmartReminderRule rule, DateTimeOffset now, CancellationToken ct)
    {
        var pending = await db.CaseDesigns.AsNoTracking()
            .Where(d => d.TenantId == tenantId && d.IsSentToDoctor && d.Status == DesignReviewStatus.PendingReview && d.SentToDoctorAtUtc != null)
            .Select(d => new
            {
                d.Id,
                d.CaseId,
                d.Version,
                SentAt = d.SentToDoctorAtUtc!.Value,
                CaseNumber = d.Case != null ? d.Case.CaseNumber : null,
                DoctorName = d.Case != null && d.Case.Doctor != null ? d.Case.Doctor.FullNameAr : "",
            })
            .ToListAsync(ct);

        var reminders = new List<ReminderCandidate>();
        foreach (var d in pending)
        {
            var elapsedHours = (now - d.SentAt).TotalHours;
            var caseNo = d.CaseNumber ?? d.CaseId.ToString()[..8];
            if (elapsedHours >= rule.DesignApprovalFirstHours)
            {
                reminders.Add(new ReminderCandidate(BuildNotification(
                    tenantId, null, "LabLeadership", "DesignApproval", "Warning", "DesignApprovalReminderFirst",
                    titleAr: $"تذكير: تصميم بانتظار موافقة الطبيب ({rule.DesignApprovalFirstHours} ساعة)",
                    bodyAr: $"الحالة {caseNo} ({d.DoctorName}) - الإصدار v{d.Version} لم يرد عليه الطبيب بعد.",
                    titleEn: $"Reminder: Design awaiting doctor approval ({rule.DesignApprovalFirstHours}h)",
                    bodyEn: $"Case {caseNo} v{d.Version} is still waiting for doctor response.",
                    titleFr: $"Rappel : Conception en attente d'approbation ({rule.DesignApprovalFirstHours}h)",
                    bodyFr: $"Le cas {caseNo} v{d.Version} attend toujours la réponse du dentiste.",
                    actionRoute: "cases", entityId: d.CaseId.ToString(), dedupeKey: $"smart:design-1:{d.Id}"), ReminderKind.Design));
            }
            if (elapsedHours >= rule.DesignApprovalSecondHours)
            {
                reminders.Add(new ReminderCandidate(BuildNotification(
                    tenantId, null, "LabLeadership", "DesignApproval", "Urgent", "DesignApprovalReminderSecond",
                    titleAr: $"تذكير عاجل: تأخر رد الطبيب على التصميم ({rule.DesignApprovalSecondHours} ساعة)",
                    bodyAr: $"الحالة {caseNo} ({d.DoctorName}) - الإصدار v{d.Version} تجاوز {rule.DesignApprovalSecondHours} ساعة دون موافقة.",
                    titleEn: $"Urgent: Design approval overdue ({rule.DesignApprovalSecondHours}h)",
                    bodyEn: $"Case {caseNo} v{d.Version} has been awaiting doctor approval for over {rule.DesignApprovalSecondHours}h.",
                    titleFr: $"Urgent : Approbation en retard ({rule.DesignApprovalSecondHours}h)",
                    bodyFr: $"Le cas {caseNo} v{d.Version} attend une validation depuis plus de {rule.DesignApprovalSecondHours}h.",
                    actionRoute: "cases", entityId: d.CaseId.ToString(), dedupeKey: $"smart:design-2:{d.Id}"), ReminderKind.Design));
            }
        }
        return reminders;
    }

    /// <summary>Overdue cases go to the technician on the current stage (and leadership), repeated each reminder window.</summary>
    private async Task<List<ReminderCandidate>> OverdueCaseRemindersAsync(Guid tenantId, SmartReminderRule rule, DateTimeOffset now, CancellationToken ct)
    {
        var overdue = await db.DentalCases.AsNoTracking()
            .Where(c => c.TenantId == tenantId
                && !c.IsDeleted
                && c.Status != CaseStatus.Delivered
                && c.Status != CaseStatus.Cancelled
                && c.Status != CaseStatus.Completed
                && c.Status != CaseStatus.ReadyForDelivery
                && c.DueDateUtc < now)
            .Select(c => new
            {
                c.Id,
                c.CaseNumber,
                c.DueDateUtc,
                c.CurrentStageNameAr,
                c.CurrentStageNameEn,
                TechnicianId = c.Stages
                    .Where(s => s.Status == StageStatus.InProgress || s.Status == StageStatus.NotStarted
                                || s.Status == StageStatus.Paused || s.Status == StageStatus.WaitingApproval)
                    .OrderBy(s => s.SortOrder)
                    .Select(s => s.AssignedTechnicianId)
                    .FirstOrDefault(),
            })
            .ToListAsync(ct);

        var windowSeconds = Math.Max(1, rule.CaseOverdueReminderHours) * SecondsPerHour;
        var reminders = new List<ReminderCandidate>();
        foreach (var c in overdue)
        {
            var bucket = (long)Math.Floor((now - c.DueDateUtc).TotalSeconds / windowSeconds);
            var key = $"smart:case-overdue:{c.Id}:{bucket}";
            var due = c.DueDateUtc.ToString("yyyy-MM-dd");
            reminders.Add(new ReminderCandidate(BuildNotification(
                tenantId, c.TechnicianId, c.TechnicianId.HasValue ? null : "LabLeadership", "Production", "Urgent", "CaseOverdueReminder",
                titleAr: $"حالة متأخرة عن موعد التسليم: {c.CaseNumber}",
                bodyAr: $"تجاوزت الحالة {c.CaseNumber} موعد التسليم المحدد ({due}). المرحلة الحالية: {c.CurrentStageNameAr ?? "—"}.",
                titleEn: $"Overdue case: {c.CaseNumber}",
                bodyEn: $"Case {c.CaseNumber} passed its due date ({due}). Stage: {c.CurrentStageNameEn ?? "—"}.",
                titleFr: $"Cas en retard : {c.CaseNumber}",
                bodyFr: $"Le cas {c.CaseNumber} a dépassé sa date limite ({due}).",
                actionRoute: "cases", entityId: c.Id.ToString(), dedupeKey: key), ReminderKind.OverdueCase));

            if (c.TechnicianId.HasValue)
            {
                reminders.Add(new ReminderCandidate(BuildNotification(
                    tenantId, null, "LabLeadership", "Production", "Urgent", "CaseOverdueReminder",
                    titleAr: $"حالة متأخرة عن موعد التسليم: {c.CaseNumber}",
                    bodyAr: $"تجاوزت الحالة {c.CaseNumber} موعد التسليم المحدد ({due}).",
                    titleEn: $"Overdue case: {c.CaseNumber}",
                    bodyEn: $"Case {c.CaseNumber} passed its due date ({due}).",
                    titleFr: $"Cas en retard : {c.CaseNumber}",
                    bodyFr: $"Le cas {c.CaseNumber} a dépassé sa date limite ({due}).",
                    actionRoute: "cases", entityId: c.Id.ToString(), dedupeKey: $"{key}:lead"), null, RequiresFreshKey: key));
            }
        }
        return reminders;
    }

    private async Task<List<ReminderCandidate>> OverdueSupplierRemindersAsync(Guid tenantId, SmartReminderRule rule, DateTimeOffset now, CancellationToken ct)
    {
        var overdue = await db.OutsourcingRequests.AsNoTracking()
            .Where(o => o.TenantId == tenantId
                && o.ExpectedDeliveryDateUtc < now
                && (o.Status == OutsourcingStatus.SentToSupplier
                    || o.Status == OutsourcingStatus.SupplierAcknowledged
                    || o.Status == OutsourcingStatus.InProgress
                    || o.Status == OutsourcingStatus.PartiallyReceived))
            .Select(o => new { o.Id, o.RequestNumber, o.SupplierNameSnapshot, o.CaseNumberSnapshot, o.ExpectedDeliveryDateUtc })
            .ToListAsync(ct);

        var windowSeconds = Math.Max(1, rule.SupplierOverdueReminderHours) * SecondsPerHour;
        return overdue.Select(o =>
        {
            var bucket = (long)Math.Floor((now - o.ExpectedDeliveryDateUtc).TotalSeconds / windowSeconds);
            return new ReminderCandidate(BuildNotification(
                tenantId, null, "LabLeadership", "Suppliers", "Urgent", "SupplierOverdueReminder",
                titleAr: $"تأخر مورد في التصنيع الخارجي: {o.RequestNumber}",
                bodyAr: $"تأخر المورد {o.SupplierNameSnapshot} في تسليم طلب {o.RequestNumber} للحالة {o.CaseNumberSnapshot}.",
                titleEn: $"Supplier delivery overdue: {o.RequestNumber}",
                bodyEn: $"Supplier {o.SupplierNameSnapshot} is overdue for order {o.RequestNumber} (Case {o.CaseNumberSnapshot}).",
                titleFr: $"Retard fournisseur : {o.RequestNumber}",
                bodyFr: $"Le fournisseur {o.SupplierNameSnapshot} est en retard sur la commande {o.RequestNumber}.",
                actionRoute: "outsourcing", entityId: o.Id.ToString(),
                dedupeKey: $"smart:outsourcing-overdue:{o.Id}:{bucket}"), ReminderKind.OverdueSupplier);
        }).ToList();
    }

    private async Task<List<ReminderCandidate>> LowStockRemindersAsync(Guid tenantId, SmartReminderRule rule, DateTimeOffset now, CancellationToken ct)
    {
        var lowItems = await db.InventoryItems.AsNoTracking()
            .Where(i => i.TenantId == tenantId && i.IsActive && i.QuantityOnHand <= i.ReorderLevel)
            .Select(i => new { i.Id, i.Name, i.Unit, i.QuantityOnHand, i.ReorderLevel })
            .ToListAsync(ct);

        var bucket = now.ToUnixTimeSeconds() / (Math.Max(1, rule.LowStockReminderHours) * SecondsPerHour);
        return lowItems.Select(item =>
        {
            var isOut = item.QuantityOnHand <= 0m;
            return new ReminderCandidate(BuildNotification(
                tenantId, null, "LabInventory", "Inventory", isOut ? "Urgent" : "Warning",
                isOut ? "MaterialOutOfStock" : "LowStockAlert",
                titleAr: isOut ? $"نفاد خامة من المخزن: {item.Name}" : $"انخفاض المخزون عن الحد الأدنى: {item.Name}",
                bodyAr: $"الكمية المتاحة {item.QuantityOnHand:0.##} {item.Unit} (حد إعادة الطلب: {item.ReorderLevel:0.##}).",
                titleEn: isOut ? $"Out of stock: {item.Name}" : $"Low stock alert: {item.Name}",
                bodyEn: $"Available {item.QuantityOnHand:0.##} {item.Unit} (reorder level: {item.ReorderLevel:0.##}).",
                titleFr: isOut ? $"Rupture de stock : {item.Name}" : $"Stock faible : {item.Name}",
                bodyFr: $"Disponible : {item.QuantityOnHand:0.##} {item.Unit} (seuil : {item.ReorderLevel:0.##}).",
                actionRoute: "inventory", entityId: item.Id.ToString(),
                dedupeKey: $"smart:stock:{item.Id}:{bucket}", requiresPermission: "CanManageInventory"), ReminderKind.LowStock);
        }).ToList();
    }

    /// <summary>Weekly reminders for doctor invoices unpaid past the lab's limit; finance permission required.</summary>
    private async Task<List<ReminderCandidate>> OverdueReceivableRemindersAsync(Guid tenantId, SmartReminderRule rule, DateTimeOffset now, CancellationToken ct)
    {
        var cutoff = now.AddDays(-rule.ReceivablesOverdueDays);
        var overdue = await db.Invoices.AsNoTracking()
            .Where(i => i.TenantId == tenantId
                && i.DocumentType == InvoiceDocumentType.Invoice
                && (i.Status == InvoiceStatus.Issued || i.Status == InvoiceStatus.PartiallyPaid)
                && i.BalanceDue > 0m
                && i.IssueDateUtc <= cutoff)
            .Select(i => new
            {
                i.Id,
                i.InvoiceNumber,
                i.BalanceDue,
                DoctorAr = i.Doctor != null ? i.Doctor.FullNameAr : "",
                DoctorEn = i.Doctor != null ? i.Doctor.FullNameEn : null,
            })
            .ToListAsync(ct);

        var weekBucket = now.ToUnixTimeSeconds() / SecondsPerWeek;
        return overdue.Select(inv =>
        {
            var doctorEn = inv.DoctorEn ?? inv.DoctorAr;
            return new ReminderCandidate(BuildNotification(
                tenantId, null, "LabFinance", "Financial", "Warning", "OverdueReceivable",
                titleAr: $"تأخر تحصيل مستحقات فاتورة {inv.InvoiceNumber}",
                bodyAr: $"د. {inv.DoctorAr} عليه رصيد متبقي {inv.BalanceDue:N2} متأخر لأكثر من {rule.ReceivablesOverdueDays} يوماً.",
                titleEn: $"Overdue invoice receivable: {inv.InvoiceNumber}",
                bodyEn: $"Dr. {doctorEn} has {inv.BalanceDue:N2} overdue for >{rule.ReceivablesOverdueDays} days.",
                titleFr: $"Créance échue : facture {inv.InvoiceNumber}",
                bodyFr: $"Dr. {doctorEn} présente un solde de {inv.BalanceDue:N2} en retard.",
                actionRoute: "invoices", entityId: inv.Id.ToString(),
                dedupeKey: $"smart:receivable:{inv.Id}:{weekBucket}", requiresPermission: "CanViewFinance"), ReminderKind.Receivable);
        }).ToList();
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
