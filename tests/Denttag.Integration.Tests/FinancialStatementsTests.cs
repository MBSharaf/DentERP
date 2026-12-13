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

/// <summary>Post-dated cheques, fixed assets with depreciation, the balance sheet and the year-end close.</summary>
public sealed class FinancialStatementsTests(WebApplicationFactory<Program> factory)
    : IClassFixture<WebApplicationFactory<Program>>
{
    [Fact]
    public async Task PostDatedCheques_WaitInCollection_ThenClearOrBounce()
    {
        using var client = factory.CreateClient();
        await ApiTestHelpers.RegisterAndAuthenticateLabAsync(client, "cheques");
        var (doctor, _) = await ApiTestHelpers.CreateDoctorAndCaseAsync(client);
        var due = LabClock.Today().AddDays(30);

        Assert.Equal("cheque_fields_need_cheque", await ErrorCode(await client.PostAsJsonAsync("/api/v1/payments",
            new RecordPaymentRequest(doctor.Id, 100m, PaymentMethod.Cash, ChequeDueDate: due))));

        var good = await Created<PaymentDto>(await client.PostAsJsonAsync("/api/v1/payments",
            new RecordPaymentRequest(doctor.Id, 1000m, PaymentMethod.Cheque, ReferenceNumber: "CHQ-1", ChequeDueDate: due, ChequeBankName: "CIB")));
        Assert.Equal(ChequeStatus.Pending, good.ChequeStatus);
        Assert.Equal(due, good.ChequeDueDate);
        var bad = await Created<PaymentDto>(await client.PostAsJsonAsync("/api/v1/payments",
            new RecordPaymentRequest(doctor.Id, 400m, PaymentMethod.Cheque, ReferenceNumber: "CHQ-2", ChequeDueDate: due.AddDays(5))));

        Assert.Equal(1400m, await Balance(client, SystemAccountCodes.ChequesUnderCollection));
        Assert.Equal(0m, await Balance(client, SystemAccountCodes.Bank));
        var pending = await client.GetFromJsonAsync<PagedResult<PaymentDto>>("/api/v1/payments/cheques?status=1");
        Assert.Equal(["CHQ-1", "CHQ-2"], pending!.Items.Select(p => p.ReferenceNumber ?? string.Empty).ToArray());

        // Cleared: money reaches the bank. Only once.
        var cleared = await (await client.PostAsJsonAsync($"/api/v1/payments/{good.Id}/cheque/clear", new ClearChequeRequest()))
            .Content.ReadFromJsonAsync<PaymentDto>();
        Assert.Equal(ChequeStatus.Cleared, cleared!.ChequeStatus);
        Assert.Equal(HttpStatusCode.Conflict, (await client.PostAsJsonAsync($"/api/v1/payments/{good.Id}/cheque/clear", new ClearChequeRequest())).StatusCode);
        Assert.Equal(1000m, await Balance(client, SystemAccountCodes.Bank));

        // Bounced: the doctor owes it again and nothing reaches the bank.
        var bounced = await (await client.PostAsync($"/api/v1/payments/{bad.Id}/cheque/bounce", null)).Content.ReadFromJsonAsync<PaymentDto>();
        Assert.Equal(ChequeStatus.Bounced, bounced!.ChequeStatus);
        Assert.True(bounced.IsReversed);
        Assert.Equal(0m, await Balance(client, SystemAccountCodes.ChequesUnderCollection));
        Assert.Equal(-1000m, await Balance(client, SystemAccountCodes.AccountsReceivable));
        Assert.Empty((await client.GetFromJsonAsync<PagedResult<PaymentDto>>("/api/v1/payments/cheques?status=1"))!.Items);
    }

    [Fact]
    public async Task FixedAssets_DepreciateMonthly_AndDisposalPostsTheGain()
    {
        using var client = factory.CreateClient();
        await ApiTestHelpers.RegisterAndAuthenticateLabAsync(client, "assets");
        var today = LabClock.Today();
        var bought = new DateOnly(today.Year, today.Month, 1).AddMonths(-2);

        Assert.Equal("invalid_amount", await ErrorCode(await client.PostAsJsonAsync("/api/v1/fixed-assets",
            new CreateFixedAssetRequest("Furnace", bought, 1000m, 12, AssetFunding.Cash, SalvageValue: 1000m))));
        var mill = await Created<FixedAssetDto>(await client.PostAsJsonAsync("/api/v1/fixed-assets",
            new CreateFixedAssetRequest("Milling machine", bought, 12000m, 12, AssetFunding.Bank, Category: "CAD/CAM")));
        Assert.Equal(1000m, mill.MonthlyDepreciation);
        Assert.Equal(12000m, mill.BookValue);

        // Owned before Denttag: enters at its remaining value against opening equity.
        await Created<FixedAssetDto>(await client.PostAsJsonAsync("/api/v1/fixed-assets",
            new CreateFixedAssetRequest("Old scanner", bought.AddYears(-2), 5000m, 50, AssetFunding.OwnedBefore, OpeningAccumulatedDepreciation: 2000m)));

        // Purchase month, next month and this month: three months each. A second run adds nothing.
        var run = await (await client.PostAsJsonAsync("/api/v1/fixed-assets/depreciation", new RunDepreciationRequest(today)))
            .Content.ReadFromJsonAsync<DepreciationRunDto>();
        Assert.Equal(3, run!.Months.Count);
        Assert.Equal(1000m + 1000m + 1100m, run.Total);
        var again = await (await client.PostAsJsonAsync("/api/v1/fixed-assets/depreciation", new RunDepreciationRequest(today)))
            .Content.ReadFromJsonAsync<DepreciationRunDto>();
        Assert.Empty(again!.Months);
        Assert.Equal("future_date", await ErrorCode(await client.PostAsJsonAsync("/api/v1/fixed-assets/depreciation",
            new RunDepreciationRequest(today.AddMonths(1)))));

        var sheet = await client.GetFromJsonAsync<BalanceSheetDto>("/api/v1/accounting/balance-sheet");
        Assert.True(sheet!.IsBalanced);
        Assert.Equal(17000m, sheet.Assets.Single(l => l.Code == SystemAccountCodes.FixedAssets).Amount);
        Assert.Equal(-5100m, sheet.Assets.Single(l => l.Code == SystemAccountCodes.AccumulatedDepreciation).Amount);
        Assert.Equal(3000m, sheet.Equity.Single(l => l.Code == SystemAccountCodes.OpeningBalanceEquity).Amount);
        Assert.Equal(-3100m, sheet.CurrentEarnings);

        // Sold for 10,000 against a book value of 9,000.
        var sold = await (await client.PostAsJsonAsync($"/api/v1/fixed-assets/{mill.Id}/dispose",
            new DisposeFixedAssetRequest(10000m, TreasuryAccount.Bank))).Content.ReadFromJsonAsync<FixedAssetDto>();
        Assert.True(sold!.IsDisposed);
        Assert.Equal(HttpStatusCode.Conflict, (await client.PostAsJsonAsync($"/api/v1/fixed-assets/{mill.Id}/dispose",
            new DisposeFixedAssetRequest(0m))).StatusCode);
        Assert.Equal(-1000m, await Balance(client, SystemAccountCodes.AssetDisposalGainLoss));

        var from = Uri.EscapeDataString(LabClock.StartOfDayUtc(bought).ToString("o"));
        var pnl = await client.GetFromJsonAsync<ProfitAndLossDto>($"/api/v1/accounting/pnl?from={from}");
        Assert.Equal(3100m, pnl!.OtherExpenses);
        Assert.Equal(1000m, pnl.OtherIncome);
        Assert.True((await client.GetFromJsonAsync<BalanceSheetDto>("/api/v1/accounting/balance-sheet"))!.IsBalanced);
    }

    [Fact]
    public async Task YearClose_MovesProfitToRetainedEarnings_AndLocksTheYear()
    {
        using var owner = factory.CreateClient();
        await ApiTestHelpers.RegisterAndAuthenticateLabAsync(owner, "yearclose");
        var lastYear = LabClock.Today().Year - 1;
        var day = new DateOnly(lastYear, 12, 15);
        await Created<JournalEntryDto>(await owner.PostAsJsonAsync("/api/v1/accounting/journals",
            new CreateManualJournalRequest("Cash sale", [new("1101", 500m, 0m), new("4100", 0m, 500m)], day)));
        await Created<JournalEntryDto>(await owner.PostAsJsonAsync("/api/v1/accounting/journals",
            new CreateManualJournalRequest("Rent", [new("5300", 200m, 0m), new("1101", 0m, 200m)], day)));

        Assert.Equal("year_not_ended", await ErrorCode(await owner.PostAsJsonAsync("/api/v1/accounting/year-close",
            new CloseYearRequest(LabClock.Today().Year))));
        using var accountant = await StaffClientAsync(owner, AppRoles.Accountant);
        Assert.Equal(HttpStatusCode.Forbidden, (await accountant.PostAsJsonAsync("/api/v1/accounting/year-close",
            new CloseYearRequest(lastYear))).StatusCode);

        var closed = await (await owner.PostAsJsonAsync("/api/v1/accounting/year-close", new CloseYearRequest(lastYear)))
            .Content.ReadFromJsonAsync<ClosedYearDto>();
        Assert.Equal(300m, closed!.NetIncome);
        Assert.Equal(HttpStatusCode.Conflict, (await owner.PostAsJsonAsync("/api/v1/accounting/year-close",
            new CloseYearRequest(lastYear))).StatusCode);
        Assert.Equal(lastYear, (await owner.GetFromJsonAsync<List<ClosedYearDto>>("/api/v1/accounting/year-close"))!.Single().Year);

        var lockState = await owner.GetFromJsonAsync<PeriodLockDto>("/api/v1/accounting/period-lock");
        Assert.Equal(new DateOnly(lastYear, 12, 31), lockState!.LockedThrough);

        var sheet = await owner.GetFromJsonAsync<BalanceSheetDto>("/api/v1/accounting/balance-sheet");
        Assert.True(sheet!.IsBalanced);
        Assert.Equal(300m, sheet.Equity.Single(l => l.Code == SystemAccountCodes.RetainedEarnings).Amount);
        Assert.Equal(0m, sheet.CurrentEarnings);

        // The closed year's report still shows what happened in it.
        var from = Uri.EscapeDataString(LabClock.StartOfDayUtc(new DateOnly(lastYear, 1, 1)).ToString("o"));
        var to = Uri.EscapeDataString(LabClock.StartOfDayUtc(new DateOnly(lastYear + 1, 1, 1)).ToString("o"));
        var pnl = await owner.GetFromJsonAsync<ProfitAndLossDto>($"/api/v1/accounting/pnl?from={from}&to={to}");
        Assert.Equal(500m, pnl!.GrossRevenue);
        Assert.Equal(300m, pnl.NetProfit);
    }

    private static async Task<decimal> Balance(HttpClient client, string code) =>
        (await client.GetFromJsonAsync<LedgerDto>($"/api/v1/accounting/ledger/{code}"))!.ClosingBalance;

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
