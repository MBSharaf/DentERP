using Denttag.Application.Abstractions;
using Denttag.Domain.Entities;
using Denttag.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace Denttag.Infrastructure.Persistence.Seeders;

public sealed class DefaultLabCatalogSeeder(AppDbContext db) : ITenantDataSeeder
{
    public int Order => 10;

    public async Task SeedAsync(Guid tenantId, CancellationToken ct = default)
    {
        if (await db.LabServices.IgnoreQueryFilters().AnyAsync(s => s.TenantId == tenantId, ct))
            return;

        var items = new (string Code, string Cat, string Mat, string Ar, string En, string Fr, ServiceUnitType Unit, decimal Price, int Days, string Stages, bool Mockup, bool DocApproval)[]
        {
            ("ZIR-MONO", "تركيبات ثابتة", "Zirconia", "تاج زيركون مونوليثيك", "Zirconia Monolithic Crown", "Couronne Zircone Monolithique", ServiceUnitType.PerTooth, 1400m, 3, "Design,Milling,Glazing,QC", false, false),
            ("ZIR-LAY", "تركيبات ثابتة", "Zirconia Layered", "تاج زيركون بطبقات (لايرد)", "Zirconia Layered Crown", "Couronne Zircone Stratifiée", ServiceUnitType.PerTooth, 1850m, 4, "Design,Milling,Layering,Glazing,QC", false, false),
            ("EMX-CRN", "تركيبات ثابتة", "E.max Lithium Disilicate", "تاج إيماكس بريس (E.max)", "E.max Press Crown", "Couronne E.max Press", ServiceUnitType.PerTooth, 2200m, 4, "Design,Milling,Layering,Glazing,QC", false, true),
            ("EMX-VNR", "تجميل الأسنان", "E.max Veneer", "فينير إيماكس تجميلي", "E.max Cosmetic Veneer", "Facette Esthétique E.max", ServiceUnitType.PerTooth, 2500m, 4, "Design,Milling,Layering,Glazing,QC", false, true),
            ("PFM-CRN", "تركيبات ثابتة", "PFM Metal-Ceramic", "تاج بورسلين على معدن (PFM)", "PFM Crown", "Couronne Céramo-Métallique (CCM)", ServiceUnitType.PerTooth, 850m, 3, "Design,Layering,Glazing,QC", false, false),
            ("PMMA-TMP", "تركيبات مؤقتة", "PMMA", "تاج مؤقت PMMA", "PMMA Temporary Crown", "Couronne Provisoire PMMA", ServiceUnitType.PerTooth, 350m, 1, "Design,Milling,QC", false, false),
            ("IMP-ZIR", "زراعة الأسنان", "Titanium / Zirconia", "دعامة زرعة + تاج زيركون", "Implant Custom Abutment + Zirconia", "Pilier Implantaire + Couronne Zircone", ServiceUnitType.PerTooth, 3200m, 5, "Design,Milling,Layering,Glazing,QC", false, true),
            ("INL-ONL", "حشوات خزفية", "Ceramic E.max", "حشوة خزفية (Inlay / Onlay)", "Ceramic Inlay / Onlay", "Inlay / Onlay Céramique", ServiceUnitType.PerTooth, 1600m, 3, "Design,Milling,Glazing,QC", false, false),
            ("MRY-BRG", "تركيبات ثابتة", "Zirconia / E.max", "جسر ميريلاند (للوحدة)", "Maryland Bridge (per unit)", "Bridge Maryland (par élément)", ServiceUnitType.PerTooth, 1700m, 4, "Design,Milling,Layering,Glazing,QC", false, false),
            ("MCK-DIG", "Mockup", "Digital Design", "موك أب رقمي (تصميم فقط)", "Digital Mockup (Design Only)", "Mock-up Numérique (Conception seule)", ServiceUnitType.PerTooth, 300m, 1, "Design", true, true),
            ("NGT-GRD", "واقيات", "Thermoplastic Resin", "واقي ليلي (Night Guard)", "Night Guard / Splint", "Gouttière Occlusale (Night Guard)", ServiceUnitType.PerArch, 900m, 2, "Design,Milling,QC", false, false),
            ("CHR-PRT", "تركيبات متحركة", "Chrome Cobalt", "طقم جزئي كروم كوبالت", "Chrome Cobalt Partial Denture", "Prothèse Partielle Chrome-Cobalt", ServiceUnitType.PerArch, 2800m, 6, "Design,Milling,QC", false, false),
            ("VLP-FLX", "تركيبات متحركة", "Valplast Flexible", "طقم مرن فالبلاست", "Flexible Valplast Denture", "Prothèse Flexible Valplast", ServiceUnitType.PerArch, 2400m, 5, "Design,QC", false, false),
            ("ACR-CMP", "تركيبات متحركة", "Acrylic PMMA", "طقم كامل أكريليك (للفك)", "Complete Acrylic Denture (per arch)", "Prothèse Complète Résine (par arcade)", ServiceUnitType.PerArch, 2200m, 5, "Design,QC", false, false),
        };

        var order = 1;
        foreach (var item in items)
        {
            db.LabServices.Add(new LabService
            {
                TenantId = tenantId,
                Code = item.Code,
                Category = item.Cat,
                Material = item.Mat,
                NameAr = item.Ar,
                NameEn = item.En,
                NameFr = item.Fr,
                UnitType = item.Unit,
                DefaultPrice = item.Price,
                EstimatedDays = item.Days,
                DefaultStagesCsv = item.Stages,
                RequiresDoctorApproval = item.DocApproval,
                IsMockupService = item.Mockup,
                IsActive = true,
                SortOrder = order++,
            });
        }

        await db.SaveChangesAsync(ct);
    }
}
