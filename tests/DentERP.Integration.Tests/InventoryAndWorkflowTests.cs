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
using DentERP.Application.Tenants;
using DentERP.Domain.Entities;
using DentERP.Domain.Enums;
using DentERP.Domain.Exceptions;
using DentERP.Infrastructure.Persistence;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;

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

    [Fact]
    public async Task SaasSubscription_TrialStartsOnRegister_VisibleOnlyToOwnerAndSupervisor_EnforcesExpiry()
    {
        using var ownerClient = factory.CreateClient();
        var ownerAuth = await ApiTestHelpers.RegisterAndAuthenticateLabAsync(ownerClient, "sublab");

        // 1. Newly registered lab immediately starts 30-day free trial + 2,000 EGP/month plan
        Assert.NotNull(ownerAuth.User.Subscription);
        Assert.True(ownerAuth.User.Subscription!.IsTrial);
        Assert.False(ownerAuth.User.Subscription.IsExpired);
        Assert.Equal(2000m, ownerAuth.User.Subscription.MonthlyPriceEgp);
        Assert.InRange(ownerAuth.User.Subscription.DaysRemaining, 29, 31);

        var ownerSubRes = await ownerClient.GetAsync("/api/v1/lab/subscription");
        Assert.Equal(HttpStatusCode.OK, ownerSubRes.StatusCode);

        // 2. Create Supervisor & Technician under this lab
        var supEmail = $"sup-{Guid.NewGuid():N}@lab.eg";
        var techEmail = $"tech-{Guid.NewGuid():N}@lab.eg";
        (await ownerClient.PostAsJsonAsync("/api/v1/lab/staff", new CreateStaffMemberRequest(
            "مسئول المعمل", supEmail, "01011122233", "Staff@123", AppRoles.Supervisor))).EnsureSuccessStatusCode();
        (await ownerClient.PostAsJsonAsync("/api/v1/lab/staff", new CreateStaffMemberRequest(
            "فني المعمل", techEmail, "01044455566", "Staff@123", AppRoles.Technician))).EnsureSuccessStatusCode();

        // Supervisor CAN see countdown & subscription endpoint
        var supClient = factory.CreateClient();
        var supLogin = await (await supClient.PostAsJsonAsync("/api/v1/auth/login", new LoginRequest(supEmail, "Staff@123")))
            .Content.ReadFromJsonAsync<AuthResponse>();
        Assert.NotNull(supLogin!.User.Subscription);
        Assert.Equal(2000m, supLogin.User.Subscription!.MonthlyPriceEgp);
        supClient.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", supLogin.AccessToken);
        Assert.Equal(HttpStatusCode.OK, (await supClient.GetAsync("/api/v1/lab/subscription")).StatusCode);

        // Technician CANNOT see countdown (Subscription == null) and gets 403 on subscription endpoint!
        var techClient = factory.CreateClient();
        var techLogin = await (await techClient.PostAsJsonAsync("/api/v1/auth/login", new LoginRequest(techEmail, "Staff@123")))
            .Content.ReadFromJsonAsync<AuthResponse>();
        Assert.Null(techLogin!.User.Subscription);
        techClient.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", techLogin.AccessToken);
        Assert.Equal(HttpStatusCode.Forbidden, (await techClient.GetAsync("/api/v1/lab/subscription")).StatusCode);

        // 3. Submit renewal reference as owner
        var renewReq = await ownerClient.PostAsJsonAsync("/api/v1/lab/subscription/renewal-request",
            new RenewSubscriptionRequest(1, "InstaPay", "IPN-2000-TEST"));
        Assert.Equal(HttpStatusCode.OK, renewReq.StatusCode);
        var updatedSub = await renewReq.Content.ReadFromJsonAsync<TenantSubscriptionDto>();
        Assert.Contains("IPN-2000-TEST", updatedSub!.LastRenewalReference);

        // 4. Expire lab's trial in DB -> operational API returns 402 Payment Required while subscription route still works!
        var tenantId = ownerAuth.User.TenantId!.Value;
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var lab = await db.Laboratories.FindAsync(tenantId);
            lab!.SubscriptionEndsAtUtc = DateTimeOffset.UtcNow.AddMinutes(-5);
            await db.SaveChangesAsync();
        }

        var blockedCases = await ownerClient.GetAsync("/api/v1/cases");
        Assert.Equal(HttpStatusCode.PaymentRequired, blockedCases.StatusCode);

        var expiredSub = await ownerClient.GetFromJsonAsync<TenantSubscriptionDto>("/api/v1/lab/subscription");
        Assert.True(expiredSub!.IsExpired);
        Assert.Equal(0, expiredSub.DaysRemaining);

        // 5. Super Admin extends subscription by +1 month -> operational API unlocked immediately!
        var adminClient = factory.CreateClient();
        var adminLogin = await (await adminClient.PostAsJsonAsync("/api/v1/auth/login", new LoginRequest("admin@denterp.eg", "Admin@12345")))
            .Content.ReadFromJsonAsync<AuthResponse>();
        adminClient.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", adminLogin!.AccessToken);

        // 5a. Request a ONE-TIME 5-day support grace period while expired (>7 days rejected, <=7 accepted)
        var badGrace = await ownerClient.PostAsJsonAsync("/api/v1/lab/subscription/grace-request", new RequestGracePeriodInput(10, "Need 10 days"));
        Assert.Equal(HttpStatusCode.BadRequest, badGrace.StatusCode);

        var graceRes = await ownerClient.PostAsJsonAsync("/api/v1/lab/subscription/grace-request", new RequestGracePeriodInput(5, "بانتظار تحويل العيادة"));
        Assert.Equal(HttpStatusCode.OK, graceRes.StatusCode);
        var pendingSub = await graceRes.Content.ReadFromJsonAsync<TenantSubscriptionDto>();
        Assert.Equal("Pending", pendingSub!.LatestGraceRequest!.Status);

        // Support/Admin approves 5-day grace -> lab immediately returns to full operation!
        var approveRes = await adminClient.PostAsJsonAsync(
            $"/api/v1/admin/grace-requests/{pendingSub.LatestGraceRequest.Id}/review",
            new ReviewGracePeriodInput(Approve: true, ApprovedDays: 5, AdminNotes: "تم منح 5 أيام مهلة"));
        Assert.Equal(HttpStatusCode.OK, approveRes.StatusCode);

        Assert.Equal(HttpStatusCode.OK, (await ownerClient.GetAsync("/api/v1/cases")).StatusCode);
        var graceSub = await ownerClient.GetFromJsonAsync<TenantSubscriptionDto>("/api/v1/lab/subscription");
        Assert.True(graceSub!.IsInGracePeriod);
        Assert.True(graceSub.GraceUsedInCurrentCycle);
        Assert.False(graceSub.CanRequestGracePeriod);

        // 5b. Once grace period expires, lab locks again AND a 2nd grace period request is STRICTLY REFUSED!
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var lab = await db.Laboratories.FindAsync(tenantId);
            lab!.SubscriptionEndsAtUtc = DateTimeOffset.UtcNow.AddMinutes(-2);
            await db.SaveChangesAsync();
        }
        Assert.Equal(HttpStatusCode.PaymentRequired, (await ownerClient.GetAsync("/api/v1/cases")).StatusCode);
        var secondGrace = await ownerClient.PostAsJsonAsync("/api/v1/lab/subscription/grace-request", new RequestGracePeriodInput(3, "Another grace"));
        Assert.Equal(HttpStatusCode.BadRequest, secondGrace.StatusCode);

        // Technician login is blocked while lab is expired!
        var expiredTechLogin = await techClient.PostAsJsonAsync("/api/v1/auth/login", new LoginRequest(techEmail, "Staff@123"));
        Assert.Equal(HttpStatusCode.Unauthorized, expiredTechLogin.StatusCode);

        // 6. Owner pays for 6-Month Package (10,000 EGP) -> unlocks immediately (180 days)
        var pay6Res = await ownerClient.PostAsJsonAsync("/api/v1/lab/subscription/pay", new PaySubscriptionPackageRequest("SEMIANNUAL", "InstaPay", "IPN-10000"));
        Assert.Equal(HttpStatusCode.OK, pay6Res.StatusCode);
        var paid6Sub = await pay6Res.Content.ReadFromJsonAsync<TenantSubscriptionDto>();
        Assert.Equal("SEMIANNUAL", paid6Sub!.PlanCode);
        Assert.Equal(10_000m, paid6Sub.CurrentPlanPriceEgp);
        Assert.InRange(paid6Sub.DaysRemaining, 179, 181);
        Assert.Equal(HttpStatusCode.OK, (await ownerClient.GetAsync("/api/v1/cases")).StatusCode);

        // 7. Early payment stacking: paying Annual (20,000 EGP) BEFORE expiry stacks +365 days AFTER existing 180 days (~545 days total!)
        var payAnnualEarly = await ownerClient.PostAsJsonAsync("/api/v1/lab/subscription/pay", new PaySubscriptionPackageRequest("ANNUAL", "Card", "VISA-20000"));
        Assert.Equal(HttpStatusCode.OK, payAnnualEarly.StatusCode);
        var stackedSub = await payAnnualEarly.Content.ReadFromJsonAsync<TenantSubscriptionDto>();
        Assert.Equal("ANNUAL", stackedSub!.PlanCode);
        Assert.Equal(20_000m, stackedSub.CurrentPlanPriceEgp);
        Assert.NotNull(stackedSub.QueuedPlanStartsAtUtc);
        Assert.InRange(stackedSub.DaysRemaining, 543, 547);
    }
}
