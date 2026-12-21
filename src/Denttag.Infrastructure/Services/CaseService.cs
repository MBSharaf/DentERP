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

public sealed partial class CaseService(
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

        // Staff limited to their own cases see only cases with a stage assigned to them.
        var userScope = await ResolveCurrentUserScopeAsync(ct);
        if (userScope is { RestrictToOwnCases: true })
        {
            var uid = userScope.UserId;
            q = q.Where(c => c.Stages.Any(s => s.AssignedTechnicianId == uid));
        }
        q = ApplyCaseFilters(q, query);

        // Count and page in SQL with a column-only projection: no shade images, snapshots or attachment rows.
        var total = await q.CountAsync(ct);
        if (total == 0)
            return PagedResult<CaseSummaryDto>.Create([], query.NormalizedPage, query.NormalizedPageSize, 0);

        var pageRows = await q
            .OrderByDescending(c => c.CreatedAtUtc)
            .Skip(query.Skip)
            .Take(query.NormalizedPageSize)
            .Select(c => new CaseSummaryRow
            {
                Id = c.Id,
                CaseNumber = c.CaseNumber,
                DoctorId = c.DoctorId,
                DoctorCode = c.Doctor != null ? c.Doctor.Code : null,
                DoctorNameAr = c.Doctor != null ? c.Doctor.FullNameAr : string.Empty,
                DoctorNameEn = c.Doctor != null ? c.Doctor.FullNameEn : string.Empty,
                ClinicName = c.Clinic != null ? c.Clinic.Name : null,
                PatientName = c.PatientName,
                Status = c.Status,
                IsUrgent = c.IsUrgent,
                IsMockup = c.IsMockup,
                HasTryIn = c.HasTryIn,
                TryInStatus = c.TryInStatus,
                TryInSentAtUtc = c.TryInSentAtUtc,
                TryInReturnedAtUtc = c.TryInReturnedAtUtc,
                ParentCaseId = c.ParentCaseId,
                OriginalResponsibleTechnicianName = c.OriginalResponsibleTechnicianName,
                DueDateUtc = c.DueDateUtc,
                CreatedAtUtc = c.CreatedAtUtc,
                TotalAmount = c.TotalAmount,
                InvoiceId = c.InvoiceId,
                InvoiceNumber = c.Invoice != null ? c.Invoice.InvoiceNumber : null,
                AttachmentCount = c.Attachments.Count,
                CurrentDepartmentId = c.CurrentDepartmentId,
                CurrentDepartmentName = c.CurrentDepartmentName,
                CurrentStageCode = c.CurrentStageCode,
                CurrentStageNameAr = c.CurrentStageNameAr,
                CurrentStageNameEn = c.CurrentStageNameEn,
                IsOnHold = c.IsOnHold,
                Items = c.Items.Select(i => new CaseSummaryItemRow
                {
                    CategorySnapshot = i.CategorySnapshot,
                    ServiceNameSnapshotAr = i.ServiceNameSnapshotAr,
                    ServiceNameSnapshotEn = i.ServiceNameSnapshotEn,
                    ToothNumbersCsv = i.ToothNumbersCsv,
                    UnitCount = i.UnitCount,
                    Shade = i.Shade,
                }).ToList(),
                Stages = c.Stages.Select(s => new CaseSummaryStageRow
                {
                    Id = s.Id,
                    Stage = s.Stage,
                    StageCode = s.StageCode,
                    SortOrder = s.SortOrder,
                    Status = s.Status,
                    AssignedTechnicianId = s.AssignedTechnicianId,
                    AssignedTechnicianName = s.AssignedTechnicianName,
                    DepartmentId = s.DepartmentId,
                    DepartmentName = s.DepartmentName,
                    StageNameAr = s.StageNameAr,
                    StageNameEn = s.StageNameEn,
                }).ToList(),
            })
            .AsSplitQuery()
            .ToListAsync(ct);

        var showMoney = ShowMoney;
        var pageItems = pageRows.Select(row => ToCaseSummary(row, showMoney)).ToList();
        return PagedResult<CaseSummaryDto>.Create(pageItems, query.NormalizedPage, query.NormalizedPageSize, total);
    }

    private static IQueryable<DentalCase> ApplyCaseFilters(IQueryable<DentalCase> q, CaseFilterQuery query)
    {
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
        if (query.ActiveOnly)
            q = q.Where(c => c.Status == CaseStatus.Received || c.Status == CaseStatus.InProduction ||
                             c.Status == CaseStatus.ReadyForDelivery || c.Status == CaseStatus.Remake);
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

        return q;
    }

    private sealed class CaseSummaryItemRow
    {
        public string CategorySnapshot { get; init; } = string.Empty;
        public string ServiceNameSnapshotAr { get; init; } = string.Empty;
        public string ServiceNameSnapshotEn { get; init; } = string.Empty;
        public string ToothNumbersCsv { get; init; } = string.Empty;
        public int UnitCount { get; init; }
        public string Shade { get; init; } = string.Empty;
    }

    private sealed class CaseSummaryStageRow
    {
        public Guid Id { get; init; }
        public ProductionStage Stage { get; init; }
        public string? StageCode { get; init; }
        public int SortOrder { get; init; }
        public StageStatus Status { get; init; }
        public Guid? AssignedTechnicianId { get; init; }
        public string? AssignedTechnicianName { get; init; }
        public Guid? DepartmentId { get; init; }
        public string? DepartmentName { get; init; }
        public string? StageNameAr { get; init; }
        public string? StageNameEn { get; init; }
    }

    private sealed class CaseSummaryRow
    {
        public Guid Id { get; init; }
        public string CaseNumber { get; init; } = string.Empty;
        public Guid DoctorId { get; init; }
        public string? DoctorCode { get; init; }
        public string DoctorNameAr { get; init; } = string.Empty;
        public string DoctorNameEn { get; init; } = string.Empty;
        public string? ClinicName { get; init; }
        public string PatientName { get; init; } = string.Empty;
        public CaseStatus Status { get; init; }
        public bool IsUrgent { get; init; }
        public bool IsMockup { get; init; }
        public bool HasTryIn { get; init; }
        public TryInStatus TryInStatus { get; init; }
        public DateTimeOffset? TryInSentAtUtc { get; init; }
        public DateTimeOffset? TryInReturnedAtUtc { get; init; }
        public Guid? ParentCaseId { get; init; }
        public string? OriginalResponsibleTechnicianName { get; init; }
        public DateTimeOffset DueDateUtc { get; init; }
        public DateTimeOffset CreatedAtUtc { get; init; }
        public decimal TotalAmount { get; init; }
        public Guid? InvoiceId { get; init; }
        public string? InvoiceNumber { get; init; }
        public int AttachmentCount { get; init; }
        public Guid? CurrentDepartmentId { get; init; }
        public string? CurrentDepartmentName { get; init; }
        public string? CurrentStageCode { get; init; }
        public string? CurrentStageNameAr { get; init; }
        public string? CurrentStageNameEn { get; init; }
        public bool IsOnHold { get; init; }
        public List<CaseSummaryItemRow> Items { get; init; } = [];
        public List<CaseSummaryStageRow> Stages { get; init; } = [];
    }

    /// <summary>The list row: first restoration, the stage in progress (or the last one), and progress by finished stages.</summary>
    private static CaseSummaryDto ToCaseSummary(CaseSummaryRow c, bool showMoney)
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
