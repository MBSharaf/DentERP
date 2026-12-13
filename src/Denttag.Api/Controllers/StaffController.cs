using Denttag.Api.Authorization;
using Denttag.Application.Auth;
using Denttag.Application.Common;
using Denttag.Application.Payments;
using Denttag.Application.Platform;
using Denttag.Application.Staff;
using Denttag.Application.Tenants;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Denttag.Api.Controllers;

[ApiController]
[Route("api/v1/lab/staff")]
[Authorize]
[Produces("application/json")]
public sealed class StaffController(IStaffService staffService) : ControllerBase
{
    [HttpGet]
    [Authorize(Policy = PermissionPolicies.UserManagement)]
    [ProducesResponseType(typeof(PagedResult<StaffMemberDto>), StatusCodes.Status200OK)]
    public async Task<ActionResult<PagedResult<StaffMemberDto>>> List([FromQuery] PagedQuery query, CancellationToken ct) =>
        Ok(await staffService.ListAsync(query, ct));

    [HttpGet("technicians")]
    [Authorize(Policy = PermissionPolicies.ProductionAccess)]
    [ProducesResponseType(typeof(IReadOnlyList<TechnicianSummaryDto>), StatusCodes.Status200OK)]
    public async Task<ActionResult<IReadOnlyList<TechnicianSummaryDto>>> ListTechnicians(CancellationToken ct) =>
        Ok(await staffService.ListTechniciansAsync(ct));

    [HttpPost]
    [Authorize(Policy = PermissionPolicies.UserManagement)]
    [ProducesResponseType(typeof(StaffMemberDto), StatusCodes.Status201Created)]
    public async Task<ActionResult<StaffMemberDto>> Create([FromBody] CreateStaffMemberRequest request, CancellationToken ct)
    {
        var created = await staffService.CreateAsync(request, ct);
        return Created($"/api/v1/lab/staff/{created.Id}", created);
    }

