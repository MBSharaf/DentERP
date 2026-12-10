using Denttag.Domain.Entities;

namespace Denttag.Application.Workflows;

public sealed record DepartmentPermissionsDto(
    bool CanStartWork = true,
    bool CanPauseWork = true,
    bool CanCompleteStage = true,
    bool CanTransferNext = true,
    bool CanReturnPrevious = true,
    bool CanPutOnHold = false,
    bool CanApproveStage = false,
    bool CanUploadFiles = true,
    bool CanReportProblem = true);

public sealed record DepartmentMemberDto(
    Guid Id,
    Guid UserId,
    string FullName,
    string RoleInDepartment,
    DepartmentPermissionsDto Permissions,
    bool IsActive);

public sealed record DepartmentDto(
    Guid Id,
    string Code,
    string NameAr,
    string NameEn,
    string? NameFr,
    string? Description,
    string ColorHex,
    string IconName,
    Guid? ManagerUserId,
    string? ManagerName,
    DepartmentPermissionsDto DefaultPermissions,
    bool IsActive,
    int SortOrder,
    int ActiveCasesCount,
    IReadOnlyList<DepartmentMemberDto> Members);

public sealed record UpsertDepartmentRequest(
    string? Code,
    string NameAr,
    string? NameEn,
    string? NameFr,
    string? Description,
    string ColorHex = "#76ABAE",
    string IconName = "Cube",
    Guid? ManagerUserId = null,
    DepartmentPermissionsDto? DefaultPermissions = null,
    bool IsActive = true,
    int SortOrder = 0);

public sealed record DepartmentMemberInput(
    Guid UserId,
    string RoleInDepartment = "Technician",
    DepartmentPermissionsDto? Permissions = null,
    bool IsActive = true);

public sealed record SetDepartmentMembersRequest(IReadOnlyList<DepartmentMemberInput> Members);

public sealed record ReorderItemsRequest(IReadOnlyList<Guid> OrderedIds);

public sealed record WorkflowTemplateStageDto(
    Guid Id,
    string Code,
    string NameAr,
    string NameEn,
    string? NameFr,
    int SortOrder,
    Guid? DepartmentId,
    string? DepartmentName,
    ProductionStage MappedLegacyStage,
    Guid? DefaultAssigneeUserId,
    string? DefaultAssigneeName,
    string? DefaultAssigneeRole,
    decimal EstimatedHours,
    bool IsMandatory,
    bool RequiresManagerApproval,
    bool RequiresDoctorApproval,
    bool AllowReturnToPrevious,
    IReadOnlyList<string> AllowedNextStageCodes);

public sealed record WorkflowTemplateDto(
    Guid Id,
    string Code,
    string NameAr,
    string NameEn,
    string? NameFr,
    string? Description,
    bool IsDefault,
    bool IsActive,
    int Version,
    int LinkedServicesCount,
    IReadOnlyList<WorkflowTemplateStageDto> Stages);

public sealed record WorkflowTemplateStageInput(
    string? Code,
    string NameAr,
    string? NameEn,
    string? NameFr,
    int SortOrder,
    Guid? DepartmentId,
    ProductionStage MappedLegacyStage = ProductionStage.Design,
    Guid? DefaultAssigneeUserId = null,
    string? DefaultAssigneeRole = null,
    decimal EstimatedHours = 4m,
    bool IsMandatory = true,
    bool RequiresManagerApproval = false,
    bool RequiresDoctorApproval = false,
    bool AllowReturnToPrevious = true,
    IReadOnlyList<string>? AllowedNextStageCodes = null);

public sealed record UpsertWorkflowTemplateRequest(
    string? Code,
    string NameAr,
    string? NameEn,
    string? NameFr,
    string? Description,
    bool IsDefault,
    bool IsActive,
    IReadOnlyList<WorkflowTemplateStageInput> Stages);

public sealed record StageActionRequest(
    StageActionType ActionType,
    Guid? TargetStageId = null,
    Guid? AssignTechnicianId = null,
    string? Reason = null,
    string? Notes = null);

