using DentERP.Api.Authorization;
using DentERP.Application.LabProfile;
using DentERP.Application.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace DentERP.Api.Controllers;

[ApiController]
[Route("api/v1/lab/profile")]
[Authorize]
[Produces("application/json")]
public sealed class LabProfileController(ILabProfileService profileService) : ControllerBase
{
    [HttpGet]
    [ProducesResponseType(typeof(LabProfileDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<LabProfileDto>> Get(CancellationToken ct) =>
        Ok(await profileService.GetProfileAsync(ct));

    [HttpPut]
    [Authorize(Policy = PermissionPolicies.LabOwnerOnly)]
    [ProducesResponseType(typeof(LabProfileDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<LabProfileDto>> Update([FromBody] UpdateLabProfileRequest request, CancellationToken ct) =>
        Ok(await profileService.UpdateProfileAsync(request, ct));

    [HttpPost("logo")]
    [Authorize(Policy = PermissionPolicies.LabOwnerOnly)]
    [ProducesResponseType(typeof(LabProfileDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<LabProfileDto>> UploadLogo(IFormFile file, CancellationToken ct)
    {
        await using var stream = file.OpenReadStream();
        return Ok(await profileService.UploadBrandAssetAsync("logo", file.FileName, stream, file.Length, ct));
    }

    [HttpGet("logo")]
    public async Task<IActionResult> GetLogo(CancellationToken ct)
    {
        var asset = await profileService.OpenBrandAssetAsync("logo", ct);
        return asset is null ? NotFound() : File(asset.Value.Content, asset.Value.ContentType);
    }

    [HttpDelete("logo")]
    [Authorize(Policy = PermissionPolicies.LabOwnerOnly)]
    [ProducesResponseType(typeof(LabProfileDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<LabProfileDto>> DeleteLogo(CancellationToken ct) =>
        Ok(await profileService.DeleteBrandAssetAsync("logo", ct));

    [HttpPost("stamp")]
    [Authorize(Policy = PermissionPolicies.LabOwnerOnly)]
    [ProducesResponseType(typeof(LabProfileDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<LabProfileDto>> UploadStamp(IFormFile file, CancellationToken ct)
    {
        await using var stream = file.OpenReadStream();
        return Ok(await profileService.UploadBrandAssetAsync("stamp", file.FileName, stream, file.Length, ct));
    }

    [HttpGet("stamp")]
    public async Task<IActionResult> GetStamp(CancellationToken ct)
    {
        var asset = await profileService.OpenBrandAssetAsync("stamp", ct);
        return asset is null ? NotFound() : File(asset.Value.Content, asset.Value.ContentType);
    }

    [HttpDelete("stamp")]
    [Authorize(Policy = PermissionPolicies.LabOwnerOnly)]
    [ProducesResponseType(typeof(LabProfileDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<LabProfileDto>> DeleteStamp(CancellationToken ct) =>
        Ok(await profileService.DeleteBrandAssetAsync("stamp", ct));
}

[ApiController]
[Route("api/v1/lab/services")]
[Authorize]
[Produces("application/json")]
public sealed class LabServicesController(ILabServiceCatalog catalog) : ControllerBase
{
    [HttpGet]
    [ProducesResponseType(typeof(IReadOnlyList<LabServiceDto>), StatusCodes.Status200OK)]
    public async Task<ActionResult<IReadOnlyList<LabServiceDto>>> List(
        [FromQuery] bool includeInactive = false,
        CancellationToken ct = default) =>
        Ok(await catalog.ListAsync(includeInactive, ct));

    [HttpPost]
    [Authorize(Policy = PermissionPolicies.LabManagement)]
    [ProducesResponseType(typeof(LabServiceDto), StatusCodes.Status201Created)]
    public async Task<ActionResult<LabServiceDto>> Create([FromBody] UpsertLabServiceRequest request, CancellationToken ct)
    {
        var created = await catalog.CreateAsync(request, ct);
        return Created($"/api/v1/lab/services/{created.Id}", created);
    }

    [HttpPut("{id:guid}")]
    [Authorize(Policy = PermissionPolicies.LabManagement)]
    [ProducesResponseType(typeof(LabServiceDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<LabServiceDto>> Update(Guid id, [FromBody] UpsertLabServiceRequest request, CancellationToken ct) =>
        Ok(await catalog.UpdateAsync(id, request, ct));

    [HttpDelete("{id:guid}")]
    [Authorize(Policy = PermissionPolicies.LabManagement)]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> Delete(Guid id, CancellationToken ct)
    {
        await catalog.DeleteAsync(id, ct);
        return NoContent();
    }
}
