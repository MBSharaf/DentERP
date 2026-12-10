using Denttag.Domain.Common;

namespace Denttag.Domain.Entities;

public enum StageActionType
{
    StartWork = 0,
    PauseWork = 1,
    ResumeWork = 2,
    CompleteStage = 3,
    TransferToNextStage = 4,
    ReturnToPreviousStage = 5,
    PutOnHold = 6,
    ReleaseHold = 7,
    AddNote = 8,
    UploadFiles = 9,
    ReportProblem = 10,
    ManagerApprove = 11,
}

/// <summary>Customizable production department defined per dental laboratory (e.g., Reception, CAD Design, Milling, Porcelain, QC).</summary>
public sealed class LabDepartment : BaseEntity, ITenantEntity, ISoftDeletable
{
    public Guid TenantId { get; set; }
    public string Code { get; set; } = string.Empty;
    public string NameAr { get; set; } = string.Empty;
    public string NameEn { get; set; } = string.Empty;
    public string? NameFr { get; set; }
    public string? Description { get; set; }
    public string ColorHex { get; set; } = "#76ABAE";
    public string IconName { get; set; } = "Cube";
    public Guid? ManagerUserId { get; set; }
    public string? ManagerNameSnapshot { get; set; }
    /// <summary>Serialized DepartmentPermissionsDto controlling default actions department members can execute.</summary>
    public string DefaultPermissionsJson { get; set; } = "{}";
    public bool IsActive { get; set; } = true;
    public int SortOrder { get; set; }

    public bool IsDeleted { get; set; }
    public DateTimeOffset? DeletedAtUtc { get; set; }

    public List<DepartmentMember> Members { get; set; } = [];
}

/// <summary>Assigns a lab staff user / technician to a department with optional department-level role & permission overrides.</summary>
public sealed class DepartmentMember : BaseEntity, ITenantEntity
{
    public Guid TenantId { get; set; }
    public Guid DepartmentId { get; set; }
    public LabDepartment? Department { get; set; }
    public Guid UserId { get; set; }
    public string UserFullNameSnapshot { get; set; } = string.Empty;
    public string RoleInDepartment { get; set; } = "Technician"; // Manager | Lead | Technician | QC
    public string? PermissionsJson { get; set; }
    public bool IsActive { get; set; } = true;
}

/// <summary>Customizable multi-stage production workflow template designed by the lab owner and linked to services.</summary>
public sealed class WorkflowTemplate : BaseEntity, ITenantEntity, ISoftDeletable
{
    public Guid TenantId { get; set; }
    public string Code { get; set; } = string.Empty;
    public string NameAr { get; set; } = string.Empty;
    public string NameEn { get; set; } = string.Empty;
    public string? NameFr { get; set; }
    public string? Description { get; set; }
    public bool IsDefault { get; set; }
    public bool IsActive { get; set; } = true;
    public int Version { get; set; } = 1;

    public bool IsDeleted { get; set; }
    public DateTimeOffset? DeletedAtUtc { get; set; }

    public List<WorkflowTemplateStage> Stages { get; set; } = [];
}

/// <summary>Individual stage definition inside a WorkflowTemplate, linked to a department and transition rules.</summary>
public sealed class WorkflowTemplateStage : BaseEntity, ITenantEntity
{
    public Guid TenantId { get; set; }
    public Guid WorkflowTemplateId { get; set; }
    public WorkflowTemplate? WorkflowTemplate { get; set; }

    public string Code { get; set; } = string.Empty;
    public string NameAr { get; set; } = string.Empty;
    public string NameEn { get; set; } = string.Empty;
    public string? NameFr { get; set; }
    public int SortOrder { get; set; }

    public Guid? DepartmentId { get; set; }
    public LabDepartment? Department { get; set; }
    public string? DepartmentNameSnapshot { get; set; }

    /// <summary>Maps cleanly onto legacy ProductionStage for backwards-compatible KPI & commission aggregation.</summary>
    public ProductionStage MappedLegacyStage { get; set; } = ProductionStage.Design;

    public Guid? DefaultAssigneeUserId { get; set; }
    public string? DefaultAssigneeName { get; set; }
    public string? DefaultAssigneeRole { get; set; }

    public decimal EstimatedHours { get; set; } = 4m;
    public bool IsMandatory { get; set; } = true;
    public bool RequiresManagerApproval { get; set; }
    public bool RequiresDoctorApproval { get; set; }
    public bool AllowReturnToPrevious { get; set; } = true;

    /// <summary>Optional JSON array of allowed next stage codes (e.g. ["milling","sintering"]). Empty means sequential transition.</summary>
    public string AllowedNextStageCodesJson { get; set; } = "[]";
}

/// <summary>Immutable audit record for every action performed inside a case stage (start, pause, complete, transfer, return, hold, problem).</summary>
public sealed class CaseStageActionLog : BaseEntity, ITenantEntity
{
    public Guid TenantId { get; set; }
    public Guid CaseId { get; set; }
    public DentalCase? Case { get; set; }
    public Guid CaseStageId { get; set; }
    public CaseStage? CaseStage { get; set; }

    public StageActionType ActionType { get; set; }
    public string? FromStageCode { get; set; }
    public string? FromStageName { get; set; }
    public string? ToStageCode { get; set; }
    public string? ToStageName { get; set; }
    public StageStatus FromStatus { get; set; }
    public StageStatus ToStatus { get; set; }
    public string? Reason { get; set; }
    public string? Notes { get; set; }
    public Guid ActorUserId { get; set; }
    public string ActorName { get; set; } = string.Empty;
}
