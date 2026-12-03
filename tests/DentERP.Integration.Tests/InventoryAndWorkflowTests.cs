using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using DentERP.Application.Abstractions;
using DentERP.Application.Accounting;
using DentERP.Application.Auth;
using DentERP.Application.Cases;
using DentERP.Application.Common;
using DentERP.Application.Doctors;
using DentERP.Application.Inventory;
using DentERP.Application.Services;
using DentERP.Application.Staff;
using DentERP.Domain.Entities;
using DentERP.Domain.Enums;
using DentERP.Domain.Exceptions;
using Microsoft.AspNetCore.Mvc.Testing;

namespace DentERP.Integration.Tests;

public sealed class InventoryAndWorkflowTests(WebApplicationFactory<Program> factory)
    : IClassFixture<WebApplicationFactory<Program>>
{
    [Fact]
    public void FileSignatureValidator_EnforcesStrict50MbMaxCap()
    {
        var validHeader = "%PDF-1.7"u8;
        // 50 MB exact passes
        var (ext, _) = FileSignatureValidator.Validate("scan.pdf", validHeader, 50L * 1024 * 1024);
        Assert.Equal(".pdf", ext);

        // 50 MB + 1 byte fails
        Assert.Throws<DomainRuleException>(() =>
            FileSignatureValidator.Validate("scan.stl", "solid a"u8, 50L * 1024 * 1024 + 1));
    }

    [Fact]
    public async Task InventoryPurchases_SupplierPayables_And_BalancedAccounting_WorkEndToEnd()
    {
        using var client = factory.CreateClient();
        await ApiTestHelpers.RegisterAndAuthenticateLabAsync(client, "invlab");

        // Record a 6,000 EGP material purchase: pay 2,500 cash now, owe 3,500 on credit
        var purRes = await client.PostAsJsonAsync("/api/v1/inventory/purchases", new RecordMaterialPurchaseRequest(
            SupplierId: null,
            SupplierName: "Ivoclar Egypt",
            SupplierPhone: "01011223344",
            PurchaseDateUtc: DateTimeOffset.UtcNow,
            SupplierInvoiceRef: "INV-SUP-100",
            PaidAmount: 2500m,
            PaymentMethod: PaymentMethod.Cash,
            Notes: "Zirconia blocks on credit",
            Lines:
            [
                new MaterialPurchaseLineInput(null, "Zirconia 98mm A2", "خامات زيركون", "قرص", 4m, 1500m, "A2"),
            ]));

        Assert.Equal(HttpStatusCode.Created, purRes.StatusCode);
        var purchase = await purRes.Content.ReadFromJsonAsync<MaterialPurchaseDto>();
        Assert.NotNull(purchase);
        Assert.Equal(6000m, purchase.TotalAmount);
        Assert.Equal(2500m, purchase.PaidAmount);
        Assert.Equal(3500m, purchase.BalanceDue);

        // Overview must show 3,500 supplier debt and 6,000 stock value
        var overview = await client.GetFromJsonAsync<InventoryOverviewDto>("/api/v1/inventory/overview");
        Assert.NotNull(overview);
        Assert.Equal(3500m, overview.TotalSupplierPayables);
        Assert.Equal(6000m, overview.TotalStockValue);

        // Pay 1,500 EGP to supplier -> debt drops to 2,000 EGP
        var payRes = await client.PostAsJsonAsync("/api/v1/inventory/supplier-payments", new RecordSupplierPaymentRequest(
            purchase.SupplierId, 1500m, PaymentMethod.InstaPay, purchase.Id, ReferenceNumber: "IPN-SUP-1"));
        Assert.Equal(HttpStatusCode.Created, payRes.StatusCode);

        var overviewAfter = await client.GetFromJsonAsync<InventoryOverviewDto>("/api/v1/inventory/overview");
        Assert.Equal(2000m, overviewAfter!.TotalSupplierPayables);

        // Accounting Trial Balance MUST stay 100% balanced and P&L must include 6,000 MaterialsExpense
        var tb = await client.GetFromJsonAsync<TrialBalanceDto>("/api/v1/accounting/trial-balance");
        Assert.True(tb!.IsBalanced);
        Assert.Equal(tb.SumDebit, tb.SumCredit);

        var pnl = await client.GetFromJsonAsync<ProfitAndLossDto>("/api/v1/accounting/pnl");
        Assert.Equal(6000m, pnl!.MaterialsExpense);
    }

    [Fact]
    public async Task KanbanMoveStage_TechnicianScopedDispatch_And_RemakeAttribution_WorkEndToEnd()
    {
        using var ownerClient = factory.CreateClient();
        await ApiTestHelpers.RegisterAndAuthenticateLabAsync(ownerClient, "techlab");

        var services = await ownerClient.GetFromJsonAsync<List<LabServiceDto>>("/api/v1/lab/services");
        var pfm = services!.First(s => s.NameEn.Contains("PFM"));

        var doc = await (await ownerClient.PostAsJsonAsync("/api/v1/doctors", new UpsertDoctorRequest(
            FullNameAr: "د. طارق عزمي",
            Phone: "01033445511",
            InitialClinicName: "عيادة المهندسين",
            InitialClinicAddress: "شارع شهاب"))).Content.ReadFromJsonAsync<DoctorDetailDto>();

        var c1 = await (await ownerClient.PostAsJsonAsync("/api/v1/cases", new CreateCaseRequest(
            doc!.Id, doc.Clinics.First().Id, "مريض البورسلين",
            ImpressionMode.IntraoralDigitalScan, DeliveryMethod.LabCourier, "شارع شهاب",
            DateTimeOffset.UtcNow.AddDays(3), false, false, "ملاحظة فنية", 0m, 0m,
            [new CaseItemInput(pfm.Id, "11", "A2")],
            [ProductionStage.Design, ProductionStage.Layering, ProductionStage.Glazing])))
            .Content.ReadFromJsonAsync<CaseDetailDto>();

        // 1. Kanban Drag-and-Drop Forward (Design -> Glazing) and Backward (Glazing -> Design)
        var moveFwd = await ownerClient.PatchAsJsonAsync($"/api/v1/cases/{c1!.Id}/move-stage", new MoveCaseStageRequest((int)ProductionStage.Glazing));
        Assert.Equal(HttpStatusCode.OK, moveFwd.StatusCode);
        var afterFwd = await moveFwd.Content.ReadFromJsonAsync<CaseDetailDto>();
        Assert.Equal(StageStatus.Completed, afterFwd!.Stages.First(s => s.Stage == ProductionStage.Design).Status);
        Assert.Equal(StageStatus.InProgress, afterFwd.Stages.First(s => s.Stage == ProductionStage.Glazing).Status);

        var moveBack = await ownerClient.PatchAsJsonAsync($"/api/v1/cases/{c1.Id}/move-stage", new MoveCaseStageRequest((int)ProductionStage.Design));
        Assert.Equal(HttpStatusCode.OK, moveBack.StatusCode);
        var afterBack = await moveBack.Content.ReadFromJsonAsync<CaseDetailDto>();
        Assert.Equal(StageStatus.InProgress, afterBack!.Stages.First(s => s.Stage == ProductionStage.Design).Status);
        Assert.Equal(StageStatus.NotStarted, afterBack.Stages.First(s => s.Stage == ProductionStage.Glazing).Status);

        // 2. Create 2 technicians & assign Layering stage to Tech 1
        var tech1Email = $"tech1.{Guid.NewGuid():N}@lab.test";
        var tech2Email = $"tech2.{Guid.NewGuid():N}@lab.test";
        var tech1 = await (await ownerClient.PostAsJsonAsync("/api/v1/lab/staff", new CreateStaffMemberRequest(
            "فني بورسلين 1", tech1Email, "01000011111", "Password123!", AppRoles.Technician, false,
            SpecialtyLabel: "بورسلين", AllowedStagesCsv: "Layering,Glazing", AllowedCategoriesCsv: "PFM,بورسلين")))
            .Content.ReadFromJsonAsync<StaffMemberDto>();
        var tech2 = await (await ownerClient.PostAsJsonAsync("/api/v1/lab/staff", new CreateStaffMemberRequest(
            "فني بورسلين 2", tech2Email, "01000022222", "Password123!", AppRoles.Technician, false,
            SpecialtyLabel: "بورسلين", AllowedStagesCsv: "Layering,Glazing", AllowedCategoriesCsv: "PFM,بورسلين")))
            .Content.ReadFromJsonAsync<StaffMemberDto>();

        var layerStage = afterBack.Stages.First(s => s.Stage == ProductionStage.Layering);
        await ownerClient.PatchAsJsonAsync($"/api/v1/cases/{c1.Id}/stages/{layerStage.Id}/assign", new AssignStageRequest(tech1!.Id));

        // Login as Tech 1 -> sees c1 and completes their assigned stage
        using var tech1Client = factory.CreateClient();
        var t1Auth = await (await tech1Client.PostAsJsonAsync("/api/v1/auth/login", new LoginRequest(tech1Email, "Password123!")))
            .Content.ReadFromJsonAsync<AuthResponse>();
        tech1Client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", t1Auth!.AccessToken);

        var t1List = await tech1Client.GetFromJsonAsync<PagedResult<CaseSummaryDto>>("/api/v1/cases");
        Assert.Single(t1List!.Items);
        Assert.Equal(c1.Id, t1List.Items[0].Id);

        var doneRes = await tech1Client.PatchAsJsonAsync($"/api/v1/cases/{c1.Id}/stages/{layerStage.Id}",
            new UpdateCaseStageRequest(StageStatus.Completed));
        Assert.Equal(HttpStatusCode.OK, doneRes.StatusCode);

        // 3. Create Remake -> automatically attributes fault to Tech 1 and allows reassigning to Tech 2
        var remake = await (await ownerClient.PostAsJsonAsync($"/api/v1/cases/{c1.Id}/remake", new CreateRemakeRequest(
            Reason: "تعديل درجة البورسلين",
            FaultParty: RemakeFaultParty.LabFault,
            DueDateUtc: DateTimeOffset.UtcNow.AddDays(2),
            ReassignToTechnicianId: tech2!.Id)))
            .Content.ReadFromJsonAsync<CaseDetailDto>();

        Assert.Equal("فني بورسلين 1", remake!.OriginalResponsibleTechnicianName);
        Assert.Equal(tech2.Id, remake.Stages[0].AssignedTechnicianId);

        // Technicians report shows Tech 1 has 1 attributed remake
        var techStats = await ownerClient.GetFromJsonAsync<List<TechnicianSummaryDto>>("/api/v1/lab/staff/technicians");
        Assert.Equal(1, techStats!.First(t => t.Id == tech1.Id).RemakesAttributedCount);
    }
}
