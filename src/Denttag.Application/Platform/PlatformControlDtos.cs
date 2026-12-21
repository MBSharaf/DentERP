using Denttag.Application.Auth;
using Denttag.Application.Common;
using Denttag.Domain.Entities;

namespace Denttag.Application.Platform;

public sealed record PlatformPermissionsDto(
    bool CanViewCeoAnalytics = false,
    bool CanApprovePayments = false,
    bool CanApproveGraceRequests = false,
    int MaxGraceApprovalDays = 7,
    bool CanManageTenants = false,
    bool CanManagePromoCodes = false,
    bool CanSendBroadcasts = false,
    bool CanManagePlatformStaff = false,
    bool CanViewAuditLogs = false,
    bool CanExportReports = false,
    bool CanViewFinance = false,
    bool CanManageSupportTickets = false);

public sealed record PlatformStaffDto(
    Guid Id,
    string FullName,
    string Email,
    string Phone,
    string Role,
    bool IsActive,
    PlatformPermissionsDto Permissions,
    DateTimeOffset CreatedAtUtc);

public sealed record CreatePlatformStaffRequest(
    string FullName,
    string Email,
    string Phone,
    string Password,
    string Role,
    PlatformPermissionsDto? Permissions = null);

public sealed record UpdatePlatformStaffRequest(
    string FullName,
    string Phone,
    string Role,
    bool IsActive,
    PlatformPermissionsDto? Permissions = null);

public sealed record PlanBreakdownDto(
    string PlanCode,
    string PlanNameAr,
    int LabsCount,
    decimal RevenueEgp);

public sealed record PlatformRevenueMonthDto(
    string LabelAr,
    string LabelEn,
    decimal CashCollectedEgp,
    int NewLabsCount,
    int PaymentsCount);

public sealed record AtRiskLabDto(
    Guid TenantId,
    string LabNameAr,
    string PhonePrimary,
    string Governorate,
    string RiskType, // ExpiringSoon | InactiveTrial | InGracePeriod
    string RiskReasonAr,
    int DaysRemaining,
    int CasesCount,
    DateTimeOffset SubscriptionEndsAtUtc);

public sealed record CeoSecurityAlertDto(
    Guid Id,
    string Severity, // High | Medium
    string TitleAr,
    string DetailsAr,
    string ActorName,
    string ActorRole,
    DateTimeOffset CreatedAtUtc);

public sealed record CeoDashboardDto(
    decimal MrrEgp,
    decimal CashCollectedThisMonthEgp,
    decimal CashCollectedTotalEgp,
    int PendingGraceRequestsCount,
    int TotalLabsCount,
    int ActivePaidLabsCount,
    int ActiveTrialLabsCount,
    int InGracePeriodCount,
    int ExpiredOrSuspendedCount,
    decimal TrialToPaidConversionPct,
    decimal ChurnRatePct,
    int TotalCasesPlatform,
    int CasesThisMonthPlatform,
    int TotalInvoicesPlatform,
    long TotalStorageBytes,
    int PlatformStaffCount,
    int ActivePromoCodesCount,
    IReadOnlyList<PlanBreakdownDto> PlanBreakdown,
    IReadOnlyList<PlatformRevenueMonthDto> MonthlySeries,
    IReadOnlyList<AtRiskLabDto> AtRiskLabs,
    IReadOnlyList<CeoSecurityAlertDto> SecurityAlerts);

public sealed record TenantProfile360Dto(
    Guid Id,
    string Slug,
    string NameAr,
    string NameEn,
    string Governorate,
    string City,
    string Address,
    string PhonePrimary,
    string? Email,
    string OwnerFullName,
    string? OwnerEmail,
    string? OwnerPhone,
    string SubscriptionPlanCode,
    string SubscriptionPlan,
    string Status,
    decimal MonthlyPriceEgp,
    bool IsExpired,
    bool IsInGracePeriod,
    bool GraceUsedInCurrentCycle,
    int DaysRemaining,
    DateTimeOffset TrialStartedAtUtc,
    DateTimeOffset SubscriptionEndsAtUtc,
    DateTimeOffset? QueuedPlanStartsAtUtc,
    string? LastRenewalReference,
    bool IsActive,
    DateTimeOffset CreatedAtUtc,
    int DoctorsCount,
    int StaffCount,
    int TotalCasesCount,
    int ActiveCasesCount,
    int TotalInvoicesCount,
    long StorageBytesUsed,
    DateTimeOffset? LastActivityUtc,
    IReadOnlyList<SubscriptionPaymentDto> Payments,
    IReadOnlyList<Denttag.Application.Payments.CheckoutStatusDto> Checkouts,
    IReadOnlyList<GraceRequestSummaryDto> GraceRequests,
    bool IsPhoneVerified = false,
    bool IsEmailVerified = false,
    DateTimeOffset? TermsAcceptedAtUtc = null,
    string? TermsVersion = null);

