using DentERP.Domain.Common;

namespace DentERP.Domain.Entities;

public enum ServiceUnitType
{
    PerTooth = 0,
    PerArch = 1,
    Flat = 2,
}

public sealed class LabService : BaseEntity, ITenantEntity
{
    public Guid TenantId { get; set; }
    public string Category { get; set; } = "تركيبات ثابتة";
    public string NameAr { get; set; } = string.Empty;
    public string NameEn { get; set; } = string.Empty;
    public ServiceUnitType UnitType { get; set; } = ServiceUnitType.PerTooth;
    public decimal DefaultPrice { get; set; }
    public int EstimatedDays { get; set; } = 3;
    public string DefaultStagesCsv { get; set; } = "Design,Milling,Layering,Glazing,QC";
    public bool IsMockupService { get; set; }
    public string EtaItemType { get; set; } = "EGS";
    public string EtaItemCode { get; set; } = string.Empty;
    public string EtaUnitCode { get; set; } = "EA";
    public bool IsActive { get; set; } = true;
    public int SortOrder { get; set; }
}
