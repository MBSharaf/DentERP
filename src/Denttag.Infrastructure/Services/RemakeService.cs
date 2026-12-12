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

        string reasonText = request.Reason?.Trim() ?? string.Empty;
        if (request.ReasonId.HasValue)
        {
            var reasonOpt = await db.RemakeReasonOptions.AsNoTracking().FirstOrDefaultAsync(r => r.Id == request.ReasonId.Value, ct);
            if (reasonOpt is not null && string.IsNullOrWhiteSpace(reasonText))
                reasonText = reasonOpt.NameAr;
        }
        if (string.IsNullOrWhiteSpace(reasonText))
            throw new DomainRuleException("سبب إعادة التصنيع مطلوب.", "remake_reason_required");

        // Build Remake Items: Full Case OR Partial Selected Items/Teeth ONLY!
        var remakeItems = new List<CaseItem>();
        var parentSelectionSnapshots = new List<object>();

        if (request.Scope == RemakeScope.PartialItems)
        {
            if (request.SelectedItems is null || request.SelectedItems.Count == 0)
                throw new DomainRuleException("اختر سناً أو بنداً واحداً على الأقل لإعادة التصنيع الجزئي.", "partial_remake_items_required");

            var origItemMap = original.Items.ToDictionary(i => i.Id);
            foreach (var sel in request.SelectedItems)
            {
                if (!origItemMap.TryGetValue(sel.CaseItemId, out var origItem))
                    throw new NotFoundException(nameof(CaseItem), sel.CaseItemId);

                var unitType = origItem.LabService?.UnitType ?? ServiceUnitType.PerTooth;
                var origTeeth = FdiToothValidator.ParseAndValidate(origItem.ToothNumbersCsv, unitType);
                var selectedTeeth = string.IsNullOrWhiteSpace(sel.SelectedToothNumbersCsv)
                    ? origTeeth
                    : FdiToothValidator.ParseAndValidate(sel.SelectedToothNumbersCsv, unitType);

                if (unitType == ServiceUnitType.PerTooth && origTeeth.Count > 0)
                {
                    var origSet = origTeeth.ToHashSet();
                    var invalidTooth = selectedTeeth.FirstOrDefault(t => !origSet.Contains(t));
                    if (invalidTooth != 0)
                        throw new DomainRuleException($"السن {invalidTooth} غير موجود ضمن البند الأصلي.", "tooth_not_in_original_item");
                }

                var units = CasePricingCalculator.ComputeUnitCount(unitType, selectedTeeth);
                var unitPrice = request.PaymentType == RemakePaymentType.Free ? 0m : origItem.UnitPrice;
                var lineTotal = decimal.Round(unitPrice * units, 5, MidpointRounding.AwayFromZero);

                remakeItems.Add(new CaseItem
                {
                    TenantId = tenantId,
                    OriginalCaseItemId = origItem.Id,
                    LabServiceId = origItem.LabServiceId,
                    CategorySnapshot = origItem.CategorySnapshot,
                    MaterialSnapshot = string.IsNullOrWhiteSpace(sel.MaterialOverride) ? origItem.MaterialSnapshot : sel.MaterialOverride.Trim(),
                    ServiceNameSnapshotAr = origItem.ServiceNameSnapshotAr,
                    ServiceNameSnapshotEn = origItem.ServiceNameSnapshotEn,
                    ToothNumbersCsv = FdiToothValidator.FormatCsv(selectedTeeth),
                    UnitCount = units,
                    Shade = string.IsNullOrWhiteSpace(sel.ShadeOverride) ? origItem.Shade : sel.ShadeOverride.Trim().ToUpperInvariant(),
                    ShadeNotes = origItem.ShadeNotes,
                    UnitPrice = unitPrice,
                    PriceSource = request.PaymentType == RemakePaymentType.Free ? PriceSource.ManualOverride : origItem.PriceSource,
                    LineTotal = lineTotal,
                });

                parentSelectionSnapshots.Add(new
                {
                    origItem.Id,
                    origItem.ServiceNameSnapshotAr,
                    OriginalTeeth = origItem.ToothNumbersCsv,
                    RemakeTeeth = FdiToothValidator.FormatCsv(selectedTeeth),
                    Units = units,
                });
            }
        }
        else
        {
            foreach (var origItem in original.Items)
            {
                var unitPrice = request.PaymentType == RemakePaymentType.Free ? 0m : origItem.UnitPrice;
                var lineTotal = decimal.Round(unitPrice * origItem.UnitCount, 5, MidpointRounding.AwayFromZero);
                remakeItems.Add(new CaseItem
                {
                    TenantId = tenantId,
                    OriginalCaseItemId = origItem.Id,
                    LabServiceId = origItem.LabServiceId,
                    CategorySnapshot = origItem.CategorySnapshot,
                    MaterialSnapshot = origItem.MaterialSnapshot,
                    ServiceNameSnapshotAr = origItem.ServiceNameSnapshotAr,
                    ServiceNameSnapshotEn = origItem.ServiceNameSnapshotEn,
                    ToothNumbersCsv = origItem.ToothNumbersCsv,
                    UnitCount = origItem.UnitCount,
                    Shade = origItem.Shade,
                    ShadeNotes = origItem.ShadeNotes,
                    UnitPrice = unitPrice,
                    PriceSource = request.PaymentType == RemakePaymentType.Free ? PriceSource.ManualOverride : origItem.PriceSource,
                    LineTotal = lineTotal,
                });
            }
        }

        // Pricing strictly respects Free vs Paid vs PartiallyPaid (NEVER double-bills original case!)
        var itemsSubtotal = decimal.Round(remakeItems.Sum(i => i.LineTotal), 5, MidpointRounding.AwayFromZero);
        decimal finalTotal;
        decimal discountAmount = 0m;
        if (request.PaymentType == RemakePaymentType.Free)
        {
            finalTotal = 0m;
        }
        else if (request.PaymentType == RemakePaymentType.PartiallyPaid)
        {
            var charge = decimal.Round(Math.Clamp(request.ChargeToDoctorAmount ?? 0m, 0m, itemsSubtotal), 5, MidpointRounding.AwayFromZero);
            discountAmount = decimal.Round(Math.Max(0m, itemsSubtotal - charge), 5, MidpointRounding.AwayFromZero);
            finalTotal = charge;
        }
        else
        {
            finalTotal = itemsSubtotal;
        }

        // Resolve Attribution, Department, Technician, Supplier
        var attributionList = original.Stages.OrderBy(s => s.SortOrder)
            .Where(s => s.AssignedTechnicianId.HasValue || s.CompletedByUserId.HasValue)
            .Select(s => new
            {
                Stage = string.IsNullOrWhiteSpace(s.StageNameAr) ? s.Stage.ToString() : s.StageNameAr,
                TechnicianId = s.CompletedByUserId ?? s.AssignedTechnicianId,
                TechnicianName = s.CompletedByUserName ?? s.AssignedTechnicianName ?? "—",
            }).ToList();

        Guid? respTechId = request.ResponsibleTechnicianId;
        string? respTechName = null;
        if (respTechId.HasValue)
        {
            respTechName = await db.Users.AsNoTracking()
                .Where(u => u.Id == respTechId.Value && u.TenantId == tenantId)
                .Select(u => u.FullName).FirstOrDefaultAsync(ct);
        }
        else if (attributionList.Count > 0)
        {
            respTechId = attributionList[^1].TechnicianId;
            respTechName = attributionList[^1].TechnicianName;
        }

        AppUser? reassignTech = null;
        if (request.ReassignToTechnicianId.HasValue)
        {
            reassignTech = await db.Users.AsNoTracking()
                .FirstOrDefaultAsync(u => u.Id == request.ReassignToTechnicianId.Value && u.TenantId == tenantId && u.IsActive, ct);
        }

        LabDepartment? assignedDept = null;
        if (request.AssignedDepartmentId.HasValue)
        {
            assignedDept = await db.LabDepartments.AsNoTracking().FirstOrDefaultAsync(d => d.Id == request.AssignedDepartmentId.Value, ct);
        }

        Supplier? supplier = null;
        if (request.SupplierId.HasValue)
        {
            supplier = await db.Suppliers.AsNoTracking().FirstOrDefaultAsync(s => s.Id == request.SupplierId.Value, ct);
        }

        var (seq, casePrefix) = await sequences.NextCaseAsync(tenantId, ct);
        var remakeNumber = $"{casePrefix}-{DateTimeOffset.UtcNow.Year}-{seq:D5}-{(request.Scope == RemakeScope.PartialItems ? "RP" : "R")}";

        var orderedOriginalStages = original.Stages.OrderBy(s => s.SortOrder).ToList();
        var remakeStages = orderedOriginalStages.Select((s, idx) => new CaseStage
        {
            TenantId = tenantId,
            Stage = s.Stage,
            StageCode = s.StageCode,
            StageNameAr = s.StageNameAr,
            StageNameEn = s.StageNameEn,
            StageNameFr = s.StageNameFr,
            DepartmentId = idx == 0 && assignedDept is not null ? assignedDept.Id : s.DepartmentId,
            DepartmentName = idx == 0 && assignedDept is not null ? assignedDept.NameAr : s.DepartmentName,
            SortOrder = idx + 1,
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
        }).ToList();

        var firstStage = remakeStages.FirstOrDefault();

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
            Subtotal = itemsSubtotal,
            DiscountAmount = discountAmount,
            TotalAmount = finalTotal,
            ParentCaseId = original.Id,
            RemakeReason = reasonText,
            RemakeReasonId = request.ReasonId,
            RemakeFaultParty = request.FaultParty,
            RemakeScope = request.Scope,
            RemakePaymentType = request.PaymentType,
            RemakeCost = decimal.Round(Math.Max(0m, request.RemakeCost), 5, MidpointRounding.AwayFromZero),
            RemakeDepartmentId = assignedDept?.Id ?? firstStage?.DepartmentId,
            RemakeDepartmentName = assignedDept?.NameAr ?? firstStage?.DepartmentName,
            RemakeSupplierId = supplier?.Id,
            RemakeSupplierName = supplier?.Name,
            RemakeParentItemsJson = parentSelectionSnapshots.Count > 0 ? JsonSerializer.Serialize(parentSelectionSnapshots, JsonOpts) : null,
            OriginalResponsibleTechnicianId = respTechId,
            OriginalResponsibleTechnicianName = respTechName,
            OriginalStageAttributionJson = JsonSerializer.Serialize(attributionList, JsonOpts),
            WorkflowTemplateId = original.WorkflowTemplateId,
            WorkflowTemplateNameSnapshot = original.WorkflowTemplateNameSnapshot,
            WorkflowSnapshotJson = original.WorkflowSnapshotJson,
            CurrentDepartmentId = firstStage?.DepartmentId,
            CurrentDepartmentName = firstStage?.DepartmentName,
            CurrentStageCode = firstStage?.StageCode,
            CurrentStageNameAr = firstStage?.StageNameAr,
            CurrentStageNameEn = firstStage?.StageNameEn,
            CreatedByUserId = currentUser.UserId ?? Guid.Empty,
            Items = remakeItems,
            Stages = remakeStages,
            History =
            [
                new CaseHistory
                {
                    TenantId = tenantId,
                    ActorUserId = currentUser.UserId ?? Guid.Empty,
                    ActorName = currentUser.FullName,
                    Action = request.Scope == RemakeScope.PartialItems ? "PartialRemakeCreated" : "FullRemakeCreated",
                    Details = $"{request.Scope} remake of {original.CaseNumber} ({remakeItems.Sum(i => i.UnitCount)}u, {request.FaultParty}, {request.PaymentType}) — Reason: {reasonText}",
                },
            ],
        };

        db.DentalCases.Add(remake);
        await db.SaveChangesAsync(ct);

        if (reassignTech is not null)
        {
            await notifications.NotifyEventAsync(
                tenantId, reassignTech.Id, null, "Remakes", "Urgent", "RemakeAssigned",
                $"⚡ حالة Remake {(request.Scope == RemakeScope.PartialItems ? "جزئية" : "كاملة")} موجهة لك: {remakeNumber}",
                $"المريض: {remake.PatientName} · الأسنان: {string.Join(", ", remakeItems.Select(i => i.ToothNumbersCsv))} · السبب: {reasonText}",
                $"Remake assigned: {remakeNumber}",
                $"Patient: {remake.PatientName} · Reason: {reasonText}",
                null, null, "cases", remake.Id.ToString(), ct: ct);
        }

        await notifications.NotifyEventAsync(
            tenantId, null, "LabLeadership", "Remakes", "Warning", "RemakeCreated",
            $"تم فتح Remake {(request.Scope == RemakeScope.PartialItems ? "جزئي" : "كامل")} — {remakeNumber}",
            $"أصل الحالة: {original.CaseNumber} · المسؤولية: {request.FaultParty} · التكلفة: {remake.RemakeCost:0.##} ج.م · السبب: {reasonText}",
            $"Remake created — {remakeNumber}",
            $"Original: {original.CaseNumber} · Fault: {request.FaultParty} · Reason: {reasonText}",
            null, null, "remakes", remake.Id.ToString(), ct: ct);

        return await caseService.GetByIdAsync(remake.Id, ct);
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
        var from = fromUtc ?? new DateTimeOffset(now.Year, now.Month, 1, 0, 0, 0, TimeSpan.Zero);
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