public sealed record PromoCodeDto(
    Guid Id,
    string Code,
    string Description,
    PromoDiscountType DiscountType,
    decimal DiscountValue,
    string? ApplicablePlanCode,
    int? MaxRedemptions,
    int UsedCount,
    DateTimeOffset? ExpiresAtUtc,
    bool IsActive,
    string CreatedByName,
    DateTimeOffset CreatedAtUtc);

public sealed record UpsertPromoCodeRequest(
    string Code,
    string Description,
    PromoDiscountType DiscountType,
    decimal DiscountValue,
    string? ApplicablePlanCode = null,
    int? MaxRedemptions = null,
    DateTimeOffset? ExpiresAtUtc = null,
    bool IsActive = true);

public sealed record PromoValidationResultDto(
    bool IsValid,
    string? ErrorAr,
    string? Code,
    decimal OriginalPriceEgp,
    decimal DiscountAmountEgp,
    decimal FinalPriceEgp);

public sealed record PlatformAnnouncementDto(
    Guid Id,
    string Title,
    string Message,
    string Severity,
    Guid? TargetTenantId,
    string? TargetLabNameAr,
    bool IsActive,
    DateTimeOffset? ExpiresAtUtc,
    string CreatedByName,
    DateTimeOffset CreatedAtUtc);

public sealed record CreateAnnouncementRequest(
    string Title,
    string Message,
    string Severity = "Info",
    Guid? TargetTenantId = null,
    DateTimeOffset? ExpiresAtUtc = null);

public sealed record PlatformAuditLogItemDto(
    Guid Id,
    Guid? TenantId,
    string? LabNameAr,
    string ActorName,
    string ActorRole,
    string Action,
    string EntityType,
    string EntityId,
    string DetailsJson,
    bool IsAlert,
    DateTimeOffset CreatedAtUtc);

public sealed record PlatformPaymentLedgerItemDto(
    Guid Id,
    Guid TenantId,
    string LabNameAr,
    string PlanCode,
    string PlanNameAr,
    decimal AmountEgp,
    string PaymentMethod,
    string ReferenceNumber,
    bool WasEarlyRenewal,
    DateTimeOffset PeriodStartsAtUtc,
    DateTimeOffset PeriodEndsAtUtc,
    string PaidByName,
    DateTimeOffset PaidAtUtc);

public sealed record PaymentMethodBreakdownDto(
    string Method,
    int Count,
    decimal TotalEgp);

public sealed record PlatformFinanceSummaryDto(
    decimal MrrEgp,
    decimal CashCollectedThisMonthEgp,
    decimal CashCollectedQuarterEgp,
    decimal CashCollectedAllTimeEgp,
    decimal TotalPromoDiscountsGivenEgp,
    int ConfirmedPaymentsCount,
    IReadOnlyList<PaymentMethodBreakdownDto> MethodBreakdown,
    IReadOnlyList<PlanBreakdownDto> PlanBreakdown,
    IReadOnlyList<PlatformRevenueMonthDto> MonthlySeries,
    IReadOnlyList<PlatformPaymentLedgerItemDto> Ledger);

public sealed record SupportTicketReplyDto(
    Guid Id,
    string AuthorName,
    string AuthorRole,
    bool IsFromPlatform,
    string Message,
    DateTimeOffset CreatedAtUtc);

public sealed record SupportTicketSummaryDto(
    Guid Id,
    string TicketNumber,
    Guid TenantId,
    string LabNameAr,
    string CreatedByName,
    string CreatedByPhone,
    string Category,
    SupportTicketPriority Priority,
    string Subject,
    SupportTicketStatus Status,
    string? AssignedToName,
    bool HasAttachment,
    int RepliesCount,
    DateTimeOffset CreatedAtUtc,
    DateTimeOffset UpdatedAtUtc);

public sealed record SupportTicketDetailDto(
    Guid Id,
    string TicketNumber,
    Guid TenantId,
    string LabNameAr,
    string CreatedByName,
    string CreatedByPhone,
    string Category,
    SupportTicketPriority Priority,
    string Subject,
    string Description,
    bool HasAttachment,
    string? AttachmentFileName,
    SupportTicketStatus Status,
    string? AssignedToName,
    DateTimeOffset? ResolvedAtUtc,
    DateTimeOffset CreatedAtUtc,
    DateTimeOffset UpdatedAtUtc,
    IReadOnlyList<SupportTicketReplyDto> Replies);

