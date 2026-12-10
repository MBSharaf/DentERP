using System.Text.Json;
using Denttag.Application.Abstractions;
using Denttag.Application.Workflows;
using Denttag.Domain.Entities;
using Denttag.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace Denttag.Infrastructure.Persistence.Seeders;

/// <summary>
/// Seeds editable starter departments and example workflow templates for a dental lab.
/// Labs can freely edit, delete, reorder, or create completely custom departments and workflows.
/// </summary>
public sealed class DefaultWorkflowSeeder(AppDbContext db) : ITenantDataSeeder
{
    private static readonly JsonSerializerOptions JsonOpts = new(JsonSerializerDefaults.Web);
    public int Order => 15;

    public async Task SeedAsync(Guid tenantId, CancellationToken ct = default)
    {
        var hasDepts = await db.LabDepartments.IgnoreQueryFilters().AnyAsync(d => d.TenantId == tenantId && !d.IsDeleted, ct);
        Dictionary<string, LabDepartment> deptByCode;

        if (!hasDepts)
        {
            var defaultPerms = JsonSerializer.Serialize(new DepartmentPermissionsDto(), JsonOpts);
            var depts = new List<LabDepartment>
            {
                new() { TenantId = tenantId, Code = "RECEPTION", NameAr = "الاستقبال والمسح الضوئي", NameEn = "Reception & Scanning", NameFr = "Réception et Numérisation", Description = "استلام الحالات وفحص الطبعات والمسح الرقمي", ColorHex = "#0284C7", IconName = "Tray", DefaultPermissionsJson = defaultPerms, SortOrder = 1 },
                new() { TenantId = tenantId, Code = "CAD", NameAr = "التصميم الرقمي CAD", NameEn = "CAD Design", NameFr = "Conception CAO", Description = "تصميم التركيبات رقمياً ومراجعتها مع الطبيب", ColorHex = "#76ABAE", IconName = "Cube", DefaultPermissionsJson = defaultPerms, SortOrder = 2 },
                new() { TenantId = tenantId, Code = "CAM", NameAr = "التفريز والتلبيد CAM", NameEn = "CAM Milling & Sintering", NameFr = "Usinage FAO et Frittage", Description = "خرط البلوكات والتلبيد والكبس الحراري", ColorHex = "#4E8C90", IconName = "Gear", DefaultPermissionsJson = defaultPerms, SortOrder = 3 },
                new() { TenantId = tenantId, Code = "CERAMIC", NameAr = "التشطيب والبورسلين والجليز", NameEn = "Finishing, Porcelain & Glazing", NameFr = "Finition, Céramique et Glaçage", Description = "بناء الطبقات والتلوين والجليز والتشطيب الجمالي", ColorHex = "#D97706", IconName = "Sparkle", DefaultPermissionsJson = defaultPerms, SortOrder = 4 },
                new() { TenantId = tenantId, Code = "QC", NameAr = "مراجعة الجودة والتغليف", NameEn = "Quality Control & Packaging", NameFr = "Contrôle Qualité et Emballage", Description = "فحص الإطباق واللون والتغليف قبل التسليم", ColorHex = "#16A34A", IconName = "ShieldCheck", DefaultPermissionsJson = defaultPerms, SortOrder = 5 },
            };
            db.LabDepartments.AddRange(depts);
            await db.SaveChangesAsync(ct);
            deptByCode = depts.ToDictionary(d => d.Code, StringComparer.OrdinalIgnoreCase);
        }
        else
        {
            deptByCode = (await db.LabDepartments.IgnoreQueryFilters()
                    .Where(d => d.TenantId == tenantId && !d.IsDeleted)
                    .ToListAsync(ct))
                .GroupBy(d => d.Code, StringComparer.OrdinalIgnoreCase)
                .ToDictionary(g => g.Key, g => g.First(), StringComparer.OrdinalIgnoreCase);
        }

        if (await db.WorkflowTemplates.IgnoreQueryFilters().AnyAsync(w => w.TenantId == tenantId && !w.IsDeleted, ct))
            return;

        LabDepartment? Dept(string code) => deptByCode.TryGetValue(code, out var d) ? d : deptByCode.Values.FirstOrDefault();

        WorkflowTemplateStage MakeStage(
            string code, string ar, string en, string fr, int order, string deptCode, ProductionStage legacy,
            decimal hours = 4m, bool mandatory = true, bool mgrApproval = false, bool docApproval = false, bool allowReturn = true)
        {
            var dept = Dept(deptCode);
            return new WorkflowTemplateStage
            {
                TenantId = tenantId,
                Code = code,
                NameAr = ar,
                NameEn = en,
                NameFr = fr,
                SortOrder = order,
                DepartmentId = dept?.Id,
                DepartmentNameSnapshot = dept?.NameAr,
                MappedLegacyStage = legacy,
                EstimatedHours = hours,
                IsMandatory = mandatory,
                RequiresManagerApproval = mgrApproval,
                RequiresDoctorApproval = docApproval,
                AllowReturnToPrevious = allowReturn,
                AllowedNextStageCodesJson = "[]",
            };
        }

        var zirconiaWf = new WorkflowTemplate
        {
            TenantId = tenantId,
            Code = "WF-ZIRCONIA",
            NameAr = "مسار تاج الزيركون القياسي",
            NameEn = "Zirconia Crown Workflow",
            NameFr = "Flux Couronne Zircone",
            Description = "مسار كامل لتاج وجسر الزيركون من الاستقبال حتى التغليف",
            IsDefault = true,
            IsActive = true,
            Version = 1,
            Stages =
            [
                MakeStage("reception", "الاستقبال", "Reception", "Réception", 1, "RECEPTION", ProductionStage.Design, 1m, true, false, false, false),
                MakeStage("scanning", "المسح الرقمي", "Scanning", "Numérisation", 2, "RECEPTION", ProductionStage.Design, 2m, true),
                MakeStage("design", "التصميم CAD", "CAD Design", "Conception CAO", 3, "CAD", ProductionStage.Design, 4m, true),
                MakeStage("milling", "التفريز CAM", "Milling", "Usinage", 4, "CAM", ProductionStage.Milling, 4m, true),
                MakeStage("sintering", "التلبيد الحراري", "Sintering", "Frittage", 5, "CAM", ProductionStage.Milling, 8m, true),
                MakeStage("finishing", "التشطيب", "Finishing", "Finition", 6, "CERAMIC", ProductionStage.Layering, 3m, true),
                MakeStage("glazing", "الجليز والتلميع", "Glazing", "Glaçage", 7, "CERAMIC", ProductionStage.Glazing, 2m, true),
                MakeStage("qc", "فحص الجودة QC", "Quality Control", "Contrôle Qualité", 8, "QC", ProductionStage.QC, 1m, true, mgrApproval: true),
                MakeStage("packaging", "التغليف والجاهزية", "Packaging & Ready", "Emballage et Prêt", 9, "QC", ProductionStage.QC, 1m, true),
            ],
        };

        var veneerWf = new WorkflowTemplate
        {
            TenantId = tenantId,
            Code = "WF-EMAX-VENEER",
            NameAr = "مسار فينير وإيماكس (مع موافقة الطبيب)",
            NameEn = "E.max Veneer Workflow (with Doctor Approval)",
            NameFr = "Flux Facette E.max (avec Validation Praticien)",
            Description = "يتضمن بوابة اعتماد التصميم من الطبيب قبل الكبس والتلوين",
            IsDefault = false,
            IsActive = true,
            Version = 1,
            Stages =
            [
                MakeStage("reception", "الاستقبال", "Reception", "Réception", 1, "RECEPTION", ProductionStage.Design, 1m, true, false, false, false),
                MakeStage("scanning", "المسح الرقمي", "Scanning", "Numérisation", 2, "RECEPTION", ProductionStage.Design, 2m, true),
                MakeStage("design", "التصميم الرقمي", "CAD Design", "Conception CAO", 3, "CAD", ProductionStage.Design, 4m, true),
                MakeStage("doctor-approval", "موافقة الطبيب على التصميم", "Doctor Approval", "Validation Praticien", 4, "CAD", ProductionStage.Design, 24m, true, false, docApproval: true),
                MakeStage("pressing", "الكبس الحراري", "Pressing", "Pressée Céramique", 5, "CAM", ProductionStage.Milling, 6m, true),
                MakeStage("finishing", "التشطيب والطبقات", "Finishing & Layering", "Finition et Stratification", 6, "CERAMIC", ProductionStage.Layering, 4m, true),
                MakeStage("staining", "التلوين والجليز", "Staining & Glazing", "Maquillage et Glaçage", 7, "CERAMIC", ProductionStage.Glazing, 3m, true),
                MakeStage("qc", "فحص الجودة QC", "Quality Control", "Contrôle Qualité", 8, "QC", ProductionStage.QC, 1m, true),
                MakeStage("packaging", "التغليف والجاهزية", "Packaging & Ready", "Emballage et Prêt", 9, "QC", ProductionStage.QC, 1m, true),
            ],
        };

        db.WorkflowTemplates.AddRange(zirconiaWf, veneerWf);
        await db.SaveChangesAsync(ct);
    }
}
