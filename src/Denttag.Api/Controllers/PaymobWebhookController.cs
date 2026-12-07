using Denttag.Application.Payments;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Denttag.Api.Controllers;

/// <summary>
/// Paymob's server-to-server "Transaction Processed" callback. Anonymous by design: every request is
/// authenticated by its HMAC-SHA512 signature instead of a JWT.
/// </summary>
[ApiController]
[Route("api/v1/payments/paymob/webhook")]
[AllowAnonymous]
public sealed class PaymobWebhookController(ISubscriptionCheckoutService checkouts) : ControllerBase
{
    [HttpPost]
    [Consumes("application/json")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    public async Task<IActionResult> Receive([FromQuery] string? hmac, CancellationToken ct)
    {
        using var reader = new StreamReader(Request.Body);
        var raw = await reader.ReadToEndAsync(ct);

        var outcome = await checkouts.HandlePaymobWebhookAsync(raw, hmac, ct);
        return outcome == PaymobWebhookOutcome.InvalidSignature ? Unauthorized() : Ok();
    }
}
