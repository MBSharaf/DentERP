using Denttag.Api.Authorization;
using Denttag.Application.Common;
using Denttag.Application.Platform;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Denttag.Api.Controllers;

[ApiController]
[Route("api/v1/platform")]
[Authorize(Policy = PermissionPolicies.PlatformTeam)]
[Produces("application/json")]
public sealed class PlatformControlController(IPlatformControlService platform) : ControllerBase
{
    [HttpGet("ceo-dashboard")]
    [ProducesResponseType(typeof(CeoDashboardDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<CeoDashboardDto>> GetCeoDashboard(CancellationToken ct) =>
        Ok(await platform.GetCeoDashboardAsync(ct));

    [HttpGet("system-health")]
    [Authorize(Policy = PermissionPolicies.PlatformAdminOnly)]
    [ProducesResponseType(typeof(SystemHealthReportDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<SystemHealthReportDto>> GetSystemHealth(CancellationToken ct) =>
        Ok(await platform.GetSystemHealthAsync(ct));

    [HttpPatch("tenants/{tenantId:guid}/verify-contact")]
    [ProducesResponseType(typeof(TenantProfile360Dto), StatusCodes.Status200OK)]
    public async Task<ActionResult<TenantProfile360Dto>> VerifyLabContact(
        Guid tenantId,
        [FromBody] VerifyLabContactRequest request,
        CancellationToken ct) =>
        Ok(await platform.VerifyLabContactAsync(tenantId, request, ct));

    [HttpGet("finance")]
    [ProducesResponseType(typeof(PlatformFinanceSummaryDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<PlatformFinanceSummaryDto>> GetFinance(
        [FromQuery] DateTimeOffset? fromUtc,
        [FromQuery] DateTimeOffset? toUtc,
        [FromQuery] string? method,
        CancellationToken ct) =>
        Ok(await platform.GetPlatformFinanceAsync(fromUtc, toUtc, method, ct));

    [HttpGet("search")]
    [ProducesResponseType(typeof(PlatformGlobalSearchDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<PlatformGlobalSearchDto>> GlobalSearch([FromQuery] string q, CancellationToken ct) =>
        Ok(await platform.GlobalSearchPlatformAsync(q, ct));

    [HttpGet("tickets")]
    [ProducesResponseType(typeof(IReadOnlyList<SupportTicketSummaryDto>), StatusCodes.Status200OK)]
    public async Task<ActionResult<IReadOnlyList<SupportTicketSummaryDto>>> ListPlatformTickets(
        [FromQuery] string? status,
        [FromQuery] string? search,
        CancellationToken ct) =>
        Ok(await platform.ListAllPlatformTicketsAsync(status, search, ct));

    [HttpGet("tickets/{ticketId:guid}")]
    [ProducesResponseType(typeof(SupportTicketDetailDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<SupportTicketDetailDto>> GetPlatformTicket(Guid ticketId, CancellationToken ct) =>
        Ok(await platform.GetSupportTicketAsync(ticketId, ct));

    [HttpGet("tickets/{ticketId:guid}/attachment")]
    public async Task<IActionResult> DownloadPlatformTicketAttachment(Guid ticketId, CancellationToken ct)
    {
        var file = await platform.DownloadTicketAttachmentAsync(ticketId, ct);
        return file is null ? NotFound() : File(file.Value.Content, file.Value.ContentType, file.Value.FileName);
    }

    [HttpPost("tickets/{ticketId:guid}/reply")]
    [ProducesResponseType(typeof(SupportTicketDetailDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<SupportTicketDetailDto>> ReplyPlatformTicket(
        Guid ticketId,
        [FromBody] ReplySupportTicketRequest request,
        CancellationToken ct) =>
        Ok(await platform.ReplyToTicketAsync(ticketId, request, ct));

    [HttpPatch("tickets/{ticketId:guid}/status")]
    [ProducesResponseType(typeof(SupportTicketDetailDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<SupportTicketDetailDto>> UpdatePlatformTicketStatus(
        Guid ticketId,
        [FromBody] UpdateTicketStatusRequest request,
        CancellationToken ct) =>
        Ok(await platform.UpdateTicketStatusAsync(ticketId, request.Status, ct));

    [HttpGet("tenants/{tenantId:guid}/profile-360")]
    [ProducesResponseType(typeof(TenantProfile360Dto), StatusCodes.Status200OK)]
    public async Task<ActionResult<TenantProfile360Dto>> GetTenantProfile360(Guid tenantId, CancellationToken ct) =>
        Ok(await platform.GetTenantProfile360Async(tenantId, ct));

    [HttpGet("promo-codes")]
    [ProducesResponseType(typeof(IReadOnlyList<PromoCodeDto>), StatusCodes.Status200OK)]
    public async Task<ActionResult<IReadOnlyList<PromoCodeDto>>> ListPromoCodes(CancellationToken ct) =>
        Ok(await platform.ListPromoCodesAsync(ct));

    [HttpPost("promo-codes")]
    [ProducesResponseType(typeof(PromoCodeDto), StatusCodes.Status201Created)]
    public async Task<ActionResult<PromoCodeDto>> CreatePromoCode([FromBody] UpsertPromoCodeRequest request, CancellationToken ct)
    {
        var created = await platform.CreatePromoCodeAsync(request, ct);
        return Created($"/api/v1/platform/promo-codes/{created.Id}", created);
    }

    public sealed record TogglePromoPayload(bool IsActive);

    [HttpPatch("promo-codes/{id:guid}")]
    [ProducesResponseType(typeof(PromoCodeDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<PromoCodeDto>> TogglePromoCode(Guid id, [FromBody] TogglePromoPayload payload, CancellationToken ct) =>
        Ok(await platform.TogglePromoCodeAsync(id, payload.IsActive, ct));

    [HttpDelete("promo-codes/{id:guid}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> DeletePromoCode(Guid id, CancellationToken ct)
    {
        await platform.DeletePromoCodeAsync(id, ct);
        return NoContent();
    }

    [HttpGet("announcements")]
    [ProducesResponseType(typeof(IReadOnlyList<PlatformAnnouncementDto>), StatusCodes.Status200OK)]
    public async Task<ActionResult<IReadOnlyList<PlatformAnnouncementDto>>> ListAnnouncements(CancellationToken ct) =>
        Ok(await platform.ListAnnouncementsAsync(ct));

    [HttpPost("announcements")]
    [ProducesResponseType(typeof(PlatformAnnouncementDto), StatusCodes.Status201Created)]
    public async Task<ActionResult<PlatformAnnouncementDto>> CreateAnnouncement([FromBody] CreateAnnouncementRequest request, CancellationToken ct)
    {
        var created = await platform.CreateAnnouncementAsync(request, ct);
        return Created($"/api/v1/platform/announcements/{created.Id}", created);
    }

    [HttpDelete("announcements/{id:guid}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> DeleteAnnouncement(Guid id, CancellationToken ct)
    {
        await platform.DeleteAnnouncementAsync(id, ct);
        return NoContent();
    }

    [HttpGet("staff")]
    [ProducesResponseType(typeof(IReadOnlyList<PlatformStaffDto>), StatusCodes.Status200OK)]
    public async Task<ActionResult<IReadOnlyList<PlatformStaffDto>>> ListPlatformStaff(CancellationToken ct) =>
        Ok(await platform.ListPlatformStaffAsync(ct));

    [HttpPost("staff")]
    [ProducesResponseType(typeof(PlatformStaffDto), StatusCodes.Status201Created)]
    public async Task<ActionResult<PlatformStaffDto>> CreatePlatformStaff([FromBody] CreatePlatformStaffRequest request, CancellationToken ct)
    {
        var created = await platform.CreatePlatformStaffAsync(request, ct);
        return Created($"/api/v1/platform/staff/{created.Id}", created);
    }

    [HttpPut("staff/{userId:guid}")]
    [ProducesResponseType(typeof(PlatformStaffDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<PlatformStaffDto>> UpdatePlatformStaff(
        Guid userId,
        [FromBody] UpdatePlatformStaffRequest request,
        CancellationToken ct) =>
        Ok(await platform.UpdatePlatformStaffAsync(userId, request, ct));

    public sealed record RevokeStaffPayload(bool DeactivateAccount = false);

    [HttpPost("staff/{userId:guid}/revoke-sessions")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> RevokePlatformStaffSessions(
        Guid userId,
        [FromBody] RevokeStaffPayload payload,
        CancellationToken ct)
    {
        await platform.RevokePlatformStaffSessionsAsync(userId, payload.DeactivateAccount, ct);
        return NoContent();
    }

    [HttpGet("audit-logs")]
    [ProducesResponseType(typeof(PagedResult<PlatformAuditLogItemDto>), StatusCodes.Status200OK)]
    public async Task<ActionResult<PagedResult<PlatformAuditLogItemDto>>> ListAuditLogs(
        [FromQuery] PagedQuery query,
        [FromQuery] bool alertsOnly = false,
        [FromQuery] string? search = null,
        CancellationToken ct = default) =>
        Ok(await platform.ListPlatformAuditLogsAsync(query, alertsOnly, search, ct));

    [HttpGet("reports/collections-excel")]
    public async Task<IActionResult> ExportCollectionsExcel(CancellationToken ct)
    {
        var (bytes, fileName) = await platform.ExportCollectionsExcelAsync(ct);
        return File(bytes, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", fileName);
    }
}

[ApiController]
[Route("api/v1/lab/announcements")]
[Authorize]
[Produces("application/json")]
public sealed class LabAnnouncementsController(IPlatformControlService platform) : ControllerBase
{
    [HttpGet("active")]
    [ProducesResponseType(typeof(IReadOnlyList<PlatformAnnouncementDto>), StatusCodes.Status200OK)]
    public async Task<ActionResult<IReadOnlyList<PlatformAnnouncementDto>>> GetActive(CancellationToken ct) =>
        Ok(await platform.ListActiveAnnouncementsForMyLabAsync(ct));
}

[ApiController]
[Route("api/v1/lab/support-tickets")]
[Authorize]
[Produces("application/json")]
public sealed class LabSupportTicketsController(IPlatformControlService platform) : ControllerBase
{
    [HttpGet]
    [ProducesResponseType(typeof(IReadOnlyList<SupportTicketSummaryDto>), StatusCodes.Status200OK)]
    public async Task<ActionResult<IReadOnlyList<SupportTicketSummaryDto>>> ListMine(CancellationToken ct) =>
        Ok(await platform.ListMyLabTicketsAsync(ct));

    [HttpGet("{ticketId:guid}")]
    [ProducesResponseType(typeof(SupportTicketDetailDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<SupportTicketDetailDto>> GetById(Guid ticketId, CancellationToken ct) =>
        Ok(await platform.GetSupportTicketAsync(ticketId, ct));

    [HttpGet("{ticketId:guid}/attachment")]
    public async Task<IActionResult> DownloadAttachment(Guid ticketId, CancellationToken ct)
    {
        var file = await platform.DownloadTicketAttachmentAsync(ticketId, ct);
        return file is null ? NotFound() : File(file.Value.Content, file.Value.ContentType, file.Value.FileName);
    }

    [HttpPost]
    [RequestSizeLimit(52_428_800)]
    [ProducesResponseType(typeof(SupportTicketDetailDto), StatusCodes.Status201Created)]
    public async Task<ActionResult<SupportTicketDetailDto>> Create(
        [FromForm] string subject,
        [FromForm] string description,
        [FromForm] string? category,
        [FromForm] int priority,
        [FromForm] string? labNameOverride,
        IFormFile? attachment,
        CancellationToken ct)
    {
        Stream? stream = null;
        try
        {
            if (attachment is { Length: > 0 }) stream = attachment.OpenReadStream();
            var parsedPriority = Enum.IsDefined(typeof(Denttag.Domain.Entities.SupportTicketPriority), priority)
                ? (Denttag.Domain.Entities.SupportTicketPriority)priority
                : Denttag.Domain.Entities.SupportTicketPriority.Normal;

            var created = await platform.CreateSupportTicketAsync(
                new CreateSupportTicketInput(subject, description, category ?? "Technical", parsedPriority, labNameOverride),
                stream,
                attachment?.FileName,
                attachment?.Length,
                ct);
            return Created($"/api/v1/lab/support-tickets/{created.Id}", created);
        }
        finally
        {
            if (stream is not null) await stream.DisposeAsync();
        }
    }

    [HttpPost("{ticketId:guid}/reply")]
    [ProducesResponseType(typeof(SupportTicketDetailDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<SupportTicketDetailDto>> Reply(
        Guid ticketId,
        [FromBody] ReplySupportTicketRequest request,
        CancellationToken ct) =>
        Ok(await platform.ReplyToTicketAsync(ticketId, request, ct));
}

[ApiController]
[Route("api/v1/notifications")]
[Authorize]
[Produces("application/json")]
public sealed class NotificationsController(
    INotificationService notifications,
    Denttag.Application.Abstractions.ITenantContext tenantContext,
    Denttag.Application.Jobs.IBackgroundJobQueue backgroundJobs) : ControllerBase
{
    [HttpGet]
    [ProducesResponseType(typeof(NotificationsFeedDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<NotificationsFeedDto>> GetMine(
        [FromQuery] int take = 30,
        [FromQuery] string? category = null,
        [FromQuery] bool unreadOnly = false,
        CancellationToken ct = default) =>
        Ok(await notifications.GetMyNotificationsAsync(take, category, unreadOnly, ct));

    [HttpPatch("{id:guid}/read")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> MarkRead(Guid id, CancellationToken ct)
    {
        await notifications.MarkReadAsync(id, ct);
        return NoContent();
    }

    [HttpPost("read-all")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> MarkAllRead([FromQuery] string? category = null, CancellationToken ct = default)
    {
        await notifications.MarkAllReadAsync(category, ct);
        return NoContent();
    }

    [HttpGet("preferences")]
    [ProducesResponseType(typeof(NotificationPreferencesDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<NotificationPreferencesDto>> GetPreferences(CancellationToken ct) =>
        Ok(await notifications.GetMyPreferencesAsync(ct));

    [HttpPut("preferences")]
    [ProducesResponseType(typeof(NotificationPreferencesDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<NotificationPreferencesDto>> UpdatePreferences(
        [FromBody] NotificationPreferencesDto prefs,
        CancellationToken ct) =>
        Ok(await notifications.UpdateMyPreferencesAsync(prefs, ct));

    [HttpGet("reminder-rules")]
    [Authorize(Policy = PermissionPolicies.LabManagement)]
    [ProducesResponseType(typeof(SmartReminderRuleDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<SmartReminderRuleDto>> GetReminderRules(CancellationToken ct) =>
        Ok(await notifications.GetSmartReminderRulesAsync(ct));

    [HttpPut("reminder-rules")]
    [Authorize(Policy = PermissionPolicies.LabManagement)]
    [ProducesResponseType(typeof(SmartReminderRuleDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<SmartReminderRuleDto>> UpdateReminderRules(
        [FromBody] SmartReminderRuleDto rules,
        CancellationToken ct) =>
        Ok(await notifications.UpdateSmartReminderRulesAsync(rules, ct));

    [HttpPost("run-reminders")]
    [Authorize(Policy = PermissionPolicies.LabManagement)]
    [ProducesResponseType(typeof(SmartReminderRunSummaryDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<SmartReminderRunSummaryDto>> RunRemindersNow(CancellationToken ct)
    {
        var tenantId = tenantContext.GetRequiredTenantId();
        return Ok(await notifications.EvaluateSmartRemindersForTenantAsync(tenantId, ct));
    }

    [HttpPost("run-reminders/async")]
    [Authorize(Policy = PermissionPolicies.LabManagement)]
    [ProducesResponseType(typeof(Denttag.Application.Jobs.BackgroundJobDto), StatusCodes.Status202Accepted)]
    public async Task<ActionResult<Denttag.Application.Jobs.BackgroundJobDto>> EnqueueRemindersSweep(CancellationToken ct)
    {
        var job = await backgroundJobs.EnqueueSmartRemindersSweepAsync(ct);
        return Accepted($"/api/v1/jobs/{job.Id}", job);
    }
}
