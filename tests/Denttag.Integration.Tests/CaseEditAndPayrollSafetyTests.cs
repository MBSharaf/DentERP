using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using Denttag.Application.Accounting;
using Denttag.Application.Auth;
using Denttag.Application.Cases;
using Denttag.Application.Staff;
using Denttag.Domain.Entities;
using Denttag.Domain.Enums;
using Microsoft.AspNetCore.Mvc.Testing;

namespace Denttag.Integration.Tests;

/// <summary>Editing a case must not change money the editor did not touch, and a salary is paid once.</summary>
public sealed class CaseEditAndPayrollSafetyTests(WebApplicationFactory<Program> factory)
    : IClassFixture<WebApplicationFactory<Program>>
{
    private const string StaffPassword = "StaffPass@123";

    [Fact]
    public async Task EditingAFreeWarrantyRemake_KeepsItFree()
    {
        using var owner = factory.CreateClient();
        await ApiTestHelpers.RegisterAndAuthenticateLabAsync(owner, "freeremake");
        var (_, original) = await ApiTestHelpers.CreateDoctorAndCaseAsync(owner);
        var res = await owner.PostAsJsonAsync($"/api/v1/cases/{original.Id}/remake",
            new CreateRemakeRequest("Shade", RemakeFaultParty.LabFault, DateTimeOffset.UtcNow.AddDays(1)));
        res.EnsureSuccessStatusCode();
        var remake = (await res.Content.ReadFromJsonAsync<CaseDetailDto>())!;
        Assert.Equal(0m, remake.TotalAmount);

        var edited = await EditAsync(owner, remake, [new CaseItemInput(remake.Items[0].LabServiceId, "11, 12", "A3")]);

        Assert.Equal(2, edited.Items[0].UnitCount);
        Assert.Equal(0m, edited.Items[0].UnitPrice);
        Assert.Equal(0m, edited.TotalAmount);
    }

    [Fact]
    public async Task EditingTeeth_KeepsTheManuallyAgreedPrice()
    {
        using var owner = factory.CreateClient();
        await ApiTestHelpers.RegisterAndAuthenticateLabAsync(owner, "manualprice");
        var (_, created) = await ApiTestHelpers.CreateDoctorAndCaseAsync(owner);
        var serviceId = created.Items[0].LabServiceId;
        await EditAsync(owner, created, [new CaseItemInput(serviceId, "11", "A2", ManualUnitPriceOverride: 77m)]);

        var edited = await EditAsync(owner, created, [new CaseItemInput(serviceId, "11", "A3")]);

        Assert.Equal("A3", edited.Items[0].Shade);
        Assert.Equal(77m, edited.Items[0].UnitPrice);
        Assert.Equal(PriceSource.ManualOverride, edited.Items[0].PriceSource);
    }

    [Fact]
    public async Task EditorWhoCannotSeePrices_DoesNotWipeDiscountOrDeposit()
    {
        using var owner = factory.CreateClient();
        await ApiTestHelpers.RegisterAndAuthenticateLabAsync(owner, "blindedit");
        var (_, created) = await ApiTestHelpers.CreateDoctorAndCaseAsync(owner);
        await EditAsync(owner, created, null, discount: 5m, deposit: 10m);

        var (staff, editor) = await CreateAndLoginAsync(owner, AppRoles.DataEntry);
        var perms = staff.Permissions with { CanEditCases = true, CanViewPrices = false };
        (await owner.PutAsJsonAsync($"/api/v1/lab/staff/{staff.Id}", new UpdateStaffMemberRequest(
            staff.FullName, staff.Phone, staff.Role, false, true, Permissions: perms))).EnsureSuccessStatusCode();

        // The form of a user without price access has nothing to show, so it submits zeros.
        await EditAsync(editor, created, null, discount: 0m, deposit: 0m);

        var after = (await owner.GetFromJsonAsync<CaseDetailDto>($"/api/v1/cases/{created.Id}"))!;
        Assert.Equal(5m, after.DiscountAmount);
        Assert.Equal(10m, after.AdvanceDepositAmount);
    }

    [Fact]
    public async Task Technician_OnlySeesAndMoves_OwnTryIns()
    {
        using var owner = factory.CreateClient();
        await ApiTestHelpers.RegisterAndAuthenticateLabAsync(owner, "tryscope");
        var (tech, techClient) = await CreateAndLoginAsync(owner, AppRoles.Technician);
        var (_, mine) = await ApiTestHelpers.CreateDoctorAndCaseAsync(owner);
        var (_, other) = await ApiTestHelpers.CreateDoctorAndCaseAsync(owner);
        (await owner.PatchAsJsonAsync($"/api/v1/cases/{mine.Id}/stages/{mine.Stages[0].Id}",
            new UpdateCaseStageRequest(StageStatus.InProgress, tech.Id))).EnsureSuccessStatusCode();
        foreach (var id in new[] { mine.Id, other.Id })
            (await owner.PostAsJsonAsync($"/api/v1/cases/{id}/try-in/send", new SendCaseForTryInRequest())).EnsureSuccessStatusCode();

        var ownerView = (await owner.GetFromJsonAsync<TryInDashboardDto>("/api/v1/cases/try-ins"))!;
        Assert.Equal(2, ownerView.Items.Items.Count);

        var techView = (await techClient.GetFromJsonAsync<TryInDashboardDto>("/api/v1/cases/try-ins"))!;
        Assert.Equal(mine.Id, Assert.Single(techView.Items.Items).CaseId);
        Assert.Equal(1, techView.TotalTryInCases);

        var foreign = await techClient.PostAsJsonAsync($"/api/v1/cases/{other.Id}/try-in/return", new ReturnCaseFromTryInRequest());
        Assert.Equal(HttpStatusCode.NotFound, foreign.StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await techClient.GetAsync($"/api/v1/cases/{other.Id}/receipt.pdf")).StatusCode);
        var untouched = (await owner.GetFromJsonAsync<CaseDetailDto>($"/api/v1/cases/{other.Id}"))!;
        Assert.Equal(TryInStatus.SentForTryIn, untouched.TryInStatus);
    }

    [Fact]
    public async Task MonthlySalary_CannotBePostedTwiceForTheSameDays_ButCanBeReposted_AfterReversal()
    {
        using var owner = factory.CreateClient();
        await ApiTestHelpers.RegisterAndAuthenticateLabAsync(owner, "paidonce");
        var (staff, _) = await CreateAndLoginAsync(owner, AppRoles.Receptionist);
        (await owner.PutAsJsonAsync($"/api/v1/lab/technician-commissions/configs/{staff.Id}",
            new UpsertTechnicianCompensationRequest(TechnicianPayModel.FixedSalaryOnly, 3100m, 0m, null,
                RemakePenaltyModel.None, 0m, null))).EnsureSuccessStatusCode();

        Task<HttpResponseMessage> Post(int fromDay, int toDay) => owner.PostAsJsonAsync(
            "/api/v1/lab/technician-commissions/post-expense",
            new PostTechnicianSettlementRequest(staff.Id, Day(fromDay), Day(toDay).AddHours(23)));

        var first = await Post(1, 10);
        Assert.Equal(HttpStatusCode.Created, first.StatusCode);
        var settlement = (await first.Content.ReadFromJsonAsync<TechnicianSettlementDto>())!;
        Assert.Equal(1000m, settlement.NetPayoutAmount);

        // "This month" pressed again a day later overlaps what was already paid.
        Assert.Equal(HttpStatusCode.Conflict, (await Post(1, 11)).StatusCode);
        Assert.Equal(HttpStatusCode.Conflict, (await Post(10, 20)).StatusCode);

        // The rest of the month adds up to exactly one salary.
        var rest = await Post(11, 31);
        Assert.Equal(HttpStatusCode.Created, rest.StatusCode);
        Assert.Equal(2100m, (await rest.Content.ReadFromJsonAsync<TechnicianSettlementDto>())!.NetPayoutAmount);

        // A reversed salary expense frees its period.
        var reversed = await owner.PostAsJsonAsync($"/api/v1/expenses/{settlement.ExpenseId}/reverse",
            new ReverseExpenseRequest("Posted by mistake"));
        Assert.True(reversed.IsSuccessStatusCode, await reversed.Content.ReadAsStringAsync());
        Assert.Equal(HttpStatusCode.Created, (await Post(1, 10)).StatusCode);
    }

    private static DateTimeOffset Day(int day) => new(2026, 10, day, 0, 0, 0, TimeSpan.Zero);

    private static async Task<CaseDetailDto> EditAsync(
        HttpClient client, CaseDetailDto c, IReadOnlyList<CaseItemInput>? items, decimal discount = 0m, decimal deposit = 0m)
    {
        var res = await client.PutAsJsonAsync($"/api/v1/cases/{c.Id}", new UpdateCaseRequest(
            c.ClinicId, c.PatientName, c.ImpressionMode, c.DeliveryMethod, c.PickupAddress, c.DueDateUtc,
            c.IsUrgent, "edited", discount, AdvanceDepositAmount: deposit, Items: items));
        Assert.True(res.IsSuccessStatusCode, await res.Content.ReadAsStringAsync());
        return (await res.Content.ReadFromJsonAsync<CaseDetailDto>())!;
    }

    private async Task<(StaffMemberDto Staff, HttpClient Client)> CreateAndLoginAsync(HttpClient owner, string role)
    {
        var res = await owner.PostAsJsonAsync("/api/v1/lab/staff", new CreateStaffMemberRequest(
            $"User {role}", $"{role.ToLowerInvariant()}.{Guid.NewGuid():N}@denttag.test",
            $"011{Random.Shared.Next(10000000, 99999999)}", StaffPassword, role));
        res.EnsureSuccessStatusCode();
        var staff = (await res.Content.ReadFromJsonAsync<StaffMemberDto>())!;
        var client = factory.CreateClient();
        var login = await client.PostAsJsonAsync("/api/v1/auth/login", new LoginRequest(staff.Email, StaffPassword));
        login.EnsureSuccessStatusCode();
        var auth = (await login.Content.ReadFromJsonAsync<AuthResponse>())!;
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", auth.AccessToken);
        return (staff, client);
    }
}
