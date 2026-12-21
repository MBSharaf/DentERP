using System.Net.Http.Json;
using Denttag.Application.Cases;
using Denttag.Application.Inventory;
using Denttag.Application.Platform;
using Microsoft.AspNetCore.Mvc.Testing;

namespace Denttag.Integration.Tests;

/// <summary>The reminder sweep sends each due reminder once, however often it runs.</summary>
public sealed class SmartReminderSweepTests(WebApplicationFactory<Program> factory)
    : IClassFixture<WebApplicationFactory<Program>>
{
    [Fact]
    public async Task OverdueCaseAndLowStock_AreRemindedOnce()
    {
        using var lab = factory.CreateClient();
        await ApiTestHelpers.RegisterAndAuthenticateLabAsync(lab, "sweep");

        var (_, created) = await ApiTestHelpers.CreateDoctorAndCaseAsync(lab);
        (await lab.PutAsJsonAsync($"/api/v1/cases/{created.Id}", new UpdateCaseRequest(
            created.ClinicId, created.PatientName, created.ImpressionMode, created.DeliveryMethod, created.PickupAddress,
            DateTimeOffset.UtcNow.AddDays(-3), created.IsUrgent, created.Notes, 0m))).EnsureSuccessStatusCode();
        (await lab.PostAsJsonAsync("/api/v1/inventory/items",
            new UpsertInventoryItemRequest("Zirconia disk", "خامات", "قرص", 100m, 0m, 2m))).EnsureSuccessStatusCode();
        (await lab.PutAsJsonAsync("/api/v1/notifications/reminder-rules",
            new SmartReminderRuleDto(24, 48, 24, 24, 24, 30, true))).EnsureSuccessStatusCode();

        var first = await RunAsync(lab);
        Assert.Equal(1, first.CaseOverdueRemindersSent);
        Assert.Equal(1, first.LowStockRemindersSent);

        var second = await RunAsync(lab);
        Assert.Equal(0, second.CaseOverdueRemindersSent + second.LowStockRemindersSent + second.DesignRemindersSent
                        + second.SupplierOverdueRemindersSent + second.ReceivablesRemindersSent);
    }

    private static async Task<SmartReminderRunSummaryDto> RunAsync(HttpClient lab)
    {
        var res = await lab.PostAsync("/api/v1/notifications/run-reminders", null);
        res.EnsureSuccessStatusCode();
        return (await res.Content.ReadFromJsonAsync<SmartReminderRunSummaryDto>())!;
    }
}
