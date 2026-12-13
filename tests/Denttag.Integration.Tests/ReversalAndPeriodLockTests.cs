using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Denttag.Application.Accounting;
using Denttag.Application.Auth;
using Denttag.Application.Common;
using Denttag.Application.Staff;
using Denttag.Domain.Entities;
using Denttag.Domain.Enums;
using Microsoft.AspNetCore.Mvc.Testing;

namespace Denttag.Integration.Tests;

/// <summary>Expenses are reversed, not deleted; the books can be locked through a past day; the audit log records both.</summary>
public sealed class ReversalAndPeriodLockTests(WebApplicationFactory<Program> factory)
    : IClassFixture<WebApplicationFactory<Program>>
{
    [Fact]
    public async Task ReversedExpense_StaysListed_AndTheLedgerNetsToZero()
    {
        using var client = factory.CreateClient();
        await ApiTestHelpers.RegisterAndAuthenticateLabAsync(client, "reversal");

        var expense = await CreateExpense(client, 400m, DateTimeOffset.UtcNow);
        var res = await client.PostAsJsonAsync($"/api/v1/expenses/{expense.Id}/reverse", new ReverseExpenseRequest("Entered twice"));
        Assert.Equal(HttpStatusCode.OK, res.StatusCode);
        var reversed = await res.Content.ReadFromJsonAsync<ExpenseDto>();
        Assert.True(reversed!.IsReversed);
        Assert.Equal("Entered twice", reversed.ReversalReason);
        Assert.False(string.IsNullOrEmpty(reversed.ReversedByName));

        // A second reversal is refused.
        Assert.Equal(HttpStatusCode.Conflict,
            (await client.PostAsJsonAsync($"/api/v1/expenses/{expense.Id}/reverse", new ReverseExpenseRequest(null))).StatusCode);

        // Still in the list, marked reversed.
        var list = await client.GetFromJsonAsync<PagedResult<ExpenseDto>>("/api/v1/expenses");
        Assert.True(list!.Items.Single(e => e.Id == expense.Id).IsReversed);

        // The old DELETE call reverses too.
        var other = await CreateExpense(client, 90m, DateTimeOffset.UtcNow);
        Assert.Equal(HttpStatusCode.NoContent, (await client.DeleteAsync($"/api/v1/expenses/{other.Id}")).StatusCode);

        var trial = await client.GetFromJsonAsync<TrialBalanceDto>("/api/v1/accounting/trial-balance");
        Assert.True(trial!.IsBalanced);
        Assert.Equal(0m, trial.Lines.Single(l => l.Code == SystemAccountCodes.Cash).NetBalance);

        // The audit log can be filtered to this expense.
        var audit = await client.GetFromJsonAsync<PagedResult<AuditLogDto>>(
            $"/api/v1/lab/audit-logs?entityTypes=Expense,JournalEntry&entityId={expense.Id}&from={LabClock.Today():yyyy-MM-dd}");
        Assert.Contains(audit!.Items, a => a.Action == "Modified" && a.DetailsJson.Contains("IsReversed"));
        Assert.All(audit.Items, a => Assert.Equal(expense.Id.ToString(), a.EntityId));
    }

    [Fact]
    public async Task PeriodLock_BlocksBackdatedPosting_UntilTheOwnerReopens()
    {
        using var owner = factory.CreateClient();
        await ApiTestHelpers.RegisterAndAuthenticateLabAsync(owner, "periodlock");
        var today = LabClock.Today();
        var lastWeek = LabClock.StartOfDayUtc(today.AddDays(-7)).AddHours(10);

        var old = await CreateExpense(owner, 100m, lastWeek);

        // Only past days can be locked.
        Assert.Equal("future_date", await ErrorCode(await owner.PutAsJsonAsync("/api/v1/accounting/period-lock",
            new SetPeriodLockRequest(today))));

        var lockRes = await owner.PutAsJsonAsync("/api/v1/accounting/period-lock", new SetPeriodLockRequest(today.AddDays(-1)));
        var locked = await lockRes.Content.ReadFromJsonAsync<PeriodLockDto>();
        Assert.Equal(today.AddDays(-1), locked!.LockedThrough);
        Assert.NotNull(locked.LockedByName);

        // Backdated posting is refused; today still works, and reversing an old expense posts today.
        Assert.Equal("period_locked", await ErrorCode(await owner.PostAsJsonAsync("/api/v1/expenses",
            new UpsertExpenseRequest(ExpenseCategory.Rent, "Vendor", "Backdated", 50m, PaymentMethod.Cash, lastWeek))));
        await CreateExpense(owner, 30m, DateTimeOffset.UtcNow);
        Assert.Equal(HttpStatusCode.OK,
            (await owner.PostAsJsonAsync($"/api/v1/expenses/{old.Id}/reverse", new ReverseExpenseRequest(null))).StatusCode);

        // Only the owner changes the lock.
        using var accountant = await StaffClientAsync(owner, AppRoles.Accountant);
        Assert.Equal(HttpStatusCode.OK, (await accountant.GetAsync("/api/v1/accounting/period-lock")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await accountant.PutAsJsonAsync("/api/v1/accounting/period-lock",
            new SetPeriodLockRequest(null))).StatusCode);

        // Reopening allows backdated posting again, and the change is in the audit log.
        var reopened = await (await owner.PutAsJsonAsync("/api/v1/accounting/period-lock", new SetPeriodLockRequest(null)))
            .Content.ReadFromJsonAsync<PeriodLockDto>();
        Assert.Null(reopened!.LockedThrough);
        await CreateExpense(owner, 50m, lastWeek);

        var audit = await owner.GetFromJsonAsync<PagedResult<AuditLogDto>>("/api/v1/lab/audit-logs?entityTypes=Laboratory");
        Assert.Contains(audit!.Items, a => a.DetailsJson.Contains("BooksLockedThroughDate"));
    }

    private static async Task<ExpenseDto> CreateExpense(HttpClient client, decimal amount, DateTimeOffset date)
    {
        var res = await client.PostAsJsonAsync("/api/v1/expenses",
            new UpsertExpenseRequest(ExpenseCategory.Rent, "Vendor", "Test expense", amount, PaymentMethod.Cash, date));
        Assert.True(res.IsSuccessStatusCode, await res.Content.ReadAsStringAsync());
        return (await res.Content.ReadFromJsonAsync<ExpenseDto>())!;
    }

    private static async Task<string?> ErrorCode(HttpResponseMessage res)
    {
        Assert.Equal(HttpStatusCode.BadRequest, res.StatusCode);
        using var doc = JsonDocument.Parse(await res.Content.ReadAsStringAsync());
        return doc.RootElement.TryGetProperty("code", out var c) ? c.GetString() : null;
    }

    private async Task<HttpClient> StaffClientAsync(HttpClient owner, string role)
    {
        const string password = "Password123!";
        var email = $"{role.ToLowerInvariant()}.{Guid.NewGuid():N}@lab.test";
        (await owner.PostAsJsonAsync("/api/v1/lab/staff",
            new CreateStaffMemberRequest($"{role} User", email, "01055556666", password, role, false))).EnsureSuccessStatusCode();
        var client = factory.CreateClient();
        var login = await (await client.PostAsJsonAsync("/api/v1/auth/login", new LoginRequest(email, password)))
            .Content.ReadFromJsonAsync<AuthResponse>();
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", login!.AccessToken);
        return client;
    }
}
