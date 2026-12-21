using Denttag.Application.System;
using Denttag.Infrastructure.Persistence;

namespace Denttag.Infrastructure.Services;

public sealed class SystemStatusService(AppDbContext db) : ISystemStatusService
{
    public Task<bool> CanReachDatabaseAsync(CancellationToken ct = default) => db.Database.CanConnectAsync(ct);
}
