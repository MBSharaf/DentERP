using Denttag.Domain.Entities;
using Denttag.Domain.Enums;
using Denttag.Infrastructure.Identity;

namespace Denttag.Infrastructure.Services;

/// <summary>Who worked on a stage of the original case, kept on the remake for accountability.</summary>
internal sealed record StageAttribution(string Stage, Guid? TechnicianId, string TechnicianName);

/// <summary>Copies an original case's lines and stages onto a remake; shared by the simple and the advanced remake.</summary>
internal static class RemakeCopier
{
    public static CaseItem CopyLine(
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
            OdontogramJson = source.OdontogramJson,
        };
    }

    public static CaseItem CopyWholeLine(Guid tenantId, CaseItem source, bool isFree) =>
        CopyLine(tenantId, source, source.ToothNumbersCsv, source.UnitCount, null, null, isFree);

    /// <summary>The remake follows the original's route, rules and gates; the first stage can go to another department and technician.</summary>
    public static List<CaseStage> CopyStages(Guid tenantId, DentalCase original, AppUser? firstTechnician, LabDepartment? firstDepartment) =>
        original.Stages.OrderBy(s => s.SortOrder).Select((s, idx) =>
        {
            var tech = idx == 0 ? firstTechnician : null;
            var dept = idx == 0 ? firstDepartment : null;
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

    /// <summary>Who completed (or held) each stage; stage names in Arabic when <paramref name="arabicNames"/>, else the stage code.</summary>
    public static List<StageAttribution> Attribution(DentalCase original, bool arabicNames) =>
        original.Stages.OrderBy(s => s.SortOrder)
            .Where(s => s.AssignedTechnicianId.HasValue || s.CompletedByUserId.HasValue)
            .Select(s => new StageAttribution(
                arabicNames && !string.IsNullOrWhiteSpace(s.StageNameAr) ? s.StageNameAr : s.Stage.ToString(),
                s.CompletedByUserId ?? s.AssignedTechnicianId,
                s.CompletedByUserName ?? s.AssignedTechnicianName ?? "—"))
            .ToList();
}
