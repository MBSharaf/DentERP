using Denttag.Application.Platform;
using Denttag.Domain.Entities;
using Denttag.Domain.Enums;
using Denttag.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;

namespace Denttag.Infrastructure.Services;

/// <summary>
/// Periodically evaluates per-tenant Smart Reminder rules (pending design approvals 24h/48h,
/// overdue cases, overdue supplier orders, low stock, overdue receivables) with deduplication.
/// </summary>
public sealed class SmartReminderHostedService(
    IServiceScopeFactory scopeFactory,
    ILogger<SmartReminderHostedService> logger) : BackgroundService
{
    private static readonly TimeSpan Interval = TimeSpan.FromMinutes(15);

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        // Delay first sweep slightly so app startup & migrations settle first.
        try
        {
            await Task.Delay(TimeSpan.FromSeconds(45), stoppingToken);
        }
        catch (OperationCanceledException)
        {
            return;
        }

        while (!stoppingToken.IsCancellationRequested)
        {
            try
            {
                await RunSweepAsync(stoppingToken);
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
            {
                break;
            }
            catch (Exception ex)
            {
                logger.LogWarning(ex, "SmartReminderHostedService sweep encountered an error.");
            }

            try
            {
                await Task.Delay(Interval, stoppingToken);
            }
            catch (OperationCanceledException)
            {
                break;
            }
        }
    }

    private async Task RunSweepAsync(CancellationToken ct)
    {
        using var scope = scopeFactory.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var notifications = scope.ServiceProvider.GetRequiredService<INotificationService>();

        var activeTenantIds = await db.Laboratories.AsNoTracking()
            .Where(l => l.IsActive && l.ApprovalStatus == LabApprovalStatus.Approved)
            .Select(l => l.Id)
            .ToListAsync(ct);

        foreach (var tenantId in activeTenantIds)
        {
            ct.ThrowIfCancellationRequested();
            try
            {
                await notifications.EvaluateSmartRemindersForTenantAsync(tenantId, ct);
            }
            catch (Exception ex) when (ex is not OperationCanceledException)
            {
                logger.LogWarning(ex, "Smart reminder evaluation failed for tenant {TenantId}", tenantId);
            }
            finally
            {
                // One tenant's failed save must not be retried by every tenant after it.
                db.ChangeTracker.Clear();
            }
        }
    }
}
