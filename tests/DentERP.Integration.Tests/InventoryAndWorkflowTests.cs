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
using DentERP.Application.Platform;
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

        // 2. Create LabManager, Supervisor & Technician under this lab
        var mgrEmail = $"mgr-{Guid.NewGuid():N}@lab.eg";
        var supEmail = $"sup-{Guid.NewGuid():N}@lab.eg";
        var techEmail = $"tech-{Guid.NewGuid():N}@lab.eg";
        (await ownerClient.PostAsJsonAsync("/api/v1/lab/staff", new CreateStaffMemberRequest(
            "مدير المعمل", mgrEmail, "01011122230", "Staff@123", AppRoles.LabManager))).EnsureSuccessStatusCode();
        (await ownerClient.PostAsJsonAsync("/api/v1/lab/staff", new CreateStaffMemberRequest(
            "مسئول توزيع الحالات", supEmail, "01011122233", "Staff@123", AppRoles.Supervisor))).EnsureSuccessStatusCode();
        (await ownerClient.PostAsJsonAsync("/api/v1/lab/staff", new CreateStaffMemberRequest(
            "فني المعمل", techEmail, "01044455566", "Staff@123", AppRoles.Technician))).EnsureSuccessStatusCode();

        // LabManager CAN see countdown & subscription endpoint
        var mgrClient = factory.CreateClient();
        var mgrLogin = await (await mgrClient.PostAsJsonAsync("/api/v1/auth/login", new LoginRequest(mgrEmail, "Staff@123")))
            .Content.ReadFromJsonAsync<AuthResponse>();
        Assert.NotNull(mgrLogin!.User.Subscription);
        Assert.Equal(2000m, mgrLogin.User.Subscription!.MonthlyPriceEgp);
        mgrClient.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", mgrLogin.AccessToken);
        Assert.Equal(HttpStatusCode.OK, (await mgrClient.GetAsync("/api/v1/lab/subscription")).StatusCode);

        // Dispatch Supervisor CANNOT see countdown (Subscription == null) and gets 403 on subscription endpoint!
        var supClient = factory.CreateClient();
        var supLogin = await (await supClient.PostAsJsonAsync("/api/v1/auth/login", new LoginRequest(supEmail, "Staff@123")))
            .Content.ReadFromJsonAsync<AuthResponse>();
        Assert.Null(supLogin!.User.Subscription);
        supClient.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", supLogin.AccessToken);
        Assert.Equal(HttpStatusCode.Forbidden, (await supClient.GetAsync("/api/v1/lab/subscription")).StatusCode);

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

        // 6. Owner pays for 6-Month Package (9,000 EGP = 6 paid + 2 free months) -> unlocks immediately (240 days)
        var pay6Res = await ownerClient.PostAsJsonAsync("/api/v1/lab/subscription/pay", new PaySubscriptionPackageRequest("SEMIANNUAL", "InstaPay", "IPN-10000"));
        Assert.Equal(HttpStatusCode.OK, pay6Res.StatusCode);
        var paid6Sub = await pay6Res.Content.ReadFromJsonAsync<TenantSubscriptionDto>();
        Assert.Equal("SEMIANNUAL", paid6Sub!.PlanCode);
        Assert.Equal(9_000m, paid6Sub.CurrentPlanPriceEgp);
        Assert.InRange(paid6Sub.DaysRemaining, 239, 241);
        Assert.Equal(HttpStatusCode.OK, (await ownerClient.GetAsync("/api/v1/cases")).StatusCode);

        // 7. Early payment stacking: paying Annual (18,750 EGP, 15 months) BEFORE expiry stacks +455 days AFTER the existing 240 (~695 days)
        var payAnnualEarly = await ownerClient.PostAsJsonAsync("/api/v1/lab/subscription/pay", new PaySubscriptionPackageRequest("ANNUAL", "Card", "VISA-20000"));
        Assert.Equal(HttpStatusCode.OK, payAnnualEarly.StatusCode);
        var stackedSub = await payAnnualEarly.Content.ReadFromJsonAsync<TenantSubscriptionDto>();
        Assert.Equal("ANNUAL", stackedSub!.PlanCode);
        Assert.Equal(18_750m, stackedSub.CurrentPlanPriceEgp);
        Assert.NotNull(stackedSub.QueuedPlanStartsAtUtc);
        Assert.InRange(stackedSub.DaysRemaining, 693, 697);
    }

    [Fact]
    public async Task PlatformControlCenter_CeoDashboard_Rbac_ReceiptApproval_Promo_And_Broadcast_WorkEndToEnd()
    {
        // 1. Login as CEO (PlatformAdmin)
        using var ceoClient = factory.CreateClient();
        var ceoLogin = await (await ceoClient.PostAsJsonAsync("/api/v1/auth/login", new LoginRequest("admin@denterp.eg", "Admin@12345")))
            .Content.ReadFromJsonAsync<AuthResponse>();
        Assert.NotNull(ceoLogin);
        Assert.NotNull(ceoLogin!.User.PlatformPermissions);
        Assert.True(ceoLogin.User.PlatformPermissions!.CanViewCeoAnalytics);
        Assert.True(ceoLogin.User.PlatformPermissions.CanManagePlatformStaff);
        ceoClient.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", ceoLogin.AccessToken);

        // Verify CEO Dashboard loads live executive metrics
        var ceoDash = await ceoClient.GetFromJsonAsync<CeoDashboardDto>("/api/v1/platform/ceo-dashboard");
        Assert.NotNull(ceoDash);
        Assert.True(ceoDash!.TotalLabsCount >= 1);

        // Verify CEO CANNOT create a forbidden "Sales" role
        var badRoleRes = await ceoClient.PostAsJsonAsync("/api/v1/platform/staff", new CreatePlatformStaffRequest(
            "Forbidden Sales", $"sales-{Guid.NewGuid():N}@denterp.eg", "01000000000", "Pass@12345", "PlatformSales"));
        Assert.Equal(HttpStatusCode.BadRequest, badRoleRes.StatusCode);

        // 2. CEO creates Billing Admin & Support Agent (Support capped at MaxGraceApprovalDays = 3)
        var billingEmail = $"bill-{Guid.NewGuid():N}@denterp.eg";
        var supportEmail = $"sup-{Guid.NewGuid():N}@denterp.eg";
        var billingCreated = await ceoClient.PostAsJsonAsync("/api/v1/platform/staff", new CreatePlatformStaffRequest(
            "Billing Specialist", billingEmail, "01012340001", "Pass@12345", AppRoles.PlatformBilling));
        Assert.Equal(HttpStatusCode.Created, billingCreated.StatusCode);

        var supportCreated = await ceoClient.PostAsJsonAsync("/api/v1/platform/staff", new CreatePlatformStaffRequest(
            "Support Agent", supportEmail, "01012340002", "Pass@12345", AppRoles.PlatformSupport,
            new PlatformPermissionsDto(
                CanViewCeoAnalytics: false,
                CanApprovePayments: false,
                CanApproveGraceRequests: true,
                MaxGraceApprovalDays: 3,
                CanManageTenants: false)));
        Assert.Equal(HttpStatusCode.Created, supportCreated.StatusCode);
        var supportDto = await supportCreated.Content.ReadFromJsonAsync<PlatformStaffDto>();

        // Login as Billing Admin -> verify strict RBAC isolation!
        using var billingClient = factory.CreateClient();
        var billLogin = await (await billingClient.PostAsJsonAsync("/api/v1/auth/login", new LoginRequest(billingEmail, "Pass@12345")))
            .Content.ReadFromJsonAsync<AuthResponse>();
        Assert.True(billLogin!.User.PlatformPermissions!.CanApprovePayments);
        Assert.False(billLogin.User.PlatformPermissions.CanViewCeoAnalytics);
        billingClient.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", billLogin.AccessToken);

        // Billing gets 403 on CEO Dashboard & Platform Staff & Promo Codes!
        Assert.Equal(HttpStatusCode.Forbidden, (await billingClient.GetAsync("/api/v1/platform/ceo-dashboard")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await billingClient.GetAsync("/api/v1/platform/staff")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await billingClient.GetAsync("/api/v1/platform/promo-codes")).StatusCode);

        // 3. CEO creates a custom Promo Code & sends a Targeted Broadcast to a new lab
        using var labClient = factory.CreateClient();
        var labAuth = await ApiTestHelpers.RegisterAndAuthenticateLabAsync(labClient, "ceotestlab");
        var labId = labAuth.User.TenantId!.Value;

        var promoCode = $"CEO{Guid.NewGuid():N}"[..10].ToUpperInvariant();
        var promoRes = await ceoClient.PostAsJsonAsync("/api/v1/platform/promo-codes", new UpsertPromoCodeRequest(
            promoCode, "خصم خاص 1000 ج.م على الباقة نصف السنوية", PromoDiscountType.FixedEgp, 1000m,
            SubscriptionPlanCatalog.SemiAnnualCode, MaxRedemptions: 5, ExpiresAtUtc: DateTimeOffset.UtcNow.AddDays(30)));
        Assert.Equal(HttpStatusCode.Created, promoRes.StatusCode);

        // Lab validates promo code
        var promoCheck = await labClient.GetFromJsonAsync<PromoValidationResultDto>(
            $"/api/v1/lab/subscription/validate-promo?code={promoCode}&planCode=SEMIANNUAL");
        Assert.True(promoCheck!.IsValid);
        Assert.Equal(1000m, promoCheck.DiscountAmountEgp);
        Assert.Equal(8000m, promoCheck.FinalPriceEgp); // 9,000 package - 1,000 promo

        // Lab submits a transfer receipt image (valid PNG header) with promo code
        using var form = new MultipartFormDataContent();
        form.Add(new StringContent("SEMIANNUAL"), "planCode");
        form.Add(new StringContent("InstaPay"), "paymentMethod");
        form.Add(new StringContent("IPN-9000-VERIFY"), "transferReference");
        form.Add(new StringContent(promoCode), "promoCode");
        form.Add(new StringContent("تحويل باقة 6 شهور مع كود الخصم"), "notes");
        var fakePng = new byte[] { 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0x00, 0x00, 0x00, 0x0D };
        var fileContent = new ByteArrayContent(fakePng);
        fileContent.Headers.ContentType = new MediaTypeHeaderValue("image/png");
        form.Add(fileContent, "receiptFile", "instapay-receipt.png");

        var submitRes = await labClient.PostAsync("/api/v1/lab/subscription/submit-receipt", form);
        Assert.Equal(HttpStatusCode.Created, submitRes.StatusCode);
        var submittedReceipt = await submitRes.Content.ReadFromJsonAsync<PaymentReceiptDto>();
        Assert.Equal(8000m, submittedReceipt!.FinalAmountEgp);
        Assert.Equal("Pending", submittedReceipt.Status);
        Assert.True(submittedReceipt.HasReceiptImage);

        // Billing Admin downloads receipt image and APPROVES it -> lab immediately activates 6-Month plan!
        var dlRes = await billingClient.GetAsync($"/api/v1/platform/payment-receipts/{submittedReceipt.Id}/file");
        Assert.Equal(HttpStatusCode.OK, dlRes.StatusCode);

        var approveReceiptRes = await billingClient.PostAsJsonAsync(
            $"/api/v1/platform/payment-receipts/{submittedReceipt.Id}/review",
            new ReviewPaymentReceiptRequest(Approve: true, ReviewNotes: "تم تأكيد التحويل في البنك"));
        Assert.Equal(HttpStatusCode.OK, approveReceiptRes.StatusCode);

        var labSubAfter = await labClient.GetFromJsonAsync<TenantSubscriptionDto>("/api/v1/lab/subscription");
        Assert.Equal("SEMIANNUAL", labSubAfter!.PlanCode);
        Assert.InRange(labSubAfter.DaysRemaining, 268, 272); // stacked 30d trial + 240d plan!

        // Billing Admin exports Collections Excel workbook (.xlsx)
        var excelRes = await billingClient.GetAsync("/api/v1/platform/reports/collections-excel");
        Assert.Equal(HttpStatusCode.OK, excelRes.StatusCode);
        var excelBytes = await excelRes.Content.ReadAsByteArrayAsync();
        Assert.True(excelBytes.Length > 1000);

        // 4. Support Agent (max 3 days) CANNOT approve 5-day grace, CAN approve 3-day grace!
        var graceCreate = await labClient.PostAsJsonAsync("/api/v1/lab/subscription/grace-request",
            new RequestGracePeriodInput(5, "محتاج 5 أيام"));
        Assert.Equal(HttpStatusCode.OK, graceCreate.StatusCode);
        var graceSub = await graceCreate.Content.ReadFromJsonAsync<TenantSubscriptionDto>();
        var graceReqId = graceSub!.LatestGraceRequest!.Id;

        using var supportClient = factory.CreateClient();
        var supLogin = await (await supportClient.PostAsJsonAsync("/api/v1/auth/login", new LoginRequest(supportEmail, "Pass@12345")))
            .Content.ReadFromJsonAsync<AuthResponse>();
        supportClient.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", supLogin!.AccessToken);

        // Attempting 5 days exceeds Support's 3-day cap -> 403 Forbidden!
        var overCapRes = await supportClient.PostAsJsonAsync(
            $"/api/v1/admin/grace-requests/{graceReqId}/review",
            new ReviewGracePeriodInput(Approve: true, ApprovedDays: 5, AdminNotes: "Trying 5 days"));
        Assert.Equal(HttpStatusCode.Forbidden, overCapRes.StatusCode);

        // Approving 3 days succeeds!
        var withinCapRes = await supportClient.PostAsJsonAsync(
            $"/api/v1/admin/grace-requests/{graceReqId}/review",
            new ReviewGracePeriodInput(Approve: true, ApprovedDays: 3, AdminNotes: "تمت الموافقة على 3 أيام"));
        Assert.Equal(HttpStatusCode.OK, withinCapRes.StatusCode);

        // 5. CEO broadcasts an announcement to this lab -> lab receives it!
        var bcastRes = await ceoClient.PostAsJsonAsync("/api/v1/platform/announcements", new CreateAnnouncementRequest(
            "تنبيه مهم لمعملك", "تم تفعيل اشتراكك بنجاح — شكراً لاختيارك Dent ERP", "Success", labId, DateTimeOffset.UtcNow.AddDays(5)));
        Assert.Equal(HttpStatusCode.Created, bcastRes.StatusCode);

        var labAnnouncements = await labClient.GetFromJsonAsync<List<PlatformAnnouncementDto>>("/api/v1/lab/announcements/active");
        Assert.Contains(labAnnouncements!, a => a.Title == "تنبيه مهم لمعملك");

        // 6. CEO opens Tenant 360° profile + revokes Support staff sessions + sees High-Severity Alert in Immutable Audit Log!
        var profile360 = await ceoClient.GetFromJsonAsync<TenantProfile360Dto>($"/api/v1/platform/tenants/{labId}/profile-360");
        Assert.NotNull(profile360);
        Assert.True(profile360!.Payments.Sum(p => p.AmountEgp) >= 8000m); // the promo-discounted 6-month receipt

        var revokeRes = await ceoClient.PostAsJsonAsync(
            $"/api/v1/platform/staff/{supportDto!.Id}/revoke-sessions",
            new { DeactivateAccount = true });
        Assert.Equal(HttpStatusCode.NoContent, revokeRes.StatusCode);

        // Deactivated support staff cannot log in again!
        var blockedSupportLogin = await supportClient.PostAsJsonAsync("/api/v1/auth/login", new LoginRequest(supportEmail, "Pass@12345"));
        Assert.Equal(HttpStatusCode.Unauthorized, blockedSupportLogin.StatusCode);

        // CEO Audit Log (Alerts Only) contains the revocation alert!
        var alerts = await ceoClient.GetFromJsonAsync<PagedResult<PlatformAuditLogItemDto>>(
            "/api/v1/platform/audit-logs?alertsOnly=true&pageSize=30");
        Assert.Contains(alerts!.Items, a => a.Action == "PlatformStaffRevoked" && a.IsAlert);
    }

    [Fact]
    public async Task SupervisorDispatch_TechRemakes_CeoExceptionalGrace_Tickets_Notifications_And_ExcelExports_WorkEndToEnd()
    {
        using var ownerClient = factory.CreateClient();
        var ownerAuth = await ApiTestHelpers.RegisterAndAuthenticateLabAsync(ownerClient, "fulltestlab");

        // 1. Create Supervisor + Specialty Technician
        var supEmail = $"sup2-{Guid.NewGuid():N}@lab.eg";
        var techEmail = $"tech2-{Guid.NewGuid():N}@lab.eg";
        (await ownerClient.PostAsJsonAsync("/api/v1/lab/staff", new CreateStaffMemberRequest(
            "مسئول التوزيع", supEmail, "01011100011", "Staff@123", AppRoles.Supervisor))).EnsureSuccessStatusCode();
        var techDto = await (await ownerClient.PostAsJsonAsync("/api/v1/lab/staff", new CreateStaffMemberRequest(
            "فني بورسلين مختص", techEmail, "01011100022", "Staff@123", AppRoles.Technician, false,
            SpecialtyLabel: "بورسلين", AllowedStagesCsv: "Layering,Glazing", AllowedCategoriesCsv: "بورسلين")))
            .Content.ReadFromJsonAsync<StaffMemberDto>();

        using var supClient = factory.CreateClient();
        var supAuth = await (await supClient.PostAsJsonAsync("/api/v1/auth/login", new LoginRequest(supEmail, "Staff@123")))
            .Content.ReadFromJsonAsync<AuthResponse>();
        supClient.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", supAuth!.AccessToken);

        // Supervisor CAN now list technicians (previously 403 bug!)
        var techsRes = await supClient.GetAsync("/api/v1/lab/staff/technicians");
        Assert.Equal(HttpStatusCode.OK, techsRes.StatusCode);
        var techs = await techsRes.Content.ReadFromJsonAsync<List<TechnicianSummaryDto>>();
        Assert.Contains(techs!, t => t.Id == techDto!.Id);

        // Supervisor creates a new case and DIRECTLY assigns InitialTechnicianId on creation
        var services = await supClient.GetFromJsonAsync<List<LabServiceDto>>("/api/v1/lab/services");
        var zirc = services!.First(s => s.NameEn.Contains("Zirconia"));
        var doc = await (await supClient.PostAsJsonAsync("/api/v1/doctors", new UpsertDoctorRequest(
            "د. شريف جمال", Phone: "01022233344", InitialClinicName: "عيادة الدقي", InitialClinicAddress: "الدقي")))
            .Content.ReadFromJsonAsync<DoctorDetailDto>();

        var directCase = await (await supClient.PostAsJsonAsync("/api/v1/cases", new CreateCaseRequest(
            doc!.Id, doc.Clinics.First().Id, "مريض تعيين مباشر",
            ImpressionMode.IntraoralDigitalScan, DeliveryMethod.LabCourier, "الدقي",
            DateTimeOffset.UtcNow.AddDays(3), true, false, "تعيين مباشر من المسئول", 0m, 0m,
            [new CaseItemInput(zirc.Id, "11", "A2")],
            InitialTechnicianId: techDto!.Id))).Content.ReadFromJsonAsync<CaseDetailDto>();
        Assert.Equal(techDto.Id, directCase!.Stages[0].AssignedTechnicianId);

        // Create a Remake reassigned to the Porcelain technician (even on Zirconia Design stage!)
        var remakeCase = await (await supClient.PostAsJsonAsync($"/api/v1/cases/{directCase.Id}/remake", new CreateRemakeRequest(
            "تعديل لون الزيركون", RemakeFaultParty.LabFault, DateTimeOffset.UtcNow.AddDays(2),
            ReassignToTechnicianId: techDto.Id))).Content.ReadFromJsonAsync<CaseDetailDto>();
        Assert.NotNull(remakeCase);

        // Technician logs in -> MUST see BOTH the direct case AND the Remake AND have real Notifications!
        using var techClient = factory.CreateClient();
        var techAuth = await (await techClient.PostAsJsonAsync("/api/v1/auth/login", new LoginRequest(techEmail, "Staff@123")))
            .Content.ReadFromJsonAsync<AuthResponse>();
        techClient.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", techAuth!.AccessToken);

        var techCases = await techClient.GetFromJsonAsync<PagedResult<CaseSummaryDto>>("/api/v1/cases");
        Assert.Contains(techCases!.Items, c => c.Id == directCase.Id);
        Assert.Contains(techCases.Items, c => c.Id == remakeCase!.Id && c.IsRemake);

        var techNotifs = await techClient.GetFromJsonAsync<NotificationsFeedDto>("/api/v1/notifications");
        Assert.True(techNotifs!.UnreadCount >= 2);
        Assert.Contains(techNotifs.Items, n => n.Category == "Remake");

        // 2. Lab Owner exports all 3 new Excel reports (Invoices, Inventory, Accounting)
        var invExcel = await ownerClient.GetAsync("/api/v1/invoices/export-excel");
        var whExcel = await ownerClient.GetAsync("/api/v1/inventory/export-excel");
        var accExcel = await ownerClient.GetAsync("/api/v1/accounting/export-excel");
        Assert.Equal(HttpStatusCode.OK, invExcel.StatusCode);
        Assert.Equal(HttpStatusCode.OK, whExcel.StatusCode);
        Assert.Equal(HttpStatusCode.OK, accExcel.StatusCode);

        // 3. Support Tickets flow: Lab Owner opens ticket -> Platform Admin replies & resolves -> Lab Owner gets notification
        using var ticketForm = new MultipartFormDataContent();
        ticketForm.Add(new StringContent("مشكلة في طباعة الفاتورة"), "subject");
        ticketForm.Add(new StringContent("نحتاج دعم فني عاجل"), "description");
        ticketForm.Add(new StringContent("Technical"), "category");
        ticketForm.Add(new StringContent("2"), "priority");
        var createdTicketRes = await ownerClient.PostAsync("/api/v1/lab/support-tickets", ticketForm);
        Assert.Equal(HttpStatusCode.Created, createdTicketRes.StatusCode);
        var ticket = await createdTicketRes.Content.ReadFromJsonAsync<SupportTicketDetailDto>();

        using var ceoClient = factory.CreateClient();
        var ceoAuth = await (await ceoClient.PostAsJsonAsync("/api/v1/auth/login", new LoginRequest("admin@denterp.eg", "Admin@12345")))
            .Content.ReadFromJsonAsync<AuthResponse>();
        ceoClient.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", ceoAuth!.AccessToken);

        var replyRes = await ceoClient.PostAsJsonAsync($"/api/v1/platform/tickets/{ticket!.Id}/reply",
            new ReplySupportTicketRequest("تم حل المشكلة وتحديث الإعدادات.", SupportTicketStatus.Resolved));
        Assert.Equal(HttpStatusCode.OK, replyRes.StatusCode);

        var ownerNotifs = await ownerClient.GetFromJsonAsync<NotificationsFeedDto>("/api/v1/notifications");
        Assert.Contains(ownerNotifs!.Items, n => n.Category == "Support");

        // 4. CEO Exclusive Exceptional Grace (> 7 days) vs Unified Admin (capped at 7 days)
        var gReqSub = await (await ownerClient.PostAsJsonAsync("/api/v1/lab/subscription/grace-request",
            new RequestGracePeriodInput(7, "محتاج استثناء من صاحب المشروع"))).Content.ReadFromJsonAsync<TenantSubscriptionDto>();
        var gReqId = gReqSub!.LatestGraceRequest!.Id;

        using var adminClient = factory.CreateClient();
        var adminAuth = await (await adminClient.PostAsJsonAsync("/api/v1/auth/login", new LoginRequest("ops@denterp.eg", "Admin@12345")))
            .Content.ReadFromJsonAsync<AuthResponse>();
        adminClient.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", adminAuth!.AccessToken);

        // Unified Admin CANNOT grant 15 days -> 403!
        var adminOver7 = await adminClient.PostAsJsonAsync($"/api/v1/admin/grace-requests/{gReqId}/review",
            new ReviewGracePeriodInput(Approve: true, ApprovedDays: 15, AdminNotes: "Trying 15d"));
        Assert.Equal(HttpStatusCode.Forbidden, adminOver7.StatusCode);

        // CEO CAN grant 15 days exceptional grace!
        var ceo15Days = await ceoClient.PostAsJsonAsync($"/api/v1/admin/grace-requests/{gReqId}/review",
            new ReviewGracePeriodInput(Approve: true, ApprovedDays: 15, AdminNotes: "استثناء خاص من CEO"));
        Assert.Equal(HttpStatusCode.OK, ceo15Days.StatusCode);
        var reviewedGrace = await ceo15Days.Content.ReadFromJsonAsync<GraceRequestSummaryDto>();
        Assert.Equal(15, reviewedGrace!.ApprovedDays);

        // 5. Unified Admin CAN access Platform Finance, Payment Config, Tenant 360 (with OwnerFullName), and Platform Global Search!
        var finance = await adminClient.GetFromJsonAsync<PlatformFinanceSummaryDto>("/api/v1/platform/finance");
        Assert.NotNull(finance);
        var profile360 = await adminClient.GetFromJsonAsync<TenantProfile360Dto>($"/api/v1/platform/tenants/{ownerAuth.User.TenantId}/profile-360");
        Assert.False(string.IsNullOrWhiteSpace(profile360!.OwnerFullName));
        var pSearch = await adminClient.GetFromJsonAsync<PlatformGlobalSearchDto>("/api/v1/platform/search?q=fulltestlab");
        Assert.NotEmpty(pSearch!.Labs);
    }
}
