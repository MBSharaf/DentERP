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

// Simple remakes, delivery and deletion.
public sealed partial class CaseService
{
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
}
