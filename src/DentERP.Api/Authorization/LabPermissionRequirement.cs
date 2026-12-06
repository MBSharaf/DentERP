using System.Security.Claims;
using DentERP.Application.Staff;
using DentERP.Domain.Enums;
using Microsoft.AspNetCore.Authorization;

namespace DentERP.Api.Authorization;

/// <summary>
/// Succeeds when the signed-in lab user currently holds a permission, as granted or revoked by the Lab Owner.
/// Permissions are read from the database (not the token), so changes apply on the next request.
/// </summary>
public sealed class LabPermissionRequirement(string name, Func<UserPermissionsDto, bool> isGranted) : IAuthorizationRequirement
{
    public string Name { get; } = name;
    public Func<UserPermissionsDto, bool> IsGranted { get; } = isGranted;
}

public sealed class LabPermissionHandler(IUserAccessResolver accessResolver) : AuthorizationHandler<LabPermissionRequirement>
{
    protected override async Task HandleRequirementAsync(AuthorizationHandlerContext context, LabPermissionRequirement requirement)
    {
        var idValue = context.User.FindFirstValue(ClaimTypes.NameIdentifier);
        if (!Guid.TryParse(idValue, out var userId))
            return;

        var access = await accessResolver.GetAsync(userId);
        if (access is null || !access.IsActive || access.TenantId is null || !AppRoles.IsValidLabRole(access.Role))
            return;

        if (access.Role == AppRoles.LabOwner || requirement.IsGranted(access.Permissions))
            context.Succeed(requirement);
    }
}
