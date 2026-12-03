using DentERP.Application.Auth;
using DentERP.Application.Common;
using DentERP.Domain.Entities;

namespace DentERP.Application.Platform;

public sealed record PlatformPermissionsDto(
    bool CanViewCeoAnalytics = false,
    bool CanApprovePayments = false,
    bool CanApproveGraceRequests = false,
    int MaxGraceApprovalDays = 3,
    bool CanManageTenants = false,
    bool CanManagePromoCodes = false,
    bool CanSendBroadcasts = false,
    bool CanManagePlatformStaff = false,
    bool CanViewAuditLogs = false,
    bool CanExportReports = false);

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
    IReadOnlyList<GraceRequestSummaryDto> GraceRequests);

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

public interface IPlatformControlService
{
    Task<CeoDashboardDto> GetCeoDashboardAsync(CancellationToken ct = default);
    Task<TenantProfile360Dto> GetTenantProfile360Async(Guid tenantId, CancellationToken ct = default);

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

    // Immutable Platform Audit Log & Excel Export
    Task<PagedResult<PlatformAuditLogItemDto>> ListPlatformAuditLogsAsync(
        PagedQuery query,
        bool alertsOnly = false,
        string? search = null,
        CancellationToken ct = default);
    Task<(byte[] Bytes, string FileName)> ExportCollectionsExcelAsync(CancellationToken ct = default);
}
