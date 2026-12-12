using System.Collections.Concurrent;
using System.Threading.Channels;
using Denttag.Application.Abstractions;
using Denttag.Application.DataTransfer;
using Denttag.Application.Jobs;
using Denttag.Application.Platform;
using Denttag.Domain.Enums;
using Denttag.Domain.Exceptions;
using Denttag.Infrastructure.Identity;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;

namespace Denttag.Infrastructure.Jobs;

internal sealed record BackgroundJobWorkItem(
    Guid JobId,
    Guid TenantId,
    Guid? UserId,
    string UserFullName,
    string? UserEmail,
    string UserRole,
    bool CanViewPrices,
    string Kind,
    DataExportRequest? ExportRequest);

internal sealed class BackgroundJobRecord
{
    public required Guid Id { get; init; }
    public required Guid TenantId { get; init; }
    public required Guid? CreatedByUserId { get; init; }
    public required bool OwnerOnly { get; init; }
    public required string Kind { get; init; }
    public required string Title { get; init; }
    public BackgroundJobStatus Status { get; set; } = BackgroundJobStatus.Queued;
    public int ProgressPercent { get; set; }
    public string? ResultFilePath { get; set; }
    public string? ResultFileName { get; set; }
    public string? ContentType { get; set; }
    public long? ResultSizeBytes { get; set; }
    public string? Summary { get; set; }
    public string? ErrorMessage { get; set; }
    public required DateTimeOffset CreatedAtUtc { get; init; }
    public DateTimeOffset? StartedAtUtc { get; set; }
    public DateTimeOffset? CompletedAtUtc { get; set; }

    public BackgroundJobDto ToDto() => new(
        Id,
        Kind,
        Title,
        Status,
        ProgressPercent,
        ResultFileName,
        ContentType,
        ResultSizeBytes,
        Summary,
        ErrorMessage,
        CreatedAtUtc,
        StartedAtUtc,
        CompletedAtUtc);
}

/// <summary>
/// Singleton in-process bounded channel store holding job state and queueing heavy tasks
/// to be drained asynchronously by <see cref="BackgroundJobWorker"/>.
/// </summary>
public sealed class BackgroundJobStore
{
    private static readonly TimeSpan Retention = TimeSpan.FromHours(2);
    internal readonly Channel<BackgroundJobWorkItem> Channel = System.Threading.Channels.Channel.CreateBounded<BackgroundJobWorkItem>(
        new BoundedChannelOptions(256)
        {
            FullMode = BoundedChannelFullMode.Wait,
            SingleReader = false,
            SingleWriter = false,
        });

    internal readonly ConcurrentDictionary<Guid, BackgroundJobRecord> Records = new();
    internal string ArtifactRoot { get; } = Path.Combine(Path.GetTempPath(), "denttag-bg-jobs");

    internal void PruneExpired()
    {
        var cutoff = DateTimeOffset.UtcNow - Retention;
        foreach (var kv in Records)
        {
            if (kv.Value.CompletedAtUtc.HasValue && kv.Value.CompletedAtUtc.Value < cutoff)
            {
                if (Records.TryRemove(kv.Key, out var removed) && !string.IsNullOrEmpty(removed.ResultFilePath))
                {
                    try { if (File.Exists(removed.ResultFilePath)) File.Delete(removed.ResultFilePath); }
                    catch { /* best effort cleanup */ }
                }
            }
        }
    }
}

