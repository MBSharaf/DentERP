using DentERP.Application.Abstractions;
using DentERP.Application.Cases;
using DentERP.Application.Common;
using DentERP.Application.Doctors;
using DentERP.Domain.Entities;
using DentERP.Domain.Enums;
using DentERP.Domain.Exceptions;
using DentERP.Domain.Rules;
using DentERP.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace DentERP.Infrastructure.Services;

public sealed class CaseService(
    AppDbContext db,
    ITenantContext tenantContext,
    ICurrentUser currentUser,
    IPriceResolver priceResolver) : ICaseService
{
    private bool ShowMoney => currentUser.CanViewPrices && currentUser.Role != AppRoles.Technician && currentUser.Role != AppRoles.Courier;

    public async Task<PagedResult<CaseSummaryDto>> ListAsync(CaseFilterQuery query, CancellationToken ct = default)
    {
        var q = db.DentalCases.AsNoTracking()
            .Include(c => c.Doctor)
            .Include(c => c.Invoice)
            .Include(c => c.Items)
            .Include(c => c.Stages)
            .Include(c => c.Attachments)
            .AsQueryable();

        if (!string.IsNullOrWhiteSpace(query.Q))
        {
            var term = query.Q.Trim();
            q = q.Where(c =>
                c.CaseNumber.Contains(term) ||
                c.PatientName.Contains(term) ||
                (c.Doctor != null && (c.Doctor.FullNameAr.Contains(term) || c.Doctor.FullNameEn.Contains(term) || c.Doctor.Phone.Contains(term))));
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
        if (query.OverdueOnly)
        {
            var now = DateTimeOffset.UtcNow;
            q = q.Where(c => c.DueDateUtc < now && c.Status != CaseStatus.Delivered && c.Status != CaseStatus.Completed && c.Status != CaseStatus.Cancelled);
        }

        if (string.Equals(query.BillingState, "uninvoiced", StringComparison.OrdinalIgnoreCase))
            q = q.Where(c => c.InvoiceId == null && c.Status != CaseStatus.Cancelled);
        else if (string.Equals(query.BillingState, "invoiced", StringComparison.OrdinalIgnoreCase))
            q = q.Where(c => c.InvoiceId != null);

        var total = await q.CountAsync(ct);
        var list = await q
            .OrderByDescending(c => c.CreatedAtUtc)
            .Skip(query.Skip)
            .Take(query.NormalizedPageSize)
            .ToListAsync(ct);

        var items = list.Select(MapSummary).ToList();
        return PagedResult<CaseSummaryDto>.Create(items, query.NormalizedPage, query.NormalizedPageSize, total);
    }

    public async Task<CaseDetailDto> GetByIdAsync(Guid id, CancellationToken ct = default)
    {
        var entity = await db.DentalCases.AsNoTracking()
                         .Include(c => c.Doctor)
                         .Include(c => c.Clinic)
                         .Include(c => c.Invoice)
                         .Include(c => c.Items)
                         .Include(c => c.Stages)
                         .Include(c => c.Attachments)
                         .Include(c => c.History)
                         .FirstOrDefaultAsync(c => c.Id == id, ct)
                     ?? throw new NotFoundException(nameof(DentalCase), id);

        return MapDetail(entity);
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

        DoctorClinic? clinic = null;
        if (request.ClinicId.HasValue)
        {
            clinic = doctor.Clinics.FirstOrDefault(c => c.Id == request.ClinicId.Value)
                     ?? throw new NotFoundException(nameof(DoctorClinic), request.ClinicId.Value);
        }
        else
        {
            clinic = doctor.Clinics.FirstOrDefault(c => c.IsDefault) ?? doctor.Clinics.FirstOrDefault();
        }

        // Atomic lab-scoped sequence number
        var lab = await db.Laboratories.FirstOrDefaultAsync(l => l.Id == tenantId, ct)
                  ?? throw new NotFoundException(nameof(Laboratory), tenantId);

        var seq = lab.NextCaseNumber++;
        var caseNumber = $"{lab.CasePrefix}-{DateTimeOffset.UtcNow.Year}-{seq:D5}";

        var mockupService = request.IsMockup
            ? await db.LabServices.AsNoTracking().FirstOrDefaultAsync(s => s.IsMockupService && s.IsActive, ct)
            : null;

        var builtItems = new List<CaseItem>();
        var priceOverridden = false;

        foreach (var input in request.Items)
        {
            var serviceId = request.IsMockup && mockupService is not null ? mockupService.Id : input.LabServiceId;
            var service = await db.LabServices.AsNoTracking().FirstOrDefaultAsync(s => s.Id == serviceId, ct)
                          ?? throw new NotFoundException(nameof(LabService), serviceId);

            var validTeeth = FdiToothValidator.ParseAndValidate(input.ToothNumbersCsv, service.UnitType);
            var units = CasePricingCalculator.ComputeUnitCount(service.UnitType, validTeeth, input.ExplicitUnits);

            var resolved = await priceResolver.ResolveUnitPriceAsync(doctor.Id, service.Id, ct);
            decimal unitPrice;
            PriceSource source;

            if (input.ManualUnitPriceOverride.HasValue)
            {
                if (currentUser.Role is not (AppRoles.LabOwner or AppRoles.LabManager))
                    throw new DomainRuleException("Only Lab Owner or Manager can manually override unit prices.", "price_override_denied");
                if (input.ManualUnitPriceOverride.Value < 0m)
                    throw new DomainRuleException("Unit price cannot be negative.");
                unitPrice = decimal.Round(input.ManualUnitPriceOverride.Value, 5, MidpointRounding.AwayFromZero);
                source = PriceSource.ManualOverride;
                priceOverridden = true;
            }
            else
            {
                unitPrice = resolved.UnitPrice;
                source = resolved.Source == nameof(PriceSource.DoctorCustom) ? PriceSource.DoctorCustom : PriceSource.LabDefault;
            }

            var lineTotal = decimal.Round(unitPrice * units, 5, MidpointRounding.AwayFromZero);

            builtItems.Add(new CaseItem
            {
                TenantId = tenantId,
                LabServiceId = service.Id,
                ServiceNameSnapshotAr = service.NameAr,
                ServiceNameSnapshotEn = service.NameEn,
                ToothNumbersCsv = FdiToothValidator.FormatCsv(validTeeth),
                UnitCount = units,
                Shade = string.IsNullOrWhiteSpace(input.Shade) ? "A2" : input.Shade.Trim().ToUpperInvariant(),
                ShadeNotes = input.ShadeNotes?.Trim(),
                UnitPrice = unitPrice,
                PriceSource = source,
                LineTotal = lineTotal,
                EtaItemCodeSnapshot = service.EtaItemCode,
            });
        }

        var (subtotal, discount, total) = CasePricingCalculator.ComputeTotals(
            builtItems.Select(i => i.LineTotal),
            request.DiscountAmount);

        var selectedStages = request.IsMockup
            ? [ProductionStage.Design]
            : (request.Stages is { Count: > 0 }
                ? request.Stages.Distinct().OrderBy(s => (int)s).ToList()
                : [ProductionStage.Design, ProductionStage.Milling, ProductionStage.Layering, ProductionStage.Glazing, ProductionStage.QC]);

        var entity = new DentalCase
        {
            TenantId = tenantId,
            CaseNumber = caseNumber,
            DoctorId = doctor.Id,
            ClinicId = clinic?.Id,
            PatientName = request.PatientName.Trim(),
            ImpressionMode = request.ImpressionMode,
            DeliveryMethod = request.DeliveryMethod,
            PickupAddress = string.IsNullOrWhiteSpace(request.PickupAddress) ? clinic?.Address ?? string.Empty : request.PickupAddress.Trim(),
            DueDateUtc = request.DueDateUtc == default ? DateTimeOffset.UtcNow.AddDays(3) : request.DueDateUtc,
            IsUrgent = request.IsUrgent,
            IsMockup = request.IsMockup,
            Notes = request.Notes?.Trim() ?? string.Empty,
            Status = CaseStatus.Received,
            Subtotal = subtotal,
            DiscountAmount = discount,
            TotalAmount = total,
            AdvanceDepositAmount = Math.Clamp(decimal.Round(request.AdvanceDepositAmount, 5, MidpointRounding.AwayFromZero), 0m, total),
            PriceOverriddenByUserId = priceOverridden ? currentUser.UserId : null,
            CreatedByUserId = currentUser.UserId ?? Guid.Empty,
            Items = builtItems,
            Stages = selectedStages.Select((s, idx) => new CaseStage
            {
                TenantId = tenantId,
                Stage = s,
                SortOrder = idx + 1,
                Status = StageStatus.NotStarted,
            }).ToList(),
            History =
            [
                new CaseHistory
                {
                    TenantId = tenantId,
                    ActorUserId = currentUser.UserId ?? Guid.Empty,
                    ActorName = currentUser.FullName,
                    Action = "CaseCreated",
                    Details = $"Registered {caseNumber} ({builtItems.Sum(i => i.UnitCount)} units)",
                },
            ],
        };

        db.DentalCases.Add(entity);
        await db.SaveChangesAsync(ct);

        return await GetByIdAsync(entity.Id, ct);
    }

    public async Task<CaseDetailDto> UpdateAsync(Guid id, UpdateCaseRequest request, CancellationToken ct = default)
    {
        var entity = await db.DentalCases.Include(c => c.Items).FirstOrDefaultAsync(c => c.Id == id, ct)
                     ?? throw new NotFoundException(nameof(DentalCase), id);

        entity.ClinicId = request.ClinicId;
        entity.PatientName = request.PatientName.Trim();
        entity.ImpressionMode = request.ImpressionMode;
        entity.DeliveryMethod = request.DeliveryMethod;
        entity.PickupAddress = request.PickupAddress.Trim();
        entity.DueDateUtc = request.DueDateUtc;
        entity.IsUrgent = request.IsUrgent;
        entity.Notes = request.Notes?.Trim() ?? string.Empty;

        if (entity.InvoiceId is null)
        {
            var (subtotal, discount, total) = CasePricingCalculator.ComputeTotals(
                entity.Items.Select(i => i.LineTotal),
                request.DiscountAmount);
            entity.Subtotal = subtotal;
            entity.DiscountAmount = discount;
            entity.TotalAmount = total;
        }

        if (request.Status.HasValue && request.Status.Value != entity.Status)
        {
            entity.Status = request.Status.Value;
            if (entity.Status == CaseStatus.Completed) entity.CompletedAtUtc = DateTimeOffset.UtcNow;
            if (entity.Status == CaseStatus.Delivered) entity.DeliveredAtUtc = DateTimeOffset.UtcNow;
        }

        db.CaseHistories.Add(new CaseHistory
        {
            TenantId = entity.TenantId,
            CaseId = entity.Id,
            ActorUserId = currentUser.UserId ?? Guid.Empty,
            ActorName = currentUser.FullName,
            Action = "CaseUpdated",
            Details = $"Updated case details (Status={entity.Status})",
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
            stage.CompletedAtUtc = DateTimeOffset.UtcNow;

        // Roll up stage transitions to CaseStatus
        var allDone = entity.Stages.All(s => s.Status is StageStatus.Completed or StageStatus.Skipped);
        var anyActive = entity.Stages.Any(s => s.Status is StageStatus.InProgress or StageStatus.Completed or StageStatus.RevisionRequired);

        if (allDone && entity.Status is CaseStatus.Received or CaseStatus.InProduction or CaseStatus.Remake)
        {
            entity.Status = CaseStatus.ReadyForDelivery;
        }
        else if (anyActive && entity.Status == CaseStatus.Received)
        {
            entity.Status = CaseStatus.InProduction;
        }

        db.CaseHistories.Add(new CaseHistory
        {
            TenantId = entity.TenantId,
            CaseId = entity.Id,
            ActorUserId = currentUser.UserId ?? Guid.Empty,
            ActorName = currentUser.FullName,
            Action = $"Stage:{stage.Stage}:{request.Status}",
            Details = request.Notes,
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

        var lab = await db.Laboratories.FirstOrDefaultAsync(l => l.Id == tenantId, ct)
                  ?? throw new NotFoundException(nameof(Laboratory), tenantId);

        var seq = lab.NextCaseNumber++;
        var remakeNumber = $"{lab.CasePrefix}-{DateTimeOffset.UtcNow.Year}-{seq:D5}-R";
        var isFreeWarranty = request.FaultParty == RemakeFaultParty.LabFault;

        var remakeItems = original.Items.Select(i => new CaseItem
        {
            TenantId = tenantId,
            LabServiceId = i.LabServiceId,
            ServiceNameSnapshotAr = i.ServiceNameSnapshotAr,
            ServiceNameSnapshotEn = i.ServiceNameSnapshotEn,
            ToothNumbersCsv = i.ToothNumbersCsv,
            UnitCount = i.UnitCount,
            Shade = i.Shade,
            ShadeNotes = i.ShadeNotes,
            UnitPrice = isFreeWarranty ? 0m : i.UnitPrice,
            PriceSource = isFreeWarranty ? PriceSource.ManualOverride : i.PriceSource,
            LineTotal = isFreeWarranty ? 0m : i.LineTotal,
            EtaItemCodeSnapshot = i.EtaItemCodeSnapshot,
        }).ToList();

        var total = remakeItems.Sum(i => i.LineTotal);

        var remake = new DentalCase
        {
            TenantId = tenantId,
            CaseNumber = remakeNumber,
            DoctorId = original.DoctorId,
            ClinicId = original.ClinicId,
            PatientName = original.PatientName,
            ImpressionMode = original.ImpressionMode,
            DeliveryMethod = original.DeliveryMethod,
            PickupAddress = original.PickupAddress,
            DueDateUtc = request.DueDateUtc == default ? DateTimeOffset.UtcNow.AddDays(2) : request.DueDateUtc,
            IsUrgent = true,
            IsMockup = original.IsMockup,
            Notes = string.IsNullOrWhiteSpace(request.Notes) ? original.Notes : request.Notes.Trim(),
            Status = CaseStatus.Remake,
            Subtotal = total,
            DiscountAmount = 0m,
            TotalAmount = total,
            ParentCaseId = original.Id,
            RemakeReason = request.Reason.Trim(),
            RemakeFaultParty = request.FaultParty,
            CreatedByUserId = currentUser.UserId ?? Guid.Empty,
            Items = remakeItems,
            Stages = original.Stages.OrderBy(s => s.SortOrder).Select(s => new CaseStage
            {
                TenantId = tenantId,
                Stage = s.Stage,
                SortOrder = s.SortOrder,
                Status = StageStatus.NotStarted,
            }).ToList(),
            History =
            [
                new CaseHistory
                {
                    TenantId = tenantId,
                    ActorUserId = currentUser.UserId ?? Guid.Empty,
                    ActorName = currentUser.FullName,
                    Action = "RemakeCreated",
                    Details = $"Remake of {original.CaseNumber} ({request.FaultParty}): {request.Reason}",
                },
            ],
        };

        db.DentalCases.Add(remake);
        await db.SaveChangesAsync(ct);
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
            throw new ConflictException("Cannot delete a case linked to an active invoice. Void the invoice first.", "case_invoiced");

        entity.IsDeleted = true;
        entity.DeletedAtUtc = DateTimeOffset.UtcNow;
        await db.SaveChangesAsync(ct);
    }

    public async Task<GlobalSearchResultDto> GlobalSearchAsync(string query, CancellationToken ct = default)
    {
        var term = (query ?? string.Empty).Trim();
        if (term.Length == 0)
            return new GlobalSearchResultDto([], [], []);

        var cases = await db.DentalCases.AsNoTracking()
            .Include(c => c.Doctor)
            .Where(c =>
                c.CaseNumber.Contains(term) ||
                c.PatientName.Contains(term) ||
                (c.Doctor != null && (c.Doctor.FullNameAr.Contains(term) || c.Doctor.FullNameEn.Contains(term))))
            .OrderByDescending(c => c.CreatedAtUtc)
            .Take(8)
            .Select(c => new GlobalSearchHit(
                c.Id,
                $"{c.CaseNumber} — {c.PatientName}",
                c.Doctor != null ? c.Doctor.FullNameAr : string.Empty,
                "case",
                c.Status.ToString()))
            .ToListAsync(ct);

        var doctors = await db.Doctors.AsNoTracking()
            .Where(d => d.FullNameAr.Contains(term) || d.FullNameEn.Contains(term) || d.Phone.Contains(term) || d.Code.Contains(term))
            .OrderBy(d => d.FullNameAr)
            .Take(6)
            .Select(d => new GlobalSearchHit(d.Id, d.FullNameAr, $"{d.Code} · {d.Phone}", "doctor", null))
            .ToListAsync(ct);

        var invoices = await db.Invoices.AsNoTracking()
            .Include(i => i.Doctor)
            .Where(i => i.InvoiceNumber.Contains(term) || (i.Doctor != null && (i.Doctor.FullNameAr.Contains(term) || i.Doctor.FullNameEn.Contains(term))))
            .OrderByDescending(i => i.IssueDateUtc)
            .Take(6)
            .Select(i => new GlobalSearchHit(
                i.Id,
                i.InvoiceNumber,
                i.Doctor != null ? i.Doctor.FullNameAr : string.Empty,
                "invoice",
                i.Status.ToString()))
            .ToListAsync(ct);

        return new GlobalSearchResultDto(cases, doctors, invoices);
    }

    private CaseSummaryDto MapSummary(DentalCase c)
    {
        var primary = c.Items.FirstOrDefault();
        var activeStage = c.Stages.OrderBy(s => s.SortOrder)
            .FirstOrDefault(s => s.Status is StageStatus.InProgress or StageStatus.RevisionRequired or StageStatus.NotStarted);
        var doneCount = c.Stages.Count(s => s.Status is StageStatus.Completed or StageStatus.Skipped);
        var progress = c.Stages.Count == 0 ? 0 : (int)Math.Round(doneCount * 100.0 / c.Stages.Count);

        return new CaseSummaryDto(
            c.Id,
            c.CaseNumber,
            c.DoctorId,
            c.Doctor?.FullNameAr ?? string.Empty,
            c.Doctor?.FullNameEn ?? string.Empty,
            c.PatientName,
            primary?.ServiceNameSnapshotAr ?? string.Empty,
            primary?.ServiceNameSnapshotEn ?? string.Empty,
            string.Join(" | ", c.Items.Select(i => i.ToothNumbersCsv).Where(s => !string.IsNullOrEmpty(s))),
            c.Items.Sum(i => i.UnitCount),
            primary?.Shade ?? "A2",
            c.Status,
            activeStage?.Stage,
            progress,
            c.IsUrgent,
            c.IsMockup,
            c.DueDateUtc,
            c.CreatedAtUtc,
            ShowMoney ? c.TotalAmount : null,
            c.InvoiceId,
            c.Invoice?.InvoiceNumber,
            c.Attachments.Count);
    }

    private CaseDetailDto MapDetail(DentalCase c) => new(
        c.Id,
        c.CaseNumber,
        c.DoctorId,
        c.Doctor?.FullNameAr ?? string.Empty,
        c.Doctor?.FullNameEn ?? string.Empty,
        c.Doctor?.Phone ?? string.Empty,
        c.ClinicId,
        c.Clinic?.Name,
        c.PatientName,
        c.ImpressionMode,
        c.DeliveryMethod,
        c.PickupAddress,
        c.DueDateUtc,
        c.IsUrgent,
        c.IsMockup,
        c.Notes,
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
        c.CreatedAtUtc,
        c.CompletedAtUtc,
        c.DeliveredAtUtc,
        c.Items.Select(i => new CaseItemDto(
            i.Id, i.LabServiceId, i.ServiceNameSnapshotAr, i.ServiceNameSnapshotEn,
            i.ToothNumbersCsv, i.UnitCount, i.Shade, i.ShadeNotes,
            ShowMoney ? i.UnitPrice : null, i.PriceSource, ShowMoney ? i.LineTotal : null)).ToList(),
        c.Stages.OrderBy(s => s.SortOrder).Select(s => new CaseStageDto(
            s.Id, s.Stage, s.SortOrder, s.Status, s.AssignedTechnicianId, s.AssignedTechnicianName,
            s.Notes, s.StartedAtUtc, s.CompletedAtUtc)).ToList(),
        c.Attachments.OrderByDescending(a => a.CreatedAtUtc).Select(a => new CaseAttachmentDto(
            a.Id, a.CaseId, a.Stage, a.Category, a.OriginalFileName, a.ContentType,
            a.Extension, a.SizeBytes, a.Sha256Hex, a.Caption, a.UploadedByName, a.CreatedAtUtc)).ToList(),
        c.History.OrderByDescending(h => h.CreatedAtUtc).Select(h => new CaseHistoryDto(
            h.Id, h.ActorName, h.Action, h.Details, h.CreatedAtUtc)).ToList());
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

        // Read header bytes cleanly while keeping full stream readable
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
