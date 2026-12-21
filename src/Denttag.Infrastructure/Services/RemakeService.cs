using Denttag.Application.Common;
using System.Text.Json;
using Denttag.Application.Abstractions;
using Denttag.Application.Cases;
using Denttag.Application.Platform;
using Denttag.Application.Remakes;
using Denttag.Domain.Entities;
using Denttag.Domain.Exceptions;
using Denttag.Domain.Rules;
using Denttag.Infrastructure.Identity;
using Denttag.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace Denttag.Infrastructure.Services;

public sealed class RemakeService(
    AppDbContext db,
    ITenantContext tenantContext,
    ICurrentUser currentUser,
    ITenantSequenceGenerator sequences,
    ICaseService caseService,
    INotificationService notifications,
    ILabCacheService cache) : IRemakeService
{
    private static readonly JsonSerializerOptions JsonOpts = new(JsonSerializerDefaults.Web);
    private static readonly string[] ReasonCacheSegments = [LabCacheKeys.RemakeReasonsActive, LabCacheKeys.RemakeReasonsAll];

    private static readonly (string Code, string Ar, string En, string Fr)[] DefaultReasons =
    [
        ("POOR_MARGINAL_FIT", "عدم تطابق الحواف (Poor Marginal Fit)", "Poor Marginal Fit", "Adaptation marginale insuffisante"),
        ("INCORRECT_OCCLUSION", "إطباق غير صحيح (Incorrect Occlusion)", "Incorrect Occlusion", "Occlusion incorrecte"),
        ("INCORRECT_SHADE", "لون غير مطابق (Incorrect Shade)", "Incorrect Shade", "Teinte incorrecte"),
        ("FRACTURE", "كسر في التركيبة (Fracture)", "Fracture", "Fracture de la prothèse"),
        ("DESIGN_ERROR", "خطأ في التصميم CAD (Design Error)", "Design Error", "Erreur de conception CAO"),
        ("MILLING_ERROR", "خطأ في التفريز CAM (Milling Error)", "Milling Error", "Erreur d'usinage FAO"),
        ("MATERIAL_DEFECT", "عيب في الخامة (Material Defect)", "Material Defect", "Défaut du matériau"),
        ("WRONG_TOOTH", "سن خاطئ (Wrong Tooth)", "Wrong Tooth", "Erreur de dent"),
        ("INCORRECT_PREP", "تحضير غير مناسب (Incorrect Preparation)", "Incorrect Preparation", "Préparation inadaptée"),
        ("CLINIC_ERROR", "خطأ طبعة / عيادة (Clinic Error)", "Clinic Error", "Erreur clinique / empreinte"),
        ("PATIENT_REQUEST", "طلب تعديل من المريض (Patient Request)", "Patient Request", "Demande du patient"),
        ("OTHER", "سبب آخر (Other)", "Other", "Autre"),
    ];

    public Task<IReadOnlyList<RemakeReasonOptionDto>> ListReasonsAsync(bool includeInactive = false, CancellationToken ct = default)
    {
        var tenantId = tenantContext.GetRequiredTenantId();
        var segment = includeInactive ? LabCacheKeys.RemakeReasonsAll : LabCacheKeys.RemakeReasonsActive;
        return cache.GetOrCreateAsync<IReadOnlyList<RemakeReasonOptionDto>>(
            tenantId,
            segment,
            TimeSpan.FromMinutes(10),
            async innerCt =>
            {
                await EnsureDefaultReasonsSeededAsync(tenantId, innerCt);

                var q = db.RemakeReasonOptions.AsNoTracking();
                if (!includeInactive) q = q.Where(r => r.IsActive);

                return await q.OrderBy(r => r.SortOrder).ThenBy(r => r.NameAr)
                    .Select(r => new RemakeReasonOptionDto(r.Id, r.Code, r.NameAr, r.NameEn, r.NameFr, r.IsDefault, r.IsActive, r.SortOrder))
                    .ToListAsync(innerCt);
            },
            ct);
    }

    public async Task<RemakeReasonOptionDto> UpsertReasonAsync(Guid? id, UpsertRemakeReasonRequest request, CancellationToken ct = default)
    {
        var tenantId = tenantContext.GetRequiredTenantId();
        if (string.IsNullOrWhiteSpace(request.NameAr))
            throw new DomainRuleException("اسم سبب إعادة التصنيع مطلوب.", "remake_reason_required");

        RemakeReasonOption entity;
        if (id.HasValue)
        {
            entity = await db.RemakeReasonOptions.FirstOrDefaultAsync(r => r.Id == id.Value, ct)
                     ?? throw new NotFoundException(nameof(RemakeReasonOption), id.Value);
        }
        else
        {
            var nextOrder = (await db.RemakeReasonOptions.AsNoTracking().MaxAsync(r => (int?)r.SortOrder, ct) ?? 0) + 1;
            var code = string.IsNullOrWhiteSpace(request.Code)
                ? $"CUSTOM_{nextOrder:D2}"
                : request.Code.Trim().ToUpperInvariant().Replace(' ', '_');
            entity = new RemakeReasonOption
            {
                TenantId = tenantId,
                Code = code,
                IsDefault = false,
                SortOrder = nextOrder,
            };
            db.RemakeReasonOptions.Add(entity);
        }

        entity.NameAr = request.NameAr.Trim();
        entity.NameEn = string.IsNullOrWhiteSpace(request.NameEn) ? entity.NameAr : request.NameEn.Trim();
        entity.NameFr = string.IsNullOrWhiteSpace(request.NameFr) ? entity.NameEn : request.NameFr.Trim();
        entity.IsActive = request.IsActive;

        await db.SaveChangesAsync(ct);
        await cache.RemoveManyAsync(tenantId, ReasonCacheSegments, ct);
        return new RemakeReasonOptionDto(entity.Id, entity.Code, entity.NameAr, entity.NameEn, entity.NameFr, entity.IsDefault, entity.IsActive, entity.SortOrder);
    }

    public async Task DeleteReasonAsync(Guid id, CancellationToken ct = default)
    {
        var entity = await db.RemakeReasonOptions.FirstOrDefaultAsync(r => r.Id == id, ct)
                     ?? throw new NotFoundException(nameof(RemakeReasonOption), id);
        if (entity.IsDefault)
        {
            entity.IsActive = false;
        }
        else
        {
            db.RemakeReasonOptions.Remove(entity);
        }
        await db.SaveChangesAsync(ct);
        await cache.RemoveManyAsync(entity.TenantId, ReasonCacheSegments, ct);
    }

    public async Task<CaseDetailDto> CreateAdvancedRemakeAsync(Guid originalCaseId, AdvancedCreateRemakeRequest request, CancellationToken ct = default)
    {
        var tenantId = tenantContext.GetRequiredTenantId();
        var original = await db.DentalCases.AsNoTracking()
                           .Include(c => c.Items).ThenInclude(i => i.LabService)
                           .Include(c => c.Stages)
                           .FirstOrDefaultAsync(c => c.Id == originalCaseId, ct)
                       ?? throw new NotFoundException(nameof(DentalCase), originalCaseId);

        var reason = await ResolveRemakeReasonAsync(request, ct);
        var (items, selectionSnapshots) = BuildRemakeItems(tenantId, original, request);
        var attribution = BuildStageAttribution(original);
        var people = await LoadRemakeAssignmentsAsync(tenantId, request, attribution, ct);

        var (seq, casePrefix) = await sequences.NextCaseAsync(tenantId, ct);
        var suffix = request.Scope == RemakeScope.PartialItems ? "RP" : "R";
        var remakeNumber = $"{casePrefix}-{DateTimeOffset.UtcNow.Year}-{seq:D5}-{suffix}";

        var remake = NewRemakeCase(tenantId, remakeNumber, original, request, reason, items, selectionSnapshots, attribution, people);
        db.DentalCases.Add(remake);
        await db.SaveChangesAsync(ct);

        await NotifyRemakeCreatedAsync(tenantId, original, remake, request, reason, people.ReassignTo, ct);
        return await caseService.GetByIdAsync(remake.Id, ct);
    }

    private const int DefaultRemakeTurnaroundDays = 2;

    /// <summary>Who answers for the remake and where it goes first.</summary>
    private sealed record RemakeAssignments(
        Guid? ResponsibleTechnicianId, string? ResponsibleTechnicianName,
        AppUser? ReassignTo, LabDepartment? Department, Supplier? Supplier);

    private sealed record StageAttribution(string Stage, Guid? TechnicianId, string TechnicianName);

    private async Task<string> ResolveRemakeReasonAsync(AdvancedCreateRemakeRequest request, CancellationToken ct)
    {
        var reasonText = request.Reason?.Trim() ?? string.Empty;
        if (string.IsNullOrWhiteSpace(reasonText) && request.ReasonId is { } reasonId)
        {
            reasonText = await db.RemakeReasonOptions.AsNoTracking()
                .Where(r => r.Id == reasonId)
                .Select(r => r.NameAr)
                .FirstOrDefaultAsync(ct) ?? string.Empty;
        }
        if (string.IsNullOrWhiteSpace(reasonText))
            throw new DomainRuleException("سبب إعادة التصنيع مطلوب.", "remake_reason_required");
        return reasonText;
    }

    /// <summary>The whole case, or only the chosen lines and teeth, priced by the payment type.</summary>
    private static (List<CaseItem> Items, List<object> SelectionSnapshots) BuildRemakeItems(
        Guid tenantId, DentalCase original, AdvancedCreateRemakeRequest request)
    {
        var isFree = request.PaymentType == RemakePaymentType.Free;
        if (request.Scope != RemakeScope.PartialItems)
        {
            var full = original.Items
                .Select(item => CopyRemakeLine(tenantId, item, item.ToothNumbersCsv, item.UnitCount, null, null, isFree))
                .ToList();
            return (full, []);
        }

        if (request.SelectedItems is null || request.SelectedItems.Count == 0)
            throw new DomainRuleException("اختر سناً أو بنداً واحداً على الأقل لإعادة التصنيع الجزئي.", "partial_remake_items_required");

        var originalItems = original.Items.ToDictionary(i => i.Id);
        var items = new List<CaseItem>();
        var snapshots = new List<object>();
        foreach (var selection in request.SelectedItems)
        {
            if (!originalItems.TryGetValue(selection.CaseItemId, out var originalItem))
                throw new NotFoundException(nameof(CaseItem), selection.CaseItemId);

            var (teethCsv, units) = SelectRemakeTeeth(originalItem, selection.SelectedToothNumbersCsv);
            items.Add(CopyRemakeLine(tenantId, originalItem, teethCsv, units, selection.MaterialOverride, selection.ShadeOverride, isFree));
            snapshots.Add(new
            {
                originalItem.Id,
                originalItem.ServiceNameSnapshotAr,
                OriginalTeeth = originalItem.ToothNumbersCsv,
                RemakeTeeth = teethCsv,
                Units = units,
            });
        }
        return (items, snapshots);
    }

    /// <summary>The teeth picked for a partial remake; for per-tooth work they must come from the original line.</summary>
    private static (string TeethCsv, int Units) SelectRemakeTeeth(CaseItem originalItem, string? selectedCsv)
    {
        var unitType = originalItem.LabService?.UnitType ?? ServiceUnitType.PerTooth;
        var originalTeeth = FdiToothValidator.ParseAndValidate(originalItem.ToothNumbersCsv, unitType);
        var selected = string.IsNullOrWhiteSpace(selectedCsv)
            ? originalTeeth
            : FdiToothValidator.ParseAndValidate(selectedCsv, unitType);

        if (unitType == ServiceUnitType.PerTooth && originalTeeth.Count > 0)
        {
            var allowed = originalTeeth.ToHashSet();
            var invalidTooth = selected.FirstOrDefault(t => !allowed.Contains(t));
            if (invalidTooth != 0)
                throw new DomainRuleException($"السن {invalidTooth} غير موجود ضمن البند الأصلي.", "tooth_not_in_original_item");
        }
        return (FdiToothValidator.FormatCsv(selected), CasePricingCalculator.ComputeUnitCount(unitType, selected));
    }

    private static CaseItem CopyRemakeLine(
        Guid tenantId, CaseItem source, string teethCsv, int units, string? materialOverride, string? shadeOverride, bool isFree)
    {
        var unitPrice = isFree ? 0m : source.UnitPrice;
        return new CaseItem
        {
            TenantId = tenantId,
            OriginalCaseItemId = source.Id,
            LabServiceId = source.LabServiceId,
            CategorySnapshot = source.CategorySnapshot,
            MaterialSnapshot = string.IsNullOrWhiteSpace(materialOverride) ? source.MaterialSnapshot : materialOverride.Trim(),
            ServiceNameSnapshotAr = source.ServiceNameSnapshotAr,
            ServiceNameSnapshotEn = source.ServiceNameSnapshotEn,
            ToothNumbersCsv = teethCsv,
            UnitCount = units,
            Shade = string.IsNullOrWhiteSpace(shadeOverride) ? source.Shade : shadeOverride.Trim().ToUpperInvariant(),
            ShadeNotes = source.ShadeNotes,
            UnitPrice = unitPrice,
            PriceSource = isFree ? PriceSource.ManualOverride : source.PriceSource,
            LineTotal = decimal.Round(unitPrice * units, 5, MidpointRounding.AwayFromZero),
        };
    }

    /// <summary>Free costs nothing, partly paid charges only the agreed amount; the original case is never billed again.</summary>
    private static (decimal Subtotal, decimal Discount, decimal Total) ComputeRemakeTotals(
        IReadOnlyList<CaseItem> items, AdvancedCreateRemakeRequest request)
    {
        var subtotal = decimal.Round(items.Sum(i => i.LineTotal), 5, MidpointRounding.AwayFromZero);
        switch (request.PaymentType)
        {
            case RemakePaymentType.Free:
                return (subtotal, 0m, 0m);
            case RemakePaymentType.PartiallyPaid:
                var charge = decimal.Round(Math.Clamp(request.ChargeToDoctorAmount ?? 0m, 0m, subtotal), 5, MidpointRounding.AwayFromZero);
                return (subtotal, decimal.Round(Math.Max(0m, subtotal - charge), 5, MidpointRounding.AwayFromZero), charge);
            default:
                return (subtotal, 0m, subtotal);
        }
    }

    private static List<StageAttribution> BuildStageAttribution(DentalCase original) =>
        original.Stages.OrderBy(s => s.SortOrder)
            .Where(s => s.AssignedTechnicianId.HasValue || s.CompletedByUserId.HasValue)
            .Select(s => new StageAttribution(
                string.IsNullOrWhiteSpace(s.StageNameAr) ? s.Stage.ToString() : s.StageNameAr,
                s.CompletedByUserId ?? s.AssignedTechnicianId,
                s.CompletedByUserName ?? s.AssignedTechnicianName ?? "—"))
            .ToList();

    /// <summary>The responsible technician defaults to whoever worked last on the original case.</summary>
    private async Task<RemakeAssignments> LoadRemakeAssignmentsAsync(
        Guid tenantId, AdvancedCreateRemakeRequest request, IReadOnlyList<StageAttribution> attribution, CancellationToken ct)
    {
        Guid? responsibleId = request.ResponsibleTechnicianId;
        string? responsibleName = null;
        if (responsibleId is { } id)
        {
            responsibleName = await db.Users.AsNoTracking()
                .Where(u => u.Id == id && u.TenantId == tenantId)
                .Select(u => u.FullName).FirstOrDefaultAsync(ct);
        }
        else if (attribution.Count > 0)
        {
            responsibleId = attribution[^1].TechnicianId;
            responsibleName = attribution[^1].TechnicianName;
        }

        var reassignTo = request.ReassignToTechnicianId is { } techId
            ? await db.Users.AsNoTracking().FirstOrDefaultAsync(u => u.Id == techId && u.TenantId == tenantId && u.IsActive, ct)
            : null;
        var department = request.AssignedDepartmentId is { } deptId
            ? await db.LabDepartments.AsNoTracking().FirstOrDefaultAsync(d => d.Id == deptId, ct)
            : null;
        var supplier = request.SupplierId is { } supplierId
            ? await db.Suppliers.AsNoTracking().FirstOrDefaultAsync(s => s.Id == supplierId, ct)
            : null;
        return new RemakeAssignments(responsibleId, responsibleName, reassignTo, department, supplier);
    }

    /// <summary>The remake repeats the original stages; the first one can go to another department and technician.</summary>
    private static List<CaseStage> CopyRemakeStages(Guid tenantId, DentalCase original, RemakeAssignments people) =>
        original.Stages.OrderBy(s => s.SortOrder).Select((s, idx) =>
        {
            var isFirst = idx == 0;
            var tech = isFirst ? people.ReassignTo : null;
            var dept = isFirst ? people.Department : null;
            return new CaseStage
            {
                TenantId = tenantId,
                Stage = s.Stage,
                StageCode = s.StageCode,
                StageNameAr = s.StageNameAr,
                StageNameEn = s.StageNameEn,
                StageNameFr = s.StageNameFr,
                DepartmentId = dept?.Id ?? s.DepartmentId,
                DepartmentName = dept?.NameAr ?? s.DepartmentName,
                SortOrder = idx + 1,
                EstimatedHours = s.EstimatedHours,
                IsMandatory = s.IsMandatory,
                RequiresManagerApproval = s.RequiresManagerApproval,
                RequiresDoctorApproval = s.RequiresDoctorApproval,
                AllowReturnToPrevious = s.AllowReturnToPrevious,
                AllowedNextStageCodesJson = s.AllowedNextStageCodesJson,
                Status = tech is not null ? StageStatus.InProgress : StageStatus.NotStarted,
                AssignedTechnicianId = tech?.Id,
                AssignedTechnicianName = tech?.FullName,
                StartedAtUtc = tech is not null ? DateTimeOffset.UtcNow : null,
            };
        }).ToList();

    private DentalCase NewRemakeCase(
        Guid tenantId, string remakeNumber, DentalCase original, AdvancedCreateRemakeRequest request, string reason,
        List<CaseItem> items, List<object> selectionSnapshots, List<StageAttribution> attribution, RemakeAssignments people)
    {
        var (subtotal, discount, total) = ComputeRemakeTotals(items, request);
        var stages = CopyRemakeStages(tenantId, original, people);
        var firstStage = stages.FirstOrDefault();
        return new DentalCase
        {
            TenantId = tenantId,
            CaseNumber = remakeNumber,
            DoctorId = original.DoctorId,
            ClinicId = original.ClinicId,
            PatientName = original.PatientName,
            ImpressionMode = original.ImpressionMode,
            DeliveryMethod = DeliveryMethod.LabCourier,
            PickupAddress = original.PickupAddress,
            DueDateUtc = request.DueDateUtc == default ? DateTimeOffset.UtcNow.AddDays(DefaultRemakeTurnaroundDays) : request.DueDateUtc,
            IsUrgent = true,
            IsMockup = original.IsMockup,
            Notes = string.IsNullOrWhiteSpace(request.Notes) ? original.Notes : request.Notes.Trim(),
            ShadeDiagramImageBase64 = original.ShadeDiagramImageBase64,
            ShadeDiagramNotesJson = original.ShadeDiagramNotesJson,
            Status = CaseStatus.Remake,
            Subtotal = subtotal,
            DiscountAmount = discount,
            TotalAmount = total,
            ParentCaseId = original.Id,
            RemakeReason = reason,
            RemakeReasonId = request.ReasonId,
            RemakeFaultParty = request.FaultParty,
            RemakeScope = request.Scope,
            RemakePaymentType = request.PaymentType,
            RemakeCost = decimal.Round(Math.Max(0m, request.RemakeCost), 5, MidpointRounding.AwayFromZero),
            RemakeDepartmentId = people.Department?.Id ?? firstStage?.DepartmentId,
            RemakeDepartmentName = people.Department?.NameAr ?? firstStage?.DepartmentName,
            RemakeSupplierId = people.Supplier?.Id,
            RemakeSupplierName = people.Supplier?.Name,
            RemakeParentItemsJson = selectionSnapshots.Count > 0 ? JsonSerializer.Serialize(selectionSnapshots, JsonOpts) : null,
            OriginalResponsibleTechnicianId = people.ResponsibleTechnicianId,
            OriginalResponsibleTechnicianName = people.ResponsibleTechnicianName,
            OriginalStageAttributionJson = JsonSerializer.Serialize(attribution, JsonOpts),
            WorkflowTemplateId = original.WorkflowTemplateId,
            WorkflowTemplateNameSnapshot = original.WorkflowTemplateNameSnapshot,
            WorkflowSnapshotJson = original.WorkflowSnapshotJson,
            CurrentDepartmentId = firstStage?.DepartmentId,
            CurrentDepartmentName = firstStage?.DepartmentName,
            CurrentStageCode = firstStage?.StageCode,
            CurrentStageNameAr = firstStage?.StageNameAr,
            CurrentStageNameEn = firstStage?.StageNameEn,
            CreatedByUserId = currentUser.UserId ?? Guid.Empty,
            Items = items,
            Stages = stages,
            History =
            [
                new CaseHistory
                {
                    TenantId = tenantId,
                    ActorUserId = currentUser.UserId ?? Guid.Empty,
                    ActorName = currentUser.FullName,
                    Action = request.Scope == RemakeScope.PartialItems ? "PartialRemakeCreated" : "FullRemakeCreated",
                    Details = $"{request.Scope} remake of {original.CaseNumber} ({items.Sum(i => i.UnitCount)}u, {request.FaultParty}, {request.PaymentType}) — Reason: {reason}",
                },
            ],
        };
    }

    private async Task NotifyRemakeCreatedAsync(
        Guid tenantId, DentalCase original, DentalCase remake, AdvancedCreateRemakeRequest request, string reason,
        AppUser? reassignTo, CancellationToken ct)
    {
        var isPartial = request.Scope == RemakeScope.PartialItems;
        if (reassignTo is not null)
        {
            await notifications.NotifyEventAsync(
                tenantId, reassignTo.Id, null, "Remakes", "Urgent", "RemakeAssigned",
                $"⚡ حالة Remake {(isPartial ? "جزئية" : "كاملة")} موجهة لك: {remake.CaseNumber}",
                $"المريض: {remake.PatientName} · الأسنان: {string.Join(", ", remake.Items.Select(i => i.ToothNumbersCsv))} · السبب: {reason}",
                $"Remake assigned: {remake.CaseNumber}",
                $"Patient: {remake.PatientName} · Reason: {reason}",
                null, null, "cases", remake.Id.ToString(), ct: ct);
        }

        await notifications.NotifyEventAsync(
            tenantId, null, "LabLeadership", "Remakes", "Warning", "RemakeCreated",
            $"تم فتح Remake {(isPartial ? "جزئي" : "كامل")} — {remake.CaseNumber}",
            $"أصل الحالة: {original.CaseNumber} · المسؤولية: {request.FaultParty} · التكلفة: {remake.RemakeCost:0.##} ج.م · السبب: {reason}",
            $"Remake created — {remake.CaseNumber}",
            $"Original: {original.CaseNumber} · Fault: {request.FaultParty} · Reason: {reason}",
            null, null, "remakes", remake.Id.ToString(), ct: ct);
    }

    public Task<IReadOnlyList<RemakeListItemDto>> ListRemakesAsync(
        DateTimeOffset? fromUtc = null,
        DateTimeOffset? toUtc = null,
        Guid? technicianId = null,
        Guid? departmentId = null,
        Guid? doctorId = null,
        RemakeFaultParty? faultParty = null,
        RemakePaymentType? paymentType = null,
        CancellationToken ct = default)
        => QueryRemakesAsync(fromUtc, toUtc, technicianId, departmentId, doctorId, faultParty, paymentType, skip: null, limit: ListLimit, ct);

    public async Task<Denttag.Application.Common.PagedResult<RemakeListItemDto>> ListRemakesPagedAsync(
        int page,
        int pageSize,
        DateTimeOffset? fromUtc = null,
        DateTimeOffset? toUtc = null,
        Guid? technicianId = null,
        Guid? departmentId = null,
        Guid? doctorId = null,
        RemakeFaultParty? faultParty = null,
        RemakePaymentType? paymentType = null,
        CancellationToken ct = default)
    {
        var normPage = page < 1 ? 1 : page;
        var normSize = pageSize is < 1 or > 200 ? 25 : pageSize;
        var baseQ = BuildRemakesFilter(fromUtc, toUtc, technicianId, departmentId, doctorId, faultParty, paymentType);
        var total = await baseQ.CountAsync(ct);
        if (total == 0)
            return Denttag.Application.Common.PagedResult<RemakeListItemDto>.Create([], normPage, normSize, 0);

        var items = await QueryRemakesAsync(
            fromUtc, toUtc, technicianId, departmentId, doctorId, faultParty, paymentType,
            skip: (normPage - 1) * normSize, limit: normSize, ct);
        return Denttag.Application.Common.PagedResult<RemakeListItemDto>.Create(items, normPage, normSize, total);
    }

    private const int ListLimit = 200;

    private IQueryable<DentalCase> BuildRemakesFilter(
        DateTimeOffset? fromUtc,
        DateTimeOffset? toUtc,
        Guid? technicianId,
        Guid? departmentId,
        Guid? doctorId,
        RemakeFaultParty? faultParty,
        RemakePaymentType? paymentType)
    {
        var q = db.DentalCases.AsNoTracking()
            .Where(c => c.ParentCaseId != null || c.Status == CaseStatus.Remake);

        if (fromUtc.HasValue) q = q.Where(c => c.CreatedAtUtc >= fromUtc.Value);
        if (toUtc.HasValue) q = q.Where(c => c.CreatedAtUtc <= toUtc.Value);
        if (technicianId.HasValue)
            q = q.Where(c => c.OriginalResponsibleTechnicianId == technicianId.Value || c.Stages.Any(s => s.AssignedTechnicianId == technicianId.Value));
        if (departmentId.HasValue)
            q = q.Where(c => c.RemakeDepartmentId == departmentId.Value || c.CurrentDepartmentId == departmentId.Value);
        if (doctorId.HasValue) q = q.Where(c => c.DoctorId == doctorId.Value);
        if (faultParty.HasValue) q = q.Where(c => c.RemakeFaultParty == faultParty.Value);
        if (paymentType.HasValue) q = q.Where(c => c.RemakePaymentType == paymentType.Value);
        return q;
    }

    private async Task<IReadOnlyList<RemakeListItemDto>> QueryRemakesAsync(
        DateTimeOffset? fromUtc,
        DateTimeOffset? toUtc,
        Guid? technicianId,
        Guid? departmentId,
        Guid? doctorId,
        RemakeFaultParty? faultParty,
        RemakePaymentType? paymentType,
        int? skip,
        int? limit,
        CancellationToken ct)
    {
        var q = BuildRemakesFilter(fromUtc, toUtc, technicianId, departmentId, doctorId, faultParty, paymentType);
        var ordered = q.OrderByDescending(c => c.CreatedAtUtc);
        var skippedQ = skip.HasValue && skip.Value > 0 ? ordered.Skip(skip.Value) : ordered;
        var pagedQ = limit.HasValue ? skippedQ.Take(limit.Value) : skippedQ;

        // Column-only SQL projection — avoids loading ShadeDiagramImageBase64, WorkflowSnapshotJson, etc.
        var remakes = await pagedQ
            .Select(c => new
            {
                c.Id,
                c.CaseNumber,
                c.ParentCaseId,
                c.DoctorId,
                DoctorNameAr = c.Doctor != null ? c.Doctor.FullNameAr : string.Empty,
                DoctorNameEn = c.Doctor != null ? c.Doctor.FullNameEn : string.Empty,
                c.PatientName,
                c.RemakeScope,
                c.RemakeReason,
                c.RemakeFaultParty,
                c.RemakePaymentType,
                c.RemakeCost,
                c.TotalAmount,
                c.RemakeDepartmentName,
                c.CurrentDepartmentName,
                c.OriginalResponsibleTechnicianId,
                c.OriginalResponsibleTechnicianName,
                c.RemakeSupplierName,
                c.Status,
                c.CreatedAtUtc,
                c.DueDateUtc,
                c.CompletedAtUtc,
                Items = c.Items.Select(i => new { i.ToothNumbersCsv, i.UnitCount }).ToList(),
                Stages = c.Stages.Select(s => new { s.SortOrder, s.AssignedTechnicianId, s.AssignedTechnicianName }).ToList(),
            })
            .AsSplitQuery()
            .ToListAsync(ct);

        var parentIds = remakes.Where(r => r.ParentCaseId.HasValue).Select(r => r.ParentCaseId!.Value).Distinct().ToList();
        var parentNumbers = parentIds.Count == 0
            ? new Dictionary<Guid, string>()
            : await db.DentalCases.AsNoTracking()
                .Where(c => parentIds.Contains(c.Id))
                .Select(c => new { c.Id, c.CaseNumber })
                .ToDictionaryAsync(c => c.Id, c => c.CaseNumber, ct);

        return remakes.Select(r =>
        {
            var firstStage = r.Stages.OrderBy(s => s.SortOrder).FirstOrDefault();
            var payType = r.RemakePaymentType == RemakePaymentType.Free && r.TotalAmount > 0m ? RemakePaymentType.Paid : r.RemakePaymentType;
            return new RemakeListItemDto(
                r.Id,
                r.CaseNumber,
                r.ParentCaseId,
                r.ParentCaseId.HasValue && parentNumbers.TryGetValue(r.ParentCaseId.Value, out var pn) ? pn : null,
                r.DoctorId,
                r.DoctorNameAr,
                r.DoctorNameEn,
                r.PatientName,
                r.RemakeScope,
                string.Join(" | ", r.Items.Select(i => i.ToothNumbersCsv).Where(x => !string.IsNullOrEmpty(x))),
                r.Items.Sum(i => i.UnitCount),
                r.RemakeReason ?? string.Empty,
                r.RemakeFaultParty,
                payType,
                r.RemakeCost,
                r.TotalAmount,
                r.RemakeDepartmentName ?? r.CurrentDepartmentName,
                r.OriginalResponsibleTechnicianId,
                r.OriginalResponsibleTechnicianName,
                firstStage?.AssignedTechnicianId,
                firstStage?.AssignedTechnicianName,
                r.RemakeSupplierName,
                r.Status,
                r.CreatedAtUtc,
                r.DueDateUtc,
                r.CompletedAtUtc);
        }).ToList();
    }

    public async Task<RemakeReportDto> GetReportAsync(DateTimeOffset? fromUtc = null, DateTimeOffset? toUtc = null, CancellationToken ct = default)
    {
        var now = DateTimeOffset.UtcNow;
        var from = fromUtc ?? LabClock.StartOfMonthUtc(now);
        var to = toUtc ?? now;
        if (to < from) (from, to) = (to, from);

        var totalCases = await db.DentalCases.AsNoTracking()
            .CountAsync(c => c.ParentCaseId == null && c.Status != CaseStatus.Cancelled && c.CreatedAtUtc >= from && c.CreatedAtUtc <= to, ct);

        // The report counts every remake in the range, not just the first page of the list.
        var remakes = await QueryRemakesAsync(from, to, null, null, null, null, null, skip: null, limit: null, ct);

        var fullCount = remakes.Count(r => r.Scope == RemakeScope.FullCase);
        var partialCount = remakes.Count(r => r.Scope == RemakeScope.PartialItems);
        var freeCount = remakes.Count(r => r.PaymentType == RemakePaymentType.Free);
        var paidCount = remakes.Count(r => r.PaymentType == RemakePaymentType.Paid);
        var partPaidCount = remakes.Count(r => r.PaymentType == RemakePaymentType.PartiallyPaid);

        var pct = totalCases == 0 ? 0m : decimal.Round((decimal)remakes.Count / totalCases * 100m, 2, MidpointRounding.AwayFromZero);
        var completedWithDuration = remakes.Where(r => r.CompletedAtUtc.HasValue).Select(r => (r.CompletedAtUtc!.Value - r.CreatedAtUtc).TotalHours).ToList();
        var avgHours = completedWithDuration.Count == 0 ? 0.0 : Math.Round(completedWithDuration.Average(), 1);

        static List<RemakeBreakdownRowDto> GroupByKey(IEnumerable<RemakeListItemDto> src, Func<RemakeListItemDto, (string Key, string Label)> selector) =>
            src.GroupBy(r => selector(r).Key)
                .Select(g => new RemakeBreakdownRowDto(
                    g.Key,
                    selector(g.First()).Label,
                    g.Count(),
                    g.Sum(x => x.TotalUnits),
                    decimal.Round(g.Sum(x => x.RemakeCost), 2),
                    decimal.Round(g.Sum(x => x.ChargeToDoctor ?? 0m), 2)))
                .OrderByDescending(x => x.Count)
                .ToList();

        return new RemakeReportDto(
            from,
            to,
            totalCases,
            remakes.Count,
            fullCount,
            partialCount,
            pct,
            avgHours,
            freeCount,
            paidCount,
            partPaidCount,
            decimal.Round(remakes.Sum(r => r.RemakeCost), 2),
            decimal.Round(remakes.Sum(r => r.ChargeToDoctor ?? 0m), 2),
            ByTechnician: GroupByKey(remakes, r => (r.ResponsibleTechnicianId?.ToString() ?? "unassigned", r.ResponsibleTechnicianName ?? "غير محدد / Unassigned")),
            ByDepartment: GroupByKey(remakes, r => (r.DepartmentName ?? "unassigned", r.DepartmentName ?? "غير محدد / Unassigned")),
            ByDoctor: GroupByKey(remakes, r => (r.DoctorId.ToString(), r.DoctorNameAr)),
            BySupplier: GroupByKey(remakes.Where(r => !string.IsNullOrWhiteSpace(r.SupplierName)), r => (r.SupplierName!, r.SupplierName!)),
            ByReason: GroupByKey(remakes, r => (r.Reason, string.IsNullOrWhiteSpace(r.Reason) ? "—" : r.Reason)),
            ByFaultParty: GroupByKey(remakes, r => (r.FaultParty.ToString(), r.FaultParty.ToString())));
    }

    private async Task EnsureDefaultReasonsSeededAsync(Guid tenantId, CancellationToken ct)
    {
        if (await db.RemakeReasonOptions.AnyAsync(ct)) return;
        var order = 1;
        foreach (var (code, ar, en, fr) in DefaultReasons)
        {
            db.RemakeReasonOptions.Add(new RemakeReasonOption
            {
                TenantId = tenantId,
                Code = code,
                NameAr = ar,
                NameEn = en,
                NameFr = fr,
                IsDefault = true,
                IsActive = true,
                SortOrder = order++,
            });
        }
        await db.SaveChangesAsync(ct);
    }
}
