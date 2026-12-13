using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Denttag.Application.Accounting;
using Denttag.Application.Common;
using Denttag.Domain.Entities;
using Denttag.Domain.Enums;
using Microsoft.AspNetCore.Mvc.Testing;

namespace Denttag.Integration.Tests;

/// <summary>Manual journals, the account ledger, lab accounts and cost centers.</summary>
public sealed class GeneralLedgerTests(WebApplicationFactory<Program> factory)
    : IClassFixture<WebApplicationFactory<Program>>
{
    [Fact]
    public async Task ManualJournal_PostsReversesAndShowsInTheLedger()
    {
        using var client = factory.CreateClient();
        await ApiTestHelpers.RegisterAndAuthenticateLabAsync(client, "ledger");
        var (doctor, _) = await ApiTestHelpers.CreateDoctorAndCaseAsync(client);
        await client.PutAsJsonAsync("/api/v1/treasury/opening-balances", new OpeningBalancesRequest(1000m, 0m, 0m));

        // Lab accounts: code rules, duplicates, and standard accounts cannot be retired.
        var rent = await Created<LedgerAccountDto>(await client.PostAsJsonAsync("/api/v1/accounting/accounts",
            new CreateLedgerAccountRequest("5500", "إيجار المعمل", "Lab rent", AccountType.Expense)));
        Assert.False(rent.IsSystemAccount);
        Assert.Equal("account_code_type_mismatch", await ErrorCode(await client.PostAsJsonAsync("/api/v1/accounting/accounts",
            new CreateLedgerAccountRequest("4500", "x", null, AccountType.Expense))));
        Assert.Equal(HttpStatusCode.Conflict, (await client.PostAsJsonAsync("/api/v1/accounting/accounts",
            new CreateLedgerAccountRequest("5500", "x", null, AccountType.Expense))).StatusCode);
        Assert.Equal("system_account", await ErrorCode(await client.PutAsJsonAsync("/api/v1/accounting/accounts/1101",
            new UpdateLedgerAccountRequest("الخزنة", null, false))));

        var zirconia = await Created<CostCenterDto>(await client.PostAsJsonAsync("/api/v1/accounting/cost-centers",
            new UpsertCostCenterRequest("ZR", "قسم الزيركون")));

        // A balanced manual entry, tagged to a cost center.
        var entry = await Created<JournalEntryDto>(await client.PostAsJsonAsync("/api/v1/accounting/journals",
            new CreateManualJournalRequest("Rent for December",
            [
                new ManualJournalLineInput("5500", 300m, 0m, CostCenterId: zirconia.Id, Memo: "December"),
                new ManualJournalLineInput("1101", 0m, 300m),
            ])));
        Assert.True(entry.IsManual);
        Assert.Equal(300m, entry.Total);
        Assert.Equal("قسم الزيركون", entry.Lines.Single(l => l.AccountCode == "5500").CostCenterName);

        // Rules: balance, receivables need a doctor, no future dates, known accounts only.
        Assert.Equal(HttpStatusCode.UnprocessableEntity, (await client.PostAsJsonAsync("/api/v1/accounting/journals",
            new CreateManualJournalRequest("Unbalanced", [new("5500", 10m, 0m), new("1101", 0m, 9m)]))).StatusCode);
        Assert.Equal("doctor_required", await ErrorCode(await client.PostAsJsonAsync("/api/v1/accounting/journals",
            new CreateManualJournalRequest("AR", [new("1200", 10m, 0m), new("4100", 0m, 10m)]))));
        Assert.Equal("future_date", await ErrorCode(await client.PostAsJsonAsync("/api/v1/accounting/journals",
            new CreateManualJournalRequest("Later", [new("5500", 10m, 0m), new("1101", 0m, 10m)], LabClock.Today().AddDays(1)))));
        Assert.Equal("unknown_account", await ErrorCode(await client.PostAsJsonAsync("/api/v1/accounting/journals",
            new CreateManualJournalRequest("Nope", [new("5999", 10m, 0m), new("1101", 0m, 10m)]))));
        Assert.Equal(HttpStatusCode.Created, (await client.PostAsJsonAsync("/api/v1/accounting/journals",
            new CreateManualJournalRequest("Doctor adjustment", [new("1200", 25m, 0m, doctor.Id), new("4100", 0m, 25m)]))).StatusCode);

        // Reversal: once, manual entries only.
        var reversal = await (await client.PostAsJsonAsync($"/api/v1/accounting/journals/{entry.Id}/reverse",
            new ReverseJournalRequest("Wrong month"))).Content.ReadFromJsonAsync<JournalEntryDto>();
        Assert.Equal(entry.Id, reversal!.ReversesEntryId);
        Assert.Equal(300m, reversal.Lines.Single(l => l.AccountCode == "1101").Debit);
        var original = await client.GetFromJsonAsync<JournalEntryDto>($"/api/v1/accounting/journals/{entry.Id}");
        Assert.Equal(reversal.Id, original!.ReversedByEntryId);
        Assert.Equal(HttpStatusCode.Conflict, (await client.PostAsJsonAsync($"/api/v1/accounting/journals/{entry.Id}/reverse",
            new ReverseJournalRequest(null))).StatusCode);
        var opening = (await client.GetFromJsonAsync<PagedResult<JournalEntryDto>>("/api/v1/accounting/journals?sourceType=OpeningBalance"))!.Items.Single();
        Assert.Equal("not_manual", await ErrorCode(await client.PostAsJsonAsync($"/api/v1/accounting/journals/{opening.Id}/reverse",
            new ReverseJournalRequest(null))));

        // Ledger of the cash drawer: 1000 in, 300 out, 300 back; paging keeps the running balance.
        var ledger = await client.GetFromJsonAsync<LedgerDto>("/api/v1/accounting/ledger/1101?pageSize=50");
        Assert.Equal([1000m, 700m, 1000m], ledger!.Lines.Items.Select(l => l.Balance).ToArray());
        Assert.Equal(1000m, ledger.ClosingBalance);
        var page2 = await client.GetFromJsonAsync<LedgerDto>("/api/v1/accounting/ledger/1101?pageSize=1&page=2");
        Assert.Equal(700m, page2!.Lines.Items.Single().Balance);
        var fromToday = await client.GetFromJsonAsync<LedgerDto>($"/api/v1/accounting/ledger/1101?from={LabClock.Today().AddDays(1):yyyy-MM-dd}");
        Assert.Equal(1000m, fromToday!.OpeningBalance);
        Assert.Empty(fromToday.Lines.Items);

        var trial = await client.GetFromJsonAsync<TrialBalanceDto>("/api/v1/accounting/trial-balance");
        Assert.True(trial!.IsBalanced);
        Assert.Contains(trial.Lines, l => l.Code == "5500");
    }

    [Fact]
    public async Task CostCenterReport_SplitsExpensesByCenter()
    {
        using var client = factory.CreateClient();
        await ApiTestHelpers.RegisterAndAuthenticateLabAsync(client, "costcenter");
        var cad = await Created<CostCenterDto>(await client.PostAsJsonAsync("/api/v1/accounting/cost-centers",
            new UpsertCostCenterRequest("CAD", "CAD/CAM")));

        await client.PostAsJsonAsync("/api/v1/expenses",
            new UpsertExpenseRequest(ExpenseCategory.Maintenance, "Vendor", "Milling burs", 200m, PaymentMethod.Cash, CostCenterId: cad.Id));
        await client.PostAsJsonAsync("/api/v1/expenses",
            new UpsertExpenseRequest(ExpenseCategory.Rent, "Owner", "Rent", 500m, PaymentMethod.Cash));

        var report = await client.GetFromJsonAsync<CostCenterReportDto>("/api/v1/accounting/cost-centers/report");
        Assert.Equal(200m, report!.Rows.Single(r => r.CostCenterId == cad.Id).Expenses);
        Assert.Equal(500m, report.Rows.Single(r => r.CostCenterId is null).Expenses);

        // A retired center takes no new postings.
        await client.PutAsJsonAsync($"/api/v1/accounting/cost-centers/{cad.Id}", new UpsertCostCenterRequest("CAD", "CAD/CAM", false));
        Assert.Equal("invalid_cost_center", await ErrorCode(await client.PostAsJsonAsync("/api/v1/expenses",
            new UpsertExpenseRequest(ExpenseCategory.Maintenance, "Vendor", "More burs", 50m, PaymentMethod.Cash, CostCenterId: cad.Id))));
    }

    private static async Task<T> Created<T>(HttpResponseMessage res)
    {
        Assert.True(res.StatusCode == HttpStatusCode.Created, await res.Content.ReadAsStringAsync());
        return (await res.Content.ReadFromJsonAsync<T>())!;
    }

    private static async Task<string?> ErrorCode(HttpResponseMessage res)
    {
        Assert.True(res.StatusCode == HttpStatusCode.BadRequest, $"{res.StatusCode}: {await res.Content.ReadAsStringAsync()}");
        using var doc = JsonDocument.Parse(await res.Content.ReadAsStringAsync());
        return doc.RootElement.TryGetProperty("code", out var c) ? c.GetString() : null;
    }
}
