using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Denttag.Application.Accounting;
using Denttag.Application.Auth;
using Denttag.Application.Inventory;
using Denttag.Application.Outsourcing;
using Denttag.Application.Staff;
using Denttag.Domain.Entities;
using Denttag.Domain.Enums;
using Microsoft.AspNetCore.Mvc.Testing;

namespace Denttag.Integration.Tests;

/// <summary>Regression tests for the Dec 11 security and correctness review.</summary>
public sealed class SecurityReviewFixesTests(WebApplicationFactory<Program> factory)
    : IClassFixture<WebApplicationFactory<Program>>
{
    private const string StaffPassword = "Password123!";

    private async Task<(HttpClient Client, Guid UserId)> CreateStaffClientAsync(HttpClient owner, string role)
    {
        var email = $"{role.ToLowerInvariant()}.{Guid.NewGuid():N}@lab.test";
        var created = await (await owner.PostAsJsonAsync("/api/v1/lab/staff", new CreateStaffMemberRequest(
                $"{role} User", email, "01055556666", StaffPassword, role, false)))
            .Content.ReadFromJsonAsync<StaffMemberDto>();
        var client = factory.CreateClient();
        var login = await (await client.PostAsJsonAsync("/api/v1/auth/login", new LoginRequest(email, StaffPassword)))
            .Content.ReadFromJsonAsync<AuthResponse>();
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", login!.AccessToken);
        return (client, created!.Id);
    }

    private static MultipartFormDataContent ReceiptForm(Guid itemId, int quantity, decimal actualCost)
    {
        var form = new MultipartFormDataContent();
        form.Add(new StringContent(JsonSerializer.Serialize(new[] { new { outsourcingItemId = itemId, quantityReceived = quantity } })), "itemsJson");
        form.Add(new StringContent(actualCost.ToString(System.Globalization.CultureInfo.InvariantCulture)), "actualCost");
        return form;
    }

    private static async Task<OutsourcingRequestDto> CreateOrderAsync(HttpClient owner, int quantity, decimal agreedCost)
    {
        var (_, dentalCase) = await ApiTestHelpers.CreateDoctorAndCaseAsync(owner);
        var supplier = (await (await owner.PostAsJsonAsync("/api/v1/inventory/suppliers", new UpsertSupplierRequest(
            "Partner Mill", "01022334455", "Cairo", null, 0m, true))).Content.ReadFromJsonAsync<SupplierDto>())!;
        var res = await owner.PostAsJsonAsync("/api/v1/outsourcing", new CreateOutsourcingRequest(
            CaseId: dentalCase.Id,
            SupplierId: supplier.Id,
            Items: [new OutsourcingItemInput(dentalCase.Items.First().Id, "11", "Zirconia Crown", "Zirconia", "A2", quantity, agreedCost / quantity)],
            CaseAttachmentIds: null,
            CaseDesignIds: null,
            TechnicalInstructions: "Mill",
            ExpectedDeliveryDateUtc: DateTimeOffset.UtcNow.AddDays(3),
            EstimatedCost: agreedCost,
            AgreedCost: agreedCost,
            Notes: null,
            ResumeStageId: null,
            GenerateShareLink: true,
            ShareExpiryDays: 7));
        Assert.Equal(HttpStatusCode.Created, res.StatusCode);
        return (await res.Content.ReadFromJsonAsync<OutsourcingRequestDto>())!;
    }

    [Fact]
    public async Task Outsourcing_ProductionStaff_CannotPostCosts_AndSeeNoMoneyOrSupplierToken()
    {
        using var owner = factory.CreateClient();
        await ApiTestHelpers.RegisterAndAuthenticateLabAsync(owner, "secfixA");
        var order = await CreateOrderAsync(owner, quantity: 1, agreedCost: 1000m);
        var (courier, _) = await CreateStaffClientAsync(owner, AppRoles.Courier);
        using var _c = courier;

        var seen = (await courier.GetFromJsonAsync<OutsourcingRequestDto>($"/api/v1/outsourcing/{order.Id}"))!;
        Assert.Null(seen.ShareToken);
        Assert.Equal(0m, seen.AgreedCost);
        Assert.Equal(0m, seen.Items.Single().UnitEstimatedCost);

        // A courier records the delivery with an inflated cost: quantities count, the cost is ignored.
        using var form = ReceiptForm(order.Items.Single().Id, 1, 999_999m);
        var res = await courier.PostAsync($"/api/v1/outsourcing/{order.Id}/receive", form);
        Assert.Equal(HttpStatusCode.OK, res.StatusCode);

        var asOwner = (await owner.GetFromJsonAsync<OutsourcingRequestDto>($"/api/v1/outsourcing/{order.Id}"))!;
        Assert.Equal(0m, asOwner.ActualCost);
        Assert.Equal(1000m, asOwner.RemainingAmount);
        var tb = (await owner.GetFromJsonAsync<TrialBalanceDto>("/api/v1/accounting/trial-balance"))!;
        Assert.True(tb.IsBalanced);
        Assert.DoesNotContain(tb.Lines, r => r.TotalDebit >= 999_999m || r.TotalCredit >= 999_999m);
    }

    [Fact]
    public async Task Outsourcing_PaymentBeforeReceipt_ThenFinalCost_KeepsPayablesConsistent()
    {
        using var owner = factory.CreateClient();
        await ApiTestHelpers.RegisterAndAuthenticateLabAsync(owner, "secfixB");
        var order = await CreateOrderAsync(owner, quantity: 1, agreedCost: 1000m);

        var advance = await owner.PostAsJsonAsync($"/api/v1/outsourcing/{order.Id}/payments",
            new PayOutsourcingRequest(500m, PaymentMethod.Cash, "ADV-1", "Advance"));
        Assert.Equal(HttpStatusCode.OK, advance.StatusCode);
        Assert.False((await advance.Content.ReadFromJsonAsync<OutsourcingRequestDto>())!.AccountingPosted);

        using var form = ReceiptForm(order.Items.Single().Id, 1, 1200m);
        var received = (await (await owner.PostAsync($"/api/v1/outsourcing/{order.Id}/receive", form))
            .Content.ReadFromJsonAsync<OutsourcingRequestDto>())!;
        Assert.True(received.AccountingPosted);
        Assert.Equal(700m, received.RemainingAmount);

        var final = await owner.PostAsJsonAsync($"/api/v1/outsourcing/{order.Id}/payments",
            new PayOutsourcingRequest(700m, PaymentMethod.Cash, "FIN-1", "Final"));
        Assert.Equal(HttpStatusCode.OK, final.StatusCode);

        // Accrual 1200 credited to AP, payments 500 + 700 debited: payables net to zero.
        var tb = (await owner.GetFromJsonAsync<TrialBalanceDto>("/api/v1/accounting/trial-balance"))!;
        Assert.True(tb.IsBalanced);
        var ap = tb.Lines.Single(r => r.Code == SystemAccountCodes.AccountsPayable);
        Assert.Equal(ap.TotalDebit, ap.TotalCredit);
    }

    [Fact]
    public async Task LabWorkbook_IsOwnerOnly_ForEveryOtherRole()
    {
        using var owner = factory.CreateClient();
        await ApiTestHelpers.RegisterAndAuthenticateLabAsync(owner, "secfixC");
        await ApiTestHelpers.CreateDoctorAndCaseAsync(owner);

        foreach (var role in new[] { AppRoles.Technician, AppRoles.LabManager, AppRoles.Accountant, AppRoles.Supervisor })
        {
            var (staff, _) = await CreateStaffClientAsync(owner, role);
            using var _s = staff;
            Assert.Equal(HttpStatusCode.Forbidden, (await staff.GetAsync("/api/v1/data-transfer/lab-workbook")).StatusCode);
            Assert.Equal(HttpStatusCode.Forbidden, (await staff.PostAsync("/api/v1/data-transfer/lab-workbook/jobs", null)).StatusCode);
        }

        Assert.Equal(HttpStatusCode.OK, (await owner.GetAsync("/api/v1/data-transfer/lab-workbook")).StatusCode);
    }
}
