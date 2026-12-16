using Denttag.Application.Common;

namespace Denttag.Application.Doctors;

public sealed record DoctorClinicDto(
    Guid Id,
    string Name,
    string Governorate,
    string City,
    string Address,
    string? Phone,
    bool IsDefault);

public sealed record DoctorServicePriceDto(
    Guid LabServiceId,
    string ServiceNameAr,
    string ServiceNameEn,
    decimal LabDefaultPrice,
    decimal? CustomPrice,
    decimal EffectivePrice);

public sealed record DoctorSummaryDto(
    Guid Id,
    string Code,
    string FullNameAr,
    string FullNameEn,
    string Phone,
    string? WhatsApp,
    string? DefaultClinicName,
    string? DefaultClinicAddress,
    IReadOnlyList<DoctorClinicDto> Clinics,
    decimal OpeningBalance,
    decimal DefaultDiscountPercent,
    bool IsArchived,
    int TotalCasesCount,
    int ActiveCasesCount,
    int UninvoicedCasesCount,
    decimal BalanceDue);

public sealed record DoctorDetailDto(
    Guid Id,
    string Code,
    string FullNameAr,
    string FullNameEn,
    string Phone,
    string? WhatsApp,
    string? Email,
    string? SyndicateNumber,
    decimal OpeningBalance,
    decimal? CreditLimit,
    decimal DefaultDiscountPercent,
    string? Notes,
    bool IsArchived,
    IReadOnlyList<DoctorClinicDto> Clinics,
    IReadOnlyList<DoctorServicePriceDto> PriceList);

public sealed record UpsertDoctorRequest(
    string FullNameAr,
    string? FullNameEn = null,
    string Phone = "",
    string? WhatsApp = null,
    string? Email = null,
    string? SyndicateNumber = null,
    decimal OpeningBalance = 0m,
    decimal? CreditLimit = null,
    decimal DefaultDiscountPercent = 0m,
    string? Notes = null,
    bool IsArchived = false,
    string? InitialClinicName = null,
    string? InitialClinicGovernorate = null,
    string? InitialClinicCity = null,
    string? InitialClinicAddress = null,
    string? Code = null);

public sealed record UpsertDoctorClinicRequest(
    string Name,
    string Governorate,
    string City,
    string Address,
    string? Phone = null,
    bool IsDefault = false);

public sealed record SetDoctorPriceItem(Guid LabServiceId, decimal? CustomPrice);

public sealed record SetDoctorPricesRequest(IReadOnlyList<SetDoctorPriceItem> Prices);

public sealed record ResolvedPrice(decimal UnitPrice, string Source);

public interface IPriceResolver
{
    Task<ResolvedPrice> ResolveUnitPriceAsync(Guid doctorId, Guid labServiceId, CancellationToken ct = default);
    Task<IReadOnlyDictionary<Guid, ResolvedPrice>> ResolveUnitPricesBatchAsync(Guid doctorId, IReadOnlyCollection<Guid> labServiceIds, CancellationToken ct = default);
}

public interface IDoctorService
{
    Task<PagedResult<DoctorSummaryDto>> ListAsync(PagedQuery query, string? search, bool includeArchived = false, CancellationToken ct = default);
    Task<DoctorDetailDto> GetByIdAsync(Guid id, CancellationToken ct = default);
    Task<DoctorDetailDto> GetByCodeAsync(string code, CancellationToken ct = default);
    Task<DoctorDetailDto> CreateAsync(UpsertDoctorRequest request, CancellationToken ct = default);
    Task<DoctorDetailDto> UpdateAsync(Guid id, UpsertDoctorRequest request, CancellationToken ct = default);
    Task DeleteAsync(Guid id, CancellationToken ct = default);
    Task<DoctorClinicDto> AddClinicAsync(Guid doctorId, UpsertDoctorClinicRequest request, CancellationToken ct = default);
    Task DeleteClinicAsync(Guid doctorId, Guid clinicId, CancellationToken ct = default);
    Task<IReadOnlyList<DoctorServicePriceDto>> GetPriceListAsync(Guid doctorId, CancellationToken ct = default);
    Task<IReadOnlyList<DoctorServicePriceDto>> SetPriceListAsync(Guid doctorId, SetDoctorPricesRequest request, CancellationToken ct = default);
}
