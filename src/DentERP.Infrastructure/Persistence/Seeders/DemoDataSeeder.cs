using DentERP.Application.Abstractions;
using DentERP.Application.Accounting;
using DentERP.Application.Cases;
using DentERP.Application.Doctors;
using DentERP.Application.Invoices;
using DentERP.Application.LabProfile;
using DentERP.Application.Tenants;
using DentERP.Domain.Entities;
using DentERP.Domain.Enums;
using DentERP.Infrastructure.Identity;
using DentERP.Infrastructure.Persistence;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace DentERP.Infrastructure.Persistence.Seeders;

/// <summary>Seeds realistic Egyptian demo laboratories in Development so the owner can test multi-tenancy live on localhost.</summary>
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

        // 1. Seed Platform SuperAdmin
        const string adminEmail = "admin@denterp.eg";
        if (await userManager.FindByEmailAsync(adminEmail) is null)
        {
            await userManager.CreateAsync(new AppUser
            {
                UserName = adminEmail,
                Email = adminEmail,
                FullName = "Dent ERP Super Admin",
                Role = AppRoles.PlatformAdmin,
                CanViewPrices = true,
                EmailConfirmed = true,
                IsActive = true,
            }, "Admin@12345");
        }

        // 2. Seed Demo Lab 1: Nile Digital Dental Lab (Cairo)
        if (await userManager.FindByEmailAsync("owner@nilelab.eg") is null)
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
                    EtaActivityCode: "8690",
                    EtaBranchCode: "0",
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
                    "د. أحمد محمود", "Dr. Ahmed Mahmoud", "01099887766",
                    InitialClinicName: "عيادة سمارت سمايل", InitialClinicGovernorate: "القاهرة",
                    InitialClinicCity: "مدينة نصر", InitialClinicAddress: "18 شارع مكرم عبيد، مدينة نصر"));
                await doctorSvc.SetPriceListAsync(dr1.Id, new SetDoctorPricesRequest([new(emax.Id, 2000m), new(zircMono.Id, 1300m)]));

                var dr2 = await doctorSvc.CreateAsync(new UpsertDoctorRequest(
                    "د. سارة عبد الرحمن", "Dr. Sara Abdelrahman", "01122334455",
                    InitialClinicName: "عيادة دنتال لاين", InitialClinicGovernorate: "القاهرة",
                    InitialClinicCity: "المعادي", InitialClinicAddress: "شارع 9 بجوار محطة المعادي"));

                var dr3 = await doctorSvc.CreateAsync(new UpsertDoctorRequest(
                    "د. كريم حسن", "Dr. Karim Hassan", "01255443322",
                    InitialClinicName: "مركز زايد للأسنان", InitialClinicGovernorate: "الجيزة",
                    InitialClinicCity: "الشيخ زايد", InitialClinicAddress: "الحي الرابع، المجاورة الثانية"));

                // Seed realistic cases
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
                    ImpressionMode.IntraoralDigitalScan, DeliveryMethod.Pickup, "الشيخ زايد",
                    DateTimeOffset.UtcNow.AddDays(-1), true, false, "زرعة Straumann", 0m, 0m,
                    [new CaseItemInput(implant.Id, "46, 47", "A3")]));

                var c5 = await caseSvc.CreateAsync(new CreateCaseRequest(
                    dr2.Id, dr2.Clinics.First().Id, "عمر حسام",
                    ImpressionMode.GypsumCast, DeliveryMethod.LabCourier, "شارع 9، المعادي",
                    DateTimeOffset.UtcNow.AddDays(-2), false, false, "تم التسليم", 0m, 0m,
                    [new CaseItemInput(zircMono.Id, "24, 25, 26", "A2")]));
                await caseSvc.MarkDeliveredAsync(c5.Id, "تم التسليم للعيادة");

                // Issue sample consolidated & single invoices + payment + expenses
                await invSvc.IssueSingleCaseAsync(new IssueSingleCaseInvoiceRequest(c5.Id, Notes: "فاتورة حالة منتهية"));
                await invSvc.IssueSingleCaseAsync(new IssueSingleCaseInvoiceRequest(c1.Id, Notes: "فاتورة فينير إيماكس"));
                await paySvc.RecordAsync(new RecordPaymentRequest(dr1.Id, 8000m, PaymentMethod.InstaPay, ReferenceNumber: "IPN-88412", Notes: "دفعة على الحساب"));
                await paySvc.RecordAsync(new RecordPaymentRequest(dr2.Id, 4200m, PaymentMethod.Cash, Notes: "سداد نقدي كامل"));
                await expSvc.CreateAsync(new UpsertExpenseRequest(ExpenseCategory.Materials, "Ivoclar Egypt", "قوالب إيماكس وبلوكات زيركون 98mm", 4800m, PaymentMethod.BankTransfer));
                await expSvc.CreateAsync(new UpsertExpenseRequest(ExpenseCategory.Salaries, "فريق الفنيين", "دفعة عمولات أسبوعية", 3200m, PaymentMethod.Cash));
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
                    "د. وليد نبيل", "Dr. Walid Nabil", "01033445566",
                    InitialClinicName: "عيادة المهندسين", InitialClinicGovernorate: "الجيزة",
                    InitialClinicCity: "المهندسين", InitialClinicAddress: "شارع شهاب، المهندسين"));

                await caseSvc.CreateAsync(new CreateCaseRequest(
                    dr.Id, dr.Clinics.First().Id, "نور الدين أشرف",
                    ImpressionMode.IntraoralDigitalScan, DeliveryMethod.LabCourier, "شارع شهاب",
                    DateTimeOffset.UtcNow.AddDays(2), false, false, "حالة معمل القاهرة فقط", 0m, 0m,
                    [new CaseItemInput(zirc.Id, "11, 21", "A1")]));
            }
        }
    }
}
