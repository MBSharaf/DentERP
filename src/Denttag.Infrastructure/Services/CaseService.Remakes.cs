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

        var attributionList = RemakeCopier.Attribution(original, arabicNames: false);
        var (responsibleTechId, responsibleTechName) = await ResolveResponsibleTechnicianAsync(tenantId, request.ResponsibleTechnicianId, attributionList, ct);
        var reassignTech = await FindAssignableTechnicianAsync(tenantId, request.ReassignToTechnicianId, ct);
        var remakeItems = original.Items.Select(i => RemakeCopier.CopyWholeLine(tenantId, i, isFreeWarranty)).ToList();
        var total = remakeItems.Sum(i => i.LineTotal);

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
            DueDateUtc = request.DueDateUtc == default ? DateTimeOffset.UtcNow.AddDays(DefaultRemakeDays) : request.DueDateUtc,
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
            Stages = RemakeCopier.CopyStages(tenantId, original, reassignTech, null),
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

    private const int DefaultRemakeDays = 2;

    /// <summary>The technician held responsible: the one named, else whoever worked last on the original case.</summary>
    private async Task<(Guid? Id, string? Name)> ResolveResponsibleTechnicianAsync(
        Guid tenantId, Guid? requestedId, IReadOnlyList<StageAttribution> attribution, CancellationToken ct)
    {
        if (requestedId is { } id)
        {
            var name = await db.Users.AsNoTracking()
                .Where(u => u.Id == id && u.TenantId == tenantId)
                .Select(u => u.FullName)
                .FirstOrDefaultAsync(ct);
            return (id, name);
        }
        return attribution.Count > 0 ? (attribution[^1].TechnicianId, attribution[^1].TechnicianName) : (null, null);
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
