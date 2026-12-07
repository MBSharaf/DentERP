using Denttag.Api.Authorization;
using Denttag.Application.Common;
using Denttag.Application.Contact;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;

namespace Denttag.Api.Controllers;

/// <summary>Public "Contact us" form: open to anyone, rate limited per IP.</summary>
[ApiController]
[Route("api/v1/public/contact")]
[AllowAnonymous]
[Produces("application/json")]
public sealed class PublicContactController(IContactMessageService contact) : ControllerBase
{
    [HttpPost]
    [EnableRateLimiting("auth-strict")]
    [ProducesResponseType(StatusCodes.Status202Accepted)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    public async Task<IActionResult> Submit([FromBody] SubmitContactMessageRequest request, CancellationToken ct)
    {
        await contact.SubmitAsync(request, ct);
        return Accepted();
    }
}

/// <summary>Platform team inbox for the public contact form.</summary>
[ApiController]
[Route("api/v1/platform/contact-messages")]
[Authorize(Policy = PermissionPolicies.PlatformTeam)]
[Produces("application/json")]
public sealed class PlatformContactMessagesController(IContactMessageService contact) : ControllerBase
{
    [HttpGet]
    [ProducesResponseType(typeof(PagedResult<ContactMessageDto>), StatusCodes.Status200OK)]
    public async Task<ActionResult<PagedResult<ContactMessageDto>>> List(
        [FromQuery] PagedQuery query,
        [FromQuery] bool unreadOnly = false,
        CancellationToken ct = default) =>
        Ok(await contact.ListAsync(query, unreadOnly, ct));

    [HttpPatch("{id:guid}/read")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> MarkRead(Guid id, CancellationToken ct)
    {
        await contact.MarkReadAsync(id, ct);
        return NoContent();
    }
}
