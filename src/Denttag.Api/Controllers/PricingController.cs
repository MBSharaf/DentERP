using Denttag.Application.Pricing;
using Denttag.Domain.Enums;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Denttag.Api.Controllers;

/// <summary>Public plan prices for the visitor's country, and the platform admin's price table.</summary>
[ApiController]
[Produces("application/json")]
public sealed class PricingController(IPlanPricingService pricing) : ControllerBase
{
    /// <summary>Every plan priced for the visitor's country (detected by the location middleware), else DEFAULT.</summary>
    [HttpGet("api/v1/pricing/plans")]
    [AllowAnonymous]
    [ProducesResponseType(typeof(PlanPricingDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<PlanPricingDto>> GetPlans(CancellationToken ct)
    {
        // The answer depends on the visitor's country, so shared caches must not reuse it.
        Response.Headers.CacheControl = "private, max-age=300";
        return Ok(await pricing.GetPublicPricingAsync(ct));
    }

    [HttpGet("api/v1/platform/plan-prices")]
    [Authorize(Roles = AppRoles.PlatformAdmin)]
    [ProducesResponseType(typeof(IReadOnlyList<PlanPriceAdminDto>), StatusCodes.Status200OK)]
    public async Task<ActionResult<IReadOnlyList<PlanPriceAdminDto>>> ListPrices(CancellationToken ct) =>
        Ok(await pricing.ListAllAsync(ct));

    [HttpPut("api/v1/platform/plan-prices")]
    [Authorize(Roles = AppRoles.PlatformAdmin)]
    [ProducesResponseType(typeof(PlanPriceAdminDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<PlanPriceAdminDto>> UpsertPrice([FromBody] UpsertPlanPriceRequest request, CancellationToken ct) =>
        Ok(await pricing.UpsertAsync(request, ct));
}
