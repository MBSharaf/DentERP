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

/// <summary>Treasury: three money accounts, opening balances, transfers and the daily cash close.</summary>
public sealed class TreasuryTests(WebApplicationFactory<Program> factory)
    : IClassFixture<WebApplicationFactory<Program>>
{
    [Fact]
    public async Task OpeningBalances_Payments_Transfers_And_CashClose_KeepTheLedgerBalanced()
    {
        using var client = factory.CreateClient();
        await ApiTestHelpers.RegisterAndAuthenticateLabAsync(client, "treasury");
        var (doctor, _) = await ApiTestHelpers.CreateDoctorAndCaseAsync(client);

        // 1. Opening balances, saved twice: the second save replaces the first instead of adding to it.
        var put = await client.PutAsJsonAsync("/api/v1/treasury/opening-balances",
            new OpeningBalancesRequest(1000m, 500m, 2000m, Doctors: [new DoctorOpeningBalanceInput(doctor.Id, 750m)]));
        Assert.Equal(HttpStatusCode.OK, put.StatusCode);
        put = await client.PutAsJsonAsync("/api/v1/treasury/opening-balances", new OpeningBalancesRequest(1200m, 500m, 2000m));
        var opening = await put.Content.ReadFromJsonAsync<OpeningBalancesDto>();
        Assert.Equal((1200m, 500m, 2000m), (opening!.Cash, opening.Wallets, opening.Bank));
        Assert.Equal(LabClock.Today(), opening.StartDate);
        Assert.Equal("future_date", await ErrorCode(await client.PutAsJsonAsync("/api/v1/treasury/opening-balances",
            new OpeningBalancesRequest(1m, 0m, 0m, StartDate: LabClock.Today().AddDays(3)))));

        var overview = await Overview(client);
        Assert.Equal(1200m, Balance(overview, TreasuryAccount.Cash));
        Assert.Equal(500m, Balance(overview, TreasuryAccount.Wallets));
        Assert.Equal(2000m, Balance(overview, TreasuryAccount.Bank));
        Assert.Equal(["1101", "1102", "1103"], overview.Accounts.Select(a => a.Code).ToArray());

        var statement = await client.GetFromJsonAsync<DoctorStatementDto>($"/api/v1/doctors/{doctor.Id}/statement");
        Assert.Equal(750m, statement!.OpeningBalance);

        // 2. Each payment method lands in its own account.
        await Pay(client, doctor.Id, 300m, PaymentMethod.InstaPay);
        await Pay(client, doctor.Id, 100m, PaymentMethod.VodafoneCash);
        await Pay(client, doctor.Id, 250m, PaymentMethod.BankTransfer);
        await Pay(client, doctor.Id, 50m, PaymentMethod.Cash);
        overview = await Overview(client);
        Assert.Equal(1250m, Balance(overview, TreasuryAccount.Cash));
        Assert.Equal(900m, Balance(overview, TreasuryAccount.Wallets));
        Assert.Equal(2250m, Balance(overview, TreasuryAccount.Bank));

        // 3. Transfers move money between accounts and refuse what the source does not hold.
        var transfer = await client.PostAsJsonAsync("/api/v1/treasury/transfers",
            new TreasuryTransferRequest(TreasuryAccount.Cash, TreasuryAccount.Bank, 400m, Notes: "Deposit"));
        Assert.Equal(HttpStatusCode.Created, transfer.StatusCode);
        Assert.Equal("insufficient_balance", await ErrorCode(await client.PostAsJsonAsync("/api/v1/treasury/transfers",
            new TreasuryTransferRequest(TreasuryAccount.Wallets, TreasuryAccount.Cash, 5000m))));
        Assert.Equal("same_account", await ErrorCode(await client.PostAsJsonAsync("/api/v1/treasury/transfers",
            new TreasuryTransferRequest(TreasuryAccount.Bank, TreasuryAccount.Bank, 10m))));
        overview = await Overview(client);
        Assert.Equal(850m, Balance(overview, TreasuryAccount.Cash));
        Assert.Equal(2650m, Balance(overview, TreasuryAccount.Bank));
        Assert.Equal(4400m, overview.Total);

        var movements = await client.GetFromJsonAsync<PagedResult<TreasuryMovementDto>>("/api/v1/treasury/movements?account=0&pageSize=50");
        Assert.Contains(movements!.Items, m => m.SourceType == "TreasuryTransfer" && m.Out == 400m);

        // 4. Daily close: expected cash is today's opening + in − out; a shortage is booked to 5400.
        var day = await client.GetFromJsonAsync<CashDayPreviewDto>("/api/v1/treasury/cash-day");
        Assert.Null(day!.Close);
        Assert.Equal(850m, day.ExpectedBalance);
        Assert.Equal(day.OpeningBalance + day.CashIn - day.CashOut, day.ExpectedBalance);

        var closeRes = await client.PostAsJsonAsync("/api/v1/treasury/cash-closes", new CloseCashDayRequest(day.Date, 830m, "Counted at 6pm"));
        Assert.Equal(HttpStatusCode.Created, closeRes.StatusCode);
        var close = await closeRes.Content.ReadFromJsonAsync<CashCloseDto>();
        Assert.Equal(-20m, close!.Difference);
        Assert.Equal(830m, Balance(await Overview(client), TreasuryAccount.Cash));
        Assert.True((await Overview(client)).TodayClosed);

        Assert.Equal(HttpStatusCode.Conflict, (await client.PostAsJsonAsync("/api/v1/treasury/cash-closes",
            new CloseCashDayRequest(day.Date, 830m))).StatusCode);
        Assert.Equal("future_date", await ErrorCode(await client.PostAsJsonAsync("/api/v1/treasury/cash-closes",
            new CloseCashDayRequest(day.Date.AddDays(2), 0m))));

        var closes = await client.GetFromJsonAsync<PagedResult<CashCloseDto>>("/api/v1/treasury/cash-closes");
        Assert.Single(closes!.Items);
        var reread = await client.GetFromJsonAsync<CashDayPreviewDto>($"/api/v1/treasury/cash-day?date={day.Date:yyyy-MM-dd}");
        Assert.Equal(830m, reread!.Close!.CountedBalance);

        // 5. The books still balance, and the new accounts carry the opening equity and the shortage.
        var trial = await client.GetFromJsonAsync<TrialBalanceDto>("/api/v1/accounting/trial-balance");
        Assert.True(trial!.IsBalanced);
        Assert.Equal(-3700m, trial.Lines.Single(l => l.Code == "3100").NetBalance);
        Assert.Equal(20m, trial.Lines.Single(l => l.Code == "5400").NetBalance);
    }

    [Fact]
    public async Task OpeningBalances_AreOwnerOnly_ButTheAccountantCanTransferAndClose()
    {
        using var owner = factory.CreateClient();
        await ApiTestHelpers.RegisterAndAuthenticateLabAsync(owner, "treasury2");
        await owner.PutAsJsonAsync("/api/v1/treasury/opening-balances", new OpeningBalancesRequest(100m, 0m, 0m));

        using var accountant = await StaffClientAsync(owner, AppRoles.Accountant);
        Assert.Equal(HttpStatusCode.Forbidden, (await accountant.PutAsJsonAsync("/api/v1/treasury/opening-balances",
            new OpeningBalancesRequest(9999m, 0m, 0m))).StatusCode);
        Assert.Equal(HttpStatusCode.Created, (await accountant.PostAsJsonAsync("/api/v1/treasury/transfers",
            new TreasuryTransferRequest(TreasuryAccount.Cash, TreasuryAccount.Bank, 60m))).StatusCode);

        using var technician = await StaffClientAsync(owner, AppRoles.Technician);
        Assert.Equal(HttpStatusCode.Forbidden, (await technician.GetAsync("/api/v1/treasury")).StatusCode);

        Assert.Equal(40m, Balance(await Overview(owner), TreasuryAccount.Cash));
    }

    private static async Task<TreasuryOverviewDto> Overview(HttpClient client) =>
        (await client.GetFromJsonAsync<TreasuryOverviewDto>("/api/v1/treasury"))!;

    private static decimal Balance(TreasuryOverviewDto overview, TreasuryAccount account) =>
        overview.Accounts.Single(a => a.Account == account).Balance;

    private static async Task Pay(HttpClient client, Guid doctorId, decimal amount, PaymentMethod method)
    {
        var res = await client.PostAsJsonAsync("/api/v1/payments", new RecordPaymentRequest(doctorId, amount, method));
        Assert.True(res.IsSuccessStatusCode, await res.Content.ReadAsStringAsync());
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