    [HttpPut("{id:guid}")]
    [Authorize(Policy = PermissionPolicies.UserManagement)]
    [ProducesResponseType(typeof(StaffMemberDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<StaffMemberDto>> Update(Guid id, [FromBody] UpdateStaffMemberRequest request, CancellationToken ct) =>
        Ok(await staffService.UpdateAsync(id, request, ct));

    [HttpDelete("{id:guid}")]
    [Authorize(Policy = PermissionPolicies.UserManagement)]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> Delete(Guid id, CancellationToken ct)
    {
        await staffService.DeleteAsync(id, ct);
        return NoContent();
    }

    /// <summary>Lab Owner sets a new password for a user. All of that user's sessions are signed out.</summary>
    [HttpPost("{id:guid}/reset-password")]
    [Authorize(Policy = PermissionPolicies.UserManagement)]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> ResetPassword(Guid id, [FromBody] ResetStaffPasswordRequest request, CancellationToken ct)
    {
        await staffService.ResetPasswordAsync(id, request, ct);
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
        [FromQuery] string? entityTypes,
        [FromQuery] string? entityId,
        [FromQuery] DateOnly? from,
        [FromQuery] DateOnly? to,
        CancellationToken ct) =>
        Ok(await auditService.ListAsync(query, new AuditLogFilter(entityType, action, entityId, from, to, entityTypes), ct));
}

[ApiController]
[Route("api/v1/admin/tenants")]
[Authorize(Policy = PermissionPolicies.PlatformTeam)]
[Produces("application/json")]
public sealed class AdminTenantsController(ITenantOnboardingService onboardingService, ILabApprovalService labApprovals) : ControllerBase
{
    /// <summary>New lab sign-ups waiting for the platform (status defaults to PendingApproval).</summary>
    [HttpGet("/api/v1/admin/lab-approvals")]
    [ProducesResponseType(typeof(PagedResult<LabApprovalRequestDto>), StatusCodes.Status200OK)]
    public async Task<ActionResult<PagedResult<LabApprovalRequestDto>>> ListLabApprovals(
        [FromQuery] LabApprovalQuery query,
        CancellationToken ct) =>
        Ok(await labApprovals.ListAsync(query, ct));

    [HttpPost("/api/v1/admin/lab-approvals/{labId:guid}/approve")]
    [ProducesResponseType(typeof(LabApprovalRequestDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<LabApprovalRequestDto>> ApproveLab(
        Guid labId,
        [FromBody] ApproveLabRequest request,
        CancellationToken ct) =>
        Ok(await labApprovals.ApproveAsync(labId, request, ct));

    [HttpPost("/api/v1/admin/lab-approvals/{labId:guid}/reject")]
    [ProducesResponseType(typeof(LabApprovalRequestDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<LabApprovalRequestDto>> RejectLab(
        Guid labId,
        [FromBody] RejectLabRequest request,
        CancellationToken ct) =>
        Ok(await labApprovals.RejectAsync(labId, request, ct));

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

    public sealed record ExtendMonthsPayload(int Months = 1, string? Reference = null, string? PlanCode = null);

    [HttpPost("{id:guid}/extend")]
    [ProducesResponseType(typeof(LabTenantSummaryDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<LabTenantSummaryDto>> ExtendMonths(
        Guid id,
        [FromBody] ExtendMonthsPayload request,
        CancellationToken ct) =>
        Ok(await onboardingService.ExtendSubscriptionMonthsAsync(id, request.Months, request.Reference, request.PlanCode, ct));

    [HttpGet("/api/v1/admin/grace-requests")]
    [ProducesResponseType(typeof(IReadOnlyList<GraceRequestSummaryDto>), StatusCodes.Status200OK)]
    public async Task<ActionResult<IReadOnlyList<GraceRequestSummaryDto>>> ListGraceRequests(
        [FromQuery] string? status,
        CancellationToken ct) =>
        Ok(await onboardingService.ListGraceRequestsAsync(status, ct));

    [HttpPost("/api/v1/admin/grace-requests/{requestId:guid}/review")]
    [ProducesResponseType(typeof(GraceRequestSummaryDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<GraceRequestSummaryDto>> ReviewGraceRequest(
        Guid requestId,
        [FromBody] ReviewGracePeriodInput request,
        CancellationToken ct) =>
        Ok(await onboardingService.ReviewGraceRequestAsync(requestId, request, ct));
}

[ApiController]
[Route("api/v1/lab/subscription")]
[Authorize(Policy = PermissionPolicies.SubscriptionVisibility)]
[Produces("application/json")]
public sealed class LabSubscriptionController(
    ITenantOnboardingService onboardingService,
    IPlatformControlService platformControl,
    ISubscriptionCheckoutService checkouts) : ControllerBase
{
    [HttpGet]
    [ProducesResponseType(typeof(TenantSubscriptionDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<TenantSubscriptionDto>> Get(CancellationToken ct) =>
        Ok(await onboardingService.GetMySubscriptionAsync(ct));

    /// <summary>Starts an online payment; the browser is then sent to Paymob's hosted checkout.</summary>
    [HttpPost("checkout")]
    [ProducesResponseType(typeof(CheckoutSessionDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<CheckoutSessionDto>> StartCheckout(
        [FromBody] StartCheckoutRequest request,
        CancellationToken ct) =>
        Ok(await checkouts.StartAsync(request, ct));

    /// <summary>Status of one of this lab's payments, polled by the page Paymob returns to.</summary>
    [HttpGet("checkouts/{checkoutId:guid}")]
    [ProducesResponseType(typeof(CheckoutStatusDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<CheckoutStatusDto>> GetCheckout(Guid checkoutId, CancellationToken ct) =>
        Ok(await checkouts.GetMyCheckoutAsync(checkoutId, ct));

    [HttpGet("validate-promo")]
    [ProducesResponseType(typeof(PromoValidationResultDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<PromoValidationResultDto>> ValidatePromo(
        [FromQuery] string code,
        [FromQuery] string planCode,
        CancellationToken ct) =>
        Ok(await platformControl.ValidatePromoForLabAsync(code, planCode, ct));

    [HttpPost("grace-request")]
    [ProducesResponseType(typeof(TenantSubscriptionDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<TenantSubscriptionDto>> RequestGrace(
        [FromBody] RequestGracePeriodInput request,
        CancellationToken ct) =>
        Ok(await onboardingService.RequestGracePeriodAsync(request, ct));
}
