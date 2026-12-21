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

// The lab's own production stage list.
public sealed partial class CaseService
{
    public async Task<IReadOnlyList<LabProductionStageDto>> ListLabStagesAsync(CancellationToken ct = default)
    {
        var tenantId = tenantContext.GetRequiredTenantId();
        var stages = await EnsureDefaultLabStagesAsync(tenantId, ct);
        return stages
            .Where(s => s.IsActive)
            .OrderBy(s => s.SortOrder)
            .Select(MapLabStage)
            .ToList();
    }

    public async Task<LabProductionStageDto> CreateLabStageAsync(CreateLabProductionStageRequest request, CancellationToken ct = default)
    {
        var tenantId = tenantContext.GetRequiredTenantId();
        var nameAr = (request.NameAr ?? string.Empty).Trim();
        if (string.IsNullOrWhiteSpace(nameAr))
            throw new DomainRuleException("اسم المرحلة مطلوب.", "stage_name_required");
        if (nameAr.Length > 100)
            throw new DomainRuleException("اسم المرحلة طويل جداً (الحد الأقصى 100 حرف).", "stage_name_too_long");

        var existing = await EnsureDefaultLabStagesAsync(tenantId, ct);
        if (existing.Any(s => s.IsActive && string.Equals(s.NameAr.Trim(), nameAr, StringComparison.OrdinalIgnoreCase)))
            throw new ConflictException($"المرحلة «{nameAr}» موجودة بالفعل.", "stage_duplicate");

        var nameEn = string.IsNullOrWhiteSpace(request.NameEn) ? nameAr : request.NameEn.Trim();
        var nameFr = string.IsNullOrWhiteSpace(request.NameFr) ? nameEn : request.NameFr.Trim();
        var color = NormalizeHexColor(request.ColorHex);
        var baseSlug = BuildStageSlug(nameEn);
        var code = baseSlug;
        var suffix = 2;
        while (existing.Any(s => string.Equals(s.Code, code, StringComparison.OrdinalIgnoreCase)))
        {
            code = $"{baseSlug}-{suffix++}";
        }

        var nextOrder = request.SortOrder ?? (existing.Count == 0 ? 1 : existing.Max(s => s.SortOrder) + 1);
        var stage = new LabProductionStage
        {
            TenantId = tenantId,
            Code = code,
            NameAr = nameAr,
            NameEn = nameEn,
            NameFr = nameFr,
            ColorHex = color,
            SortOrder = nextOrder,
            MappedLegacyStage = ProductionStage.QC,
            IsBuiltIn = false,
            IsActive = true,
        };

        db.LabProductionStages.Add(stage);
        await db.SaveChangesAsync(ct);
        return MapLabStage(stage);
    }

    public async Task DeleteLabStageAsync(Guid stageId, CancellationToken ct = default)
    {
        var stage = await db.LabProductionStages.FirstOrDefaultAsync(s => s.Id == stageId, ct)
                    ?? throw new NotFoundException(nameof(LabProductionStage), stageId);
        if (stage.IsBuiltIn)
            throw new DomainRuleException("لا يمكن حذف المراحل الأساسية للنظام.", "cannot_delete_builtin_stage");

        var isReferenced = await db.CaseStages.AnyAsync(cs => cs.StageCode == stage.Code, ct);
        if (isReferenced)
            stage.IsActive = false;
        else
            db.LabProductionStages.Remove(stage);

        await db.SaveChangesAsync(ct);
    }


    private async Task<List<LabProductionStage>> EnsureDefaultLabStagesAsync(Guid tenantId, CancellationToken ct)
    {
        var existing = await db.LabProductionStages
            .Where(s => s.TenantId == tenantId)
            .OrderBy(s => s.SortOrder)
            .ToListAsync(ct);

        if (existing.Count > 0)
            return existing;

        var defaults = new List<LabProductionStage>
        {
            new() { TenantId = tenantId, Code = "design", NameAr = "التصميم CAD", NameEn = "CAD Design", NameFr = "Conception CAO", ColorHex = "#76ABAE", SortOrder = 1, MappedLegacyStage = ProductionStage.Design, IsBuiltIn = true, IsActive = true },
            new() { TenantId = tenantId, Code = "milling", NameAr = "التفريز CAM", NameEn = "CAM Milling", NameFr = "Usinage FAO", ColorHex = "#4E8C90", SortOrder = 2, MappedLegacyStage = ProductionStage.Milling, IsBuiltIn = true, IsActive = true },
            new() { TenantId = tenantId, Code = "layering", NameAr = "الطبقات / البورسلين", NameEn = "Layering / Porcelain", NameFr = "Stratification / Céramique", ColorHex = "#3A7578", SortOrder = 3, MappedLegacyStage = ProductionStage.Layering, IsBuiltIn = true, IsActive = true },
            new() { TenantId = tenantId, Code = "glazing", NameAr = "الجليز", NameEn = "Glazing", NameFr = "Glaçage", ColorHex = "#303841", SortOrder = 4, MappedLegacyStage = ProductionStage.Glazing, IsBuiltIn = true, IsActive = true },
            new() { TenantId = tenantId, Code = "qc", NameAr = "الجودة QC", NameEn = "Quality QC", NameFr = "Contrôle Qualité", ColorHex = "#FF5722", SortOrder = 5, MappedLegacyStage = ProductionStage.QC, IsBuiltIn = true, IsActive = true },
        };

        db.LabProductionStages.AddRange(defaults);
        try
        {
            await db.SaveChangesAsync(ct);
            return defaults;
        }
        catch (DbUpdateException)
        {
            // Concurrent first load already seeded the built-in stages for this tenant
            foreach (var d in defaults) db.Entry(d).State = EntityState.Detached;
            return await db.LabProductionStages
                .Where(s => s.TenantId == tenantId)
                .OrderBy(s => s.SortOrder)
                .ToListAsync(ct);
        }
    }

    private static string BuildStageSlug(string input)
    {
        var sb = new System.Text.StringBuilder();
        var prevDash = false;
        foreach (var ch in input.ToLowerInvariant())
        {
            if (ch is >= 'a' and <= 'z' or >= '0' and <= '9')
            {
                sb.Append(ch);
                prevDash = false;
            }
            else if (!prevDash && sb.Length > 0)
            {
                sb.Append('-');
                prevDash = true;
            }
            if (sb.Length >= 32) break;
        }
        var slug = sb.ToString().Trim('-');
        return slug.Length >= 2 ? slug : $"stage-{Guid.NewGuid().ToString("N")[..6]}";
    }

    private static string NormalizeHexColor(string? hex)
    {
        if (string.IsNullOrWhiteSpace(hex)) return "#3A7578";
        var trimmed = hex.Trim();
        if (trimmed.Length == 7 && trimmed[0] == '#' && trimmed[1..].All(c => Uri.IsHexDigit(c)))
            return trimmed.ToUpperInvariant();
        return "#3A7578";
    }

    private static LabProductionStageDto MapLabStage(LabProductionStage s) => new(
        s.Id, s.Code, s.NameAr, s.NameEn, s.NameFr, s.ColorHex, s.SortOrder, s.MappedLegacyStage, s.IsBuiltIn, s.IsActive);
}