public sealed class ChannelBackgroundJobQueue(
    BackgroundJobStore store,
    ITenantContext tenantContext,
    ICurrentUser currentUser) : IBackgroundJobQueue
{
    public async Task<BackgroundJobDto> EnqueueFullTenantZipAsync(CancellationToken ct = default)
    {
        if (!string.Equals(currentUser.Role, AppRoles.LabOwner, StringComparison.OrdinalIgnoreCase))
            throw new DomainRuleException("Only the Lab Owner can request a full laboratory backup archive.", "owner_only");

        return await EnqueueInternalAsync(
            kind: "FullTenantZipExport",
            title: "Full Laboratory ZIP Backup",
            ownerOnly: true,
            exportRequest: null,
            ct);
    }

    public Task<BackgroundJobDto> EnqueueEntityExportAsync(DataExportRequest request, CancellationToken ct = default)
    {
        var label = $"{request.Entity} ({(request.Format ?? "csv").ToUpperInvariant()})";
        return EnqueueInternalAsync(
            kind: "EntityDataExport",
            title: $"Export {label}",
            ownerOnly: false,
            exportRequest: request,
            ct);
    }

    public Task<BackgroundJobDto> EnqueueSmartRemindersSweepAsync(CancellationToken ct = default) =>
        EnqueueInternalAsync(
            kind: "SmartRemindersSweep",
            title: "Smart Reminders Evaluation",
            ownerOnly: false,
            exportRequest: null,
            ct);

    public Task<BackgroundJobDto> GetJobStatusAsync(Guid jobId, CancellationToken ct = default)
    {
        var record = ResolveAuthorizedRecord(jobId);
        return Task.FromResult(record.ToDto());
    }

    public Task<IReadOnlyList<BackgroundJobDto>> ListRecentJobsAsync(CancellationToken ct = default)
    {
        var tenantId = tenantContext.GetRequiredTenantId();
        var isOwner = string.Equals(currentUser.Role, AppRoles.LabOwner, StringComparison.OrdinalIgnoreCase);
        var uid = currentUser.UserId;

        var list = store.Records.Values
            .Where(r => r.TenantId == tenantId && (!r.OwnerOnly || isOwner) && (isOwner || r.CreatedByUserId == uid))
            .OrderByDescending(r => r.CreatedAtUtc)
            .Take(25)
            .Select(r => r.ToDto())
            .ToList();

        return Task.FromResult<IReadOnlyList<BackgroundJobDto>>(list);
    }

    public Task<(Stream Content, string ContentType, string FileName)> OpenJobResultAsync(Guid jobId, CancellationToken ct = default)
    {
        var record = ResolveAuthorizedRecord(jobId);
        if (record.Status != BackgroundJobStatus.Completed || string.IsNullOrEmpty(record.ResultFilePath))
            throw new DomainRuleException("This background job does not have a downloadable file ready yet.", "job_not_ready");

        if (!File.Exists(record.ResultFilePath))
            throw new NotFoundException("BackgroundJobResult", jobId);

        Stream stream = new FileStream(record.ResultFilePath, FileMode.Open, FileAccess.Read, FileShare.Read, 65536, FileOptions.Asynchronous);
        return Task.FromResult((stream, record.ContentType ?? "application/octet-stream", record.ResultFileName ?? "export.bin"));
    }

    private async Task<BackgroundJobDto> EnqueueInternalAsync(
        string kind,
        string title,
        bool ownerOnly,
        DataExportRequest? exportRequest,
        CancellationToken ct)
    {
        var tenantId = tenantContext.GetRequiredTenantId();
        store.PruneExpired();

        var jobId = Guid.NewGuid();
        var record = new BackgroundJobRecord
        {
            Id = jobId,
            TenantId = tenantId,
            CreatedByUserId = currentUser.UserId,
            OwnerOnly = ownerOnly,
            Kind = kind,
            Title = title,
            Status = BackgroundJobStatus.Queued,
            ProgressPercent = 5,
            CreatedAtUtc = DateTimeOffset.UtcNow,
        };

        store.Records[jobId] = record;

        var workItem = new BackgroundJobWorkItem(
            jobId,
            tenantId,
            currentUser.UserId,
            currentUser.FullName,
            currentUser.Email,
            currentUser.Role,
            currentUser.CanViewPrices,
            kind,
            exportRequest);

        await store.Channel.Writer.WriteAsync(workItem, ct);
        return record.ToDto();
    }

    private BackgroundJobRecord ResolveAuthorizedRecord(Guid jobId)
    {
        var tenantId = tenantContext.GetRequiredTenantId();
        if (!store.Records.TryGetValue(jobId, out var record) || record.TenantId != tenantId)
            throw new NotFoundException("BackgroundJob", jobId);

        var isOwner = string.Equals(currentUser.Role, AppRoles.LabOwner, StringComparison.OrdinalIgnoreCase);
        if (record.OwnerOnly && !isOwner)
            throw new NotFoundException("BackgroundJob", jobId);
        if (!isOwner && record.CreatedByUserId != currentUser.UserId)
            throw new NotFoundException("BackgroundJob", jobId);

        return record;
    }
}

