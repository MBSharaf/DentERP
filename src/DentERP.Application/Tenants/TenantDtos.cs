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
    string SubscriptionPlan = "Pro",
    int TrialDays = 30);

public sealed record LabTenantSummaryDto(
    Guid Id,
    string Slug,
    string NameAr,
    string NameEn,
    string Governorate,
    string PhonePrimary,
    string SubscriptionPlan,
    SubscriptionStatus SubscriptionStatus,
    DateTimeOffset SubscriptionEndsAtUtc,
    bool IsActive,
    DateTimeOffset CreatedAtUtc);

public sealed record UpdateTenantSubscriptionRequest(
    string SubscriptionPlan,
    SubscriptionStatus SubscriptionStatus,
    DateTimeOffset SubscriptionEndsAtUtc,
    bool IsActive);

public interface ITenantOnboardingService
{
    Task<LabTenantSummaryDto> ProvisionLabAsync(CreateLabTenantRequest request, CancellationToken ct = default);
    Task<PagedResult<LabTenantSummaryDto>> ListTenantsAsync(PagedQuery query, string? search, CancellationToken ct = default);
    Task<LabTenantSummaryDto> UpdateSubscriptionAsync(Guid tenantId, UpdateTenantSubscriptionRequest request, CancellationToken ct = default);
}
