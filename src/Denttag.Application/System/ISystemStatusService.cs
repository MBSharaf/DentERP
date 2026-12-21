namespace Denttag.Application.System;

/// <summary>Reports whether the database answers, without exposing the data layer to the API.</summary>
public interface ISystemStatusService
{
    Task<bool> CanReachDatabaseAsync(CancellationToken ct = default);
}
