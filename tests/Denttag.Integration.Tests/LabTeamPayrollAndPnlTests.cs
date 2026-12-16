using System.Net;
using System.Net.Http.Json;
using Denttag.Application.Accounting;
using Denttag.Application.Staff;
using Denttag.Domain.Entities;
using Denttag.Domain.Enums;
using Denttag.Domain.Rules;
using Microsoft.AspNetCore.Mvc.Testing;

namespace Denttag.Integration.Tests;

public sealed class LabTeamPayrollAndPnlTests(WebApplicationFactory<Program> factory)
    : IClassFixture<WebApplicationFactory<Program>>
{
    [Fact]
    public async Task LabTeam_AllRoles_ActiveInactive_WeeklyMonthlyPay_And_PnlIntegration()
    {
        using var owner = factory.CreateClient();
        await ApiTestHelpers.RegisterAndAuthenticateLabAsync(owner, "teampl");

        // 1. Add Technician (weekly), Receptionist (monthly), and Manager (deactivated later)
        var techRes = await owner.PostAsJsonAsync("/api/v1/lab/staff", new CreateStaffMemberRequest(
            FullName: "فني أسبوعي",
            Email: $"tech.wk.{Guid.NewGuid():N}@denttag.test",
            Phone: "01011112222",
            Password: "Password123!",
            Role: AppRoles.Technician,
            SpecialtyLabel: "CAD/CAM"));
        techRes.EnsureSuccessStatusCode();
        var tech = (await techRes.Content.ReadFromJsonAsync<StaffMemberDto>())!;

        var recRes = await owner.PostAsJsonAsync("/api/v1/lab/staff", new CreateStaffMemberRequest(
            FullName: "سارة استقبال",
            Email: $"rec.{Guid.NewGuid():N}@denttag.test",
            Phone: "01022223333",
            Password: "Password123!",
            Role: AppRoles.Receptionist,
            SpecialtyLabel: "استقبال"));
        recRes.EnsureSuccessStatusCode();
        var rec = (await recRes.Content.ReadFromJsonAsync<StaffMemberDto>())!;

        var mgrRes = await owner.PostAsJsonAsync("/api/v1/lab/staff", new CreateStaffMemberRequest(
            FullName: "مدير موقوف",
            Email: $"mgr.{Guid.NewGuid():N}@denttag.test",
            Phone: "01033334444",
            Password: "Password123!",
            Role: AppRoles.LabManager,
            SpecialtyLabel: "إدارة"));
        mgrRes.EnsureSuccessStatusCode();
        var mgr = (await mgrRes.Content.ReadFromJsonAsync<StaffMemberDto>())!;

        // Deactivate mgr so we test Active vs Inactive tracking
        var deact = await owner.PutAsJsonAsync($"/api/v1/lab/staff/{mgr.Id}", new UpdateStaffMemberRequest(
            FullName: mgr.FullName, Phone: mgr.Phone, Role: mgr.Role, CanViewPrices: true, IsActive: false));
        Assert.Equal(HttpStatusCode.OK, deact.StatusCode);

        // 2. Configure Technician on WeeklySalaryOnly = 1500 EGP/week, Receptionist on FixedSalaryOnly = 4000 EGP/month
        var cfgTech = await owner.PutAsJsonAsync($"/api/v1/lab/technician-commissions/configs/{tech.Id}",
            new UpsertTechnicianCompensationRequest(
                PayModel: TechnicianPayModel.WeeklySalaryOnly,
                BaseMonthlySalary: 0m,
                DefaultRatePerUnit: 0m,
                ServiceRates: null,
                RemakePenaltyModel: RemakePenaltyModel.None,
                RemakePenaltyValue: 0m,
                Notes: "راتب أسبوعي",
                WeeklySalary: 1500m));
        Assert.Equal(HttpStatusCode.OK, cfgTech.StatusCode);

        var cfgRec = await owner.PutAsJsonAsync($"/api/v1/lab/technician-commissions/configs/{rec.Id}",
            new UpsertTechnicianCompensationRequest(
                PayModel: TechnicianPayModel.FixedSalaryOnly,
                BaseMonthlySalary: 4000m,
                DefaultRatePerUnit: 0m,
                ServiceRates: null,
                RemakePenaltyModel: RemakePenaltyModel.None,
                RemakePenaltyValue: 0m,
                Notes: "راتب شهري استقبال"));
        Assert.Equal(HttpStatusCode.OK, cfgRec.StatusCode);

        // 3. Query 14-day period -> Technician earns 2 weeks * 1500 = 3000; Receptionist earns 14 days of 4000/month; 2 active + 1 inactive
        var periodEnd = DateTimeOffset.UtcNow;
        var periodStart = periodEnd.AddDays(-13); // 14 inclusive days = 2.0 weeks
        var report = (await owner.GetFromJsonAsync<TechnicianProductivityReportDto>(
            $"/api/v1/lab/technician-commissions/report?fromUtc={Uri.EscapeDataString(periodStart.ToString("O"))}&toUtc={Uri.EscapeDataString(periodEnd.ToString("O"))}"))!;

        Assert.Equal(3, report.TotalTechnicians);
        Assert.Equal(2, report.ActiveEmployeesCount);
        Assert.Equal(1, report.InactiveEmployeesCount);

        var techRow = Assert.Single(report.Rows, r => r.TechnicianUserId == tech.Id);
        Assert.Equal(TechnicianPayModel.WeeklySalaryOnly, techRow.PayModel);
        Assert.Equal(1500m, techRow.WeeklySalary);
        Assert.Equal(3000m, techRow.NetPayoutAmount);
        Assert.True(techRow.IsActive);

        var recRow = Assert.Single(report.Rows, r => r.TechnicianUserId == rec.Id);
        Assert.Equal(AppRoles.Receptionist, recRow.Role);
        var recSalary = PayrollProration.MonthlySalaryFor(
            4000m, DateOnly.FromDateTime(periodStart.Date), DateOnly.FromDateTime(periodEnd.Date));
        Assert.Equal(recSalary, recRow.NetPayoutAmount);

        var mgrRow = Assert.Single(report.Rows, r => r.TechnicianUserId == mgr.Id);
        Assert.False(mgrRow.IsActive);

        // 4. Snapshot P&L before posting salaries, then post both -> P&L expenses increase by exactly their sum
        var pnlBefore = (await owner.GetFromJsonAsync<ProfitAndLossDto>("/api/v1/accounting/pnl"))!;

        var postRec = await owner.PostAsJsonAsync("/api/v1/lab/technician-commissions/post-expense",
            new PostTechnicianSettlementRequest(rec.Id, periodStart, periodEnd, "راتب الاستقبال"));
        Assert.Equal(HttpStatusCode.Created, postRec.StatusCode);

        var postTech = await owner.PostAsJsonAsync("/api/v1/lab/technician-commissions/post-expense",
            new PostTechnicianSettlementRequest(tech.Id, periodStart, periodEnd, "راتب أسبوعي فني"));
        Assert.Equal(HttpStatusCode.Created, postTech.StatusCode);

        var pnlAfter = (await owner.GetFromJsonAsync<ProfitAndLossDto>("/api/v1/accounting/pnl"))!;
        Assert.Equal(pnlBefore.TechnicianWages + recSalary + 3000m, pnlAfter.TechnicianWages);
        Assert.Equal(pnlBefore.TotalExpenses + recSalary + 3000m, pnlAfter.TotalExpenses);
    }
}