public sealed record CreateSupportTicketInput(
    string Subject,
    string Description,
    string Category = "Technical",
    SupportTicketPriority Priority = SupportTicketPriority.Normal,
    string? LabNameOverride = null);

public sealed record ReplySupportTicketRequest(
    string Message,
    SupportTicketStatus? NewStatus = null);

public sealed record UpdateTicketStatusRequest(SupportTicketStatus Status);

public sealed record AppNotificationDto(
    Guid Id,
    string Category,
    string Severity,
    string TitleAr,
    string BodyAr,
    string ActionRoute,
    string? EntityId,
    bool IsRead,
    DateTimeOffset CreatedAtUtc,
    string? TitleEn = null,
    string? BodyEn = null,
    string? TitleFr = null,
    string? BodyFr = null,
    string? EventType = null);

public sealed record NotificationsFeedDto(
    int UnreadCount,
    IReadOnlyList<AppNotificationDto> Items,
    Dictionary<string, int>? CategoryUnreadCounts = null);

public sealed record NotificationPreferencesDto(
    IReadOnlyList<string> EnabledCategories,
    bool InAppEnabled = true,
    bool BrowserPushEnabled = false,
    bool EmailEnabled = false,
    bool WhatsAppEnabled = false);

public sealed record SmartReminderRuleDto(
    int DesignApprovalFirstHours = 24,
    int DesignApprovalSecondHours = 48,
    int CaseOverdueReminderHours = 24,
    int SupplierOverdueReminderHours = 24,
    int LowStockReminderHours = 24,
    int ReceivablesOverdueDays = 30,
    bool IsEnabled = true);

public sealed record SmartReminderRunSummaryDto(
    int DesignRemindersSent,
    int CaseOverdueRemindersSent,
    int SupplierOverdueRemindersSent,
    int LowStockRemindersSent,
    int ReceivablesRemindersSent);

public sealed record PlatformSearchHitDto(
    Guid Id,
    string Title,
    string Subtitle,
    string Kind,
    string? Badge = null);

public sealed record PlatformGlobalSearchDto(
    IReadOnlyList<PlatformSearchHitDto> Labs,
    IReadOnlyList<PlatformSearchHitDto> Payments,
    IReadOnlyList<PlatformSearchHitDto> Tickets,
    IReadOnlyList<PlatformSearchHitDto> Staff);

public interface INotificationService
{
    Task NotifyUserAsync(Guid? tenantId, Guid targetUserId, string category, string severity, string titleAr, string bodyAr, string actionRoute, string? entityId = null, CancellationToken ct = default);
    Task NotifyRoleAsync(Guid? tenantId, string targetRole, string category, string severity, string titleAr, string bodyAr, string actionRoute, string? entityId = null, CancellationToken ct = default);
    Task NotifyPlatformTeamAsync(string category, string severity, string titleAr, string bodyAr, string actionRoute, string? entityId = null, CancellationToken ct = default);
    Task NotifyEventAsync(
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
        CancellationToken ct = default);
    Task<NotificationsFeedDto> GetMyNotificationsAsync(int take = 30, string? category = null, bool unreadOnly = false, CancellationToken ct = default);
    Task MarkReadAsync(Guid id, CancellationToken ct = default);
    Task MarkAllReadAsync(string? category = null, CancellationToken ct = default);
    Task<NotificationPreferencesDto> GetMyPreferencesAsync(CancellationToken ct = default);
    Task<NotificationPreferencesDto> UpdateMyPreferencesAsync(NotificationPreferencesDto prefs, CancellationToken ct = default);
    Task<SmartReminderRuleDto> GetSmartReminderRulesAsync(CancellationToken ct = default);
    Task<SmartReminderRuleDto> UpdateSmartReminderRulesAsync(SmartReminderRuleDto rules, CancellationToken ct = default);
    Task<SmartReminderRunSummaryDto> EvaluateSmartRemindersForTenantAsync(Guid tenantId, CancellationToken ct = default);
}

public interface IPlatformControlService
{
    Task<CeoDashboardDto> GetCeoDashboardAsync(CancellationToken ct = default);
    Task<PlatformFinanceSummaryDto> GetPlatformFinanceAsync(DateTimeOffset? fromUtc = null, DateTimeOffset? toUtc = null, string? method = null, CancellationToken ct = default);
    Task<TenantProfile360Dto> GetTenantProfile360Async(Guid tenantId, CancellationToken ct = default);

