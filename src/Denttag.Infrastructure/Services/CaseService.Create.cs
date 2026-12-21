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

// Registering a new case: items, prices and stages.
public sealed partial class CaseService
{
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

    /// <summary>The chosen branch, or the doctor's main one. Archived branches take no new cases.</summary>
    private static DoctorClinic? PickClinic(Doctor doctor, Guid? clinicId)
    {
        var active = doctor.Clinics.Where(c => !c.IsArchived).ToList();
        if (clinicId is not { } id)
            return active.FirstOrDefault(c => c.IsDefault) ?? active.FirstOrDefault();
        return active.FirstOrDefault(c => c.Id == id)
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
}
