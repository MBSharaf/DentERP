using System.Text.Json;
using Denttag.Application.Abstractions;
using Denttag.Application.Cases;
using Denttag.Application.Common;
using Denttag.Application.Doctors;
using Denttag.Application.Platform;
using Denttag.Domain.Entities;
using Denttag.Domain.Enums;
using Denttag.Domain.Exceptions;
using Denttag.Domain.Rules;
using Denttag.Infrastructure.Identity;
using Denttag.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace Denttag.Infrastructure.Services;

public sealed class CaseService(
    AppDbContext db,
    ITenantContext tenantContext,
    ICurrentUser currentUser,
    IPriceResolver priceResolver,
    INotificationService notifications,
    ITenantSequenceGenerator sequences,
    ILabCacheService cache) : ICaseService
{
    private static readonly JsonSerializerOptions JsonOpts = new(JsonSerializerDefaults.Web);

    private bool ShowMoney =>
        currentUser.CanViewPrices &&
        currentUser.Role != AppRoles.Technician &&
        currentUser.Role != AppRoles.Courier;

    public async Task<PagedResult<CaseSummaryDto>> ListAsync(CaseFilterQuery query, CancellationToken ct = default)
    {
        var q = db.DentalCases.AsNoTracking().AsQueryable();

        // Enforce strict per-technician visibility scope (assigned cases + explicitly assigned Remakes)
        var userScope = await ResolveCurrentUserScopeAsync(ct);
        if (userScope is not null && userScope.RestrictToOwnCases)
        {
            var uid = userScope.UserId;
            q = q.Where(c => c.Stages.Any(s => s.AssignedTechnicianId == uid));
        }

        if (!string.IsNullOrWhiteSpace(query.Q))
        {
            var term = query.Q.Trim();
            q = q.Where(c =>
                c.CaseNumber.Contains(term) ||
                c.PatientName.Contains(term) ||
                (c.Doctor != null && (c.Doctor.Code.Contains(term) || c.Doctor.FullNameAr.Contains(term) || c.Doctor.FullNameEn.Contains(term) || c.Doctor.Phone.Contains(term))));
        }

        if (query.DoctorId.HasValue) q = q.Where(c => c.DoctorId == query.DoctorId.Value);
        if (query.Status.HasValue) q = q.Where(c => c.Status == query.Status.Value);
        if (query.UrgentOnly) q = q.Where(c => c.IsUrgent);
        if (query.FromDate.HasValue) q = q.Where(c => c.CreatedAtUtc >= query.FromDate.Value);
        if (query.ToDate.HasValue) q = q.Where(c => c.CreatedAtUtc <= query.ToDate.Value);
        if (!string.IsNullOrWhiteSpace(query.Shade))
            q = q.Where(c => c.Items.Any(i => i.Shade == query.Shade));
        if (query.Stage.HasValue)
            q = q.Where(c => c.Stages.Any(s => s.Stage == query.Stage.Value && s.Status != StageStatus.Completed && s.Status != StageStatus.Skipped));
        if (query.AssignedTechnicianId.HasValue)
            q = q.Where(c => c.Stages.Any(s => s.AssignedTechnicianId == query.AssignedTechnicianId.Value));
        if (query.OverdueOnly)
        {
            var now = DateTimeOffset.UtcNow;
            q = q.Where(c => c.DueDateUtc < now && c.Status != CaseStatus.Delivered && c.Status != CaseStatus.Completed && c.Status != CaseStatus.Cancelled);
        }

        if (string.Equals(query.BillingState, "uninvoiced", StringComparison.OrdinalIgnoreCase))
            q = q.Where(c => c.InvoiceId == null && c.Status != CaseStatus.Cancelled);
        else if (string.Equals(query.BillingState, "invoiced", StringComparison.OrdinalIgnoreCase))
            q = q.Where(c => c.InvoiceId != null);

        // Execute Count and Skip/Take strictly inside SQL Server with column-only projection
        // (avoids hydrating huge ShadeDiagramImageBase64, WorkflowSnapshotJson, and full Attachment rows!)
        var total = await q.CountAsync(ct);
        if (total == 0)
            return PagedResult<CaseSummaryDto>.Create([], query.NormalizedPage, query.NormalizedPageSize, 0);

        var showMoney = ShowMoney;
        var pageRows = await q
            .OrderByDescending(c => c.CreatedAtUtc)
            .Skip(query.Skip)
            .Take(query.NormalizedPageSize)
            .Select(c => new
            {
                c.Id,
                c.CaseNumber,
                c.DoctorId,
                DoctorCode = c.Doctor != null ? c.Doctor.Code : null,
                DoctorNameAr = c.Doctor != null ? c.Doctor.FullNameAr : string.Empty,
                DoctorNameEn = c.Doctor != null ? c.Doctor.FullNameEn : string.Empty,
                ClinicName = c.Clinic != null ? c.Clinic.Name : null,
                c.PatientName,
                c.Status,
                c.IsUrgent,
                c.IsMockup,
                c.HasTryIn,
                c.TryInStatus,
                c.TryInSentAtUtc,
                c.TryInReturnedAtUtc,
                c.ParentCaseId,
                c.OriginalResponsibleTechnicianName,
                c.DueDateUtc,
                c.CreatedAtUtc,
                c.TotalAmount,
                c.InvoiceId,
                InvoiceNumber = c.Invoice != null ? c.Invoice.InvoiceNumber : null,
                AttachmentCount = c.Attachments.Count,
                c.CurrentDepartmentId,
                c.CurrentDepartmentName,
                c.CurrentStageCode,
                c.CurrentStageNameAr,
                c.CurrentStageNameEn,
                c.IsOnHold,
                Items = c.Items.Select(i => new
                {
                    i.CategorySnapshot,
                    i.ServiceNameSnapshotAr,
                    i.ServiceNameSnapshotEn,
                    i.ToothNumbersCsv,
                    i.UnitCount,
                    i.Shade,
                }).ToList(),
                Stages = c.Stages.Select(s => new
                {
                    s.Id,
                    s.Stage,
                    s.StageCode,
                    s.SortOrder,
                    s.Status,
                    s.AssignedTechnicianId,
                    s.AssignedTechnicianName,
                    s.DepartmentId,
                    s.DepartmentName,
                    s.StageNameAr,
                    s.StageNameEn,
                }).ToList(),
            })
            .AsSplitQuery()
            .ToListAsync(ct);

        var pageItems = pageRows.Select(c =>
        {
            var primary = c.Items.FirstOrDefault();
            var activeStage = c.Stages.OrderBy(s => s.SortOrder)
                .FirstOrDefault(s => s.Status is StageStatus.InProgress or StageStatus.RevisionRequired or StageStatus.NotStarted)
                ?? c.Stages.OrderByDescending(s => s.SortOrder).FirstOrDefault();
            var doneCount = c.Stages.Count(s => s.Status is StageStatus.Completed or StageStatus.Skipped);
            var progress = c.Stages.Count == 0 ? 0 : (int)Math.Round(doneCount * 100.0 / c.Stages.Count);

            return new CaseSummaryDto(
                c.Id,
                c.CaseNumber,
                c.DoctorId,
                c.DoctorNameAr,
                c.DoctorNameEn,
                c.ClinicName,
                c.PatientName,
                primary?.CategorySnapshot ?? string.Empty,
                primary?.ServiceNameSnapshotAr ?? string.Empty,
                primary?.ServiceNameSnapshotEn ?? string.Empty,
                string.Join(" | ", c.Items.Select(i => i.ToothNumbersCsv).Where(s => !string.IsNullOrEmpty(s))),
                c.Items.Sum(i => i.UnitCount),
                primary?.Shade ?? "A2",
                c.Status,
                activeStage?.Stage,
                activeStage?.Id,
                activeStage?.AssignedTechnicianId,
                activeStage?.AssignedTechnicianName,
                progress,
                c.IsUrgent,
                c.IsMockup,
                c.ParentCaseId.HasValue || c.Status == CaseStatus.Remake,
                c.OriginalResponsibleTechnicianName,
                c.DueDateUtc,
                c.CreatedAtUtc,
                showMoney ? c.TotalAmount : null,
                c.InvoiceId,
                c.InvoiceNumber,
                c.AttachmentCount,
                c.CurrentDepartmentId ?? activeStage?.DepartmentId,
                c.CurrentDepartmentName ?? activeStage?.DepartmentName,
                c.CurrentStageNameAr ?? (string.IsNullOrWhiteSpace(activeStage?.StageNameAr) ? null : activeStage.StageNameAr),
                c.CurrentStageNameEn ?? (string.IsNullOrWhiteSpace(activeStage?.StageNameEn) ? null : activeStage.StageNameEn),
                c.IsOnHold,
                !string.IsNullOrWhiteSpace(activeStage?.StageCode)
                    ? activeStage.StageCode
                    : !string.IsNullOrWhiteSpace(c.CurrentStageCode)
                        ? c.CurrentStageCode
                        : activeStage?.Stage.ToString().ToLowerInvariant(),
                c.DoctorCode,
                c.HasTryIn,
                c.TryInStatus,
                c.TryInSentAtUtc,
                c.TryInReturnedAtUtc);
        }).ToList();

        return PagedResult<CaseSummaryDto>.Create(pageItems, query.NormalizedPage, query.NormalizedPageSize, total);
    }

    public async Task<CaseDetailDto> GetByNumberAsync(string caseNumber, CancellationToken ct = default)
    {
        var raw = (caseNumber ?? string.Empty).Trim();
        if (raw.StartsWith("DENTTAG:CASE:", StringComparison.OrdinalIgnoreCase))
            raw = raw["DENTTAG:CASE:".Length..].Trim();

        if (string.IsNullOrWhiteSpace(raw))
            throw new DomainRuleException("Case number or QR code is required.", "case_number_required");

        var entity = await db.DentalCases.AsNoTracking()
                         .Include(c => c.Doctor).ThenInclude(d => d!.Clinics)
                         .Include(c => c.Clinic)
                         .Include(c => c.Invoice)
                         .Include(c => c.Items)
                         .Include(c => c.Stages)
                         .Include(c => c.Attachments)
                         .Include(c => c.History)
                         .Include(c => c.TryInLogs)
                         .AsSplitQuery()
                         .FirstOrDefaultAsync(c => c.CaseNumber == raw, ct)
                     ?? throw new NotFoundException(nameof(DentalCase), raw);

        var userScope = await ResolveCurrentUserScopeAsync(ct);
        if (userScope is not null && userScope.RestrictToOwnCases)
        {
            var isAssigned = entity.Stages.Any(s => s.AssignedTechnicianId == userScope.UserId);
            if (!isAssigned)
                throw new NotFoundException(nameof(DentalCase), raw);
        }

        string? parentCaseNumber = null;
        if (entity.ParentCaseId.HasValue)
        {
            parentCaseNumber = await db.DentalCases.AsNoTracking()
                .Where(p => p.Id == entity.ParentCaseId.Value)
                .Select(p => p.CaseNumber)
                .FirstOrDefaultAsync(ct);
        }

        return MapDetail(entity, parentCaseNumber);
    }

    public async Task<CaseDetailDto> GetByIdAsync(Guid id, CancellationToken ct = default)
    {
        var entity = await db.DentalCases.AsNoTracking()
                         .Include(c => c.Doctor).ThenInclude(d => d!.Clinics)
                         .Include(c => c.Clinic)
                         .Include(c => c.Invoice)
                         .Include(c => c.Items)
                         .Include(c => c.Stages)
                         .Include(c => c.Attachments)
                         .Include(c => c.History)
                         .Include(c => c.TryInLogs)
                         .AsSplitQuery()
                         .FirstOrDefaultAsync(c => c.Id == id, ct)
                     ?? throw new NotFoundException(nameof(DentalCase), id);

        var userScope = await ResolveCurrentUserScopeAsync(ct);
        if (userScope is not null && userScope.RestrictToOwnCases)
        {
            var isAssigned = entity.Stages.Any(s => s.AssignedTechnicianId == userScope.UserId);
            if (!isAssigned)
                throw new NotFoundException(nameof(DentalCase), id);
        }

        string? parentCaseNumber = null;
        if (entity.ParentCaseId.HasValue)
        {
            parentCaseNumber = await db.DentalCases.AsNoTracking()
                .Where(p => p.Id == entity.ParentCaseId.Value)
                .Select(p => p.CaseNumber)
                .FirstOrDefaultAsync(ct);
        }

        return MapDetail(entity, parentCaseNumber);
    }

    public async Task<CaseDetailDto> CreateAsync(CreateCaseRequest request, CancellationToken ct = default)
    {
        var tenantId = tenantContext.GetRequiredTenantId();
        if (string.IsNullOrWhiteSpace(request.PatientName))
            throw new DomainRuleException("Patient name is required.", "patient_required");
        if (request.Items is null || request.Items.Count == 0)
            throw new DomainRuleException("At least one restoration line is required.", "items_required");

        var doctor = await db.Doctors.Include(d => d.Clinics).FirstOrDefaultAsync(d => d.Id == request.DoctorId, ct)
                     ?? throw new NotFoundException(nameof(Doctor), request.DoctorId);
        var clinic = PickClinic(doctor, request.ClinicId);

        var (seq, casePrefix) = await sequences.NextCaseAsync(tenantId, ct);
        var caseNumber = $"{casePrefix}-{DateTimeOffset.UtcNow.Year}-{seq:D5}";

        var (items, primaryService, priceOverridden) = await BuildNewCaseItemsAsync(tenantId, doctor.Id, request, ct);
        var initialTech = await FindAssignableTechnicianAsync(tenantId, request.InitialTechnicianId, ct);
        var plan = await BuildStagePlanAsync(tenantId, request, primaryService, initialTech, ct);

        var entity = NewDentalCase(tenantId, caseNumber, request, doctor, clinic, primaryService, items, plan, initialTech, priceOverridden);
        db.DentalCases.Add(entity);
        await db.SaveChangesAsync(ct);
        await cache.InvalidateDashboardAsync(tenantId, ct);
        await cache.RemoveManyAsync(tenantId, [LabCacheKeys.DepartmentsActive, LabCacheKeys.DepartmentsAll], ct);

        if (initialTech is not null)
            await NotifyAssignedTechnicianAsync(tenantId, initialTech, entity, items, ct);

        return await GetByIdAsync(entity.Id, ct);
    }

    private const string DefaultShade = "A2";
    private const int DefaultTurnaroundDays = 3;

    /// <summary>The stages a new case gets, and the workflow they came from when there is one.</summary>
    private sealed record StagePlan(List<CaseStage> Stages, WorkflowTemplate? Workflow, string? WorkflowSnapshotJson);

    private static DoctorClinic? PickClinic(Doctor doctor, Guid? clinicId)
    {
        if (clinicId is not { } id)
            return doctor.Clinics.FirstOrDefault(c => c.IsDefault) ?? doctor.Clinics.FirstOrDefault();
        return doctor.Clinics.FirstOrDefault(c => c.Id == id)
               ?? throw new NotFoundException(nameof(DoctorClinic), id);
    }

    /// <summary>Prices every restoration with two queries for the whole case, never one per line.</summary>
    private async Task<(List<CaseItem> Items, LabService? PrimaryService, bool PriceOverridden)> BuildNewCaseItemsAsync(
        Guid tenantId, Guid doctorId, CreateCaseRequest request, CancellationToken ct)
    {
        var mockupService = request.IsMockup
            ? await db.LabServices.AsNoTracking().FirstOrDefaultAsync(s => s.IsMockupService && s.IsActive, ct)
            : null;
        Guid ServiceFor(CaseItemInput input) => mockupService?.Id ?? input.LabServiceId;

        var serviceIds = request.Items.Select(ServiceFor).Distinct().ToList();
        var servicesById = await LoadServicesAsync(serviceIds, ct);
        var resolvedPrices = await priceResolver.ResolveUnitPricesBatchAsync(doctorId, serviceIds, ct);

        var items = new List<CaseItem>();
        var priceOverridden = false;
        foreach (var input in request.Items)
        {
            var service = servicesById[ServiceFor(input)];
            var (unitPrice, source) = input.ManualUnitPriceOverride is { } manual
                ? (ManualPrice(manual), PriceSource.ManualOverride)
                : ResolvedPriceFor(resolvedPrices[service.Id]);
            priceOverridden |= source == PriceSource.ManualOverride;
            items.Add(NewCaseItem(tenantId, null, service, input, unitPrice, source));
        }
        return (items, items.Count > 0 ? servicesById[ServiceFor(request.Items[0])] : null, priceOverridden);
    }

    private async Task<Dictionary<Guid, LabService>> LoadServicesAsync(IReadOnlyCollection<Guid> serviceIds, CancellationToken ct)
    {
        var servicesById = await db.LabServices.AsNoTracking()
            .Where(s => serviceIds.Contains(s.Id))
            .ToDictionaryAsync(s => s.Id, ct);
        var missing = serviceIds.FirstOrDefault(id => !servicesById.ContainsKey(id));
        if (missing != Guid.Empty)
            throw new NotFoundException(nameof(LabService), missing);
        return servicesById;
    }

    private decimal ManualPrice(decimal requested)
    {
        if (currentUser.Role is not (AppRoles.LabOwner or AppRoles.LabManager))
            throw new DomainRuleException("Only Lab Owner or Manager can manually override unit prices.", "price_override_denied");
        if (requested < 0m)
            throw new DomainRuleException("Unit price cannot be negative.");
        return decimal.Round(requested, 5, MidpointRounding.AwayFromZero);
    }

    private static (decimal UnitPrice, PriceSource Source) ResolvedPriceFor(ResolvedPrice resolved) =>
        (resolved.UnitPrice, resolved.Source == nameof(PriceSource.DoctorCustom) ? PriceSource.DoctorCustom : PriceSource.LabDefault);

    /// <summary>One restoration line: teeth validated for the service's unit type, units counted, price snapshotted.</summary>
    private static CaseItem NewCaseItem(
        Guid tenantId, Guid? caseId, LabService service, CaseItemInput input, decimal unitPrice, PriceSource source)
    {
        var validTeeth = FdiToothValidator.ParseAndValidate(input.ToothNumbersCsv, service.UnitType);
        var units = CasePricingCalculator.ComputeUnitCount(service.UnitType, validTeeth, input.ExplicitUnits);
        var item = new CaseItem
        {
            TenantId = tenantId,
            LabServiceId = service.Id,
            CategorySnapshot = service.Category,
            MaterialSnapshot = service.Material ?? service.Category,
            ServiceNameSnapshotAr = service.NameAr,
            ServiceNameSnapshotEn = service.NameEn,
            ToothNumbersCsv = FdiToothValidator.FormatCsv(validTeeth),
            UnitCount = units,
            Shade = string.IsNullOrWhiteSpace(input.Shade) ? DefaultShade : input.Shade.Trim().ToUpperInvariant(),
            ShadeNotes = input.ShadeNotes?.Trim(),
            OdontogramJson = string.IsNullOrWhiteSpace(input.OdontogramJson) ? null : input.OdontogramJson.Trim(),
        };
        if (caseId is { } id) item.CaseId = id;
        SetPrice(item, unitPrice, source);
        return item;
    }

    private async Task<AppUser?> FindAssignableTechnicianAsync(Guid tenantId, Guid? technicianId, CancellationToken ct)
    {
        if (technicianId is not { } id || id == Guid.Empty) return null;
        return await db.Users.AsNoTracking()
            .FirstOrDefaultAsync(u => u.Id == id && u.TenantId == tenantId && u.IsActive, ct);
    }

    /// <summary>
    /// Stages come from, in order: a dynamic workflow (asked for, or linked to the main service when no stages
    /// were picked), the lab's own stage codes, or the classic stage list. The first stage goes to the technician
    /// chosen at intake, if any.
    /// </summary>
    private async Task<StagePlan> BuildStagePlanAsync(
        Guid tenantId, CreateCaseRequest request, LabService? primaryService, AppUser? initialTech, CancellationToken ct)
    {
        var workflow = await ResolveWorkflowAsync(request, primaryService, ct);
        StagePlan plan;
        if (workflow is { Stages.Count: > 0 })
            plan = new StagePlan(WorkflowStages(tenantId, workflow), workflow, WorkflowSnapshot(workflow));
        else if (!request.IsMockup && request.StageCodes is { Count: > 0 })
            plan = new StagePlan(await LabCodeStagesAsync(tenantId, request.StageCodes, ct), null, null);
        else
            plan = new StagePlan(ClassicStages(tenantId, request), null, null);

        AssignFirstStage(plan.Stages, initialTech);
        return plan;
    }

    private async Task<WorkflowTemplate?> ResolveWorkflowAsync(CreateCaseRequest request, LabService? primaryService, CancellationToken ct)
    {
        if (request.IsMockup) return null;
        var hasExplicitStages = request.StageCodes is { Count: > 0 } || request.Stages is { Count: > 0 };
        var workflowId = request.WorkflowTemplateId ?? (!hasExplicitStages ? primaryService?.WorkflowTemplateId : null);
        if (workflowId is not { } id) return null;
        return await db.WorkflowTemplates.AsNoTracking()
            .Include(w => w.Stages)
            .FirstOrDefaultAsync(w => w.Id == id && w.IsActive, ct);
    }

    private static string WorkflowSnapshot(WorkflowTemplate workflow) => JsonSerializer.Serialize(new
    {
        workflow.Id,
        workflow.Code,
        workflow.NameAr,
        workflow.NameEn,
        workflow.Version,
        CapturedAtUtc = DateTimeOffset.UtcNow,
        Stages = workflow.Stages.OrderBy(s => s.SortOrder).Select(s => new
        {
            s.Code,
            s.NameAr,
            s.NameEn,
            s.NameFr,
            s.SortOrder,
            s.DepartmentId,
            s.DepartmentNameSnapshot,
            s.MappedLegacyStage,
            s.EstimatedHours,
            s.IsMandatory,
            s.RequiresManagerApproval,
            s.RequiresDoctorApproval,
            s.AllowReturnToPrevious,
            s.AllowedNextStageCodesJson,
        }),
    }, JsonOpts);

    private static List<CaseStage> WorkflowStages(Guid tenantId, WorkflowTemplate workflow) =>
        workflow.Stages.OrderBy(s => s.SortOrder).Select((s, idx) => new CaseStage
        {
            TenantId = tenantId,
            Stage = s.MappedLegacyStage,
            StageCode = s.Code,
            StageNameAr = s.NameAr,
            StageNameEn = s.NameEn,
            StageNameFr = s.NameFr,
            DepartmentId = s.DepartmentId,
            DepartmentName = s.DepartmentNameSnapshot,
            SortOrder = idx + 1,
            EstimatedHours = s.EstimatedHours,
            IsMandatory = s.IsMandatory,
            RequiresManagerApproval = s.RequiresManagerApproval,
            RequiresDoctorApproval = s.RequiresDoctorApproval,
            AllowReturnToPrevious = s.AllowReturnToPrevious,
            AllowedNextStageCodesJson = s.AllowedNextStageCodesJson,
            Status = StageStatus.NotStarted,
            AssignedTechnicianId = s.DefaultAssigneeUserId,
            AssignedTechnicianName = s.DefaultAssigneeName,
        }).ToList();

    private async Task<List<CaseStage>> LabCodeStagesAsync(Guid tenantId, IReadOnlyList<string> stageCodes, CancellationToken ct)
    {
        var labStages = await EnsureDefaultLabStagesAsync(tenantId, ct);
        var requested = stageCodes
            .Where(c => !string.IsNullOrWhiteSpace(c))
            .Select(c => c.Trim().ToLowerInvariant())
            .ToHashSet(StringComparer.OrdinalIgnoreCase);
        var active = labStages.Where(ls => ls.IsActive).OrderBy(ls => ls.SortOrder).ToList();
        var matched = active.Where(ls => requested.Contains(ls.Code)).ToList();
        if (matched.Count == 0) matched = active;

        return matched.Select((ls, idx) => NewSimpleStage(tenantId, ls.MappedLegacyStage, ls.Code, ls.NameAr, ls.NameEn, ls.NameFr, idx)).ToList();
    }

    private static readonly ProductionStage[] ClassicStageOrder =
        [ProductionStage.Design, ProductionStage.Milling, ProductionStage.Layering, ProductionStage.Glazing, ProductionStage.QC];

    private static List<CaseStage> ClassicStages(Guid tenantId, CreateCaseRequest request)
    {
        IReadOnlyList<ProductionStage> selected = request.IsMockup
            ? [ProductionStage.Design]
            : request.Stages is { Count: > 0 } ? request.Stages.Distinct().OrderBy(s => (int)s).ToList() : ClassicStageOrder;

        return selected.Select((s, idx) =>
        {
            var (ar, en, fr) = LegacyStageLabel(s);
            return NewSimpleStage(tenantId, s, s.ToString().ToLowerInvariant(), ar, en, fr, idx);
        }).ToList();
    }

    private static CaseStage NewSimpleStage(
        Guid tenantId, ProductionStage stage, string code, string nameAr, string nameEn, string? nameFr, int index) => new()
    {
        TenantId = tenantId,
        Stage = stage,
        StageCode = code,
        StageNameAr = nameAr,
        StageNameEn = nameEn,
        StageNameFr = nameFr,
        SortOrder = index + 1,
        IsMandatory = true,
        AllowReturnToPrevious = true,
        Status = StageStatus.NotStarted,
    };

    private static void AssignFirstStage(List<CaseStage> stages, AppUser? technician)
    {
        if (technician is null || stages.Count == 0) return;
        var first = stages[0];
        first.AssignedTechnicianId = technician.Id;
        first.AssignedTechnicianName = technician.FullName;
        first.Status = StageStatus.InProgress;
        first.StartedAtUtc = DateTimeOffset.UtcNow;
    }

    private DentalCase NewDentalCase(
        Guid tenantId, string caseNumber, CreateCaseRequest request, Doctor doctor, DoctorClinic? clinic,
        LabService? primaryService, List<CaseItem> items, StagePlan plan, AppUser? initialTech, bool priceOverridden)
    {
        var (subtotal, discount, total) = CasePricingCalculator.ComputeTotals(items.Select(i => i.LineTotal), request.DiscountAmount);
        var firstStage = plan.Stages.FirstOrDefault();
        var units = items.Sum(i => i.UnitCount);
        return new DentalCase
        {
            TenantId = tenantId,
            CaseNumber = caseNumber,
            DoctorId = doctor.Id,
            ClinicId = clinic?.Id,
            PatientName = request.PatientName.Trim(),
            ImpressionMode = request.ImpressionMode,
            DeliveryMethod = DeliveryMethod.LabCourier,
            PickupAddress = string.IsNullOrWhiteSpace(request.PickupAddress) ? clinic?.Address ?? string.Empty : request.PickupAddress.Trim(),
            DueDateUtc = request.DueDateUtc == default
                ? DateTimeOffset.UtcNow.AddDays(primaryService?.EstimatedDays ?? DefaultTurnaroundDays)
                : request.DueDateUtc,
            IsUrgent = request.IsUrgent,
            IsMockup = request.IsMockup,
            Notes = request.Notes?.Trim() ?? string.Empty,
            ShadeDiagramImageBase64 = request.ShadeDiagramImageBase64,
            ShadeDiagramNotesJson = request.ShadeDiagramNotesJson,
            Status = initialTech is not null ? CaseStatus.InProduction : CaseStatus.Received,
            Subtotal = subtotal,
            DiscountAmount = discount,
            TotalAmount = total,
            AdvanceDepositAmount = Math.Clamp(decimal.Round(request.AdvanceDepositAmount, 5, MidpointRounding.AwayFromZero), 0m, total),
            PriceOverriddenByUserId = priceOverridden ? currentUser.UserId : null,
            WorkflowTemplateId = plan.Workflow?.Id,
            WorkflowTemplateNameSnapshot = plan.Workflow?.NameAr,
            WorkflowSnapshotJson = plan.WorkflowSnapshotJson,
            CurrentDepartmentId = firstStage?.DepartmentId,
            CurrentDepartmentName = firstStage?.DepartmentName,
            CurrentStageCode = firstStage?.StageCode,
            CurrentStageNameAr = firstStage?.StageNameAr,
            CurrentStageNameEn = firstStage?.StageNameEn,
            CreatedByUserId = currentUser.UserId ?? Guid.Empty,
            Items = items,
            Stages = plan.Stages,
            History =
            [
                new CaseHistory
                {
                    TenantId = tenantId,
                    ActorUserId = currentUser.UserId ?? Guid.Empty,
                    ActorName = currentUser.FullName,
                    Action = "CaseCreated",
                    Details = initialTech is not null
                        ? $"Registered {caseNumber} ({units} units) — Assigned directly to {initialTech.FullName}"
                        : $"Registered {caseNumber} ({units} units)",
                },
            ],
        };
    }

    private Task NotifyAssignedTechnicianAsync(
        Guid tenantId, AppUser technician, DentalCase entity, List<CaseItem> items, CancellationToken ct) =>
        notifications.NotifyUserAsync(
            tenantId,
            technician.Id,
            "Case",
            entity.IsUrgent ? "Urgent" : "Info",
            $"تم تعيين حالة جديدة لك: {entity.CaseNumber}",
            $"المريض: {entity.PatientName} · {items[0].ServiceNameSnapshotAr} ({items.Sum(i => i.UnitCount)} وحدة) — بواسطة {currentUser.FullName}.",
            "cases",
            entity.Id.ToString(),
            ct);

    public async Task<CaseDetailDto> UpdateAsync(Guid id, UpdateCaseRequest request, CancellationToken ct = default)
    {
        var entity = await db.DentalCases.Include(c => c.Items).FirstOrDefaultAsync(c => c.Id == id, ct)
                     ?? throw new NotFoundException(nameof(DentalCase), id);
        if (string.IsNullOrWhiteSpace(request.PatientName))
            throw new DomainRuleException("اسم المريض مطلوب.", "patient_required");

        var doctorChanged = await ChangeDoctorAsync(entity, request.DoctorId, ct);
        ApplyCaseDetails(entity, request);

        var effectiveItems = request.Items is { Count: > 0 }
            ? await ReplaceItemsAsync(entity, request.Items, doctorChanged, ct)
            : entity.Items.ToList();
        RecalculateTotals(entity, effectiveItems, request);
        ApplyStatusChange(entity, request.Status);

        db.CaseHistories.Add(new CaseHistory
        {
            TenantId = entity.TenantId,
            CaseId = entity.Id,
            ActorUserId = currentUser.UserId ?? Guid.Empty,
            ActorName = currentUser.FullName,
            Action = "CaseUpdated",
            Details = $"Updated case details (Status={entity.Status}, Units={effectiveItems.Sum(i => i.UnitCount)})",
        });

        await db.SaveChangesAsync(ct);
        await cache.InvalidateDashboardAsync(entity.TenantId, ct);
        return await GetByIdAsync(id, ct);
    }

    private async Task<bool> ChangeDoctorAsync(DentalCase entity, Guid? doctorId, CancellationToken ct)
    {
        if (doctorId is not { } id || id == Guid.Empty || id == entity.DoctorId) return false;
        if (entity.InvoiceId.HasValue)
            throw new ConflictException("لا يمكن تغيير الدكتور بعد إصدار الفاتورة — قم بإلغاء الفاتورة أولاً.", "case_invoiced");
        if (!await db.Doctors.AnyAsync(d => d.Id == id, ct))
            throw new NotFoundException(nameof(Doctor), id);
        entity.DoctorId = id;
        return true;
    }

    private static void ApplyCaseDetails(DentalCase entity, UpdateCaseRequest request)
    {
        entity.ClinicId = request.ClinicId;
        entity.PatientName = request.PatientName.Trim();
        entity.ImpressionMode = request.ImpressionMode;
        entity.DeliveryMethod = DeliveryMethod.LabCourier;
        entity.PickupAddress = (request.PickupAddress ?? string.Empty).Trim();
        entity.DueDateUtc = request.DueDateUtc;
        entity.IsUrgent = request.IsUrgent;
        if (request.IsMockup.HasValue) entity.IsMockup = request.IsMockup.Value;
        entity.Notes = request.Notes?.Trim() ?? string.Empty;
        if (request.ShadeDiagramImageBase64 is not null) entity.ShadeDiagramImageBase64 = request.ShadeDiagramImageBase64;
        if (request.ShadeDiagramNotesJson is not null) entity.ShadeDiagramNotesJson = request.ShadeDiagramNotesJson;
    }

    /// <summary>
    /// Replaces the restorations. A line for a service the case already had keeps its agreed price (unless the
    /// doctor changed), a free-warranty remake stays free, and an owner's manual price always wins.
    /// </summary>
    private async Task<List<CaseItem>> ReplaceItemsAsync(
        DentalCase entity, IReadOnlyList<CaseItemInput> inputs, bool doctorChanged, CancellationToken ct)
    {
        if (entity.InvoiceId.HasValue)
            throw new ConflictException("لا يمكن تعديل التركيبات أو الأسنان بعد إصدار الفاتورة — قم بإلغاء الفاتورة أولاً.", "case_invoiced");

        var serviceIds = inputs.Select(i => i.LabServiceId).Distinct().ToList();
        var servicesById = await LoadServicesAsync(serviceIds, ct);
        var resolvedPrices = await priceResolver.ResolveUnitPricesBatchAsync(entity.DoctorId, serviceIds, ct);
        var isFreeWarranty = entity.ParentCaseId.HasValue && entity.RemakeFaultParty == RemakeFaultParty.LabFault;

        var previousItems = entity.Items.ToList();
        db.CaseItems.RemoveRange(entity.Items);

        var replaced = new List<CaseItem>();
        foreach (var input in inputs)
        {
            var service = servicesById[input.LabServiceId];
            var item = NewCaseItem(entity.TenantId, entity.Id, service, input, 0m, PriceSource.LabDefault);
            var previous = TakePreviousLine(previousItems, service.Id, item.ToothNumbersCsv);

            var (unitPrice, source) = input.ManualUnitPriceOverride is { } manual ? (ManualPrice(manual), PriceSource.ManualOverride)
                : isFreeWarranty ? (0m, PriceSource.ManualOverride)
                : previous is not null && (!doctorChanged || previous.PriceSource == PriceSource.ManualOverride)
                    ? (previous.UnitPrice, previous.PriceSource)
                : ResolvedPriceFor(resolvedPrices[service.Id]);
            SetPrice(item, unitPrice, source);

            db.CaseItems.Add(item);
            replaced.Add(item);
        }
        return replaced;
    }

    /// <summary>The old line for the same service, preferring one with the same teeth; each old line is used once.</summary>
    private static CaseItem? TakePreviousLine(List<CaseItem> previousItems, Guid serviceId, string teethCsv)
    {
        var previous = previousItems.FirstOrDefault(i => i.LabServiceId == serviceId && i.ToothNumbersCsv == teethCsv)
                       ?? previousItems.FirstOrDefault(i => i.LabServiceId == serviceId);
        if (previous is not null) previousItems.Remove(previous);
        return previous;
    }

    private static void SetPrice(CaseItem item, decimal unitPrice, PriceSource source)
    {
        item.UnitPrice = unitPrice;
        item.PriceSource = source;
        item.LineTotal = decimal.Round(unitPrice * item.UnitCount, 5, MidpointRounding.AwayFromZero);
    }

    private void RecalculateTotals(DentalCase entity, IReadOnlyList<CaseItem> items, UpdateCaseRequest request)
    {
        if (entity.InvoiceId is not null) return;
        // An editor who cannot see money submits zeros for it; keep the stored amounts.
        var (subtotal, discount, total) = CasePricingCalculator.ComputeTotals(
            items.Select(i => i.LineTotal),
            ShowMoney ? request.DiscountAmount : entity.DiscountAmount);
        entity.Subtotal = subtotal;
        entity.DiscountAmount = discount;
        entity.TotalAmount = total;
        if (ShowMoney && request.AdvanceDepositAmount is { } deposit)
            entity.AdvanceDepositAmount = Math.Clamp(decimal.Round(deposit, 5, MidpointRounding.AwayFromZero), 0m, total);
    }

    private static void ApplyStatusChange(DentalCase entity, CaseStatus? status)
    {
        if (status is not { } next || next == entity.Status) return;
        entity.Status = next;
        if (next == CaseStatus.Completed) entity.CompletedAtUtc = DateTimeOffset.UtcNow;
        if (next == CaseStatus.Delivered) entity.DeliveredAtUtc = DateTimeOffset.UtcNow;
    }

    public async Task<CaseDetailDto> UpdateShadeDiagramAsync(
        Guid id,
        UpdateShadeDiagramRequest request,
        CancellationToken ct = default)
    {
        var entity = await db.DentalCases.FirstOrDefaultAsync(c => c.Id == id, ct)
                     ?? throw new NotFoundException(nameof(DentalCase), id);

        entity.ShadeDiagramImageBase64 = string.IsNullOrWhiteSpace(request.ShadeDiagramImageBase64)
            ? null
            : request.ShadeDiagramImageBase64;
        entity.ShadeDiagramNotesJson = string.IsNullOrWhiteSpace(request.ShadeDiagramNotesJson)
            ? null
            : request.ShadeDiagramNotesJson;
        if (request.Notes is not null)
            entity.Notes = request.Notes.Trim();

        db.CaseHistories.Add(new CaseHistory
        {
            TenantId = entity.TenantId,
            CaseId = entity.Id,
            ActorUserId = currentUser.UserId ?? Guid.Empty,
            ActorName = currentUser.FullName,
            Action = "ShadeDiagramUpdated",
            Details = "Updated central incisor shade diagram & technical notes",
        });

        await db.SaveChangesAsync(ct);
        return await GetByIdAsync(id, ct);
    }

    public async Task<CaseDetailDto> UpdateStageAsync(
        Guid caseId,
        Guid stageId,
        UpdateCaseStageRequest request,
        CancellationToken ct = default)
    {
        var entity = await db.DentalCases.Include(c => c.Stages).FirstOrDefaultAsync(c => c.Id == caseId, ct)
                     ?? throw new NotFoundException(nameof(DentalCase), caseId);

        var stage = entity.Stages.FirstOrDefault(s => s.Id == stageId)
                    ?? throw new NotFoundException(nameof(CaseStage), stageId);

        // If Technician, ensure they are assigned to this stage
        var userScope = await ResolveCurrentUserScopeAsync(ct);
        if (userScope is not null && userScope.RestrictToOwnCases && stage.AssignedTechnicianId != userScope.UserId)
            throw new DomainRuleException("You can only update stages assigned directly to you.", "stage_not_assigned");

        if (request.Status == StageStatus.Completed && stage.Status != StageStatus.Completed)
        {
            await EnsureWorkflowGatesAsync(entity, [stage], ct);
            if (entity.WorkflowTemplateId.HasValue)
                WorkflowTransitionGuard.EnsureEarlierMandatoryStagesDone(entity.Stages.OrderBy(s => s.SortOrder).ToList(), stage);
        }

        stage.Status = request.Status;
        if (request.Notes is not null) stage.Notes = request.Notes.Trim();

        if (request.AssignedTechnicianId.HasValue)
        {
            stage.AssignedTechnicianId = request.AssignedTechnicianId.Value;
            var tech = await db.Users.AsNoTracking()
                .FirstOrDefaultAsync(u => u.Id == request.AssignedTechnicianId.Value && u.TenantId == entity.TenantId, ct);
            stage.AssignedTechnicianName = tech?.FullName;
        }

        if (request.Status == StageStatus.InProgress && stage.StartedAtUtc is null)
            stage.StartedAtUtc = DateTimeOffset.UtcNow;
        if (request.Status == StageStatus.Completed)
        {
            stage.CompletedAtUtc = DateTimeOffset.UtcNow;
            stage.CompletedByUserId = currentUser.UserId;
            stage.CompletedByUserName = currentUser.FullName;
            // Ensure attribution is always preserved even if technician wasn't explicitly assigned beforehand
            if (stage.AssignedTechnicianId is null && currentUser.UserId.HasValue)
            {
                stage.AssignedTechnicianId = currentUser.UserId;
                stage.AssignedTechnicianName = currentUser.FullName;
            }
        }

        RollUpCaseStatus(entity);
        WorkflowExecutionService.SyncCurrentCasePosition(entity);

        db.CaseHistories.Add(new CaseHistory
        {
            TenantId = entity.TenantId,
            CaseId = entity.Id,
            ActorUserId = currentUser.UserId ?? Guid.Empty,
            ActorName = currentUser.FullName,
            Action = $"Stage:{stage.Stage}:{request.Status}",
            Details = request.Notes ?? $"Stage {stage.Stage} marked {request.Status} by {currentUser.FullName}",
        });

        await db.SaveChangesAsync(ct);

        if (request.Status == StageStatus.Completed)
        {
            await notifications.NotifyRoleAsync(
                entity.TenantId,
                "LabLeadership",
                "Case",
                "Success",
                $"انتهاء مرحلة {stage.Stage} — {entity.CaseNumber}",
                $"أنهى {currentUser.FullName} مرحلة {stage.Stage} لحالة المريض {entity.PatientName}.",
                "production",
                entity.Id.ToString(),
                ct);
        }

        return await GetByIdAsync(caseId, ct);
    }

    public async Task<CaseDetailDto> AssignStageAsync(
        Guid caseId,
        Guid stageId,
        AssignStageRequest request,
        CancellationToken ct = default)
    {
        var entity = await db.DentalCases.Include(c => c.Stages).FirstOrDefaultAsync(c => c.Id == caseId, ct)
                     ?? throw new NotFoundException(nameof(DentalCase), caseId);

        var stage = entity.Stages.FirstOrDefault(s => s.Id == stageId)
                    ?? throw new NotFoundException(nameof(CaseStage), stageId);

        var previousName = stage.AssignedTechnicianName;

        if (request.TechnicianId.HasValue && request.TechnicianId.Value != Guid.Empty)
        {
            var tech = await db.Users.AsNoTracking()
                           .FirstOrDefaultAsync(u => u.Id == request.TechnicianId.Value && u.TenantId == entity.TenantId && u.IsActive, ct)
                       ?? throw new NotFoundException("Technician", request.TechnicianId.Value);

            stage.AssignedTechnicianId = tech.Id;
            stage.AssignedTechnicianName = tech.FullName;
            if (stage.Status == StageStatus.NotStarted)
            {
                stage.Status = StageStatus.InProgress;
                stage.StartedAtUtc ??= DateTimeOffset.UtcNow;
            }
        }
        else
        {
            stage.AssignedTechnicianId = null;
            stage.AssignedTechnicianName = null;
        }

        if (!string.IsNullOrWhiteSpace(request.Notes))
            stage.Notes = request.Notes.Trim();

        RollUpCaseStatus(entity);
        WorkflowExecutionService.SyncCurrentCasePosition(entity);

        var detailText = string.IsNullOrWhiteSpace(previousName)
            ? $"Assigned {stage.Stage} to {stage.AssignedTechnicianName ?? "Unassigned"}"
            : $"Reassigned {stage.Stage} from {previousName} to {stage.AssignedTechnicianName ?? "Unassigned"}";

        db.CaseHistories.Add(new CaseHistory
        {
            TenantId = entity.TenantId,
            CaseId = entity.Id,
            ActorUserId = currentUser.UserId ?? Guid.Empty,
            ActorName = currentUser.FullName,
            Action = "StageAssigned",
            Details = detailText,
        });

        await db.SaveChangesAsync(ct);

        if (stage.AssignedTechnicianId.HasValue)
        {
            var isRemake = entity.ParentCaseId.HasValue || entity.Status == CaseStatus.Remake;
            await notifications.NotifyUserAsync(
                entity.TenantId,
                stage.AssignedTechnicianId.Value,
                isRemake ? "Remake" : "Case",
                isRemake || entity.IsUrgent ? "Urgent" : "Info",
                isRemake ? $"⚡ حالة Remake موجهة لك: {entity.CaseNumber}" : $"تم تعيين حالة لك: {entity.CaseNumber}",
                $"المريض: {entity.PatientName} — مرحلة {stage.Stage} — بواسطة {currentUser.FullName}.",
                "cases",
                entity.Id.ToString(),
                ct);
        }

        return await GetByIdAsync(caseId, ct);
    }

    public async Task<CaseDetailDto> MoveStageAsync(
        Guid caseId,
        MoveCaseStageRequest request,
        CancellationToken ct = default)
    {
        var entity = await db.DentalCases.Include(c => c.Stages).FirstOrDefaultAsync(c => c.Id == caseId, ct)
                     ?? throw new NotFoundException(nameof(DentalCase), caseId);

        if (entity.Status is CaseStatus.Cancelled or CaseStatus.Delivered or CaseStatus.Completed)
            throw new DomainRuleException("Delivered or cancelled cases cannot be moved on the production board.");

        var ordered = entity.Stages.OrderBy(s => s.SortOrder).ToList();
        string targetName;

        var isReadyTarget = request.TargetStage == 99 ||
                            string.Equals(request.TargetStageCode?.Trim(), "ready", StringComparison.OrdinalIgnoreCase);

        if (isReadyTarget)
        {
            await EnsureWorkflowGatesAsync(entity, ordered, ct);
            foreach (var s in ordered)
            {
                s.Status = StageStatus.Completed;
                s.CompletedAtUtc ??= DateTimeOffset.UtcNow;
                s.CompletedByUserId ??= currentUser.UserId;
                s.CompletedByUserName ??= currentUser.FullName;
            }
            entity.Status = CaseStatus.ReadyForDelivery;
            targetName = "ReadyForDelivery";
        }
        else
        {
            var labStages = await EnsureDefaultLabStagesAsync(entity.TenantId, ct);
            LabProductionStage? targetDef = null;

            if (!string.IsNullOrWhiteSpace(request.TargetStageCode))
            {
                var code = request.TargetStageCode.Trim().ToLowerInvariant();
                targetDef = labStages.FirstOrDefault(s => string.Equals(s.Code, code, StringComparison.OrdinalIgnoreCase));
                if (targetDef is null)
                    throw new DomainRuleException($"المرحلة '{request.TargetStageCode}' غير موجودة في مراحل المعمل.", "invalid_stage_code");
            }
            else if (Enum.IsDefined(typeof(ProductionStage), request.TargetStage))
            {
                var targetEnum = (ProductionStage)request.TargetStage;
                var code = targetEnum.ToString().ToLowerInvariant();
                targetDef = labStages.FirstOrDefault(s => string.Equals(s.Code, code, StringComparison.OrdinalIgnoreCase))
                            ?? new LabProductionStage
                            {
                                TenantId = entity.TenantId,
                                Code = code,
                                NameAr = LegacyStageLabel(targetEnum).Ar,
                                NameEn = LegacyStageLabel(targetEnum).En,
                                NameFr = LegacyStageLabel(targetEnum).Fr,
                                SortOrder = (int)targetEnum,
                                MappedLegacyStage = targetEnum,
                                IsBuiltIn = true,
                                IsActive = true,
                            };
            }
            else
            {
                throw new DomainRuleException($"Invalid target production stage '{request.TargetStage}'.");
            }

            // Ensure target stage exists on the case (auto-insert if lab dropped case onto a stage that wasn't initially checked)
            var target = ordered.FirstOrDefault(s =>
                string.Equals(s.StageCode, targetDef.Code, StringComparison.OrdinalIgnoreCase) ||
                (string.IsNullOrWhiteSpace(s.StageCode) && targetDef.IsBuiltIn && s.Stage == targetDef.MappedLegacyStage));

            if (target is null)
            {
                target = new CaseStage
                {
                    TenantId = entity.TenantId,
                    CaseId = entity.Id,
                    Stage = targetDef.MappedLegacyStage,
                    StageCode = targetDef.Code,
                    StageNameAr = targetDef.NameAr,
                    StageNameEn = targetDef.NameEn,
                    StageNameFr = targetDef.NameFr,
                    IsMandatory = true,
                    AllowReturnToPrevious = true,
                    SortOrder = targetDef.SortOrder,
                    Status = StageStatus.InProgress,
                    StartedAtUtc = DateTimeOffset.UtcNow,
                };
                entity.Stages.Add(target);
                var orderMap = labStages.ToDictionary(ls => ls.Code, ls => ls.SortOrder, StringComparer.OrdinalIgnoreCase);
                ordered = entity.Stages
                    .OrderBy(s => orderMap.TryGetValue(s.StageCode ?? string.Empty, out var ord) ? ord : 1000 + s.SortOrder)
                    .ToList();
                for (var i = 0; i < ordered.Count; i++) ordered[i].SortOrder = i + 1;
            }

            var targetIdx = ordered.IndexOf(target);
            await EnsureWorkflowGatesAsync(entity, ordered.Take(targetIdx), ct);

            for (var i = 0; i < ordered.Count; i++)
            {
                var s = ordered[i];
                if (i < targetIdx)
                {
                    s.Status = StageStatus.Completed;
                    s.CompletedAtUtc ??= DateTimeOffset.UtcNow;
                    s.CompletedByUserId ??= currentUser.UserId;
                    s.CompletedByUserName ??= currentUser.FullName;
                }
                else if (i == targetIdx)
                {
                    s.Status = StageStatus.InProgress;
                    s.StartedAtUtc ??= DateTimeOffset.UtcNow;
                    s.CompletedAtUtc = null;
                }
                else
                {
                    // Moving backward resets downstream stages cleanly
                    s.Status = StageStatus.NotStarted;
                    s.CompletedAtUtc = null;
                }
            }

            entity.Status = entity.ParentCaseId.HasValue && entity.Status == CaseStatus.Remake
                ? CaseStatus.Remake
                : CaseStatus.InProduction;
            targetName = targetDef.NameEn;
        }

        WorkflowExecutionService.SyncCurrentCasePosition(entity);

        db.CaseHistories.Add(new CaseHistory
        {
            TenantId = entity.TenantId,
            CaseId = entity.Id,
            ActorUserId = currentUser.UserId ?? Guid.Empty,
            ActorName = currentUser.FullName,
            Action = "StageMoved",
            Details = $"Moved case to {targetName}{(string.IsNullOrWhiteSpace(request.Notes) ? "" : $": {request.Notes}")}",
        });

        await db.SaveChangesAsync(ct);
        return await GetByIdAsync(caseId, ct);
    }

    public async Task<CaseDetailDto> CreateRemakeAsync(Guid caseId, CreateRemakeRequest request, CancellationToken ct = default)
    {
        var tenantId = tenantContext.GetRequiredTenantId();
        var original = await db.DentalCases.AsNoTracking()
                           .Include(c => c.Items)
                           .Include(c => c.Stages)
                           .FirstOrDefaultAsync(c => c.Id == caseId, ct)
                       ?? throw new NotFoundException(nameof(DentalCase), caseId);

        var (seq, casePrefix) = await sequences.NextCaseAsync(tenantId, ct);
        var remakeNumber = $"{casePrefix}-{DateTimeOffset.UtcNow.Year}-{seq:D5}-R";
        var isFreeWarranty = request.FaultParty == RemakeFaultParty.LabFault;

        // Build exact technician attribution snapshot from the original case stages
        var attributionList = original.Stages
            .OrderBy(s => s.SortOrder)
            .Where(s => s.AssignedTechnicianId.HasValue || s.CompletedByUserId.HasValue)
            .Select(s => new
            {
                Stage = s.Stage.ToString(),
                TechnicianId = s.CompletedByUserId ?? s.AssignedTechnicianId,
                TechnicianName = s.CompletedByUserName ?? s.AssignedTechnicianName ?? "—",
            })
            .ToList();

        Guid? responsibleTechId = request.ResponsibleTechnicianId;
        string? responsibleTechName = null;

        if (responsibleTechId.HasValue)
        {
            var tUser = await db.Users.AsNoTracking().FirstOrDefaultAsync(u => u.Id == responsibleTechId.Value && u.TenantId == tenantId, ct);
            responsibleTechName = tUser?.FullName;
        }
        else if (attributionList.Count > 0)
        {
            // Default responsible technician to the last stage technician who worked on the original case
            var last = attributionList[^1];
            responsibleTechId = last.TechnicianId;
            responsibleTechName = last.TechnicianName;
        }

        // Optional immediate reassignment to a different technician
        AppUser? reassignTech = null;
        if (request.ReassignToTechnicianId.HasValue)
        {
            reassignTech = await db.Users.AsNoTracking()
                .FirstOrDefaultAsync(u => u.Id == request.ReassignToTechnicianId.Value && u.TenantId == tenantId && u.IsActive, ct);
        }

        var remakeItems = original.Items.Select(i => new CaseItem
        {
            TenantId = tenantId,
            LabServiceId = i.LabServiceId,
            CategorySnapshot = i.CategorySnapshot,
            ServiceNameSnapshotAr = i.ServiceNameSnapshotAr,
            ServiceNameSnapshotEn = i.ServiceNameSnapshotEn,
            ToothNumbersCsv = i.ToothNumbersCsv,
            UnitCount = i.UnitCount,
            Shade = i.Shade,
            ShadeNotes = i.ShadeNotes,
            UnitPrice = isFreeWarranty ? 0m : i.UnitPrice,
            PriceSource = isFreeWarranty ? PriceSource.ManualOverride : i.PriceSource,
            LineTotal = isFreeWarranty ? 0m : i.LineTotal,
            OdontogramJson = i.OdontogramJson,
        }).ToList();

        var total = remakeItems.Sum(i => i.LineTotal);
        var orderedOriginalStages = original.Stages.OrderBy(s => s.SortOrder).ToList();

        var remake = new DentalCase
        {
            TenantId = tenantId,
            CaseNumber = remakeNumber,
            DoctorId = original.DoctorId,
            ClinicId = original.ClinicId,
            PatientName = original.PatientName,
            ImpressionMode = original.ImpressionMode,
            DeliveryMethod = DeliveryMethod.LabCourier,
            PickupAddress = original.PickupAddress,
            DueDateUtc = request.DueDateUtc == default ? DateTimeOffset.UtcNow.AddDays(2) : request.DueDateUtc,
            IsUrgent = true,
            IsMockup = original.IsMockup,
            Notes = string.IsNullOrWhiteSpace(request.Notes) ? original.Notes : request.Notes.Trim(),
            ShadeDiagramImageBase64 = original.ShadeDiagramImageBase64,
            ShadeDiagramNotesJson = original.ShadeDiagramNotesJson,
            Status = CaseStatus.Remake,
            Subtotal = total,
            DiscountAmount = 0m,
            TotalAmount = total,
            ParentCaseId = original.Id,
            RemakeReason = request.Reason.Trim(),
            RemakeFaultParty = request.FaultParty,
            OriginalResponsibleTechnicianId = responsibleTechId,
            OriginalResponsibleTechnicianName = responsibleTechName,
            OriginalStageAttributionJson = JsonSerializer.Serialize(attributionList, JsonOpts),
            CreatedByUserId = currentUser.UserId ?? Guid.Empty,
            Items = remakeItems,
            // The remake follows the original's route, rules and approval gates included.
            Stages = orderedOriginalStages.Select((s, idx) => new CaseStage
            {
                TenantId = tenantId,
                Stage = s.Stage,
                StageCode = s.StageCode,
                StageNameAr = s.StageNameAr,
                StageNameEn = s.StageNameEn,
                StageNameFr = s.StageNameFr,
                DepartmentId = s.DepartmentId,
                DepartmentName = s.DepartmentName,
                SortOrder = s.SortOrder,
                EstimatedHours = s.EstimatedHours,
                IsMandatory = s.IsMandatory,
                RequiresManagerApproval = s.RequiresManagerApproval,
                RequiresDoctorApproval = s.RequiresDoctorApproval,
                AllowReturnToPrevious = s.AllowReturnToPrevious,
                AllowedNextStageCodesJson = s.AllowedNextStageCodesJson,
                Status = idx == 0 && reassignTech is not null ? StageStatus.InProgress : StageStatus.NotStarted,
                AssignedTechnicianId = idx == 0 ? reassignTech?.Id : null,
                AssignedTechnicianName = idx == 0 ? reassignTech?.FullName : null,
                StartedAtUtc = idx == 0 && reassignTech is not null ? DateTimeOffset.UtcNow : null,
            }).ToList(),
            History =
            [
                new CaseHistory
                {
                    TenantId = tenantId,
                    ActorUserId = currentUser.UserId ?? Guid.Empty,
                    ActorName = currentUser.FullName,
                    Action = "RemakeCreated",
                    Details = $"Remake of {original.CaseNumber} ({request.FaultParty}) — Original Tech: {responsibleTechName ?? "Unassigned"} — Reason: {request.Reason}",
                },
            ],
        };

        db.DentalCases.Add(remake);
        await db.SaveChangesAsync(ct);

        if (reassignTech is not null)
        {
            await notifications.NotifyUserAsync(
                tenantId,
                reassignTech.Id,
                "Remake",
                "Urgent",
                $"⚡ حالة Remake جديدة لك: {remake.CaseNumber}",
                $"المريض: {remake.PatientName} · السبب: {remake.RemakeReason} · الفني الأصلي: {responsibleTechName ?? "غير محدد"}.",
                "cases",
                remake.Id.ToString(),
                ct);
        }
        await notifications.NotifyRoleAsync(
            tenantId,
            "LabLeadership",
            "Remake",
            "Warning",
            $"تم فتح حالة Remake — {remake.CaseNumber}",
            $"أصل الحالة: {original.CaseNumber} · المريض: {remake.PatientName} · المسئول الأصلي: {responsibleTechName ?? "—"}.",
            "dispatch",
            remake.Id.ToString(),
            ct);

        return await GetByIdAsync(remake.Id, ct);
    }

    public async Task<CaseDetailDto> MarkDeliveredAsync(Guid caseId, string? note, CancellationToken ct = default)
    {
        var entity = await db.DentalCases.FirstOrDefaultAsync(c => c.Id == caseId, ct)
                     ?? throw new NotFoundException(nameof(DentalCase), caseId);

        entity.Status = CaseStatus.Delivered;
        entity.DeliveredAtUtc = DateTimeOffset.UtcNow;
        entity.CompletedAtUtc ??= DateTimeOffset.UtcNow;

        db.CaseHistories.Add(new CaseHistory
        {
            TenantId = entity.TenantId,
            CaseId = entity.Id,
            ActorUserId = currentUser.UserId ?? Guid.Empty,
            ActorName = currentUser.FullName,
            Action = "Delivered",
            Details = note ?? "Delivered to clinic",
        });

        await db.SaveChangesAsync(ct);
        return await GetByIdAsync(caseId, ct);
    }

    public async Task DeleteAsync(Guid id, CancellationToken ct = default)
    {
        var entity = await db.DentalCases.FirstOrDefaultAsync(c => c.Id == id, ct)
                     ?? throw new NotFoundException(nameof(DentalCase), id);
        if (entity.InvoiceId.HasValue)
            throw new ConflictException("لا يمكن حذف حالة مرتبطة بفاتورة صادرة — قم بإلغاء الفاتورة أولاً.", "case_invoiced");

        entity.IsDeleted = true;
        entity.DeletedAtUtc = DateTimeOffset.UtcNow;
        db.CaseHistories.Add(new CaseHistory
        {
            TenantId = entity.TenantId,
            CaseId = entity.Id,
            ActorUserId = currentUser.UserId ?? Guid.Empty,
            ActorName = currentUser.FullName,
            Action = "CaseDeleted",
            Details = $"Case {entity.CaseNumber} deleted by {currentUser.FullName}",
        });
        await db.SaveChangesAsync(ct);
        await cache.InvalidateDashboardAsync(entity.TenantId, ct);
    }

    public async Task<GlobalSearchResultDto> GlobalSearchAsync(string query, CancellationToken ct = default)
    {
        var term = (query ?? string.Empty).Trim();
        if (term.Length == 0)
            return new GlobalSearchResultDto([], [], [], [], [], []);

        var userScope = await ResolveCurrentUserScopeAsync(ct);
        var role = currentUser.Role ?? string.Empty;
        var tenantId = currentUser.TenantId;

        var casesQ = db.DentalCases.AsNoTracking()
            .Include(c => c.Doctor)
            .Include(c => c.Clinic)
            .Include(c => c.Stages)
            .Include(c => c.Items)
            .Where(c =>
                c.CaseNumber.Contains(term) ||
                c.PatientName.Contains(term) ||
                c.Notes.Contains(term) ||
                (c.RemakeReason != null && c.RemakeReason.Contains(term)) ||
                (c.Clinic != null && c.Clinic.Name.Contains(term)) ||
                (c.Doctor != null && (c.Doctor.Code.Contains(term) || c.Doctor.FullNameAr.Contains(term) || c.Doctor.FullNameEn.Contains(term) || c.Doctor.Phone.Contains(term))) ||
                c.Items.Any(i => i.ServiceNameSnapshotAr.Contains(term) || i.Shade.Contains(term)));

        if (userScope is not null && userScope.RestrictToOwnCases)
            casesQ = casesQ.Where(c => c.Stages.Any(s => s.AssignedTechnicianId == userScope.UserId));

        var cases = await casesQ
            .OrderByDescending(c => c.CreatedAtUtc)
            .Take(10)
            .Select(c => new GlobalSearchHit(
                c.Id,
                $"{c.CaseNumber} — {c.PatientName}",
                c.Doctor != null ? c.Doctor.FullNameAr : string.Empty,
                "case",
                c.ParentCaseId.HasValue || c.Status == CaseStatus.Remake ? "Remake" : c.Status.ToString()))
            .ToListAsync(ct);

        var tickets = tenantId.HasValue
            ? await db.SupportTickets.AsNoTracking()
                .Where(t => t.TenantId == tenantId.Value && (t.TicketNumber.Contains(term) || t.Subject.Contains(term) || t.Description.Contains(term)))
                .OrderByDescending(t => t.UpdatedAtUtc)
                .Take(5)
                .Select(t => new GlobalSearchHit(t.Id, $"{t.TicketNumber} — {t.Subject}", t.Category, "ticket", t.Status.ToString()))
                .ToListAsync(ct)
            : [];

        if (userScope is not null && userScope.RestrictToOwnCases)
            return new GlobalSearchResultDto(cases, [], [], [], [], tickets);

        var canDoctors = role is AppRoles.LabOwner or AppRoles.LabManager or AppRoles.Supervisor or AppRoles.Receptionist or AppRoles.Accountant;
        var canInvoices = role is AppRoles.LabOwner or AppRoles.LabManager or AppRoles.Accountant;
        var canInventory = role is AppRoles.LabOwner or AppRoles.LabManager or AppRoles.Supervisor or AppRoles.Accountant;

        var doctors = canDoctors
            ? await db.Doctors.AsNoTracking()
                .Include(d => d.Clinics)
                .Where(d => d.FullNameAr.Contains(term) || d.FullNameEn.Contains(term) || d.Phone.Contains(term) || d.Code.Contains(term) || d.Clinics.Any(c => c.Name.Contains(term)))
                .OrderBy(d => d.FullNameAr)
                .Take(6)
                .Select(d => new GlobalSearchHit(d.Id, d.FullNameAr, $"{d.Code} · {d.Phone}", "doctor", null))
                .ToListAsync(ct)
            : [];

        var invoices = canInvoices
            ? await db.Invoices.AsNoTracking()
                .Include(i => i.Doctor)
                .Where(i => i.InvoiceNumber.Contains(term) || (i.Doctor != null && (i.Doctor.Code.Contains(term) || i.Doctor.FullNameAr.Contains(term) || i.Doctor.FullNameEn.Contains(term))))
                .OrderByDescending(i => i.IssueDateUtc)
                .Take(6)
                .Select(i => new GlobalSearchHit(
                    i.Id,
                    i.InvoiceNumber,
                    i.Doctor != null ? i.Doctor.FullNameAr : string.Empty,
                    "invoice",
                    i.Status.ToString()))
                .ToListAsync(ct)
            : [];

        var materials = canInventory
            ? await db.InventoryItems.AsNoTracking()
                .Where(m => m.Name.Contains(term) || m.Category.Contains(term) || (m.Sku != null && m.Sku.Contains(term)))
                .OrderBy(m => m.Name)
                .Take(6)
                .Select(m => new GlobalSearchHit(m.Id, m.Name, $"{m.Category} · المتاح: {m.QuantityOnHand:0.##} {m.Unit}", "material", m.QuantityOnHand <= m.ReorderLevel ? "منخفض" : null))
                .ToListAsync(ct)
            : [];

        var suppliers = canInventory
            ? await db.Suppliers.AsNoTracking()
                .Where(s => s.Name.Contains(term) || (s.Phone != null && s.Phone.Contains(term)))
                .OrderBy(s => s.Name)
                .Take(5)
                .Select(s => new GlobalSearchHit(s.Id, s.Name, s.Phone ?? string.Empty, "supplier", null))
                .ToListAsync(ct)
            : [];

        return new GlobalSearchResultDto(cases, doctors, invoices, materials, suppliers, tickets);
    }

    public async Task<IReadOnlyList<LabProductionStageDto>> ListLabStagesAsync(CancellationToken ct = default)
    {
        var tenantId = tenantContext.GetRequiredTenantId();
        var stages = await EnsureDefaultLabStagesAsync(tenantId, ct);
        return stages
            .Where(s => s.IsActive)
            .OrderBy(s => s.SortOrder)
            .Select(MapLabStage)
            .ToList();
    }

    public async Task<LabProductionStageDto> CreateLabStageAsync(CreateLabProductionStageRequest request, CancellationToken ct = default)
    {
        var tenantId = tenantContext.GetRequiredTenantId();
        var nameAr = (request.NameAr ?? string.Empty).Trim();
        if (string.IsNullOrWhiteSpace(nameAr))
            throw new DomainRuleException("اسم المرحلة مطلوب.", "stage_name_required");
        if (nameAr.Length > 100)
            throw new DomainRuleException("اسم المرحلة طويل جداً (الحد الأقصى 100 حرف).", "stage_name_too_long");

        var existing = await EnsureDefaultLabStagesAsync(tenantId, ct);
        if (existing.Any(s => s.IsActive && string.Equals(s.NameAr.Trim(), nameAr, StringComparison.OrdinalIgnoreCase)))
            throw new ConflictException($"المرحلة «{nameAr}» موجودة بالفعل.", "stage_duplicate");

        var nameEn = string.IsNullOrWhiteSpace(request.NameEn) ? nameAr : request.NameEn.Trim();
        var nameFr = string.IsNullOrWhiteSpace(request.NameFr) ? nameEn : request.NameFr.Trim();
        var color = NormalizeHexColor(request.ColorHex);
        var baseSlug = BuildStageSlug(nameEn);
        var code = baseSlug;
        var suffix = 2;
        while (existing.Any(s => string.Equals(s.Code, code, StringComparison.OrdinalIgnoreCase)))
        {
            code = $"{baseSlug}-{suffix++}";
        }

        var nextOrder = request.SortOrder ?? (existing.Count == 0 ? 1 : existing.Max(s => s.SortOrder) + 1);
        var stage = new LabProductionStage
        {
            TenantId = tenantId,
            Code = code,
            NameAr = nameAr,
            NameEn = nameEn,
            NameFr = nameFr,
            ColorHex = color,
            SortOrder = nextOrder,
            MappedLegacyStage = ProductionStage.QC,
            IsBuiltIn = false,
            IsActive = true,
        };

        db.LabProductionStages.Add(stage);
        await db.SaveChangesAsync(ct);
        return MapLabStage(stage);
    }

    public async Task DeleteLabStageAsync(Guid stageId, CancellationToken ct = default)
    {
        var stage = await db.LabProductionStages.FirstOrDefaultAsync(s => s.Id == stageId, ct)
                    ?? throw new NotFoundException(nameof(LabProductionStage), stageId);
        if (stage.IsBuiltIn)
            throw new DomainRuleException("لا يمكن حذف المراحل الأساسية للنظام.", "cannot_delete_builtin_stage");

        var isReferenced = await db.CaseStages.AnyAsync(cs => cs.StageCode == stage.Code, ct);
        if (isReferenced)
            stage.IsActive = false;
        else
            db.LabProductionStages.Remove(stage);

        await db.SaveChangesAsync(ct);
    }

    public async Task<TryInDashboardDto> ListTryInsAsync(TryInFilterQuery query, CancellationToken ct = default)
    {
        var baseQ = db.DentalCases.AsNoTracking()
            .Where(c => (c.HasTryIn || c.IsMockup || c.TryInLogs.Any()) && c.Status != CaseStatus.Cancelled);

        var userScope = await ResolveCurrentUserScopeAsync(ct);
        if (userScope is not null && userScope.RestrictToOwnCases)
            baseQ = baseQ.Where(c => c.Stages.Any(s => s.AssignedTechnicianId == userScope.UserId));

        var totalAll = await baseQ.CountAsync(ct);
        var outCount = await baseQ.CountAsync(c => c.TryInStatus == TryInStatus.SentForTryIn, ct);
        var returnedCount = await baseQ.CountAsync(c => c.TryInStatus == TryInStatus.ReturnedFromTryIn, ct);
        var approvedCount = await baseQ.CountAsync(c => c.TryInStatus == TryInStatus.ApprovedAfterTryIn, ct);

        var q = baseQ;
        if (query.Status.HasValue)
            q = q.Where(c => c.TryInStatus == query.Status.Value);
        if (query.FromDate.HasValue)
            q = q.Where(c => (c.TryInSentAtUtc ?? c.CreatedAtUtc) >= query.FromDate.Value);
        if (query.ToDate.HasValue)
            q = q.Where(c => (c.TryInSentAtUtc ?? c.CreatedAtUtc) <= query.ToDate.Value);
        if (!string.IsNullOrWhiteSpace(query.Q))
        {
            var term = query.Q.Trim();
            q = q.Where(c =>
                c.CaseNumber.Contains(term) ||
                c.PatientName.Contains(term) ||
                (c.Doctor != null && (c.Doctor.Code.Contains(term) || c.Doctor.FullNameAr.Contains(term) || c.Doctor.FullNameEn.Contains(term) || c.Doctor.Phone.Contains(term))) ||
                (c.Clinic != null && c.Clinic.Name.Contains(term)));
        }

        var filteredTotal = await q.CountAsync(ct);
        var cases = filteredTotal == 0
            ? []
            : await q
                .Include(c => c.Doctor).ThenInclude(d => d!.Clinics)
                .Include(c => c.Clinic)
                .Include(c => c.Items)
                .Include(c => c.TryInLogs)
                .OrderByDescending(c => c.TryInSentAtUtc ?? c.CreatedAtUtc)
                .Skip(query.Skip)
                .Take(query.NormalizedPageSize)
                .AsSplitQuery()
                .ToListAsync(ct);

        var rows = cases.Select(c =>
        {
            var primary = c.Items.FirstOrDefault();
            var clinic = c.Clinic ?? c.Doctor?.Clinics?.FirstOrDefault(cl => cl.IsDefault) ?? c.Doctor?.Clinics?.FirstOrDefault();
            var clinicAddr = string.Join("، ", new[] { clinic?.Address, clinic?.City, clinic?.Governorate }.Where(s => !string.IsNullOrWhiteSpace(s)).Distinct());
            if (string.IsNullOrWhiteSpace(clinicAddr)) clinicAddr = c.PickupAddress;
            return new CaseTryInRowDto(
                c.Id,
                c.CaseNumber,
                c.DoctorId,
                c.Doctor?.Code ?? string.Empty,
                c.Doctor?.FullNameAr ?? string.Empty,
                c.Doctor?.FullNameEn ?? string.Empty,
                c.Doctor?.Phone ?? string.Empty,
                clinic?.Name,
                string.IsNullOrWhiteSpace(clinicAddr) ? null : clinicAddr,
                c.PatientName,
                primary?.ServiceNameSnapshotAr ?? string.Empty,
                primary?.ServiceNameSnapshotEn ?? string.Empty,
                string.Join(" | ", c.Items.Select(i => i.ToothNumbersCsv).Where(s => !string.IsNullOrWhiteSpace(s))),
                c.Items.Sum(i => i.UnitCount),
                primary?.Shade ?? "A2",
                c.Status,
                c.TryInStatus,
                c.TryInSentAtUtc,
                c.TryInReturnedAtUtc,
                c.TryInCount,
                c.TryInNotes,
                c.DueDateUtc,
                c.TryInLogs.OrderByDescending(l => l.AttemptNumber).Select(l => new CaseTryInLogDto(
                    l.Id, l.AttemptNumber, l.SentAtUtc, l.ReturnedAtUtc, l.ApprovedAfterTryIn,
                    l.SentByName, l.ReturnedByName, l.DoctorFeedback, l.Notes)).ToList());
        }).ToList();

        return new TryInDashboardDto(
            totalAll,
            outCount,
            returnedCount,
            approvedCount,
            PagedResult<CaseTryInRowDto>.Create(rows, query.NormalizedPage, query.NormalizedPageSize, filteredTotal));
    }

    public async Task<CaseDetailDto> SendForTryInAsync(Guid caseId, SendCaseForTryInRequest request, CancellationToken ct = default)
    {
        var entity = await db.DentalCases.Include(c => c.TryInLogs).FirstOrDefaultAsync(c => c.Id == caseId, ct)
                     ?? throw new NotFoundException(nameof(DentalCase), caseId);

        await EnsureCaseInScopeAsync(caseId, ct);
        var sentAt = request.SentAtUtc ?? DateTimeOffset.UtcNow;
        var nextAttempt = entity.TryInLogs.Count == 0 ? 1 : entity.TryInLogs.Max(l => l.AttemptNumber) + 1;

        entity.HasTryIn = true;
        entity.TryInStatus = TryInStatus.SentForTryIn;
        entity.TryInSentAtUtc = sentAt;
        entity.TryInReturnedAtUtc = null;
        entity.TryInCount = nextAttempt;
        entity.TryInNotes = string.IsNullOrWhiteSpace(request.Notes) ? entity.TryInNotes : request.Notes.Trim();

        db.CaseTryInLogs.Add(new CaseTryInLog
        {
            TenantId = entity.TenantId,
            CaseId = entity.Id,
            AttemptNumber = nextAttempt,
            SentAtUtc = sentAt,
            SentByName = currentUser.FullName,
            Notes = request.Notes?.Trim(),
        });

        db.CaseHistories.Add(new CaseHistory
        {
            TenantId = entity.TenantId,
            CaseId = entity.Id,
            ActorUserId = currentUser.UserId ?? Guid.Empty,
            ActorName = currentUser.FullName,
            Action = "TryInSent",
            Details = $"خرجت الحالة بروفة (Try-In #{nextAttempt}) بتاريخ {sentAt:yyyy-MM-dd}" + (string.IsNullOrWhiteSpace(request.Notes) ? "" : $" — {request.Notes.Trim()}"),
        });

        await db.SaveChangesAsync(ct);
        await cache.InvalidateDashboardAsync(entity.TenantId, ct);
        return await GetByIdAsync(caseId, ct);
    }

    public async Task<CaseDetailDto> ReturnFromTryInAsync(Guid caseId, ReturnCaseFromTryInRequest request, CancellationToken ct = default)
    {
        var entity = await db.DentalCases.Include(c => c.TryInLogs).FirstOrDefaultAsync(c => c.Id == caseId, ct)
                     ?? throw new NotFoundException(nameof(DentalCase), caseId);

        await EnsureCaseInScopeAsync(caseId, ct);
        var returnedAt = request.ReturnedAtUtc ?? DateTimeOffset.UtcNow;
        entity.HasTryIn = true;
        entity.TryInReturnedAtUtc = returnedAt;
        entity.TryInStatus = request.ApprovedAfterTryIn ? TryInStatus.ApprovedAfterTryIn : TryInStatus.ReturnedFromTryIn;
        if (!string.IsNullOrWhiteSpace(request.Notes))
            entity.TryInNotes = request.Notes.Trim();

        var latestLog = entity.TryInLogs.OrderByDescending(l => l.AttemptNumber).FirstOrDefault();
        if (latestLog is not null && latestLog.ReturnedAtUtc is null)
        {
            latestLog.ReturnedAtUtc = returnedAt;
            latestLog.ApprovedAfterTryIn = request.ApprovedAfterTryIn;
            latestLog.ReturnedByName = currentUser.FullName;
            latestLog.DoctorFeedback = request.DoctorFeedback?.Trim();
            if (!string.IsNullOrWhiteSpace(request.Notes))
                latestLog.Notes = string.IsNullOrWhiteSpace(latestLog.Notes) ? request.Notes.Trim() : $"{latestLog.Notes} | {request.Notes.Trim()}";
        }
        else
        {
            var nextAttempt = entity.TryInLogs.Count == 0 ? 1 : entity.TryInLogs.Max(l => l.AttemptNumber) + 1;
            entity.TryInCount = Math.Max(entity.TryInCount, nextAttempt);
            entity.TryInSentAtUtc ??= returnedAt;
            db.CaseTryInLogs.Add(new CaseTryInLog
            {
                TenantId = entity.TenantId,
                CaseId = entity.Id,
                AttemptNumber = nextAttempt,
                SentAtUtc = entity.TryInSentAtUtc.Value,
                ReturnedAtUtc = returnedAt,
                ApprovedAfterTryIn = request.ApprovedAfterTryIn,
                SentByName = currentUser.FullName,
                ReturnedByName = currentUser.FullName,
                DoctorFeedback = request.DoctorFeedback?.Trim(),
                Notes = request.Notes?.Trim(),
            });
        }

        db.CaseHistories.Add(new CaseHistory
        {
            TenantId = entity.TenantId,
            CaseId = entity.Id,
            ActorUserId = currentUser.UserId ?? Guid.Empty,
            ActorName = currentUser.FullName,
            Action = request.ApprovedAfterTryIn ? "TryInApproved" : "TryInReturned",
            Details = (request.ApprovedAfterTryIn ? "تمت الموافقة بعد البروفة ورجعت للتقفيل النهائي" : "رجعت الحالة للمعمل من البروفة")
                + $" بتاريخ {returnedAt:yyyy-MM-dd}"
                + (string.IsNullOrWhiteSpace(request.DoctorFeedback) ? "" : $" — {request.DoctorFeedback.Trim()}"),
        });

        await db.SaveChangesAsync(ct);
        await cache.InvalidateDashboardAsync(entity.TenantId, ct);
        return await GetByIdAsync(caseId, ct);
    }

    private async Task<List<LabProductionStage>> EnsureDefaultLabStagesAsync(Guid tenantId, CancellationToken ct)
    {
        var existing = await db.LabProductionStages
            .Where(s => s.TenantId == tenantId)
            .OrderBy(s => s.SortOrder)
            .ToListAsync(ct);

        if (existing.Count > 0)
            return existing;

        var defaults = new List<LabProductionStage>
        {
            new() { TenantId = tenantId, Code = "design", NameAr = "التصميم CAD", NameEn = "CAD Design", NameFr = "Conception CAO", ColorHex = "#76ABAE", SortOrder = 1, MappedLegacyStage = ProductionStage.Design, IsBuiltIn = true, IsActive = true },
            new() { TenantId = tenantId, Code = "milling", NameAr = "التفريز CAM", NameEn = "CAM Milling", NameFr = "Usinage FAO", ColorHex = "#4E8C90", SortOrder = 2, MappedLegacyStage = ProductionStage.Milling, IsBuiltIn = true, IsActive = true },
            new() { TenantId = tenantId, Code = "layering", NameAr = "الطبقات / البورسلين", NameEn = "Layering / Porcelain", NameFr = "Stratification / Céramique", ColorHex = "#3A7578", SortOrder = 3, MappedLegacyStage = ProductionStage.Layering, IsBuiltIn = true, IsActive = true },
            new() { TenantId = tenantId, Code = "glazing", NameAr = "الجليز", NameEn = "Glazing", NameFr = "Glaçage", ColorHex = "#303841", SortOrder = 4, MappedLegacyStage = ProductionStage.Glazing, IsBuiltIn = true, IsActive = true },
            new() { TenantId = tenantId, Code = "qc", NameAr = "الجودة QC", NameEn = "Quality QC", NameFr = "Contrôle Qualité", ColorHex = "#FF5722", SortOrder = 5, MappedLegacyStage = ProductionStage.QC, IsBuiltIn = true, IsActive = true },
        };

        db.LabProductionStages.AddRange(defaults);
        try
        {
            await db.SaveChangesAsync(ct);
            return defaults;
        }
        catch (DbUpdateException)
        {
            // Concurrent first load already seeded the built-in stages for this tenant
            foreach (var d in defaults) db.Entry(d).State = EntityState.Detached;
            return await db.LabProductionStages
                .Where(s => s.TenantId == tenantId)
                .OrderBy(s => s.SortOrder)
                .ToListAsync(ct);
        }
    }

    private static string BuildStageSlug(string input)
    {
        var sb = new System.Text.StringBuilder();
        var prevDash = false;
        foreach (var ch in input.ToLowerInvariant())
        {
            if (ch is >= 'a' and <= 'z' or >= '0' and <= '9')
            {
                sb.Append(ch);
                prevDash = false;
            }
            else if (!prevDash && sb.Length > 0)
            {
                sb.Append('-');
                prevDash = true;
            }
            if (sb.Length >= 32) break;
        }
        var slug = sb.ToString().Trim('-');
        return slug.Length >= 2 ? slug : $"stage-{Guid.NewGuid().ToString("N")[..6]}";
    }

    private static string NormalizeHexColor(string? hex)
    {
        if (string.IsNullOrWhiteSpace(hex)) return "#3A7578";
        var trimmed = hex.Trim();
        if (trimmed.Length == 7 && trimmed[0] == '#' && trimmed[1..].All(c => Uri.IsHexDigit(c)))
            return trimmed.ToUpperInvariant();
        return "#3A7578";
    }

    private static LabProductionStageDto MapLabStage(LabProductionStage s) => new(
        s.Id, s.Code, s.NameAr, s.NameEn, s.NameFr, s.ColorHex, s.SortOrder, s.MappedLegacyStage, s.IsBuiltIn, s.IsActive);

    private static (string Ar, string En, string Fr) LegacyStageLabel(ProductionStage s) => s switch
    {
        ProductionStage.Design => ("التصميم CAD", "CAD Design", "Conception CAO"),
        ProductionStage.Milling => ("التفريز CAM", "CAM Milling", "Usinage FAO"),
        ProductionStage.Layering => ("الطبقات / البورسلين", "Layering / Porcelain", "Stratification / Céramique"),
        ProductionStage.Glazing => ("الجليز", "Glazing", "Glaçage"),
        ProductionStage.QC => ("الجودة QC", "Quality QC", "Contrôle Qualité"),
        _ => (s.ToString(), s.ToString(), s.ToString()),
    };

    private static void RollUpCaseStatus(DentalCase entity)
    {
        var allDone = entity.Stages.All(s => s.Status is StageStatus.Completed or StageStatus.Skipped);
        var anyActive = entity.Stages.Any(s => s.Status is StageStatus.InProgress or StageStatus.Completed or StageStatus.RevisionRequired);

        if (allDone && entity.Status is CaseStatus.Received or CaseStatus.InProduction or CaseStatus.Remake)
            entity.Status = CaseStatus.ReadyForDelivery;
        else if (anyActive && entity.Status == CaseStatus.Received)
            entity.Status = CaseStatus.InProduction;
    }

    private sealed record UserScopeInfo(
        Guid UserId,
        bool RestrictToOwnCases,
        HashSet<string> AllowedStages,
        List<string> AllowedCategories);

    /// <summary>
    /// The board and quick-scan shortcuts still honour a dynamic workflow's approval gates
    /// (manager approval, doctor design approval, on hold) for every stage they would complete.
    /// </summary>
    private async Task EnsureWorkflowGatesAsync(DentalCase entity, IEnumerable<CaseStage> completing, CancellationToken ct)
    {
        if (!entity.WorkflowTemplateId.HasValue) return;
        var open = completing.Where(s => s.Status is not (StageStatus.Completed or StageStatus.Skipped)).ToList();
        if (open.Count == 0) return;
        var hasApprovedDesign = await db.CaseDesigns.AsNoTracking().AnyAsync(d =>
            d.CaseId == entity.Id && d.Direction == DesignDirection.LabToDoctor && d.Status == DesignReviewStatus.Approved, ct);
        foreach (var s in open) WorkflowTransitionGuard.EnsureCanComplete(s, hasApprovedDesign);
    }

    /// <summary>Users limited to their own cases get "not found" for anyone else's, as in <see cref="GetByIdAsync"/>.</summary>
    private async Task EnsureCaseInScopeAsync(Guid caseId, CancellationToken ct)
    {
        var scope = await ResolveCurrentUserScopeAsync(ct);
        if (scope is { RestrictToOwnCases: true } &&
            !await db.CaseStages.AnyAsync(s => s.CaseId == caseId && s.AssignedTechnicianId == scope.UserId, ct))
            throw new NotFoundException(nameof(DentalCase), caseId);
    }

    private async Task<UserScopeInfo?> ResolveCurrentUserScopeAsync(CancellationToken ct)
    {
        if (!currentUser.UserId.HasValue) return null;
        if (currentUser.Role is AppRoles.PlatformAdmin or AppRoles.LabOwner or AppRoles.LabManager or AppRoles.Supervisor)
            return null;

        var user = await db.Users.AsNoTracking().FirstOrDefaultAsync(u => u.Id == currentUser.UserId.Value, ct);
        if (user is null) return null;

        var perms = user.ResolvePermissions();
        var restrict = perms.OnlyAssignedCases || !perms.CanViewAllCases || user.Role == AppRoles.Technician;
        if (!restrict) return null;

        var stages = (user.AllowedStagesCsv ?? string.Empty)
            .Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
            .ToHashSet(StringComparer.OrdinalIgnoreCase);

        var categories = (user.AllowedCategoriesCsv ?? string.Empty)
            .Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
            .ToList();

        return new UserScopeInfo(user.Id, true, stages, categories);
    }

    private CaseDetailDto MapDetail(DentalCase c, string? parentCaseNumber = null)
    {
        var fallbackClinic = c.Clinic ?? c.Doctor?.Clinics?.FirstOrDefault(cl => cl.IsDefault) ?? c.Doctor?.Clinics?.FirstOrDefault();
        return new(
        c.Id,
        c.CaseNumber,
        c.DoctorId,
        c.Doctor?.FullNameAr ?? string.Empty,
        c.Doctor?.FullNameEn ?? string.Empty,
        c.Doctor?.Phone ?? string.Empty,
        c.ClinicId,
        c.Clinic?.Name ?? fallbackClinic?.Name,
        c.PatientName,
        c.ImpressionMode,
        c.DeliveryMethod,
        c.PickupAddress,
        c.DueDateUtc,
        c.IsUrgent,
        c.IsMockup,
        c.Notes,
        c.ShadeDiagramImageBase64,
        c.ShadeDiagramNotesJson,
        c.Status,
        ShowMoney ? c.Subtotal : null,
        ShowMoney ? c.DiscountAmount : null,
        ShowMoney ? c.TotalAmount : null,
        ShowMoney ? c.AdvanceDepositAmount : null,
        c.InvoiceId,
        c.Invoice?.InvoiceNumber,
        c.ParentCaseId,
        c.RemakeReason,
        c.RemakeFaultParty,
        c.OriginalResponsibleTechnicianId,
        c.OriginalResponsibleTechnicianName,
        c.OriginalStageAttributionJson,
        c.CreatedAtUtc,
        c.CompletedAtUtc,
        c.DeliveredAtUtc,
        c.Items.Select(i => new CaseItemDto(
            i.Id, i.LabServiceId, i.CategorySnapshot, i.ServiceNameSnapshotAr, i.ServiceNameSnapshotEn,
            i.ToothNumbersCsv, i.UnitCount, i.Shade, i.ShadeNotes,
            ShowMoney ? i.UnitPrice : null, i.PriceSource, ShowMoney ? i.LineTotal : null, i.OdontogramJson)).ToList(),
        c.Stages.OrderBy(s => s.SortOrder).Select(s => new CaseStageDto(
            s.Id, s.Stage, s.SortOrder, s.Status, s.AssignedTechnicianId, s.AssignedTechnicianName,
            s.CompletedByUserName, s.Notes, s.StartedAtUtc, s.CompletedAtUtc,
            s.StageCode, s.StageNameAr, s.StageNameEn, s.StageNameFr,
            s.DepartmentId, s.DepartmentName, s.EstimatedHours, s.IsMandatory,
            s.RequiresManagerApproval, s.RequiresDoctorApproval, s.AllowReturnToPrevious,
            WorkflowTransitionGuard.ParseAllowedNextCodes(s.AllowedNextStageCodesJson),
            s.IsPaused, s.IsOnHold, s.HoldReason, s.ApprovedByManagerName, s.ApprovedAtUtc,
            s.ProblemReported, s.ProblemDescription)).ToList(),
        c.Attachments.OrderByDescending(a => a.CreatedAtUtc).Select(a => new CaseAttachmentDto(
            a.Id, a.CaseId, a.Stage, a.Category, a.OriginalFileName, a.ContentType,
            a.Extension, a.SizeBytes, a.Sha256Hex, a.Caption, a.UploadedByName, a.CreatedAtUtc)).ToList(),
        c.History.OrderByDescending(h => h.CreatedAtUtc).Select(h => new CaseHistoryDto(
            h.Id, h.ActorName, h.Action, h.Details, h.CreatedAtUtc)).ToList(),
        c.WorkflowTemplateId,
        c.WorkflowTemplateNameSnapshot,
        c.CurrentDepartmentId,
        c.CurrentDepartmentName,
        c.IsOnHold,
        c.HoldReason,
        c.Doctor?.Code,
        fallbackClinic?.Governorate,
        fallbackClinic?.City,
        parentCaseNumber,
        fallbackClinic?.Address,
        c.Doctor?.WhatsApp,
        c.HasTryIn,
        c.TryInStatus,
        c.TryInSentAtUtc,
        c.TryInReturnedAtUtc,
        c.TryInCount,
        c.TryInNotes,
        c.TryInLogs.OrderByDescending(l => l.AttemptNumber).Select(l => new CaseTryInLogDto(
            l.Id, l.AttemptNumber, l.SentAtUtc, l.ReturnedAtUtc, l.ApprovedAfterTryIn,
            l.SentByName, l.ReturnedByName, l.DoctorFeedback, l.Notes)).ToList());
    }
}

