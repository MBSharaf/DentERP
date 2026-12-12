using Denttag.Application.DataTransfer;

namespace Denttag.Application.Jobs;

public enum BackgroundJobStatus
{
    Queued = 0,
    Running = 1,
    Completed = 2,
    Failed = 3,
}

public sealed record BackgroundJobDto(
    Guid Id,
    string Kind,
    string Title,
    BackgroundJobStatus Status,
    int ProgressPercent,
    string? ResultFileName,
    string? ContentType,
    long? ResultSizeBytes,
    string? Summary,
    string? ErrorMessage,
    DateTimeOffset CreatedAtUtc,
    DateTimeOffset? StartedAtUtc,
    DateTimeOffset? CompletedAtUtc);

/// <summary>
/// Bounded asynchronous background job queue for offloading heavy tasks (full-tenant ZIP backups,
/// large multi-sheet data exports, smart reminder sweeps) off HTTP request threads.
/// </summary>
public interface IBackgroundJobQueue
{
    Task<BackgroundJobDto> EnqueueFullTenantZipAsync(CancellationToken ct = default);
    Task<BackgroundJobDto> EnqueueEntityExportAsync(DataExportRequest request, CancellationToken ct = default);
    Task<BackgroundJobDto> EnqueueSmartRemindersSweepAsync(CancellationToken ct = default);
    Task<BackgroundJobDto> GetJobStatusAsync(Guid jobId, CancellationToken ct = default);
    Task<IReadOnlyList<BackgroundJobDto>> ListRecentJobsAsync(CancellationToken ct = default);
    Task<(Stream Content, string ContentType, string FileName)> OpenJobResultAsync(Guid jobId, CancellationToken ct = default);
}
