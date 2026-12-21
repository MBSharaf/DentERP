using Denttag.Application.Abstractions;
using Denttag.Application.Common;
using Denttag.Application.Doctors;
using Denttag.Application.Services;
using Denttag.Domain.Entities;
using Denttag.Domain.Exceptions;
using Denttag.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace Denttag.Infrastructure.Services;

public sealed class LabServiceCatalog(
    AppDbContext db,
    ITenantContext tenantContext,
    ILabCacheService cache) : ILabServiceCatalog
{
    private static readonly string[] ServiceCacheSegments =
    [
        LabCacheKeys.ServicesActive,
        LabCacheKeys.ServicesAll,
        LabCacheKeys.WorkflowsActive,
        LabCacheKeys.WorkflowsAll,
    ];

    public Task<IReadOnlyList<LabServiceDto>> ListAsync(bool includeInactive = false, CancellationToken ct = default)
    {
        var tenantId = tenantContext.GetRequiredTenantId();
        var segment = includeInactive ? LabCacheKeys.ServicesAll : LabCacheKeys.ServicesActive;
        return cache.GetOrCreateAsync<IReadOnlyList<LabServiceDto>>(
            tenantId,
            segment,
            TimeSpan.FromMinutes(5),
            async innerCt =>
            {
                var q = db.LabServices.AsNoTracking().Include(s => s.WorkflowTemplate).AsQueryable();
                if (!includeInactive) q = q.Where(s => s.IsActive);

                var items = await q
                    .OrderBy(s => s.SortOrder)
                    .ThenBy(s => s.NameAr)
                    .ToListAsync(innerCt);

                return items.Select(Map).ToList();
            },
            ct);
    }

    public async Task<LabServiceDto> CreateAsync(UpsertLabServiceRequest request, CancellationToken ct = default)
    {
        var tenantId = tenantContext.GetRequiredTenantId();
        if (string.IsNullOrWhiteSpace(request.NameAr))
            throw new DomainRuleException("Restoration service name is required.");
        if (request.DefaultPrice < 0m)
            throw new DomainRuleException("Service price cannot be negative.");

        var nameAr = request.NameAr.Trim();
        var nameEn = string.IsNullOrWhiteSpace(request.NameEn) ? nameAr : request.NameEn.Trim();

        WorkflowTemplate? wf = null;
        if (request.WorkflowTemplateId.HasValue)
        {
            wf = await db.WorkflowTemplates.AsNoTracking().FirstOrDefaultAsync(w => w.Id == request.WorkflowTemplateId.Value, ct)
                 ?? throw new NotFoundException(nameof(WorkflowTemplate), request.WorkflowTemplateId.Value);
        }

        var entity = new LabService
        {
            TenantId = tenantId,
            Code = string.IsNullOrWhiteSpace(request.Code) ? null : request.Code.Trim().ToUpperInvariant(),
            Category = string.IsNullOrWhiteSpace(request.Category) ? "تركيبات ثابتة" : request.Category.Trim(),
            NameAr = nameAr,
            NameEn = nameEn,
            NameFr = string.IsNullOrWhiteSpace(request.NameFr) ? null : request.NameFr.Trim(),
            Description = request.Description?.Trim(),
            Material = request.Material?.Trim(),
            UnitType = request.UnitType,
            DefaultPrice = decimal.Round(request.DefaultPrice, 5, MidpointRounding.AwayFromZero),
            EstimatedDays = Math.Max(1, request.EstimatedDays),
            DefaultStagesCsv = string.IsNullOrWhiteSpace(request.DefaultStagesCsv) ? "Design,Milling,Layering,Glazing,QC" : request.DefaultStagesCsv.Trim(),
            WorkflowTemplateId = wf?.Id,
            RequiredDepartmentsCsv = request.RequiredDepartmentsCsv?.Trim(),
            RequiresDoctorApproval = request.RequiresDoctorApproval,
            IsMockupService = request.IsMockupService,
            IsActive = request.IsActive,
            SortOrder = request.SortOrder,
        };

        db.LabServices.Add(entity);
        await db.SaveChangesAsync(ct);
        await cache.RemoveManyAsync(tenantId, ServiceCacheSegments, ct);
        entity.WorkflowTemplate = wf;
        return Map(entity);
    }

    public async Task<LabServiceDto> UpdateAsync(Guid id, UpsertLabServiceRequest request, CancellationToken ct = default)
    {
        if (request.DefaultPrice < 0m)
            throw new DomainRuleException("Service price cannot be negative.");

        var entity = await db.LabServices.FirstOrDefaultAsync(s => s.Id == id, ct)
                     ?? throw new NotFoundException(nameof(LabService), id);

        WorkflowTemplate? wf = null;
        if (request.WorkflowTemplateId.HasValue)
        {
            wf = await db.WorkflowTemplates.AsNoTracking().FirstOrDefaultAsync(w => w.Id == request.WorkflowTemplateId.Value, ct)
                 ?? throw new NotFoundException(nameof(WorkflowTemplate), request.WorkflowTemplateId.Value);
        }

        var nameAr = request.NameAr.Trim();
        entity.Code = string.IsNullOrWhiteSpace(request.Code) ? entity.Code : request.Code.Trim().ToUpperInvariant();
        entity.Category = string.IsNullOrWhiteSpace(request.Category) ? entity.Category : request.Category.Trim();
        entity.NameAr = nameAr;
        entity.NameEn = string.IsNullOrWhiteSpace(request.NameEn) ? nameAr : request.NameEn.Trim();
        entity.NameFr = string.IsNullOrWhiteSpace(request.NameFr) ? entity.NameFr : request.NameFr.Trim();
        entity.Description = request.Description?.Trim();
        entity.Material = request.Material?.Trim();
        entity.UnitType = request.UnitType;
        entity.DefaultPrice = decimal.Round(request.DefaultPrice, 5, MidpointRounding.AwayFromZero);
        entity.EstimatedDays = Math.Max(1, request.EstimatedDays);
        entity.DefaultStagesCsv = string.IsNullOrWhiteSpace(request.DefaultStagesCsv) ? "Design,Milling,Layering,Glazing,QC" : request.DefaultStagesCsv.Trim();
        entity.WorkflowTemplateId = request.WorkflowTemplateId;
        entity.RequiredDepartmentsCsv = request.RequiredDepartmentsCsv?.Trim();
        entity.RequiresDoctorApproval = request.RequiresDoctorApproval;
        entity.IsMockupService = request.IsMockupService;
        entity.IsActive = request.IsActive;
        entity.SortOrder = request.SortOrder;

        await db.SaveChangesAsync(ct);
        await cache.RemoveManyAsync(entity.TenantId, ServiceCacheSegments, ct);
        entity.WorkflowTemplate = wf;
        return Map(entity);
    }

    public async Task DeleteAsync(Guid id, CancellationToken ct = default)
    {
        var entity = await db.LabServices.FirstOrDefaultAsync(s => s.Id == id, ct)
                     ?? throw new NotFoundException(nameof(LabService), id);

        var isReferenced = await db.CaseItems.AnyAsync(ci => ci.LabServiceId == id, ct);
        if (isReferenced)
        {
            entity.IsActive = false;
        }
        else
        {
            db.LabServices.Remove(entity);
        }

        await db.SaveChangesAsync(ct);
        await cache.RemoveManyAsync(entity.TenantId, ServiceCacheSegments, ct);
    }

    private static LabServiceDto Map(LabService s) => new(
        s.Id,
        s.Category,
        s.NameAr,
        s.NameEn,
        s.UnitType,
        s.DefaultPrice,
        s.EstimatedDays,
        s.DefaultStagesCsv,
        s.IsMockupService,
        s.IsActive,
        s.SortOrder,
        s.Code,
        s.NameFr,
        s.Description,
        s.Material,
        s.WorkflowTemplateId,
        s.WorkflowTemplate?.NameAr,
        s.WorkflowTemplate?.NameEn,
        s.RequiredDepartmentsCsv,
        s.RequiresDoctorApproval);
}