public sealed record CaseStageActionLogDto(
    Guid Id,
    Guid CaseId,
    Guid CaseStageId,
    StageActionType ActionType,
    string? FromStageCode,
    string? FromStageName,
    string? ToStageCode,
    string? ToStageName,
    StageStatus FromStatus,
    StageStatus ToStatus,
    string? Reason,
    string? Notes,
    string ActorName,
    DateTimeOffset CreatedAtUtc);

public sealed class DepartmentDashboardFilter
{
    public string? Q { get; set; }
    public Guid? DoctorId { get; set; }
    public Guid? ServiceId { get; set; }
    public Guid? TechnicianId { get; set; }
    public string? Priority { get; set; } // all | urgent | normal | overdue
    public string? Bucket { get; set; }   // all | pending | in_progress | overdue | urgent | waiting_approval | completed
    public DateTimeOffset? FromDate { get; set; }
    public DateTimeOffset? ToDate { get; set; }
}

public sealed record DepartmentCaseCardDto(
    Guid CaseId,
    string CaseNumber,
    Guid DoctorId,
    string DoctorNameAr,
    string DoctorNameEn,
    string PatientName,
    string ServiceNameAr,
    string ServiceNameEn,
    string ToothNumbersCsv,
    int TotalUnits,
    string Shade,
    Guid CurrentStageId,
    string CurrentStageCode,
    string CurrentStageNameAr,
    string CurrentStageNameEn,
    StageStatus StageStatus,
    CaseStatus CaseStatus,
    Guid? AssignedTechnicianId,
    string? AssignedTechnicianName,
    DateTimeOffset DueDateUtc,
    bool IsUrgent,
    bool IsOverdue,
    bool IsOnHold,
    bool IsPaused,
    bool RequiresManagerApproval,
    bool ManagerApproved,
    bool RequiresDoctorApproval,
    bool ProblemReported,
    string? ProblemDescription,
    int ProgressPercent);

public sealed record DepartmentDashboardDto(
    DepartmentDto Department,
    int PendingCount,
    int InProgressCount,
    int OverdueCount,
    int UrgentCount,
    int WaitingApprovalCount,
    int CompletedCount,
    IReadOnlyList<DepartmentCaseCardDto> Cases);

public interface IDepartmentService
{
    Task<IReadOnlyList<DepartmentDto>> ListAsync(bool includeInactive = true, CancellationToken ct = default);
    Task<DepartmentDto> GetByIdAsync(Guid id, CancellationToken ct = default);
    Task<DepartmentDto> CreateAsync(UpsertDepartmentRequest request, CancellationToken ct = default);
    Task<DepartmentDto> UpdateAsync(Guid id, UpsertDepartmentRequest request, CancellationToken ct = default);
    Task DeleteAsync(Guid id, CancellationToken ct = default);
    Task ReorderAsync(ReorderItemsRequest request, CancellationToken ct = default);
    Task<DepartmentDto> SetMembersAsync(Guid departmentId, SetDepartmentMembersRequest request, CancellationToken ct = default);
    Task<DepartmentDashboardDto> GetDashboardAsync(Guid departmentId, DepartmentDashboardFilter filter, CancellationToken ct = default);
}

public interface IWorkflowTemplateService
{
    Task<IReadOnlyList<WorkflowTemplateDto>> ListAsync(bool includeInactive = true, CancellationToken ct = default);
    Task<WorkflowTemplateDto> GetByIdAsync(Guid id, CancellationToken ct = default);
    Task<WorkflowTemplateDto> CreateAsync(UpsertWorkflowTemplateRequest request, CancellationToken ct = default);
    Task<WorkflowTemplateDto> UpdateAsync(Guid id, UpsertWorkflowTemplateRequest request, CancellationToken ct = default);
    Task DeleteAsync(Guid id, CancellationToken ct = default);
    Task<IReadOnlyList<WorkflowTemplateDto>> SeedStarterTemplatesAsync(CancellationToken ct = default);
}

public interface IWorkflowExecutionService
{
    Task<Cases.CaseDetailDto> ExecuteStageActionAsync(Guid caseId, Guid stageId, StageActionRequest request, CancellationToken ct = default);
    Task<IReadOnlyList<CaseStageActionLogDto>> ListStageLogsAsync(Guid caseId, CancellationToken ct = default);
}