public sealed class BackgroundJobWorker(
    BackgroundJobStore store,
    IServiceScopeFactory scopeFactory,
    ILogger<BackgroundJobWorker> logger) : BackgroundService
{
    // Run up to 3 concurrent background job loops so a large ZIP backup never head-of-line blocks fast exports.
    private const int MaxConcurrency = 3;

    protected override Task ExecuteAsync(CancellationToken stoppingToken)
    {
        Directory.CreateDirectory(store.ArtifactRoot);
        var workers = Enumerable.Range(0, MaxConcurrency)
            .Select(_ => ProcessQueueAsync(stoppingToken))
            .ToArray();
        return Task.WhenAll(workers);
    }

    private async Task ProcessQueueAsync(CancellationToken stoppingToken)
    {
        await foreach (var item in store.Channel.Reader.ReadAllAsync(stoppingToken))
        {
            if (!store.Records.TryGetValue(item.JobId, out var record))
                continue;

            record.Status = BackgroundJobStatus.Running;
            record.ProgressPercent = 20;
            record.StartedAtUtc = DateTimeOffset.UtcNow;

            try
            {
                using var scope = scopeFactory.CreateScope();
                var tenantCtx = scope.ServiceProvider.GetRequiredService<ITenantContext>();
                var currentUser = scope.ServiceProvider.GetRequiredService<ICurrentUser>();

                using var tenantScope = tenantCtx.BeginScope(item.TenantId, isPlatformAdmin: false);
                using var userScope = (currentUser as HttpCurrentUser)?.BeginScope(
                    item.UserId,
                    item.TenantId,
                    item.UserFullName,
                    item.UserEmail,
                    item.UserRole,
                    item.CanViewPrices);

                switch (item.Kind)
                {
                    case "FullTenantZipExport":
                    {
                        var transfer = scope.ServiceProvider.GetRequiredService<IDataTransferService>();
                        record.ProgressPercent = 45;
                        var file = await transfer.ExportFullTenantZipAsync(stoppingToken);
                        record.ProgressPercent = 85;
                        await SaveArtifactAsync(record, file.Bytes, file.FileName, file.ContentType, stoppingToken);
                        record.Summary = $"ZIP ready ({file.Bytes.Length / 1024.0:N1} KB)";
                        break;
                    }
                    case "EntityDataExport":
                    {
                        var transfer = scope.ServiceProvider.GetRequiredService<IDataTransferService>();
                        record.ProgressPercent = 45;
                        var req = item.ExportRequest ?? throw new DomainRuleException("Missing export request.");
                        var file = await transfer.ExportEntityAsync(req, stoppingToken);
                        record.ProgressPercent = 85;
                        await SaveArtifactAsync(record, file.Bytes, file.FileName, file.ContentType, stoppingToken);
                        record.Summary = $"Export ready ({file.Bytes.Length / 1024.0:N1} KB)";
                        break;
                    }
                    case "SmartRemindersSweep":
                    {
                        var notifications = scope.ServiceProvider.GetRequiredService<INotificationService>();
                        record.ProgressPercent = 50;
                        var summary = await notifications.EvaluateSmartRemindersForTenantAsync(item.TenantId, stoppingToken);
                        var total = summary.DesignRemindersSent + summary.CaseOverdueRemindersSent
                                    + summary.SupplierOverdueRemindersSent + summary.LowStockRemindersSent
                                    + summary.ReceivablesRemindersSent;
                        record.Summary = $"Reminders dispatched: {total}";
                        break;
                    }
                    default:
                        throw new InvalidOperationException($"Unsupported background job kind '{item.Kind}'.");
                }

                record.ProgressPercent = 100;
                record.Status = BackgroundJobStatus.Completed;
                record.CompletedAtUtc = DateTimeOffset.UtcNow;
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
            {
                record.Status = BackgroundJobStatus.Failed;
                record.ErrorMessage = "Server shutdown interrupted job.";
                record.CompletedAtUtc = DateTimeOffset.UtcNow;
                break;
            }
            catch (Exception ex)
            {
                logger.LogWarning(ex, "Background job {JobId} ({Kind}) failed for tenant {TenantId}", item.JobId, item.Kind, item.TenantId);
                record.Status = BackgroundJobStatus.Failed;
                record.ErrorMessage = ex is DomainRuleException or NotFoundException
                    ? ex.Message
                    : "The background job could not be completed. Please try again.";
                record.CompletedAtUtc = DateTimeOffset.UtcNow;
            }
        }
    }

    private async Task SaveArtifactAsync(
        BackgroundJobRecord record,
        byte[] bytes,
        string fileName,
        string contentType,
        CancellationToken ct)
    {
        var tenantDir = Path.Combine(store.ArtifactRoot, record.TenantId.ToString("N"));
        Directory.CreateDirectory(tenantDir);
        var path = Path.Combine(tenantDir, $"{record.Id:N}.bin");
        await File.WriteAllBytesAsync(path, bytes, ct);

        record.ResultFilePath = path;
        record.ResultFileName = fileName;
        record.ContentType = contentType;
        record.ResultSizeBytes = bytes.LongLength;
    }
}