public sealed class CaseAttachmentService(
    AppDbContext db,
    ITenantContext tenantContext,
    ICurrentUser currentUser,
    IFileStorageService storage) : ICaseAttachmentService
{
    public async Task<IReadOnlyList<CaseAttachmentDto>> ListAsync(Guid caseId, CancellationToken ct = default)
    {
        if (!await db.DentalCases.AnyAsync(c => c.Id == caseId, ct))
            throw new NotFoundException(nameof(DentalCase), caseId);

        return await db.CaseAttachments.AsNoTracking()
            .Where(a => a.CaseId == caseId)
            .OrderByDescending(a => a.CreatedAtUtc)
            .Select(a => new CaseAttachmentDto(
                a.Id, a.CaseId, a.Stage, a.Category, a.OriginalFileName, a.ContentType,
                a.Extension, a.SizeBytes, a.Sha256Hex, a.Caption, a.UploadedByName, a.CreatedAtUtc))
            .ToListAsync(ct);
    }

    public async Task<CaseAttachmentDto> UploadAsync(
        Guid caseId,
        string fileName,
        Stream content,
        long sizeBytes,
        AttachmentCategory category,
        ProductionStage? stage,
        string? caption,
        CancellationToken ct = default)
    {
        var tenantId = tenantContext.GetRequiredTenantId();
        if (!await db.DentalCases.AnyAsync(c => c.Id == caseId, ct))
            throw new NotFoundException(nameof(DentalCase), caseId);

        var header = new byte[32];
        int headerRead;
        Stream uploadStream;
        if (content.CanSeek)
        {
            headerRead = await content.ReadAsync(header, ct);
            content.Position = 0;
            uploadStream = content;
        }
        else
        {
            var ms = new MemoryStream();
            await content.CopyToAsync(ms, ct);
            ms.Position = 0;
            headerRead = await ms.ReadAsync(header, ct);
            ms.Position = 0;
            sizeBytes = ms.Length;
            uploadStream = ms;
        }

        var (ext, contentType) = FileSignatureValidator.Validate(fileName, header.AsSpan(0, headerRead), sizeBytes);
        var stored = await storage.SaveAsync(tenantId, ext, uploadStream, ct);

        if (!ReferenceEquals(uploadStream, content))
            await uploadStream.DisposeAsync();

        var attachment = new CaseAttachment
        {
            TenantId = tenantId,
            CaseId = caseId,
            Stage = stage,
            Category = category,
            OriginalFileName = Path.GetFileName(fileName),
            StorageKey = stored.StorageKey,
            ContentType = contentType,
            Extension = ext,
            SizeBytes = stored.SizeBytes,
            Sha256Hex = stored.Sha256Hex,
            Caption = caption?.Trim(),
            UploadedByUserId = currentUser.UserId ?? Guid.Empty,
            UploadedByName = currentUser.FullName,
        };

        db.CaseAttachments.Add(attachment);
        await db.SaveChangesAsync(ct);

        return new CaseAttachmentDto(
            attachment.Id, attachment.CaseId, attachment.Stage, attachment.Category,
            attachment.OriginalFileName, attachment.ContentType, attachment.Extension,
            attachment.SizeBytes, attachment.Sha256Hex, attachment.Caption,
            attachment.UploadedByName, attachment.CreatedAtUtc);
    }

    public async Task<(Stream Content, string ContentType, string FileName)> DownloadAsync(
        Guid caseId,
        Guid attachmentId,
        CancellationToken ct = default)
    {
        var att = await db.CaseAttachments.AsNoTracking()
                      .FirstOrDefaultAsync(a => a.Id == attachmentId && a.CaseId == caseId, ct)
                  ?? throw new NotFoundException(nameof(CaseAttachment), attachmentId);

        var stream = await storage.OpenReadAsync(att.StorageKey, ct);
        return (stream, att.ContentType, att.OriginalFileName);
    }

    public async Task DeleteAsync(Guid caseId, Guid attachmentId, CancellationToken ct = default)
    {
        var att = await db.CaseAttachments
                      .FirstOrDefaultAsync(a => a.Id == attachmentId && a.CaseId == caseId, ct)
                  ?? throw new NotFoundException(nameof(CaseAttachment), attachmentId);

        att.IsDeleted = true;
        att.DeletedAtUtc = DateTimeOffset.UtcNow;
        await db.SaveChangesAsync(ct);
    }
}
