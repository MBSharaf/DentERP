using Denttag.Domain.Common;

namespace Denttag.Domain.Entities;

public sealed class Doctor : BaseEntity, ITenantEntity, ISoftDeletable
{
    public Guid TenantId { get; set; }
    public string Code { get; set; } = string.Empty;
    public string FullNameAr { get; set; } = string.Empty;
    public string FullNameEn { get; set; } = string.Empty;
    public string Phone { get; set; } = string.Empty;
    public string? WhatsApp { get; set; }
    public string? Email { get; set; }
    public string? Specialization { get; set; }
    public string? SyndicateNumber { get; set; }
    public decimal OpeningBalance { get; set; }
    public decimal? CreditLimit { get; set; }
    public decimal DefaultDiscountPercent { get; set; }
    public string? Notes { get; set; }
    public bool IsArchived { get; set; }

    public bool IsDeleted { get; set; }
    public DateTimeOffset? DeletedAtUtc { get; set; }

    public List<DoctorClinic> Clinics { get; set; } = [];
    public List<DoctorServicePrice> CustomPrices { get; set; } = [];
}

public sealed class DoctorClinic : BaseEntity, ITenantEntity
{
    public Guid TenantId { get; set; }
    public Guid DoctorId { get; set; }
    public Doctor? Doctor { get; set; }
    public string Name { get; set; } = string.Empty;
    public string Governorate { get; set; } = string.Empty;
    public string City { get; set; } = string.Empty;
    public string Address { get; set; } = string.Empty;
    public string? Phone { get; set; }
    public bool IsDefault { get; set; }

    /// <summary>
    /// A removed branch is archived, not deleted: cases registered on it keep its name,
    /// but it is no longer offered for new cases or listed with the doctor.
    /// </summary>
    public bool IsArchived { get; set; }
    public DateTimeOffset? ArchivedAtUtc { get; set; }
}

public sealed class DoctorServicePrice : BaseEntity, ITenantEntity
{
    public Guid TenantId { get; set; }
    public Guid DoctorId { get; set; }
    public Doctor? Doctor { get; set; }
    public Guid LabServiceId { get; set; }
    public LabService? LabService { get; set; }
    public decimal CustomPrice { get; set; }
    public DateTimeOffset UpdatedAtUtc { get; set; } = DateTimeOffset.UtcNow;
}