public sealed class PriceResolver(AppDbContext db) : IPriceResolver
{
    public async Task<ResolvedPrice> ResolveUnitPriceAsync(Guid doctorId, Guid labServiceId, CancellationToken ct = default)
    {
        var defaultPrice = await db.LabServices.AsNoTracking()
            .Where(s => s.Id == labServiceId)
            .Select(s => (decimal?)s.DefaultPrice)
            .FirstOrDefaultAsync(ct)
            ?? throw new NotFoundException(nameof(LabService), labServiceId);

        var custom = await db.DoctorServicePrices.AsNoTracking()
            .Where(p => p.DoctorId == doctorId && p.LabServiceId == labServiceId)
            .Select(p => (decimal?)p.CustomPrice)
            .FirstOrDefaultAsync(ct);

        return custom.HasValue
            ? new ResolvedPrice(custom.Value, nameof(PriceSource.DoctorCustom))
            : new ResolvedPrice(defaultPrice, nameof(PriceSource.LabDefault));
    }

    public async Task<IReadOnlyDictionary<Guid, ResolvedPrice>> ResolveUnitPricesBatchAsync(
        Guid doctorId,
        IReadOnlyCollection<Guid> labServiceIds,
        CancellationToken ct = default)
    {
        if (labServiceIds.Count == 0)
            return new Dictionary<Guid, ResolvedPrice>();

        var distinctIds = labServiceIds.Distinct().ToList();
        var defaultPrices = await db.LabServices.AsNoTracking()
            .Where(s => distinctIds.Contains(s.Id))
            .Select(s => new { s.Id, s.DefaultPrice })
            .ToDictionaryAsync(s => s.Id, s => s.DefaultPrice, ct);

        foreach (var id in distinctIds)
        {
            if (!defaultPrices.ContainsKey(id))
                throw new NotFoundException(nameof(LabService), id);
        }

        var customPrices = await db.DoctorServicePrices.AsNoTracking()
            .Where(p => p.DoctorId == doctorId && distinctIds.Contains(p.LabServiceId))
            .Select(p => new { p.LabServiceId, p.CustomPrice })
            .ToDictionaryAsync(p => p.LabServiceId, p => p.CustomPrice, ct);

        var result = new Dictionary<Guid, ResolvedPrice>(distinctIds.Count);
        foreach (var id in distinctIds)
        {
            result[id] = customPrices.TryGetValue(id, out var customPrice)
                ? new ResolvedPrice(customPrice, nameof(PriceSource.DoctorCustom))
                : new ResolvedPrice(defaultPrices[id], nameof(PriceSource.LabDefault));
        }

        return result;
    }
}

