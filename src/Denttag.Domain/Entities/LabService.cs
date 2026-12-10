using Denttag.Domain.Common;

namespace Denttag.Domain.Entities;

public enum ServiceUnitType
{
    PerTooth = 0,
    PerArch = 1,
    Flat = 2,
}

public sealed class LabService : BaseEntity, ITenantEntity
{
    public Guid TenantId { get; set; }
    public string? Code { get; set; }
    public string Category { get; set; } = "تركيبات ثابتة";
    public string NameAr { get; set; } = string.Empty;
    public string NameEn { get; set; } = string.Empty;
    public string? NameFr { get; set; }
    public string? Description { get; set; }
    public string? Material { get; set; }
    public ServiceUnitType UnitType { get; set; } = ServiceUnitType.PerTooth;
    public decimal DefaultPrice { get; set; }
    public int EstimatedDays { get; set; } = 3;
    public string DefaultStagesCsv { get; set; } = "Design,Milling,Layering,Glazing,QC";
    public Guid? WorkflowTemplateId { get; set; }
    public WorkflowTemplate? WorkflowTemplate { get; set; }
    public string? RequiredDepartmentsCsv { get; set; }
    public bool RequiresDoctorApproval { get; set; }
    public bool IsMockupService { get; set; }
    public bool IsActive { get; set; } = true;
    public int SortOrder { get; set; }
}
