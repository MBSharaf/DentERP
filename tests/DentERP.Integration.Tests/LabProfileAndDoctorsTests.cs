using System.Net;
using System.Net.Http.Json;
using DentERP.Application.Doctors;
using DentERP.Application.LabProfile;
using DentERP.Application.Services;
using Microsoft.AspNetCore.Mvc.Testing;

namespace DentERP.Integration.Tests;

public sealed class LabProfileAndDoctorsTests(WebApplicationFactory<Program> factory)
    : IClassFixture<WebApplicationFactory<Program>>
{
    [Fact]
    public async Task LabProfile_CustomInvoiceFields_And_14SeededServices_WorkPerTenant()
    {
        using var client = factory.CreateClient();
        await ApiTestHelpers.RegisterAndAuthenticateLabAsync(client, "profilelab");

        // 14 Egyptian dental services seeded automatically on onboarding
        var services = await client.GetFromJsonAsync<List<LabServiceDto>>("/api/v1/lab/services");
        Assert.NotNull(services);
        Assert.Equal(14, services.Count);
        Assert.Contains(services, s => s.IsMockupService);

        // Update lab profile with custom invoice fields and payment instructions
        var profile = await client.GetFromJsonAsync<LabProfileDto>("/api/v1/lab/profile");
        Assert.NotNull(profile);

        var updateRes = await client.PutAsJsonAsync("/api/v1/lab/profile", new UpdateLabProfileRequest(
            NameAr: "معمل النخبة الرقمي",
            NameEn: "Elite Digital Lab",
            TaglineAr: "دقة رقمية متناهية",
            TaglineEn: "Digital Precision",
            Governorate: "القاهرة",
            City: "مدينة نصر",
            Address: "شارع عباس العقاد 44",
            PhonePrimary: "01022223333",
            PhoneSecondary: "0224010000",
            WhatsApp: "01022223333",
            Email: "billing@elitelab.eg",
            Website: "https://elitelab.eg",
            TaxRegistrationNumber: "123456789",
            CommercialRegister: "CR-88921",
            EtaActivityCode: "8690",
            EtaBranchCode: "0",
            DefaultVatRate: 14m,
            InvoicePrefix: "ELT",
            CasePrefix: "EC",
            InvoiceFooterAr: "ضمان 5 سنوات على تركيبات الزيركون",
            InvoiceFooterEn: "5-year zirconia warranty",
            PaymentInstructions: [new PaymentInstructionItem("InstaPay", "elitelab@instapay")],
            CustomInvoiceFields: [new CustomInvoiceField("license", "ترخيص وزارة الصحة", "MOH License", "MOH-2026-91")],
            DisplayOptions: new InvoiceDisplayOptions(ShowPatientName: true, ShowTeethFdi: true, ShowShade: true)));

        Assert.Equal(HttpStatusCode.OK, updateRes.StatusCode);
        var updated = await updateRes.Content.ReadFromJsonAsync<LabProfileDto>();
        Assert.NotNull(updated);
        Assert.Equal("123456789", updated.TaxRegistrationNumber);
        Assert.Single(updated.CustomInvoiceFields);
        Assert.Single(updated.PaymentInstructions);

        // Doctor CRUD + Custom Price Override
        var docRes = await client.PostAsJsonAsync("/api/v1/doctors", new UpsertDoctorRequest(
            FullNameAr: "د. أحمد محمود",
            FullNameEn: "Dr. Ahmed Mahmoud",
            Phone: "01098765432",
            InitialClinicName: "عيادة مدينة نصر",
            InitialClinicGovernorate: "القاهرة",
            InitialClinicCity: "مدينة نصر",
            InitialClinicAddress: "مكرم عبيد 12"));
        Assert.Equal(HttpStatusCode.Created, docRes.StatusCode);
        var doc = await docRes.Content.ReadFromJsonAsync<DoctorDetailDto>();
        Assert.NotNull(doc);
        Assert.Single(doc.Clinics);

        var zirconia = services.First(s => s.NameEn.Contains("Zirconia Monolithic"));
        var priceRes = await client.PutAsJsonAsync($"/api/v1/doctors/{doc.Id}/prices",
            new SetDoctorPricesRequest([new SetDoctorPriceItem(zirconia.Id, 1250m)]));
        Assert.Equal(HttpStatusCode.OK, priceRes.StatusCode);
        var prices = await priceRes.Content.ReadFromJsonAsync<List<DoctorServicePriceDto>>();
        Assert.NotNull(prices);
        var zPrice = prices.First(p => p.LabServiceId == zirconia.Id);
        Assert.Equal(1250m, zPrice.CustomPrice);
        Assert.Equal(1250m, zPrice.EffectivePrice);
    }
}