public sealed class DoctorService(
    AppDbContext db,
    ITenantContext tenantContext) : IDoctorService
{
    public async Task<PagedResult<DoctorSummaryDto>> ListAsync(
        PagedQuery query,
        string? search,
        bool includeArchived = false,
        CancellationToken ct = default)
    {
        var q = db.Doctors.AsNoTracking().AsQueryable();
        if (!includeArchived) q = q.Where(d => !d.IsArchived);

        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim();
            q = q.Where(d =>
                d.FullNameAr.Contains(term) ||
                d.FullNameEn.Contains(term) ||
                d.Phone.Contains(term) ||
                (d.WhatsApp != null && d.WhatsApp.Contains(term)) ||
                d.Code.Contains(term) ||
                d.Clinics.Any(cl => !cl.IsArchived && (
                    cl.Name.Contains(term) ||
                    cl.Address.Contains(term) ||
                    cl.City.Contains(term) ||
                    cl.Governorate.Contains(term) ||
                    (cl.Phone != null && cl.Phone.Contains(term)))));
        }

        var total = await q.CountAsync(ct);
        if (total == 0)
            return PagedResult<DoctorSummaryDto>.Create([], query.NormalizedPage, query.NormalizedPageSize, 0);

        // Column-only SQL projection — skips Notes, SyndicateNumber, Email, RowVersion, etc.
        var doctors = await q
            .OrderBy(d => d.FullNameAr)
            .Skip(query.Skip)
            .Take(query.NormalizedPageSize)
            .Select(d => new
            {
                d.Id,
                d.Code,
                d.FullNameAr,
                d.FullNameEn,
                d.Phone,
                d.WhatsApp,
                d.OpeningBalance,
                d.DefaultDiscountPercent,
                d.IsArchived,
                Clinics = d.Clinics
                    .Where(c => !c.IsArchived)
                    .OrderByDescending(c => c.IsDefault)
                    .ThenBy(c => c.Name)
                    .Select(c => new DoctorClinicDto(c.Id, c.Name, c.Governorate, c.City, c.Address, c.Phone, c.IsDefault))
                    .ToList(),
            })
            .AsSplitQuery()
            .ToListAsync(ct);

        var ids = doctors.Select(d => d.Id).ToList();
        var caseStats = ids.Count == 0
            ? new Dictionary<Guid, (int Total, int Active, int Uninvoiced)>()
            : await db.DentalCases.AsNoTracking()
                .Where(c => ids.Contains(c.DoctorId) && c.Status != CaseStatus.Cancelled)
                .GroupBy(c => c.DoctorId)
                .Select(g => new
                {
                    DoctorId = g.Key,
                    Total = g.Count(),
                    Active = g.Count(c => c.Status == CaseStatus.Received || c.Status == CaseStatus.InProduction || c.Status == CaseStatus.ReadyForDelivery),
                    Uninvoiced = g.Count(c => c.InvoiceId == null),
                })
                .ToDictionaryAsync(x => x.DoctorId, x => (x.Total, x.Active, x.Uninvoiced), ct);

        var invoiceBalances = ids.Count == 0
            ? new Dictionary<Guid, decimal>()
            : await db.Invoices.AsNoTracking()
                .Where(i => ids.Contains(i.DoctorId) && i.Status != InvoiceStatus.Voided && i.Status != InvoiceStatus.Draft)
                .GroupBy(i => i.DoctorId)
                .Select(g => new { DoctorId = g.Key, Balance = g.Sum(i => i.BalanceDue) })
                .ToDictionaryAsync(x => x.DoctorId, x => x.Balance, ct);

        var items = doctors.Select(d =>
        {
            var clinic = d.Clinics.FirstOrDefault();
            var hasStats = caseStats.TryGetValue(d.Id, out var st);
            invoiceBalances.TryGetValue(d.Id, out var invBal);

            return new DoctorSummaryDto(
                d.Id,
                d.Code,
                d.FullNameAr,
                d.FullNameEn,
                d.Phone,
                d.WhatsApp,
                clinic?.Name,
                clinic?.Address,
                d.Clinics,
                d.OpeningBalance,
                d.DefaultDiscountPercent,
                d.IsArchived,
                hasStats ? st.Total : 0,
                hasStats ? st.Active : 0,
                hasStats ? st.Uninvoiced : 0,
                decimal.Round(d.OpeningBalance + invBal, 5, MidpointRounding.AwayFromZero));
        }).ToList();

        return PagedResult<DoctorSummaryDto>.Create(items, query.NormalizedPage, query.NormalizedPageSize, total);
    }

    public async Task<DoctorDetailDto> GetByIdAsync(Guid id, CancellationToken ct = default)
    {
        var doctor = await db.Doctors.AsNoTracking()
                         .Include(d => d.Clinics)
                         .FirstOrDefaultAsync(d => d.Id == id, ct)
                     ?? throw new NotFoundException(nameof(Doctor), id);

        var priceList = await GetPriceListAsync(id, ct);
        return MapDetail(doctor, priceList);
    }

    public async Task<DoctorDetailDto> GetByCodeAsync(string code, CancellationToken ct = default)
    {
        var normalized = (code ?? string.Empty).Trim().ToUpperInvariant();
        if (string.IsNullOrWhiteSpace(normalized))
            throw new DomainRuleException("كود الدكتور مطلوب للبحث.", "doctor_code_required");

        var doctor = await db.Doctors.AsNoTracking()
                         .Include(d => d.Clinics)
                         .FirstOrDefaultAsync(d => d.Code.ToUpper() == normalized, ct)
                     ?? throw new NotFoundException(nameof(Doctor), normalized);

        var priceList = await GetPriceListAsync(doctor.Id, ct);
        return MapDetail(doctor, priceList);
    }

    public async Task<DoctorDetailDto> CreateAsync(UpsertDoctorRequest request, CancellationToken ct = default)
    {
        var tenantId = tenantContext.GetRequiredTenantId();
        if (string.IsNullOrWhiteSpace(request.FullNameAr) && string.IsNullOrWhiteSpace(request.FullNameEn))
            throw new DomainRuleException("Doctor name is required.");

        string doctorCode;
        if (!string.IsNullOrWhiteSpace(request.Code))
        {
            doctorCode = request.Code.Trim().ToUpperInvariant();
            if (doctorCode.Length > 32)
                throw new DomainRuleException("كود الدكتور يجب ألا يتجاوز 32 حرفاً.", "doctor_code_too_long");
            var duplicate = await db.Doctors.IgnoreQueryFilters()
                .AnyAsync(d => d.TenantId == tenantId && d.Code == doctorCode, ct);
            if (duplicate)
                throw new ConflictException($"كود الدكتور «{doctorCode}» مستخدم بالفعل لدكتور آخر.", "duplicate_doctor_code");
        }
        else
        {
            var seq = await db.Doctors.IgnoreQueryFilters().CountAsync(d => d.TenantId == tenantId, ct) + 1;
            doctorCode = $"DR-{seq:D4}";
            while (await db.Doctors.IgnoreQueryFilters().AnyAsync(d => d.TenantId == tenantId && d.Code == doctorCode, ct))
            {
                seq++;
                doctorCode = $"DR-{seq:D4}";
            }
        }

        var arName = string.IsNullOrWhiteSpace(request.FullNameAr) ? request.FullNameEn!.Trim() : request.FullNameAr.Trim();
        var enName = string.IsNullOrWhiteSpace(request.FullNameEn) ? arName : request.FullNameEn.Trim();

        var doctor = new Doctor
        {
            TenantId = tenantId,
            Code = doctorCode,
            FullNameAr = arName,
            FullNameEn = enName,
            Phone = request.Phone.Trim(),
            WhatsApp = request.WhatsApp?.Trim() ?? request.Phone.Trim(),
            Email = request.Email?.Trim(),
            SyndicateNumber = request.SyndicateNumber?.Trim(),
            OpeningBalance = decimal.Round(request.OpeningBalance, 5, MidpointRounding.AwayFromZero),
            CreditLimit = request.CreditLimit,
            DefaultDiscountPercent = Math.Clamp(request.DefaultDiscountPercent, 0m, 100m),
            Notes = request.Notes?.Trim(),
            IsArchived = request.IsArchived,
        };

        if (!string.IsNullOrWhiteSpace(request.InitialClinicAddress) || !string.IsNullOrWhiteSpace(request.InitialClinicName))
        {
            doctor.Clinics.Add(new DoctorClinic
            {
                TenantId = tenantId,
                Name = string.IsNullOrWhiteSpace(request.InitialClinicName) ? $"عيادة {doctor.FullNameAr}" : request.InitialClinicName.Trim(),
                Governorate = request.InitialClinicGovernorate?.Trim() ?? "القاهرة",
                City = request.InitialClinicCity?.Trim() ?? string.Empty,
                Address = request.InitialClinicAddress?.Trim() ?? string.Empty,
                Phone = doctor.Phone,
                IsDefault = true,
            });
        }

        db.Doctors.Add(doctor);
        await db.SaveChangesAsync(ct);

        return await GetByIdAsync(doctor.Id, ct);
    }

    public async Task<DoctorDetailDto> UpdateAsync(Guid id, UpsertDoctorRequest request, CancellationToken ct = default)
    {
        var doctor = await db.Doctors.Include(d => d.Clinics).FirstOrDefaultAsync(d => d.Id == id, ct)
                     ?? throw new NotFoundException(nameof(Doctor), id);

        if (!string.IsNullOrWhiteSpace(request.Code))
        {
            var nextCode = request.Code.Trim().ToUpperInvariant();
            if (nextCode.Length > 32)
                throw new DomainRuleException("كود الدكتور يجب ألا يتجاوز 32 حرفاً.", "doctor_code_too_long");
            if (!string.Equals(nextCode, doctor.Code, StringComparison.OrdinalIgnoreCase))
            {
                var duplicate = await db.Doctors.IgnoreQueryFilters()
                    .AnyAsync(d => d.TenantId == doctor.TenantId && d.Id != doctor.Id && d.Code == nextCode, ct);
                if (duplicate)
                    throw new ConflictException($"كود الدكتور «{nextCode}» مستخدم بالفعل لدكتور آخر.", "duplicate_doctor_code");
                doctor.Code = nextCode;
            }
        }

        var arName = string.IsNullOrWhiteSpace(request.FullNameAr) ? (request.FullNameEn ?? doctor.FullNameAr).Trim() : request.FullNameAr.Trim();
        doctor.FullNameAr = arName;
        doctor.FullNameEn = string.IsNullOrWhiteSpace(request.FullNameEn) ? arName : request.FullNameEn.Trim();
        doctor.Phone = request.Phone.Trim();
        doctor.WhatsApp = request.WhatsApp?.Trim();
        doctor.Email = request.Email?.Trim();
        doctor.SyndicateNumber = request.SyndicateNumber?.Trim();
        doctor.OpeningBalance = decimal.Round(request.OpeningBalance, 5, MidpointRounding.AwayFromZero);
        doctor.CreditLimit = request.CreditLimit;
        doctor.DefaultDiscountPercent = Math.Clamp(request.DefaultDiscountPercent, 0m, 100m);
        doctor.Notes = request.Notes?.Trim();
        doctor.IsArchived = request.IsArchived;

        await db.SaveChangesAsync(ct);
        var prices = await GetPriceListAsync(id, ct);
        return MapDetail(doctor, prices);
    }

    public async Task DeleteAsync(Guid id, CancellationToken ct = default)
    {
        var doctor = await db.Doctors.FirstOrDefaultAsync(d => d.Id == id, ct)
                     ?? throw new NotFoundException(nameof(Doctor), id);
        doctor.IsDeleted = true;
        doctor.DeletedAtUtc = DateTimeOffset.UtcNow;
        await db.SaveChangesAsync(ct);
    }

    public async Task<DoctorClinicDto> AddClinicAsync(Guid doctorId, UpsertDoctorClinicRequest request, CancellationToken ct = default)
    {
        var tenantId = tenantContext.GetRequiredTenantId();
        var doctor = await db.Doctors.Include(d => d.Clinics).FirstOrDefaultAsync(d => d.Id == doctorId, ct)
                     ?? throw new NotFoundException(nameof(Doctor), doctorId);

        var activeClinics = doctor.Clinics.Where(c => !c.IsArchived).ToList();
        if (request.IsDefault)
        {
            foreach (var c in activeClinics) c.IsDefault = false;
        }

        var clinic = new DoctorClinic
        {
            TenantId = tenantId,
            DoctorId = doctorId,
            Name = request.Name.Trim(),
            Governorate = request.Governorate.Trim(),
            City = request.City.Trim(),
            Address = request.Address.Trim(),
            Phone = request.Phone?.Trim(),
            IsDefault = request.IsDefault || activeClinics.Count == 0,
        };

        db.DoctorClinics.Add(clinic);
        await db.SaveChangesAsync(ct);
        return new DoctorClinicDto(clinic.Id, clinic.Name, clinic.Governorate, clinic.City, clinic.Address, clinic.Phone, clinic.IsDefault);
    }

    /// <summary>
    /// Archives the branch rather than deleting it, so cases registered on it keep its name.
    /// The doctor keeps at least one branch, and a main one: removing the main branch promotes another.
    /// </summary>
    public async Task DeleteClinicAsync(Guid doctorId, Guid clinicId, CancellationToken ct = default)
    {
        var active = await db.DoctorClinics
            .Where(c => c.DoctorId == doctorId && !c.IsArchived)
            .ToListAsync(ct);
        var clinic = active.FirstOrDefault(c => c.Id == clinicId)
                     ?? throw new NotFoundException(nameof(DoctorClinic), clinicId);
        if (active.Count == 1)
            throw new DomainRuleException("لازم يفضل للدكتور فرع واحد على الأقل.", "last_clinic");

        clinic.IsArchived = true;
        clinic.ArchivedAtUtc = DateTimeOffset.UtcNow;
        if (clinic.IsDefault)
        {
            clinic.IsDefault = false;
            active.Where(c => c.Id != clinic.Id).OrderBy(c => c.Name).First().IsDefault = true;
        }

        await db.SaveChangesAsync(ct);
    }

    public async Task<IReadOnlyList<DoctorServicePriceDto>> GetPriceListAsync(Guid doctorId, CancellationToken ct = default)
    {
        if (!await db.Doctors.AnyAsync(d => d.Id == doctorId, ct))
            throw new NotFoundException(nameof(Doctor), doctorId);

        var services = await db.LabServices.AsNoTracking()
            .Where(s => s.IsActive)
            .OrderBy(s => s.SortOrder)
            .ToListAsync(ct);

        var overrides = await db.DoctorServicePrices.AsNoTracking()
            .Where(p => p.DoctorId == doctorId)
            .ToDictionaryAsync(p => p.LabServiceId, p => p.CustomPrice, ct);

        return services.Select(s =>
        {
            var hasOverride = overrides.TryGetValue(s.Id, out var custom);
            return new DoctorServicePriceDto(
                s.Id,
                s.NameAr,
                s.NameEn,
                s.DefaultPrice,
                hasOverride ? custom : null,
                hasOverride ? custom : s.DefaultPrice);
        }).ToList();
    }

    public async Task<IReadOnlyList<DoctorServicePriceDto>> SetPriceListAsync(
        Guid doctorId,
        SetDoctorPricesRequest request,
        CancellationToken ct = default)
    {
        var tenantId = tenantContext.GetRequiredTenantId();
        if (!await db.Doctors.AnyAsync(d => d.Id == doctorId, ct))
            throw new NotFoundException(nameof(Doctor), doctorId);

        var existing = await db.DoctorServicePrices
            .Where(p => p.DoctorId == doctorId)
            .ToDictionaryAsync(p => p.LabServiceId, ct);

        foreach (var item in request.Prices)
        {
            if (item.CustomPrice is null)
            {
                if (existing.TryGetValue(item.LabServiceId, out var toRemove))
                    db.DoctorServicePrices.Remove(toRemove);
                continue;
            }

            if (item.CustomPrice.Value < 0m)
                throw new DomainRuleException("Custom service price cannot be negative.");

            var rounded = decimal.Round(item.CustomPrice.Value, 5, MidpointRounding.AwayFromZero);
            if (existing.TryGetValue(item.LabServiceId, out var current))
            {
                current.CustomPrice = rounded;
                current.UpdatedAtUtc = DateTimeOffset.UtcNow;
            }
            else
            {
                db.DoctorServicePrices.Add(new DoctorServicePrice
                {
                    TenantId = tenantId,
                    DoctorId = doctorId,
                    LabServiceId = item.LabServiceId,
                    CustomPrice = rounded,
                    UpdatedAtUtc = DateTimeOffset.UtcNow,
                });
            }
        }

        await db.SaveChangesAsync(ct);
        return await GetPriceListAsync(doctorId, ct);
    }

    private static DoctorDetailDto MapDetail(Doctor d, IReadOnlyList<DoctorServicePriceDto> prices) => new(
        d.Id,
        d.Code,
        d.FullNameAr,
        d.FullNameEn,
        d.Phone,
        d.WhatsApp,
        d.Email,
        d.SyndicateNumber,
        d.OpeningBalance,
        d.CreditLimit,
        d.DefaultDiscountPercent,
        d.Notes,
        d.IsArchived,
        d.Clinics.Where(c => !c.IsArchived).OrderByDescending(c => c.IsDefault).Select(c => new DoctorClinicDto(c.Id, c.Name, c.Governorate, c.City, c.Address, c.Phone, c.IsDefault)).ToList(),
        prices);
}
