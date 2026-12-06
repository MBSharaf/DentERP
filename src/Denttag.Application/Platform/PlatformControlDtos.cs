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
    decimal PendingReceiptsAmountEgp,
    int PendingReceiptsCount,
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
    IReadOnlyList<PaymentReceiptDto> Receipts,
    IReadOnlyList<GraceRequestSummaryDto> GraceRequests,
    bool IsPhoneVerified = false,
    bool IsEmailVerified = false,
    DateTimeOffset? TermsAcceptedAtUtc = null,
    string? TermsVersion = null);

public sealed record PaymentReceiptDto(
    Guid Id,
    Guid TenantId,
    string LabNameAr,
    string SubmittedByName,
    string PlanCode,
    string PlanNameAr,
    int DurationDays,
    decimal OriginalPriceEgp,
    string? PromoCode,
    decimal DiscountAmountEgp,
    decimal FinalAmountEgp,
    string PaymentMethod,
    string TransferReference,
    bool HasReceiptImage,
    string? ReceiptFileName,
    string? Notes,
    string Status,
    string? ReviewNotes,
    string? ReviewedByName,
    DateTimeOffset? ReviewedAtUtc,
    DateTimeOffset CreatedAtUtc);

public sealed record SubmitPaymentReceiptInput(
    string PlanCode,
    string PaymentMethod,
    string TransferReference,
    string? PromoCode = null,
    string? Notes = null);

public sealed record ReviewPaymentReceiptRequest(
    bool Approve,
    string? ReviewNotes = null);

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

public sealed record PlatformPaymentConfigDto(
    string CompanyNameAr,
    string InstaPayHandle,
    string InstaPayAccountName,
    string VodafoneCashNumber,
    string BankName,
    string BankAccountNumber,
    string BankIban,
    string ConfirmationSlaAr,
    string SupportWhatsApp,
    DateTimeOffset UpdatedAtUtc);

public sealed record UpdatePlatformPaymentConfigRequest(
    string CompanyNameAr,
    string InstaPayHandle,
    string InstaPayAccountName,
    string VodafoneCashNumber,
    string BankName,
    string BankAccountNumber,
    string BankIban,
    string ConfirmationSlaAr,
    string SupportWhatsApp);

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
    decimal PendingReceiptsAmountEgp,
    int PendingReceiptsCount,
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
    DateTimeOffset CreatedAtUtc);

public sealed record NotificationsFeedDto(
    int UnreadCount,
    IReadOnlyList<AppNotificationDto> Items);

public sealed record PlatformSearchHitDto(
    Guid Id,
    string Title,
    string Subtitle,
    string Kind,
    string? Badge = null);

public sealed record PlatformGlobalSearchDto(
    IReadOnlyList<PlatformSearchHitDto> Labs,
    IReadOnlyList<PlatformSearchHitDto> Receipts,
    IReadOnlyList<PlatformSearchHitDto> Tickets,
    IReadOnlyList<PlatformSearchHitDto> Staff);

public interface INotificationService
{
    Task NotifyUserAsync(Guid? tenantId, Guid targetUserId, string category, string severity, string titleAr, string bodyAr, string actionRoute, string? entityId = null, CancellationToken ct = default);
    Task NotifyRoleAsync(Guid? tenantId, string targetRole, string category, string severity, string titleAr, string bodyAr, string actionRoute, string? entityId = null, CancellationToken ct = default);
    Task NotifyPlatformTeamAsync(string category, string severity, string titleAr, string bodyAr, string actionRoute, string? entityId = null, CancellationToken ct = default);
    Task<NotificationsFeedDto> GetMyNotificationsAsync(int take = 30, CancellationToken ct = default);
    Task MarkReadAsync(Guid id, CancellationToken ct = default);
    Task MarkAllReadAsync(CancellationToken ct = default);
}

public interface IPlatformControlService
{
    Task<CeoDashboardDto> GetCeoDashboardAsync(CancellationToken ct = default);
    Task<PlatformFinanceSummaryDto> GetPlatformFinanceAsync(DateTimeOffset? fromUtc = null, DateTimeOffset? toUtc = null, string? method = null, CancellationToken ct = default);
    Task<TenantProfile360Dto> GetTenantProfile360Async(Guid tenantId, CancellationToken ct = default);

    // Company Payment Destination Settings (InstaPay / Vodafone Cash / Bank)
    Task<PlatformPaymentConfigDto> GetPaymentConfigAsync(CancellationToken ct = default);
    Task<PlatformPaymentConfigDto> UpdatePaymentConfigAsync(UpdatePlatformPaymentConfigRequest request, CancellationToken ct = default);

    // Payment Receipt Verification Queue
    Task<PaymentReceiptDto> SubmitPaymentReceiptAsync(
        SubmitPaymentReceiptInput input,
        Stream? receiptStream,
        string? fileName,
        long? fileLength,
        CancellationToken ct = default);
    Task<IReadOnlyList<PaymentReceiptDto>> ListPaymentReceiptsAsync(string? status = null, CancellationToken ct = default);
    Task<IReadOnlyList<PaymentReceiptDto>> ListMyPaymentReceiptsAsync(CancellationToken ct = default);
    Task<(Stream Content, string ContentType, string FileName)?> DownloadPaymentReceiptFileAsync(Guid receiptId, CancellationToken ct = default);
    Task<PaymentReceiptDto> ReviewPaymentReceiptAsync(Guid receiptId, ReviewPaymentReceiptRequest request, CancellationToken ct = default);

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
    Task<PromoValidationResultDto> ValidatePromoForLabAsync(string code, string planCode, CancellationToken ct = default);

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
