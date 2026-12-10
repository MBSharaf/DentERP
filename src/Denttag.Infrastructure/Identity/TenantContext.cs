using System.Security.Claims;
using Denttag.Application.Abstractions;
using Denttag.Domain.Enums;
using Denttag.Domain.Exceptions;
using Microsoft.AspNetCore.Http;

namespace Denttag.Infrastructure.Identity;

public static class DentClaimTypes
{
    public const string TenantId = "tenant_id";
    public const string CanViewPrices = "can_view_prices";
    public const string FullName = "full_name";
    public const string DoctorId = "doctor_id";
    public const string PortalLinkId = "portal_link_id";
}

public sealed class HttpTenantContext(IHttpContextAccessor httpContextAccessor) : ITenantContext
{
    private readonly AsyncLocal<ScopeState?> _override = new();

    public Guid? TenantId
    {
        get
        {
            if (_override.Value is { } scoped) return scoped.TenantId;
            var claim = httpContextAccessor.HttpContext?.User?.FindFirstValue(DentClaimTypes.TenantId);
            return Guid.TryParse(claim, out var id) ? id : null;
        }
    }

    public bool IsPlatformAdmin
    {
        get
        {
            if (_override.Value is { } scoped) return scoped.IsPlatformAdmin;
            var role = httpContextAccessor.HttpContext?.User?.FindFirstValue(ClaimTypes.Role)
                       ?? httpContextAccessor.HttpContext?.User?.FindFirstValue("role");
            return AppRoles.IsPlatformRole(role);
        }
    }

    public Guid GetRequiredTenantId()
    {
        var tenantId = TenantId;
        if (!tenantId.HasValue || tenantId.Value == Guid.Empty)
            throw new TenantViolationException("No active laboratory tenant context was found for this request.");
        return tenantId.Value;
    }

    public IDisposable BeginScope(Guid? tenantId, bool isPlatformAdmin = false)
    {
        var previous = _override.Value;
        _override.Value = new ScopeState(tenantId, isPlatformAdmin);
        return new DisposableScope(() => _override.Value = previous);
    }

    private sealed record ScopeState(Guid? TenantId, bool IsPlatformAdmin);

    private sealed class DisposableScope(Action onDispose) : IDisposable
    {
        private bool _disposed;
        public void Dispose()
        {
            if (_disposed) return;
            _disposed = true;
            onDispose();
        }
    }
}

public sealed class HttpCurrentUser(IHttpContextAccessor httpContextAccessor) : ICurrentUser
{
    private ClaimsPrincipal? Principal => httpContextAccessor.HttpContext?.User;

    public bool IsAuthenticated => Principal?.Identity?.IsAuthenticated ?? false;

    public Guid? UserId
    {
        get
        {
            var sub = Principal?.FindFirstValue(ClaimTypes.NameIdentifier)
                      ?? Principal?.FindFirstValue("sub");
            return Guid.TryParse(sub, out var id) ? id : null;
        }
    }

    public Guid? TenantId
    {
        get
        {
            var raw = Principal?.FindFirstValue(DentClaimTypes.TenantId);
            return Guid.TryParse(raw, out var id) ? id : null;
        }
    }

    public string FullName =>
        Principal?.FindFirstValue(DentClaimTypes.FullName)
        ?? Principal?.Identity?.Name
        ?? "System";

    public string? Email => Principal?.FindFirstValue(ClaimTypes.Email);

    public string Role => Principal?.FindFirstValue(ClaimTypes.Role) ?? "System";

    public bool CanViewPrices
    {
        get
        {
            var raw = Principal?.FindFirstValue(DentClaimTypes.CanViewPrices);
            return bool.TryParse(raw, out var canView) && canView;
        }
    }

    public string? IpAddress => httpContextAccessor.HttpContext?.Connection.RemoteIpAddress?.ToString();
}