    // Support Tickets Desk (Platform + Lab)
    Task<SupportTicketDetailDto> CreateSupportTicketAsync(
        CreateSupportTicketInput input,
        Stream? attachmentStream,
        string? fileName,
        long? fileLength,
        CancellationToken ct = default);
    Task<IReadOnlyList<SupportTicketSummaryDto>> ListMyLabTicketsAsync(CancellationToken ct = default);
    Task<IReadOnlyList<SupportTicketSummaryDto>> ListAllPlatformTicketsAsync(string? status = null, string? search = null, CancellationToken ct = default);
    Task<SupportTicketDetailDto> GetSupportTicketAsync(Guid ticketId, CancellationToken ct = default);
    Task<(Stream Content, string ContentType, string FileName)?> DownloadTicketAttachmentAsync(Guid ticketId, CancellationToken ct = default);
    Task<SupportTicketDetailDto> ReplyToTicketAsync(Guid ticketId, ReplySupportTicketRequest request, CancellationToken ct = default);
    Task<SupportTicketDetailDto> UpdateTicketStatusAsync(Guid ticketId, SupportTicketStatus status, CancellationToken ct = default);

    // Promo Codes
    Task<IReadOnlyList<PromoCodeDto>> ListPromoCodesAsync(CancellationToken ct = default);
    Task<PromoCodeDto> CreatePromoCodeAsync(UpsertPromoCodeRequest request, CancellationToken ct = default);
    Task<PromoCodeDto> TogglePromoCodeAsync(Guid id, bool isActive, CancellationToken ct = default);
    Task DeletePromoCodeAsync(Guid id, CancellationToken ct = default);
    /// <param name="basePriceEgp">The price the lab pays before the promo; defaults to the catalog price.</param>
    Task<PromoValidationResultDto> ValidatePromoForLabAsync(string code, string planCode, CancellationToken ct = default, decimal? basePriceEgp = null);

    // Platform Broadcast Announcements
    Task<IReadOnlyList<PlatformAnnouncementDto>> ListAnnouncementsAsync(CancellationToken ct = default);
    Task<IReadOnlyList<PlatformAnnouncementDto>> ListActiveAnnouncementsForMyLabAsync(CancellationToken ct = default);
    Task<PlatformAnnouncementDto> CreateAnnouncementAsync(CreateAnnouncementRequest request, CancellationToken ct = default);
    Task DeleteAnnouncementAsync(Guid id, CancellationToken ct = default);

    // Platform Internal Staff & RBAC (NO Sales role)
    Task<IReadOnlyList<PlatformStaffDto>> ListPlatformStaffAsync(CancellationToken ct = default);
    Task<PlatformStaffDto> CreatePlatformStaffAsync(CreatePlatformStaffRequest request, CancellationToken ct = default);
    Task<PlatformStaffDto> UpdatePlatformStaffAsync(Guid userId, UpdatePlatformStaffRequest request, CancellationToken ct = default);
    Task RevokePlatformStaffSessionsAsync(Guid userId, bool deactivateAccount, CancellationToken ct = default);

    // Immutable Platform Audit Log, Global Search & Excel Export
    Task<PagedResult<PlatformAuditLogItemDto>> ListPlatformAuditLogsAsync(
        PagedQuery query,
        bool alertsOnly = false,
        string? search = null,
        CancellationToken ct = default);
    Task<PlatformGlobalSearchDto> GlobalSearchPlatformAsync(string query, CancellationToken ct = default);
    Task<(byte[] Bytes, string FileName)> ExportCollectionsExcelAsync(CancellationToken ct = default);
    Task<SystemHealthReportDto> GetSystemHealthAsync(CancellationToken ct = default);
    Task<TenantProfile360Dto> VerifyLabContactAsync(Guid tenantId, VerifyLabContactRequest request, CancellationToken ct = default);
}

public sealed record VerifyLabContactRequest(bool IsPhoneVerified, bool IsEmailVerified);

public sealed record SystemErrorLogDto(
    Guid Id,
    string CorrelationId,
    string Path,
    string Method,
    int StatusCode,
    Guid? TenantId,
    string? UserEmail,
    string ExceptionType,
    string Message,
    DateTimeOffset CreatedAtUtc);

public sealed record SystemHealthReportDto(
    string EnvironmentName,
    bool DatabaseHealthy,
    double DatabasePingMs,
    double DiskFreeGb,
    double DiskTotalGb,
    double StorageUsedMb,
    int TotalLabs,
    int TotalUsers,
    long TotalCases,
    int UnhandledErrorsLast24h,
    int UnhandledErrorsLast7d,
    DateTimeOffset? LastBackupAtUtc,
    string? LastBackupFileName,
    long? LastBackupSizeBytes,
    string SecurityStatusSummaryAr,
    IReadOnlyList<SystemErrorLogDto> RecentErrors);
