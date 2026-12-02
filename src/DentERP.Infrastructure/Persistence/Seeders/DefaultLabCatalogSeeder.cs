using DentERP.Application.Abstractions;
using DentERP.Domain.Entities;
using DentERP.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace DentERP.Infrastructure.Persistence.Seeders;

public sealed class DefaultLabCatalogSeeder(AppDbContext db) : ITenantDataSeeder
{
    public int Order => 10;

    public async Task SeedAsync(Guid tenantId, CancellationToken ct = default)
    {
        if (await db.LabServices.IgnoreQueryFilters().AnyAsync(s => s.TenantId == tenantId, ct))
            return;

        var items = new (string Cat, string Ar, string En, ServiceUnitType Unit, decimal Price, int Days, string Stages, bool Mockup)[]
        {
            ("تركيبات ثابتة", "تاج زيركون مونوليثيك", "Zirconia Monolithic Crown", ServiceUnitType.PerTooth, 1400m, 3, "Design,Milling,Glazing,QC", false),
            ("تركيبات ثابتة", "تاج زيركون بطبقات (لايرد)", "Zirconia Layered Crown", ServiceUnitType.PerTooth, 1850m, 4, "Design,Milling,Layering,Glazing,QC", false),
            ("تركيبات ثابتة", "تاج إيماكس بريس (E.max)", "E.max Press Crown", ServiceUnitType.PerTooth, 2200m, 4, "Design,Milling,Layering,Glazing,QC", false),
            ("تجميل الأسنان", "فينير إيماكس تجميلي", "E.max Cosmetic Veneer", ServiceUnitType.PerTooth, 2500m, 4, "Design,Milling,Layering,Glazing,QC", false),
            ("تركيبات ثابتة", "تاج بورسلين على معدن (PFM)", "PFM Crown", ServiceUnitType.PerTooth, 850m, 3, "Design,Layering,Glazing,QC", false),
            ("تركيبات مؤقتة", "تاج مؤقت PMMA", "PMMA Temporary Crown", ServiceUnitType.PerTooth, 350m, 1, "Design,Milling,QC", false),
            ("زراعة الأسنان", "دعامة زرعة + تاج زيركون", "Implant Custom Abutment + Zirconia", ServiceUnitType.PerTooth, 3200m, 5, "Design,Milling,Layering,Glazing,QC", false),
            ("حشوات خزفية", "حشوة خزفية (Inlay / Onlay)", "Ceramic Inlay / Onlay", ServiceUnitType.PerTooth, 1600m, 3, "Design,Milling,Glazing,QC", false),
            ("تركيبات ثابتة", "جسر ميريلاند (للوحدة)", "Maryland Bridge (per unit)", ServiceUnitType.PerTooth, 1700m, 4, "Design,Milling,Layering,Glazing,QC", false),
            ("Mockup", "موك أب رقمي (تصميم فقط)", "Digital Mockup (Design Only)", ServiceUnitType.PerTooth, 300m, 1, "Design", true),
            ("واقيات", "واقي ليلي (Night Guard)", "Night Guard / Splint", ServiceUnitType.PerArch, 900m, 2, "Design,Milling,QC", false),
            ("تركيبات متحركة", "طقم جزئي كروم كوبالت", "Chrome Cobalt Partial Denture", ServiceUnitType.PerArch, 2800m, 6, "Design,Milling,QC", false),
            ("تركيبات متحركة", "طقم مرن فالبلاست", "Flexible Valplast Denture", ServiceUnitType.PerArch, 2400m, 5, "Design,QC", false),
            ("تركيبات متحركة", "طقم كامل أكريليك (للفك)", "Complete Acrylic Denture (per arch)", ServiceUnitType.PerArch, 2200m, 5, "Design,QC", false),
        };

        var order = 1;
        foreach (var item in items)
        {
            db.LabServices.Add(new LabService
            {
                TenantId = tenantId,
                Category = item.Cat,
                NameAr = item.Ar,
                NameEn = item.En,
                UnitType = item.Unit,
                DefaultPrice = item.Price,
                EstimatedDays = item.Days,
                DefaultStagesCsv = item.Stages,
                IsMockupService = item.Mockup,
                EtaItemType = "EGS",
                EtaItemCode = $"EG-DENT-{order:D3}",
                EtaUnitCode = "EA",
                IsActive = true,
                SortOrder = order++,
            });
        }

        await db.SaveChangesAsync(ct);
    }
}
