using DentERP.Application.Abstractions;
using DentERP.Application.Accounting;
using DentERP.Application.Cases;
using DentERP.Application.Doctors;
using DentERP.Application.Inventory;
using DentERP.Application.Invoices;
using DentERP.Application.LabProfile;
using DentERP.Application.Staff;
using DentERP.Application.Tenants;
using DentERP.Domain.Entities;
using DentERP.Domain.Enums;
using DentERP.Infrastructure.Identity;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace DentERP.Infrastructure.Persistence.Seeders;

/// <summary>Seeds realistic Egyptian demo laboratories, specialty technicians, clinic branches, and warehouse stock in Development.</summary>
public static class DemoDataSeeder
{
    private static readonly SemaphoreSlim SeedLock = new(1, 1);

    public static async Task SeedDevelopmentLabsAsync(IServiceProvider serviceProvider)
    {
        await SeedLock.WaitAsync();
        try
        {
            await SeedInternalAsync(serviceProvider);
        }
        finally
        {
            SeedLock.Release();
        }
    }

    private static async Task SeedInternalAsync(IServiceProvider serviceProvider)
    {
        using var scope = serviceProvider.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        await db.Database.MigrateAsync();

        var userManager = scope.ServiceProvider.GetRequiredService<UserManager<AppUser>>();
        var onboarding = scope.ServiceProvider.GetRequiredService<ITenantOnboardingService>();
        var tenantContext = scope.ServiceProvider.GetRequiredService<ITenantContext>();

        // 1. Seed Platform Team (CEO + Ops + Billing + Support — strictly NO Sales role)
        const string adminEmail = "admin@denterp.eg";
        if (await userManager.FindByEmailAsync(adminEmail) is null)
        {
            await userManager.CreateAsync(new AppUser
            {
                UserName = adminEmail,
                Email = adminEmail,
                FullName = "صاحب المشروع (CEO)",
                Role = AppRoles.PlatformAdmin,
                SpecialtyLabel = "CEO / Founder — تحكم كامل",
                CanViewPrices = true,
                EmailConfirmed = true,
                IsActive = true,
            }, "Admin@12345");
        }

        var platformStaffSeeds = new[]
        {
            (Email: "ops@denterp.eg", FullName: "م. طارق — أدمن المنصة (العمليات والتحصيل والدعم)", Role: AppRoles.PlatformOps, Label: "أدمن المنصة الموحد — المعامل والإيصالات والمالية والدعم"),
        };

        foreach (var seed in platformStaffSeeds)
        {
            var existing = await userManager.FindByEmailAsync(seed.Email);
            if (existing is null)
            {
                await userManager.CreateAsync(new AppUser
                {
                    UserName = seed.Email,
                    Email = seed.Email,
                    FullName = seed.FullName,
                    Role = seed.Role,
                    SpecialtyLabel = seed.Label,
                    CanViewPrices = true,
                    EmailConfirmed = true,
                    IsActive = true,
                }, "Admin@12345");
            }
            else if (string.IsNullOrWhiteSpace(existing.PermissionsJson) || existing.FullName.Contains("مدير التشغيل"))
            {
                existing.FullName = seed.FullName;
                existing.SpecialtyLabel = seed.Label;
                existing.PermissionsJson = string.Empty; // Use unified PlatformOps defaults
                await userManager.UpdateAsync(existing);
            }
        }

        // 2. Seed Demo Lab 1: Nile Digital Dental Lab (Cairo)
        var existingLab1Owner = await userManager.FindByEmailAsync("owner@nilelab.eg");
        Guid lab1Id;

        if (existingLab1Owner is null)
        {
            var lab1 = await onboarding.ProvisionLabAsync(new CreateLabTenantRequest(
                LabNameAr: "معمل النيل الرقمي للتركيبات",
                LabNameEn: "Nile Digital Dental Lab",
                Governorate: "القاهرة",
                City: "مدينة نصر",
                Address: "42 شارع عباس العقاد، مدينة نصر، القاهرة",
                PhonePrimary: "01012345678",
                OwnerFullName: "م. كريم منصور",
                OwnerEmail: "owner@nilelab.eg",
                OwnerPassword: "DentErp@123"));
            lab1Id = lab1.Id;

            using (tenantContext.BeginScope(lab1.Id, isPlatformAdmin: true))
            {
                var profileSvc = scope.ServiceProvider.GetRequiredService<ILabProfileService>();
                await profileSvc.UpdateProfileAsync(new UpdateLabProfileRequest(
                    NameAr: "معمل النيل الرقمي للتركيبات",
                    NameEn: "Nile Digital Dental Lab",
                    TaglineAr: "دقة CAD/CAM وجودة سيراميك عالمية",
                    TaglineEn: "Precision CAD/CAM & Ceramic Craft",
                    Governorate: "القاهرة",
                    City: "مدينة نصر",
                    Address: "42 شارع عباس العقاد، مدينة نصر",
                    PhonePrimary: "01012345678",
                    PhoneSecondary: "0224015522",
                    WhatsApp: "01012345678",
                    Email: "billing@nilelab.eg",
                    Website: "https://nilelab.eg",
                    TaxRegistrationNumber: "456789123",
                    CommercialRegister: "CR-2026-4410",
                    DefaultVatRate: 0m,
                    InvoicePrefix: "NILE",
                    CasePrefix: "NL",
                    InvoiceFooterAr: "ضمان 5 سنوات على تركيبات الزيركون والإيماكس — شكراً لتعاملكم معنا.",
                    InvoiceFooterEn: "5-year warranty on Zirconia & E.max restorations.",
                    PaymentInstructions:
                    [
                        new("InstaPay", "nilelab@instapay"),
                        new("CIB Bank", "EG12 0010 0000 1000 5544 2211"),
                    ],
                    CustomInvoiceFields:
                    [
                        new("moh", "ترخيص وزارة الصحة", "MOH License", "EG-LAB-9042"),
                    ],
                    DisplayOptions: new InvoiceDisplayOptions()));

                var doctorSvc = scope.ServiceProvider.GetRequiredService<IDoctorService>();
                var caseSvc = scope.ServiceProvider.GetRequiredService<ICaseService>();
                var invSvc = scope.ServiceProvider.GetRequiredService<IInvoiceService>();
                var paySvc = scope.ServiceProvider.GetRequiredService<IPaymentService>();
                var expSvc = scope.ServiceProvider.GetRequiredService<IExpenseService>();

                var services = await db.LabServices.Where(s => s.IsActive).OrderBy(s => s.SortOrder).ToListAsync();
                var emax = services.First(s => s.NameEn.Contains("E.max Press"));
                var zircMono = services.First(s => s.NameEn.Contains("Zirconia Monolithic"));
                var zircLayer = services.First(s => s.NameEn.Contains("Zirconia Layered"));
                var veneer = services.First(s => s.NameEn.Contains("Veneer"));
                var implant = services.First(s => s.NameEn.Contains("Implant"));

                var dr1 = await doctorSvc.CreateAsync(new UpsertDoctorRequest(
                    "د. أحمد محمود", Phone: "01099887766",
                    InitialClinicName: "عيادة سمارت سمايل — فرع مدينة نصر", InitialClinicGovernorate: "القاهرة",
                    InitialClinicCity: "مدينة نصر", InitialClinicAddress: "18 شارع مكرم عبيد، مدينة نصر"));
                await doctorSvc.AddClinicAsync(dr1.Id, new UpsertDoctorClinicRequest(
                    "عيادة سمارت سمايل — فرع التجمع الخامس", "القاهرة", "التجمع الخامس", "شارع التسعين الشمالي، مبنى CMC"));
                await doctorSvc.SetPriceListAsync(dr1.Id, new SetDoctorPricesRequest([new(emax.Id, 2000m), new(zircMono.Id, 1300m)]));

                var dr2 = await doctorSvc.CreateAsync(new UpsertDoctorRequest(
                    "د. سارة عبد الرحمن", Phone: "01122334455",
                    InitialClinicName: "عيادة دنتال لاين — المعادي", InitialClinicGovernorate: "القاهرة",
                    InitialClinicCity: "المعادي", InitialClinicAddress: "شارع 9 بجوار محطة المعادي"));

                var dr3 = await doctorSvc.CreateAsync(new UpsertDoctorRequest(
                    "د. كريم حسن", Phone: "01255443322",
                    InitialClinicName: "مركز زايد للأسنان", InitialClinicGovernorate: "الجيزة",
                    InitialClinicCity: "الشيخ زايد", InitialClinicAddress: "الحي الرابع، المجاورة الثانية"));

                var c1 = await caseSvc.CreateAsync(new CreateCaseRequest(
                    dr1.Id, dr1.Clinics.First().Id, "محمد طارق",
                    ImpressionMode.IntraoralDigitalScan, DeliveryMethod.LabCourier, "18 مكرم عبيد، مدينة نصر",
                    DateTimeOffset.UtcNow.AddDays(1), true, false, "حواف دقيقة + درجة شفافية عالية", 0m, 2000m,
                    [new CaseItemInput(veneer.Id, "13, 12, 11, 21, 22, 23", "BL2")]));
                await caseSvc.UpdateStageAsync(c1.Id, c1.Stages[0].Id, new UpdateCaseStageRequest(StageStatus.Completed));
                await caseSvc.UpdateStageAsync(c1.Id, c1.Stages[1].Id, new UpdateCaseStageRequest(StageStatus.Completed));
                await caseSvc.UpdateStageAsync(c1.Id, c1.Stages[2].Id, new UpdateCaseStageRequest(StageStatus.InProgress));

                var c2 = await caseSvc.CreateAsync(new CreateCaseRequest(
                    dr1.Id, dr1.Clinics.First().Id, "سلمى خالد",
                    ImpressionMode.IntraoralDigitalScan, DeliveryMethod.LabCourier, "18 مكرم عبيد، مدينة نصر",
                    DateTimeOffset.UtcNow.AddDays(3), false, false, "نقاط تماس محكمة", 0m, 0m,
                    [new CaseItemInput(emax.Id, "11, 12, 21", "A1")]));

                var c3 = await caseSvc.CreateAsync(new CreateCaseRequest(
                    dr2.Id, dr2.Clinics.First().Id, "مريم عادل",
                    ImpressionMode.SiliconeImpression, DeliveryMethod.LabCourier, "شارع 9، المعادي",
                    DateTimeOffset.UtcNow.AddDays(2), false, false, "تأكد من الإطباق", 0m, 0m,
                    [new CaseItemInput(zircLayer.Id, "14, 15, 16", "A2")]));
                await caseSvc.UpdateStageAsync(c3.Id, c3.Stages[0].Id, new UpdateCaseStageRequest(StageStatus.Completed));
                await caseSvc.UpdateStageAsync(c3.Id, c3.Stages[1].Id, new UpdateCaseStageRequest(StageStatus.InProgress));

                var c4 = await caseSvc.CreateAsync(new CreateCaseRequest(
                    dr3.Id, dr3.Clinics.First().Id, "يوسف شريف",
                    ImpressionMode.IntraoralDigitalScan, DeliveryMethod.LabCourier, "الشيخ زايد",
                    DateTimeOffset.UtcNow.AddDays(-1), true, false, "زرعة Straumann", 0m, 0m,
                    [new CaseItemInput(implant.Id, "46, 47", "A3")]));

                var c5 = await caseSvc.CreateAsync(new CreateCaseRequest(
                    dr2.Id, dr2.Clinics.First().Id, "عمر حسام",
                    ImpressionMode.GypsumCast, DeliveryMethod.LabCourier, "شارع 9، المعادي",
                    DateTimeOffset.UtcNow.AddDays(-2), false, false, "تم التسليم", 0m, 0m,
                    [new CaseItemInput(zircMono.Id, "24, 25, 26", "A2")]));
                await caseSvc.MarkDeliveredAsync(c5.Id, "تم التسليم للعيادة");

                await invSvc.IssueSingleCaseAsync(new IssueSingleCaseInvoiceRequest(c5.Id, Notes: "فاتورة حالة منتهية"));
                await invSvc.IssueSingleCaseAsync(new IssueSingleCaseInvoiceRequest(c1.Id, Notes: "فاتورة فينير إيماكس"));
                await paySvc.RecordAsync(new RecordPaymentRequest(dr1.Id, 8000m, PaymentMethod.InstaPay, ReferenceNumber: "IPN-88412", Notes: "دفعة على الحساب"));
                await paySvc.RecordAsync(new RecordPaymentRequest(dr2.Id, 4200m, PaymentMethod.Cash, Notes: "سداد نقدي كامل"));
                await expSvc.CreateAsync(new UpsertExpenseRequest(ExpenseCategory.Salaries, "فريق الفنيين", "دفعة عمولات أسبوعية", 3200m, PaymentMethod.Cash));
            }
        }
        else
        {
            lab1Id = existingLab1Owner.TenantId!.Value;
        }

        // 2b. Ensure Lab 1 has Supervisor, Specialty Technicians, and Warehouse Materials (strictly scoped to lab1Id!)
        using (tenantContext.BeginScope(lab1Id, isPlatformAdmin: false))
        {
            var staffSvc = scope.ServiceProvider.GetRequiredService<IStaffService>();
            var invSvc = scope.ServiceProvider.GetRequiredService<IInventoryService>();
            var caseSvc = scope.ServiceProvider.GetRequiredService<ICaseService>();

            if (await userManager.FindByEmailAsync("supervisor@nilelab.eg") is null)
            {
                await staffSvc.CreateAsync(new CreateStaffMemberRequest(
                    FullName: "أ. حسن مشرف الإنتاج",
                    Email: "supervisor@nilelab.eg",
                    Phone: "01022334411",
                    Password: "DentErp@123",
                    Role: AppRoles.Supervisor,
                    CanViewPrices: false,
                    SpecialtyLabel: "مسئول توزيع الحالات"));
            }

            AppUser? porcelainTech = await userManager.FindByEmailAsync("porcelain@nilelab.eg");
            if (porcelainTech is null)
            {
                var dto = await staffSvc.CreateAsync(new CreateStaffMemberRequest(
                    FullName: "م. إسلام — فني بورسلين وإيماكس",
                    Email: "porcelain@nilelab.eg",
                    Phone: "01055667788",
                    Password: "DentErp@123",
                    Role: AppRoles.Technician,
                    CanViewPrices: false,
                    SpecialtyLabel: "فني بورسلين / إيماكس",
                    AllowedStagesCsv: "Layering,Glazing",
                    AllowedCategoriesCsv: "بورسلين,إيماكس,فينير,تجميل"));
                porcelainTech = await userManager.FindByIdAsync(dto.Id.ToString());
            }

            AppUser? cadCamTech = await userManager.FindByEmailAsync("cadcam@nilelab.eg");
            if (cadCamTech is null)
            {
                var dto = await staffSvc.CreateAsync(new CreateStaffMemberRequest(
                    FullName: "م. عمر — فني CAD/CAM زيركون",
                    Email: "cadcam@nilelab.eg",
                    Phone: "01144556677",
                    Password: "DentErp@123",
                    Role: AppRoles.Technician,
                    CanViewPrices: false,
                    SpecialtyLabel: "فني تصميم وتفريز CAD/CAM",
                    AllowedStagesCsv: "Design,Milling",
                    AllowedCategoriesCsv: "زيركون,تركيبات ثابتة,زراعة"));
                cadCamTech = await userManager.FindByIdAsync(dto.Id.ToString());
            }

            // Assign existing unassigned stages on active Lab 1 cases so technicians immediately have scoped work
            if (porcelainTech is not null && cadCamTech is not null)
            {
                var activeStages = await db.CaseStages
                    .Include(s => s.Case).ThenInclude(c => c!.Items)
                    .Where(s => s.AssignedTechnicianId == null && s.Status != StageStatus.Completed)
                    .ToListAsync();

                foreach (var st in activeStages)
                {
                    if (st.Stage is ProductionStage.Layering or ProductionStage.Glazing)
                    {
                        await caseSvc.AssignStageAsync(st.CaseId, st.Id, new AssignStageRequest(porcelainTech.Id));
                    }
                    else if (st.Stage is ProductionStage.Design or ProductionStage.Milling)
                    {
                        await caseSvc.AssignStageAsync(st.CaseId, st.Id, new AssignStageRequest(cadCamTech.Id));
                    }
                }
            }

            // Ensure Dr. Ahmed Mahmoud has a 2nd branch even on existing dev DB
            var drAhmed = await db.Doctors.Include(d => d.Clinics).FirstOrDefaultAsync(d => d.FullNameAr.Contains("أحمد محمود"));
            if (drAhmed is not null && drAhmed.Clinics.Count < 2)
            {
                var docSvc = scope.ServiceProvider.GetRequiredService<IDoctorService>();
                await docSvc.AddClinicAsync(drAhmed.Id, new UpsertDoctorClinicRequest(
                    "عيادة سمارت سمايل — فرع التجمع الخامس", "القاهرة", "التجمع الخامس", "شارع التسعين الشمالي، مبنى CMC"));
            }

            // Seed realistic Warehouse Materials, Suppliers & Purchases (Paid + Credit Debt) if empty
            if (!await db.Suppliers.AnyAsync())
            {
                var supIvoclar = await invSvc.UpsertSupplierAsync(null, new UpsertSupplierRequest(
                    "شركة إيفوكلار مصر (Ivoclar Egypt)", "01001112233", "مصر الجديدة، القاهرة", "مورد قوالب إيماكس وبلوكات زيركون"));
                var supVita = await invSvc.UpsertSupplierAsync(null, new UpsertSupplierRequest(
                    "شركة فيتا للخامات (VITA Cairo)", "01113334455", "المهندسين، الجيزة", "مورد بودرة بورسلين وجليز"));

                await invSvc.RecordPurchaseAsync(new RecordMaterialPurchaseRequest(
                    SupplierId: supIvoclar.Id,
                    SupplierName: supIvoclar.Name,
                    SupplierPhone: supIvoclar.Phone,
                    PurchaseDateUtc: DateTimeOffset.UtcNow.AddDays(-4),
                    SupplierInvoiceRef: "IVO-2026-881",
                    PaidAmount: 5000m,
                    PaymentMethod: PaymentMethod.BankTransfer,
                    Notes: "دفعة مقدمة والباقي آجل 30 يوم",
                    Lines:
                    [
                        new(null, "قرص زيركون Multilayer 98mm A2", "خامات زيركون", "قرص", 4m, 1450m, "A2 · 16mm", "B-2026-Z1"),
                        new(null, "قوالب إيماكس بريس IPS e.max HT BL2", "خامات إيماكس", "علبة (5 قطع)", 2m, 1900m, "HT BL2", "B-2026-E4"),
                    ]));

                await invSvc.RecordPurchaseAsync(new RecordMaterialPurchaseRequest(
                    SupplierId: supVita.Id,
                    SupplierName: supVita.Name,
                    SupplierPhone: supVita.Phone,
                    PurchaseDateUtc: DateTimeOffset.UtcNow.AddDays(-2),
                    SupplierInvoiceRef: "VITA-412",
                    PaidAmount: 2600m,
                    PaymentMethod: PaymentMethod.Cash,
                    Notes: "سداد نقدي بالكامل",
                    Lines:
                    [
                        new(null, "بودرة بورسلين VITA VM9 Dentin A2", "بورسلين وجليز", "عبوة 50g", 2m, 1300m, "A2", "V-991"),
                    ]));
            }
        }

        // 3. Seed Demo Lab 2: Cairo Precision Lab (isolated tenant for testing multi-tenancy!)
        if (await userManager.FindByEmailAsync("owner@cairolab.eg") is null)
        {
            var lab2 = await onboarding.ProvisionLabAsync(new CreateLabTenantRequest(
                LabNameAr: "معمل القاهرة الدقيق CAD/CAM",
                LabNameEn: "Cairo Precision CAD/CAM Lab",
                Governorate: "الجيزة",
                City: "المهندسين",
                Address: "15 شارع جامعة الدول العربية، المهندسين",
                PhonePrimary: "01199001122",
                OwnerFullName: "د. طارق الشريف",
                OwnerEmail: "owner@cairolab.eg",
                OwnerPassword: "DentErp@123"));

            using (tenantContext.BeginScope(lab2.Id, isPlatformAdmin: true))
            {
                var doctorSvc = scope.ServiceProvider.GetRequiredService<IDoctorService>();
                var caseSvc = scope.ServiceProvider.GetRequiredService<ICaseService>();
                var services = await db.LabServices.Where(s => s.IsActive).OrderBy(s => s.SortOrder).ToListAsync();
                var zirc = services.First(s => s.NameEn.Contains("Zirconia Monolithic"));

                var dr = await doctorSvc.CreateAsync(new UpsertDoctorRequest(
                    "د. وليد نبيل", Phone: "01033445566",
                    InitialClinicName: "عيادة المهندسين", InitialClinicGovernorate: "الجيزة",
                    InitialClinicCity: "المهندسين", InitialClinicAddress: "شارع شهاب، المهندسين"));

                await caseSvc.CreateAsync(new CreateCaseRequest(
                    dr.Id, dr.Clinics.First().Id, "نور الدين أشرف",
                    ImpressionMode.IntraoralDigitalScan, DeliveryMethod.LabCourier, "شارع شهاب",
                    DateTimeOffset.UtcNow.AddDays(2), false, false, "حالة معمل القاهرة فقط", 0m, 0m,
                    [new CaseItemInput(zirc.Id, "11, 21", "A1")]));
            }
        }
        // 4. Ensure all existing demo labs carry the standard 2,000 EGP/month plan & valid trial start date
        var labsToNormalize = await db.Laboratories
            .Where(l => l.MonthlySubscriptionPrice <= 0 || l.TrialStartedAtUtc == default || string.IsNullOrEmpty(l.SubscriptionPlanCode))
            .ToListAsync();
        if (labsToNormalize.Count > 0)
        {
            foreach (var l in labsToNormalize)
            {
                if (l.MonthlySubscriptionPrice <= 0) l.MonthlySubscriptionPrice = 2000m;
                if (string.IsNullOrWhiteSpace(l.SubscriptionPlanCode))
                    l.SubscriptionPlanCode = l.SubscriptionStatus == SubscriptionStatus.Trial ? SubscriptionPlanCatalog.TrialCode : SubscriptionPlanCatalog.MonthlyCode;
                if (string.IsNullOrWhiteSpace(l.SubscriptionPlan) || l.SubscriptionPlan is "Pro" or "Dent ERP Monthly")
                    l.SubscriptionPlan = SubscriptionPlanCatalog.DescribePlan(l.SubscriptionPlanCode, l.MonthlySubscriptionPrice).NameAr;
                if (l.TrialStartedAtUtc == default) l.TrialStartedAtUtc = l.CreatedAtUtc;
            }
            await db.SaveChangesAsync();
        }

        // 5. Seed Platform Control Center defaults (Promo Code, Sample Pending Payment Receipt & Active Announcement)
        using (tenantContext.BeginScope(null, isPlatformAdmin: true))
        {
            if (!await db.PromoCodes.AnyAsync())
            {
                db.PromoCodes.AddRange(
                    new PromoCode
                    {
                        Code = "WELCOME500",
                        Description = "خصم ترحيبي 500 ج.م لأول اشتراك على أي باقة",
                        DiscountType = PromoDiscountType.FixedEgp,
                        DiscountValue = 500m,
                        ApplicablePlanCode = null,
                        MaxRedemptions = 100,
                        UsedCount = 0,
                        ExpiresAtUtc = DateTimeOffset.UtcNow.AddMonths(6),
                        IsActive = true,
                        CreatedByName = "صاحب المشروع (CEO)",
                    },
                    new PromoCode
                    {
                        Code = "ANNUAL10",
                        Description = "خصم إضافي 10% على الباقة السنوية",
                        DiscountType = PromoDiscountType.Percentage,
                        DiscountValue = 10m,
                        ApplicablePlanCode = SubscriptionPlanCatalog.AnnualCode,
                        MaxRedemptions = 50,
                        UsedCount = 0,
                        ExpiresAtUtc = DateTimeOffset.UtcNow.AddMonths(6),
                        IsActive = true,
                        CreatedByName = "صاحب المشروع (CEO)",
                    });
                await db.SaveChangesAsync();
            }

            if (!await db.SubscriptionPaymentReceipts.AnyAsync())
            {
                var lab2Entity = await db.Laboratories.AsNoTracking()
                    .FirstOrDefaultAsync(l => l.Email == "owner@cairolab.eg")
                    ?? await db.Laboratories.AsNoTracking().OrderByDescending(l => l.CreatedAtUtc).FirstOrDefaultAsync();
                if (lab2Entity is not null)
                {
                    var owner2 = !string.IsNullOrWhiteSpace(lab2Entity.Email)
                        ? await userManager.FindByEmailAsync(lab2Entity.Email)
                        : null;
                    db.SubscriptionPaymentReceipts.Add(new SubscriptionPaymentReceipt
                    {
                        TenantId = lab2Entity.Id,
                        LabNameAr = lab2Entity.NameAr,
                        SubmittedByUserId = owner2?.Id ?? Guid.Empty,
                        SubmittedByName = owner2?.FullName ?? "مدير المعمل",
                        PlanCode = SubscriptionPlanCatalog.SemiAnnualCode,
                        PlanNameAr = "باقة 6 شهور",
                        DurationDays = 180,
                        OriginalPriceEgp = 10000m,
                        PromoCode = "WELCOME500",
                        DiscountAmountEgp = 500m,
                        FinalAmountEgp = 9500m,
                        PaymentMethod = "InstaPay",
                        TransferReference = "IPN-9942018",
                        Notes = "تحويل إنستاباي للاشتراك في باقة الـ 6 شهور بكود الخصم الترحيبي",
                        Status = PaymentReceiptStatus.Pending,
                        CreatedAtUtc = DateTimeOffset.UtcNow.AddHours(-3),
                    });
                    await db.SaveChangesAsync();
                }
            }

            if (!await db.PlatformAnnouncements.AnyAsync())
            {
                db.PlatformAnnouncements.Add(new PlatformAnnouncement
                {
                    Title = "تحديث Dent ERP — كوبونات الخصم وإيصالات التحويل",
                    Message = "يمكنك الآن رفع صورة إيصال التحويل (InstaPay / فودافون كاش / بنك) مباشرة من نافذة الاشتراك، واستخدام كود WELCOME500 لخصم 500 ج.م.",
                    Severity = "Info",
                    TargetTenantId = null,
                    IsActive = true,
                    ExpiresAtUtc = DateTimeOffset.UtcNow.AddDays(30),
                    CreatedByName = "صاحب المشروع (CEO)",
                });
                await db.SaveChangesAsync();
            }

            // 5b. Seed Company Payment Channels (InstaPay / Vodafone Cash / Bank)
            if (!await db.PlatformPaymentConfigs.AnyAsync())
            {
                db.PlatformPaymentConfigs.Add(new PlatformPaymentConfig());
                await db.SaveChangesAsync();
            }

            // 5c. Ensure any seeded Pending receipt has a REAL previewable PNG image file attached!
            var fileStorage = scope.ServiceProvider.GetRequiredService<IFileStorageService>();
            var receiptsMissingFile = await db.SubscriptionPaymentReceipts
                .Where(r => r.Status == PaymentReceiptStatus.Pending && (r.ReceiptStorageKey == null || r.ReceiptStorageKey == ""))
                .ToListAsync();
            if (receiptsMissingFile.Count > 0)
            {
                using var qrGen = new QRCoder.QRCodeGenerator();
                using var qrData = qrGen.CreateQrCode("DENTERP-INSTAPAY-RECEIPT:IPN-9942018:9500EGP", QRCoder.QRCodeGenerator.ECCLevel.M);
                var pngBytes = new QRCoder.PngByteQRCode(qrData).GetGraphic(8);
                foreach (var r in receiptsMissingFile)
                {
                    using var ms = new MemoryStream(pngBytes);
                    var stored = await fileStorage.SaveAsync(r.TenantId, ".png", ms);
                    r.ReceiptStorageKey = stored.StorageKey;
                    r.ReceiptFileName = $"instapay-{r.TransferReference}.png";
                    r.ReceiptContentType = "image/png";
                }
                await db.SaveChangesAsync();
            }

            // 5d. Ensure at least 1 Pending Grace Request exists for live CEO/Admin review
            if (!await db.SubscriptionGraceRequests.AnyAsync(g => g.Status == GraceRequestStatus.Pending))
            {
                var lab2ForGrace = await db.Laboratories.AsNoTracking()
                    .FirstOrDefaultAsync(l => l.Email == "owner@cairolab.eg");
                if (lab2ForGrace is not null)
                {
                    var o2 = await userManager.FindByEmailAsync("owner@cairolab.eg");
                    db.SubscriptionGraceRequests.Add(new SubscriptionGraceRequest
                    {
                        TenantId = lab2ForGrace.Id,
                        LabNameAr = lab2ForGrace.NameAr,
                        RequestedByUserId = o2?.Id ?? Guid.Empty,
                        RequestedByName = o2?.FullName ?? "د. طارق الشريف",
                        BillingCycleNumber = lab2ForGrace.BillingCycleNumber,
                        RequestedDays = 5,
                        Reason = "بانتظار تحصيل مستحقات العيادات وسيتم تحويل اشتراك الـ 6 شهور خلال 5 أيام.",
                        Status = GraceRequestStatus.Pending,
                    });
                    await db.SaveChangesAsync();
                }
            }

            // 5e. Seed 1 realistic Support Ticket from Lab 1 if empty
            if (!await db.SupportTickets.AnyAsync())
            {
                var lab1Entity = await db.Laboratories.AsNoTracking().FirstOrDefaultAsync(l => l.Id == lab1Id);
                var owner1 = await userManager.FindByEmailAsync("owner@nilelab.eg");
                if (lab1Entity is not null)
                {
                    db.SupportTickets.Add(new SupportTicket
                    {
                        TicketNumber = $"TKT-{DateTimeOffset.UtcNow:yyyyMM}-0001",
                        TenantId = lab1Entity.Id,
                        LabNameAr = lab1Entity.NameAr,
                        CreatedByUserId = owner1?.Id ?? Guid.Empty,
                        CreatedByName = owner1?.FullName ?? "م. كريم منصور",
                        CreatedByPhone = lab1Entity.PhonePrimary,
                        Category = "Technical",
                        Priority = SupportTicketPriority.High,
                        Subject = "استفسار حول ربط طابعة الباركود الحرارية بتذكرة المعمل A5",
                        Description = "السلام عليكم، نحتاج مساعدة الدعم الفني لضبط مقاسات الطباعة السريعة لتذكرة المعمل A5 داخل غرفة الاستلام.",
                        Status = SupportTicketStatus.Open,
                    });
                    await db.SaveChangesAsync();
                }
            }

            // 5f. Seed initial Platform Notifications if empty
            if (!await db.AppNotifications.AnyAsync(n => n.TenantId == null))
            {
                db.AppNotifications.AddRange(
                    new AppNotification
                    {
                        TenantId = null,
                        TargetRole = "PlatformTeam",
                        Category = "Billing",
                        Severity = "Urgent",
                        TitleAr = "إيصال تحويل بانتظار المراجعة — معمل القاهرة الدقيق",
                        BodyAr = "تم رفع إيصال InstaPay رقم IPN-9942018 بمبلغ 9,500 ج.م (باقة 6 شهور).",
                        ActionRoute = "platform-receipts",
                    },
                    new AppNotification
                    {
                        TenantId = null,
                        TargetRole = "PlatformTeam",
                        Category = "Grace",
                        Severity = "Warning",
                        TitleAr = "طلب مهلة جديد (5 أيام) — معمل القاهرة الدقيق",
                        BodyAr = "طلب المعمل مهلة دفع لمدة 5 أيام بانتظار قرار الإدارة.",
                        ActionRoute = "platform-grace",
                    },
                    new AppNotification
                    {
                        TenantId = null,
                        TargetRole = "PlatformTeam",
                        Category = "Support",
                        Severity = "Info",
                        TitleAr = "تذكرة دعم فني جديدة — معمل النيل الرقمي",
                        BodyAr = "استفسار حول ربط طابعة الباركود بتذكرة المعمل A5.",
                        ActionRoute = "platform-tickets",
                    });
                await db.SaveChangesAsync();
            }
        }

        // 5g. Ensure Lab 1 has at least 1 Remake case assigned to porcelain@nilelab.eg so technicians immediately see Remakes!
        using (tenantContext.BeginScope(lab1Id, isPlatformAdmin: false))
        {
            var hasRemake = await db.DentalCases.AnyAsync(c => c.ParentCaseId != null || c.Status == CaseStatus.Remake);
            var porcelainUser = await userManager.FindByEmailAsync("porcelain@nilelab.eg");
            if (!hasRemake && porcelainUser is not null)
            {
                var firstCase = await db.DentalCases.OrderBy(c => c.CreatedAtUtc).FirstOrDefaultAsync();
                if (firstCase is not null)
                {
                    var caseSvc = scope.ServiceProvider.GetRequiredService<ICaseService>();
                    await caseSvc.CreateRemakeAsync(firstCase.Id, new CreateRemakeRequest(
                        Reason: "تعديل شفافية الحافة القاطعة للبورسلين (A1)",
                        FaultParty: RemakeFaultParty.LabFault,
                        DueDateUtc: DateTimeOffset.UtcNow.AddDays(2),
                        Notes: "أولوية قصوى — إعادة طبقة البورسلين والجليز",
                        ResponsibleTechnicianId: porcelainUser.Id,
                        ReassignToTechnicianId: porcelainUser.Id));
                }
            }

            // Seed technician compensation profiles for Lab 1 so Commissions & Quality view shows immediate live data
            var cadUser = await userManager.FindByEmailAsync("cadcam@nilelab.eg");
            if (porcelainUser is not null && !await db.TechnicianCompensationProfiles.AnyAsync(p => p.TechnicianUserId == porcelainUser.Id))
            {
                db.TechnicianCompensationProfiles.Add(new TechnicianCompensationProfile
                {
                    TenantId = lab1Id,
                    TechnicianUserId = porcelainUser.Id,
                    PayModel = TechnicianPayModel.BaseSalaryPlusPerUnit,
                    BaseMonthlySalary = 5500m,
                    DefaultRatePerUnit = 45m,
                    RemakePenaltyModel = RemakePenaltyModel.FixedAmountPerRemake,
                    RemakePenaltyValue = 100m,
                    Notes = "راتب أساسي + 45 ج.م للوحدة — خصم 100 ج.م على إعادة خطأ المعمل",
                });
            }
            if (cadUser is not null && !await db.TechnicianCompensationProfiles.AnyAsync(p => p.TechnicianUserId == cadUser.Id))
            {
                db.TechnicianCompensationProfiles.Add(new TechnicianCompensationProfile
                {
                    TenantId = lab1Id,
                    TechnicianUserId = cadUser.Id,
                    PayModel = TechnicianPayModel.PerUnitFixed,
                    BaseMonthlySalary = 0m,
                    DefaultRatePerUnit = 55m,
                    RemakePenaltyModel = RemakePenaltyModel.DeductUnitCommission,
                    RemakePenaltyValue = 0m,
                    Notes = "محاسبة بالوحدة 55 ج.م للوحدة CAD/CAM",
                });
            }
            await db.SaveChangesAsync();
        }

        // Backfill NormalizedPhonePrimary & verification flags ONLY on seeded labs that actually need it
        // (never real/self-registered labs: those must go through verification, and touching them here
        // races with their own live requests)
        string[] seededOwnerEmails = ["owner@nilelab.eg", "owner@cairolab.eg"];
        var seededLabIds = await userManager.Users
            .Where(u => u.TenantId != null && u.Email != null && seededOwnerEmails.Contains(u.Email))
            .Select(u => u.TenantId!.Value)
            .ToListAsync();
        var labsToPatch = await db.Laboratories
            .Where(l => seededLabIds.Contains(l.Id))
            .Where(l => l.NormalizedPhonePrimary == null || l.TermsAcceptedAtUtc == null || !l.IsPhoneVerified)
            .ToListAsync();
        if (labsToPatch.Count > 0)
        {
            var usedPhones = await db.Laboratories
                .Where(l => l.NormalizedPhonePrimary != null)
                .Select(l => l.NormalizedPhonePrimary!)
                .ToHashSetAsync();
            foreach (var l in labsToPatch)
            {
                if (string.IsNullOrEmpty(l.NormalizedPhonePrimary))
                {
                    var norm = EgyptianPhoneNormalizer.TryNormalize(l.PhonePrimary);
                    if (!string.IsNullOrEmpty(norm) && usedPhones.Add(norm))
                        l.NormalizedPhonePrimary = norm;
                }
                if (!l.TermsAcceptedAtUtc.HasValue)
                {
                    l.TermsAcceptedAtUtc = l.CreatedAtUtc;
                    l.TermsVersion = "2026-12-v1";
                }
                l.IsPhoneVerified = true;
                l.IsEmailVerified = true;
            }
            try
            {
                await db.SaveChangesAsync();
            }
            catch (DbUpdateConcurrencyException)
            {
                // Best-effort dev backfill: a lab changed under us (e.g. another host or a live request
                // touched it). Skip it; the next startup patches whatever still needs it.
            }
        }
    }
}
