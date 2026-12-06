namespace Denttag.Application.Abstractions;

public interface ITenantContext
{
    Guid? TenantId { get; }
    bool IsPlatformAdmin { get; }
    Guid GetRequiredTenantId();
    IDisposable BeginScope(Guid? tenantId, bool isPlatformAdmin = false);
}

public interface ICurrentUser
{
    Guid? UserId { get; }
    Guid? TenantId { get; }
    string FullName { get; }
    string? Email { get; }
    string Role { get; }
    bool CanViewPrices { get; }
    bool IsAuthenticated { get; }
    string? IpAddress { get; }
}

/// <summary>Extensible hook invoked automatically when a new dental lab tenant is onboarded.</summary>
public interface ITenantDataSeeder
{
    int Order { get; }
    Task SeedAsync(Guid tenantId, CancellationToken cancellationToken = default);
}
