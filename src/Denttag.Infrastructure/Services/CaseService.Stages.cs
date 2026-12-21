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

// Production stages: progress, assignment and the board.
public sealed partial class CaseService
{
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

        var isReadyTarget = request.TargetStage == ReadyColumnNumber ||
                            string.Equals(request.TargetStageCode?.Trim(), ReadyColumnCode, StringComparison.OrdinalIgnoreCase);
        var targetName = isReadyTarget
            ? await MoveToReadyAsync(entity, ct)
            : await MoveToStageAsync(entity, request, ct);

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

    /// <summary>The board's "ready for delivery" column, as number or code.</summary>
    private const int ReadyColumnNumber = 99;
    private const string ReadyColumnCode = "ready";

    private async Task<string> MoveToReadyAsync(DentalCase entity, CancellationToken ct)
    {
        var ordered = entity.Stages.OrderBy(s => s.SortOrder).ToList();
        await EnsureWorkflowGatesAsync(entity, ordered, ct);
        ordered.ForEach(CompleteForBoardMove);
        entity.Status = CaseStatus.ReadyForDelivery;
        return "ReadyForDelivery";
    }

    /// <summary>
    /// Drops the case on a stage column: earlier stages complete, the target starts, later ones reset.
    /// A stage the case did not have is added in the lab's stage order.
    /// </summary>
    private async Task<string> MoveToStageAsync(DentalCase entity, MoveCaseStageRequest request, CancellationToken ct)
    {
        var labStages = await EnsureDefaultLabStagesAsync(entity.TenantId, ct);
        var targetDef = ResolveBoardTarget(entity.TenantId, labStages, request);
        var (ordered, target) = FindOrAddTargetStage(entity, labStages, targetDef);

        var targetIdx = ordered.IndexOf(target);
        await EnsureWorkflowGatesAsync(entity, ordered.Take(targetIdx), ct);
        for (var i = 0; i < ordered.Count; i++)
        {
            var stage = ordered[i];
            if (i < targetIdx)
            {
                CompleteForBoardMove(stage);
            }
            else if (i == targetIdx)
            {
                stage.Status = StageStatus.InProgress;
                stage.StartedAtUtc ??= DateTimeOffset.UtcNow;
                stage.CompletedAtUtc = null;
            }
            else
            {
                stage.Status = StageStatus.NotStarted;
                stage.CompletedAtUtc = null;
            }
        }

        entity.Status = entity.ParentCaseId.HasValue && entity.Status == CaseStatus.Remake ? CaseStatus.Remake : CaseStatus.InProduction;
        return targetDef.NameEn;
    }

    private static LabProductionStage ResolveBoardTarget(Guid tenantId, IReadOnlyList<LabProductionStage> labStages, MoveCaseStageRequest request)
    {
        if (!string.IsNullOrWhiteSpace(request.TargetStageCode))
        {
            var code = request.TargetStageCode.Trim().ToLowerInvariant();
            return labStages.FirstOrDefault(s => string.Equals(s.Code, code, StringComparison.OrdinalIgnoreCase))
                   ?? throw new DomainRuleException($"المرحلة '{request.TargetStageCode}' غير موجودة في مراحل المعمل.", "invalid_stage_code");
        }
        if (!Enum.IsDefined(typeof(ProductionStage), request.TargetStage))
            throw new DomainRuleException($"Invalid target production stage '{request.TargetStage}'.");

        var stage = (ProductionStage)request.TargetStage;
        var stageCode = stage.ToString().ToLowerInvariant();
        var (ar, en, fr) = LegacyStageLabel(stage);
        return labStages.FirstOrDefault(s => string.Equals(s.Code, stageCode, StringComparison.OrdinalIgnoreCase))
               ?? new LabProductionStage
               {
                   TenantId = tenantId,
                   Code = stageCode,
                   NameAr = ar,
                   NameEn = en,
                   NameFr = fr,
                   SortOrder = (int)stage,
                   MappedLegacyStage = stage,
                   IsBuiltIn = true,
                   IsActive = true,
               };
    }

    private static (List<CaseStage> Ordered, CaseStage Target) FindOrAddTargetStage(
        DentalCase entity, IReadOnlyList<LabProductionStage> labStages, LabProductionStage targetDef)
    {
        var ordered = entity.Stages.OrderBy(s => s.SortOrder).ToList();
        var target = ordered.FirstOrDefault(s =>
            string.Equals(s.StageCode, targetDef.Code, StringComparison.OrdinalIgnoreCase) ||
            (string.IsNullOrWhiteSpace(s.StageCode) && targetDef.IsBuiltIn && s.Stage == targetDef.MappedLegacyStage));
        if (target is not null) return (ordered, target);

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

        const int unknownStageOffset = 1000;
        var orderByCode = labStages.ToDictionary(ls => ls.Code, ls => ls.SortOrder, StringComparer.OrdinalIgnoreCase);
        ordered = entity.Stages
            .OrderBy(s => orderByCode.TryGetValue(s.StageCode ?? string.Empty, out var order) ? order : unknownStageOffset + s.SortOrder)
            .ToList();
        for (var i = 0; i < ordered.Count; i++) ordered[i].SortOrder = i + 1;
        return (ordered, target);
    }

    private void CompleteForBoardMove(CaseStage stage)
    {
        stage.Status = StageStatus.Completed;
        stage.CompletedAtUtc ??= DateTimeOffset.UtcNow;
        stage.CompletedByUserId ??= currentUser.UserId;
        stage.CompletedByUserName ??= currentUser.FullName;
    }
}
