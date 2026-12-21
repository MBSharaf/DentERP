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

// Editing a case after intake.
public sealed partial class CaseService
{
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
}
