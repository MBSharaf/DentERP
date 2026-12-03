using DentERP.Application.Auth;
using DentERP.Application.Common;
using DentERP.Domain.Enums;

namespace DentERP.Application.Tenants;

public sealed record CreateLabTenantRequest(
    string LabNameAr,
    string LabNameEn,
    string Governorate,
    string City,
    string Address,
    string PhonePrimary,
    string OwnerFullName,
    string OwnerEmail,
    string OwnerPassword,
    string SubscriptionPlan = "Dent ERP Monthly",
    int TrialDays = 30,
    decimal MonthlyPriceEgp = 2000m,
    bool AcceptTerms = true);

public sealed record LabTenantSummaryDto(
    Guid Id,
    string Slug,
    string NameAr,
    string NameEn,
    string Governorate,
    string PhonePrimary,
    string SubscriptionPlanCode,
    string SubscriptionPlan,
    decimal MonthlyPriceEgp,
    SubscriptionStatus SubscriptionStatus,
    DateTimeOffset TrialStartedAtUtc,
    DateTimeOffset SubscriptionEndsAtUtc,
    bool IsExpired,
    bool IsInGracePeriod,
    bool GraceUsedInCurrentCycle,
    int DaysRemaining,
    string? LastRenewalReference,
    bool IsActive,
    DateTimeOffset CreatedAtUtc);

public sealed record UpdateTenantSubscriptionRequest(
    string SubscriptionPlan,
    SubscriptionStatus SubscriptionStatus,
    DateTimeOffset SubscriptionEndsAtUtc,
    bool IsActive,
    decimal? MonthlyPriceEgp = null,
    string? RenewalReference = null,
    string? SubscriptionPlanCode = null);

public sealed record PaySubscriptionPackageRequest(
    string PlanCode,
    string PaymentMethod = "InstaPay",
    string? TransferReference = null);

public sealed record RenewSubscriptionRequest(
    int Months = 1,
    string PaymentMethod = "InstaPay",
    string? TransferReference = null,
    string? PlanCode = null);

public sealed record RequestGracePeriodInput(
    int RequestedDays,
    string Reason);

public sealed record ReviewGracePeriodInput(
    bool Approve,
    int? ApprovedDays = null,
    string? AdminNotes = null);

public interface ITenantOnboardingService
{
    Task<LabTenantSummaryDto> ProvisionLabAsync(CreateLabTenantRequest request, CancellationToken ct = default);
    Task<PagedResult<LabTenantSummaryDto>> ListTenantsAsync(PagedQuery query, string? search, CancellationToken ct = default);
    Task<LabTenantSummaryDto> UpdateSubscriptionAsync(Guid tenantId, UpdateTenantSubscriptionRequest request, CancellationToken ct = default);
    Task<TenantSubscriptionDto> GetMySubscriptionAsync(CancellationToken ct = default);
    Task<TenantSubscriptionDto> PayAndActivatePackageAsync(PaySubscriptionPackageRequest request, CancellationToken ct = default);
    Task<TenantSubscriptionDto> SubmitRenewalReferenceAsync(RenewSubscriptionRequest request, CancellationToken ct = default);
    Task<TenantSubscriptionDto> RequestGracePeriodAsync(RequestGracePeriodInput request, CancellationToken ct = default);
    Task<IReadOnlyList<GraceRequestSummaryDto>> ListGraceRequestsAsync(string? status = null, CancellationToken ct = default);
    Task<GraceRequestSummaryDto> ReviewGraceRequestAsync(Guid requestId, ReviewGracePeriodInput request, CancellationToken ct = default);
    Task<LabTenantSummaryDto> ExtendSubscriptionMonthsAsync(Guid tenantId, int months, string? reference = null, string? planCode = null, CancellationToken ct = default);
}
