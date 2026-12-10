using Denttag.Api.Authorization;
using Denttag.Application.Cases;
using Denttag.Application.Workflows;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Denttag.Api.Controllers;

[ApiController]
[Authorize]
[Produces("application/json")]
public sealed class WorkflowsController(
    IDepartmentService departments,
    IWorkflowTemplateService workflows,
    IWorkflowExecutionService execution) : ControllerBase
{
    // ---- Departments ----

    [HttpGet("api/v1/departments")]
    [Authorize(Policy = PermissionPolicies.ProductionAccess)]
    public async Task<ActionResult<IReadOnlyList<DepartmentDto>>> ListDepartments(
        [FromQuery] bool includeInactive = true,
        CancellationToken ct = default) =>
        Ok(await departments.ListAsync(includeInactive, ct));

    [HttpGet("api/v1/departments/{id:guid}")]
    [Authorize(Policy = PermissionPolicies.ProductionAccess)]
    public async Task<ActionResult<DepartmentDto>> GetDepartment(Guid id, CancellationToken ct) =>
        Ok(await departments.GetByIdAsync(id, ct));

    [HttpPost("api/v1/departments")]
    [Authorize(Policy = PermissionPolicies.LabManagement)]
    public async Task<ActionResult<DepartmentDto>> CreateDepartment([FromBody] UpsertDepartmentRequest request, CancellationToken ct)
    {
        var created = await departments.CreateAsync(request, ct);
        return Created($"/api/v1/departments/{created.Id}", created);
    }

    [HttpPut("api/v1/departments/{id:guid}")]
    [Authorize(Policy = PermissionPolicies.LabManagement)]
    public async Task<ActionResult<DepartmentDto>> UpdateDepartment(Guid id, [FromBody] UpsertDepartmentRequest request, CancellationToken ct) =>
        Ok(await departments.UpdateAsync(id, request, ct));

    [HttpDelete("api/v1/departments/{id:guid}")]
    [Authorize(Policy = PermissionPolicies.LabManagement)]
    public async Task<IActionResult> DeleteDepartment(Guid id, CancellationToken ct)
    {
        await departments.DeleteAsync(id, ct);
        return NoContent();
    }

    [HttpPatch("api/v1/departments/reorder")]
    [Authorize(Policy = PermissionPolicies.LabManagement)]
    public async Task<IActionResult> ReorderDepartments([FromBody] ReorderItemsRequest request, CancellationToken ct)
    {
        await departments.ReorderAsync(request, ct);
        return NoContent();
    }

    [HttpPut("api/v1/departments/{id:guid}/members")]
    [Authorize(Policy = PermissionPolicies.LabManagement)]
    public async Task<ActionResult<DepartmentDto>> SetDepartmentMembers(Guid id, [FromBody] SetDepartmentMembersRequest request, CancellationToken ct) =>
        Ok(await departments.SetMembersAsync(id, request, ct));

    [HttpGet("api/v1/departments/{id:guid}/dashboard")]
    [Authorize(Policy = PermissionPolicies.ProductionAccess)]
    public async Task<ActionResult<DepartmentDashboardDto>> DepartmentDashboard(
        Guid id,
        [FromQuery] DepartmentDashboardFilter filter,
        CancellationToken ct) =>
        Ok(await departments.GetDashboardAsync(id, filter, ct));

    // ---- Workflow Templates ----

    [HttpGet("api/v1/workflows")]
    [Authorize(Policy = PermissionPolicies.ProductionAccess)]
    public async Task<ActionResult<IReadOnlyList<WorkflowTemplateDto>>> ListWorkflows(
        [FromQuery] bool includeInactive = true,
        CancellationToken ct = default) =>
        Ok(await workflows.ListAsync(includeInactive, ct));

    [HttpGet("api/v1/workflows/{id:guid}")]
    [Authorize(Policy = PermissionPolicies.ProductionAccess)]
    public async Task<ActionResult<WorkflowTemplateDto>> GetWorkflow(Guid id, CancellationToken ct) =>
        Ok(await workflows.GetByIdAsync(id, ct));

    [HttpPost("api/v1/workflows")]
    [Authorize(Policy = PermissionPolicies.LabManagement)]
    public async Task<ActionResult<WorkflowTemplateDto>> CreateWorkflow([FromBody] UpsertWorkflowTemplateRequest request, CancellationToken ct)
    {
        var created = await workflows.CreateAsync(request, ct);
        return Created($"/api/v1/workflows/{created.Id}", created);
    }

    [HttpPut("api/v1/workflows/{id:guid}")]
    [Authorize(Policy = PermissionPolicies.LabManagement)]
    public async Task<ActionResult<WorkflowTemplateDto>> UpdateWorkflow(Guid id, [FromBody] UpsertWorkflowTemplateRequest request, CancellationToken ct) =>
        Ok(await workflows.UpdateAsync(id, request, ct));

    [HttpDelete("api/v1/workflows/{id:guid}")]
    [Authorize(Policy = PermissionPolicies.LabManagement)]
    public async Task<IActionResult> DeleteWorkflow(Guid id, CancellationToken ct)
    {
        await workflows.DeleteAsync(id, ct);
        return NoContent();
    }

    [HttpPost("api/v1/workflows/seed-starters")]
    [Authorize(Policy = PermissionPolicies.LabManagement)]
    public async Task<ActionResult<IReadOnlyList<WorkflowTemplateDto>>> SeedStarters(CancellationToken ct) =>
        Ok(await workflows.SeedStarterTemplatesAsync(ct));

    // ---- Stage Execution Actions & Audit Logs ----

    [HttpPost("api/v1/cases/{caseId:guid}/stages/{stageId:guid}/action")]
    [Authorize(Policy = PermissionPolicies.ProductionAccess)]
    public async Task<ActionResult<CaseDetailDto>> ExecuteStageAction(
        Guid caseId,
        Guid stageId,
        [FromBody] StageActionRequest request,
        CancellationToken ct) =>
        Ok(await execution.ExecuteStageActionAsync(caseId, stageId, request, ct));

    [HttpGet("api/v1/cases/{caseId:guid}/stage-logs")]
    [Authorize(Policy = PermissionPolicies.ProductionAccess)]
    public async Task<ActionResult<IReadOnlyList<CaseStageActionLogDto>>> ListStageLogs(Guid caseId, CancellationToken ct) =>
        Ok(await execution.ListStageLogsAsync(caseId, ct));
}
