using DentERP.Api.Authorization;
using DentERP.Application.Auth;
using DentERP.Application.Common;
using DentERP.Application.Staff;
using DentERP.Application.Tenants;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace DentERP.Api.Controllers;

[ApiController]
[Route("api/v1/lab/staff")]
[Authorize(Policy = PermissionPolicies.LabManagement)]
[Produces("application/json")]
public sealed class StaffController(IStaffService staffService) : ControllerBase
{
    [HttpGet]
    [ProducesResponseType(typeof(PagedResult<StaffMemberDto>), StatusCodes.Status200OK)]
    public async Task<ActionResult<PagedResult<StaffMemberDto>>> List([FromQuery] PagedQuery query, CancellationToken ct) =>
        Ok(await staffService.ListAsync(query, ct));

    [HttpGet("technicians")]
    [Authorize(Policy = PermissionPolicies.ProductionAccess)]
    [ProducesResponseType(typeof(IReadOnlyList<TechnicianSummaryDto>), StatusCodes.Status200OK)]
    public async Task<ActionResult<IReadOnlyList<TechnicianSummaryDto>>> ListTechnicians(CancellationToken ct) =>
        Ok(await staffService.ListTechniciansAsync(ct));

    [HttpPost]
    [ProducesResponseType(typeof(StaffMemberDto), StatusCodes.Status201Created)]
    public async Task<ActionResult<StaffMemberDto>> Create([FromBody] CreateStaffMemberRequest request, CancellationToken ct)
    {
        var created = await staffService.CreateAsync(request, ct);
        return Created($"/api/v1/lab/staff/{created.Id}", created);
    }

    [HttpPut("{id:guid}")]
    [ProducesResponseType(typeof(StaffMemberDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<StaffMemberDto>> Update(Guid id, [FromBody] UpdateStaffMemberRequest request, CancellationToken ct) =>
        Ok(await staffService.UpdateAsync(id, request, ct));

    [HttpDelete("{id:guid}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> Delete(Guid id, CancellationToken ct)
    {
        await staffService.DeleteAsync(id, ct);
        return NoContent();
    }
}

[ApiController]
[Route("api/v1/lab/audit-logs")]
[Authorize(Policy = PermissionPolicies.AuditAccess)]
[Produces("application/json")]
public sealed class AuditLogsController(IAuditLogQueryService auditService) : ControllerBase
{
    [HttpGet]
    [ProducesResponseType(typeof(PagedResult<AuditLogDto>), StatusCodes.Status200OK)]
    public async Task<ActionResult<PagedResult<AuditLogDto>>> List(
        [FromQuery] PagedQuery query,
        [FromQuery] string? entityType,
        [FromQuery] string? action,
        CancellationToken ct) =>
        Ok(await auditService.ListAsync(query, entityType, action, ct));
}

[ApiController]
[Route("api/v1/admin/tenants")]
[Authorize(Policy = PermissionPolicies.PlatformAdminOnly)]
[Produces("application/json")]
public sealed class AdminTenantsController(ITenantOnboardingService onboardingService) : ControllerBase
{
    [HttpGet]
    [ProducesResponseType(typeof(PagedResult<LabTenantSummaryDto>), StatusCodes.Status200OK)]
    public async Task<ActionResult<PagedResult<LabTenantSummaryDto>>> List(
        [FromQuery] PagedQuery query,
        [FromQuery] string? search,
        CancellationToken ct) =>
        Ok(await onboardingService.ListTenantsAsync(query, search, ct));

    [HttpPost]
    [ProducesResponseType(typeof(LabTenantSummaryDto), StatusCodes.Status201Created)]
    public async Task<ActionResult<LabTenantSummaryDto>> Create(
        [FromBody] CreateLabTenantRequest request,
        CancellationToken ct)
    {
        var tenant = await onboardingService.ProvisionLabAsync(request, ct);
        return Created($"/api/v1/admin/tenants/{tenant.Id}", tenant);
    }

    [HttpPut("{id:guid}/subscription")]
    [ProducesResponseType(typeof(LabTenantSummaryDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<LabTenantSummaryDto>> UpdateSubscription(
        Guid id,
        [FromBody] UpdateTenantSubscriptionRequest request,
        CancellationToken ct) =>
        Ok(await onboardingService.UpdateSubscriptionAsync(id, request, ct));

    public sealed record ExtendMonthsPayload(int Months = 1, string? Reference = null);

    [HttpPost("{id:guid}/extend")]
    [ProducesResponseType(typeof(LabTenantSummaryDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<LabTenantSummaryDto>> ExtendMonths(
        Guid id,
        [FromBody] ExtendMonthsPayload request,
        CancellationToken ct) =>
        Ok(await onboardingService.ExtendSubscriptionMonthsAsync(id, request.Months, request.Reference, ct));
}

[ApiController]
[Route("api/v1/lab/subscription")]
[Authorize(Policy = PermissionPolicies.SubscriptionVisibility)]
[Produces("application/json")]
public sealed class LabSubscriptionController(ITenantOnboardingService onboardingService) : ControllerBase
{
    [HttpGet]
    [ProducesResponseType(typeof(TenantSubscriptionDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<TenantSubscriptionDto>> Get(CancellationToken ct) =>
        Ok(await onboardingService.GetMySubscriptionAsync(ct));

    [HttpPost("renewal-request")]
    [ProducesResponseType(typeof(TenantSubscriptionDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<TenantSubscriptionDto>> RequestRenewal(
        [FromBody] RenewSubscriptionRequest request,
        CancellationToken ct) =>
        Ok(await onboardingService.SubmitRenewalReferenceAsync(request, ct));
}
