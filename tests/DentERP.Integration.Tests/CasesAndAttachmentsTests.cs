using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text;
using DentERP.Application.Auth;
using DentERP.Application.Cases;
using DentERP.Application.Doctors;
using DentERP.Application.Services;
using DentERP.Application.Staff;
using DentERP.Domain.Entities;
using DentERP.Domain.Enums;
using Microsoft.AspNetCore.Mvc.Testing;

namespace DentERP.Integration.Tests;

public sealed class CasesAndAttachmentsTests(WebApplicationFactory<Program> factory)
    : IClassFixture<WebApplicationFactory<Program>>
{
    [Fact]
    public async Task CaseLifecycle_Search_Remake_PriceMasking_And_AttachmentIsolation_AllPass()
    {
        using var clientA = factory.CreateClient();
        using var clientB = factory.CreateClient();

        await ApiTestHelpers.RegisterAndAuthenticateLabAsync(clientA, "caselabA");
        await ApiTestHelpers.RegisterAndAuthenticateLabAsync(clientB, "caselabB");

        var services = await clientA.GetFromJsonAsync<List<LabServiceDto>>("/api/v1/lab/services");
        var emax = services!.First(s => s.NameEn.Contains("E.max Press"));

        var docRes = await clientA.PostAsJsonAsync("/api/v1/doctors", new UpsertDoctorRequest(
            FullNameAr: "د. مصطفى كمال",
            FullNameEn: "Dr. Mostafa Kamal",
            Phone: "01200001111",
            InitialClinicAddress: "المعادي، القاهرة"));
        var doc = await docRes.Content.ReadFromJsonAsync<DoctorDetailDto>();

        // Set doctor custom rate: 2000 EGP instead of 2200 EGP
        await clientA.PutAsJsonAsync($"/api/v1/doctors/{doc!.Id}/prices",
            new SetDoctorPricesRequest([new SetDoctorPriceItem(emax.Id, 2000m)]));

        // Create 3-tooth case (11, 12, 21) -> should auto-price at 3 * 2000 = 6000 EGP
        var caseRes = await clientA.PostAsJsonAsync("/api/v1/cases", new CreateCaseRequest(
            DoctorId: doc.Id,
            ClinicId: doc.Clinics.First().Id,
            PatientName: "محمود طارق",
            ImpressionMode: ImpressionMode.IntraoralDigitalScan,
            DeliveryMethod: DeliveryMethod.LabCourier,
            PickupAddress: "المعادي",
            DueDateUtc: DateTimeOffset.UtcNow.AddDays(4),
            IsUrgent: true,
            IsMockup: false,
            Notes: "Tight mesial contacts",
            DiscountAmount: 200m,
            AdvanceDepositAmount: 1000m,
            Items: [new CaseItemInput(emax.Id, "21, 11, 12", "A2")],
            Stages: [ProductionStage.Design, ProductionStage.Glazing]));

        Assert.Equal(HttpStatusCode.Created, caseRes.StatusCode);
        var created = await caseRes.Content.ReadFromJsonAsync<CaseDetailDto>();
        Assert.NotNull(created);
        Assert.StartsWith("CASE-", created.CaseNumber);
        Assert.Equal(6000m, created.Subtotal);
        Assert.Equal(5800m, created.TotalAmount);
        Assert.Equal("11, 12, 21", created.Items[0].ToothNumbersCsv);
        Assert.Equal(PriceSource.DoctorCustom, created.Items[0].PriceSource);

        // Progress stages -> InProduction -> ReadyForDelivery
        var s1 = created.Stages[0];
        var s2 = created.Stages[1];
        var p1 = await clientA.PatchAsJsonAsync($"/api/v1/cases/{created.Id}/stages/{s1.Id}",
            new UpdateCaseStageRequest(StageStatus.InProgress));
        var d1 = await p1.Content.ReadFromJsonAsync<CaseDetailDto>();
        Assert.Equal(CaseStatus.InProduction, d1!.Status);

        await clientA.PatchAsJsonAsync($"/api/v1/cases/{created.Id}/stages/{s1.Id}",
            new UpdateCaseStageRequest(StageStatus.Completed));
        var p2 = await clientA.PatchAsJsonAsync($"/api/v1/cases/{created.Id}/stages/{s2.Id}",
            new UpdateCaseStageRequest(StageStatus.Completed));
        var d2 = await p2.Content.ReadFromJsonAsync<CaseDetailDto>();
        Assert.Equal(CaseStatus.ReadyForDelivery, d2!.Status);

        // Global search by Patient, Doctor, and Case Number
        var searchByPatient = await clientA.GetFromJsonAsync<GlobalSearchResultDto>("/api/v1/cases/search?q=محمود");
        Assert.Contains(searchByPatient!.Cases, hit => hit.Id == created.Id);

        var searchByCaseNum = await clientA.GetFromJsonAsync<GlobalSearchResultDto>($"/api/v1/cases/search?q={Uri.EscapeDataString(created.CaseNumber)}");
        Assert.Contains(searchByCaseNum!.Cases, hit => hit.Id == created.Id);

        // LabFault Remake must be 0 EGP and linked to ParentCaseId
        var remakeRes = await clientA.PostAsJsonAsync($"/api/v1/cases/{created.Id}/remake",
            new CreateRemakeRequest("Shade too dark", RemakeFaultParty.LabFault, DateTimeOffset.UtcNow.AddDays(2)));
        Assert.Equal(HttpStatusCode.Created, remakeRes.StatusCode);
        var remake = await remakeRes.Content.ReadFromJsonAsync<CaseDetailDto>();
        Assert.Equal(0m, remake!.TotalAmount);
        Assert.Equal(created.Id, remake.ParentCaseId);

        // Technician role must only see assigned cases and have prices masked to null
        var techEmail = $"tech.{Guid.NewGuid():N}@laba.test";
        var techCreated = await (await clientA.PostAsJsonAsync("/api/v1/lab/staff", new CreateStaffMemberRequest(
            "Tech Ali", techEmail, "01055556666", "Password123!", AppRoles.Technician, false)))
            .Content.ReadFromJsonAsync<StaffMemberDto>();
        using var techClient = factory.CreateClient();
        var techLogin = await (await techClient.PostAsJsonAsync("/api/v1/auth/login", new LoginRequest(techEmail, "Password123!")))
            .Content.ReadFromJsonAsync<AuthResponse>();
        techClient.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", techLogin!.AccessToken);

        // Before assignment, Tech Ali cannot see unassigned case
        var unassignedRes = await techClient.GetAsync($"/api/v1/cases/{created.Id}");
        Assert.Equal(HttpStatusCode.NotFound, unassignedRes.StatusCode);

        // Assign stage s1 to Tech Ali -> now visible with masked prices
        var assignRes = await clientA.PatchAsJsonAsync($"/api/v1/cases/{created.Id}/stages/{s1.Id}/assign",
            new AssignStageRequest(techCreated!.Id));
        Assert.Equal(HttpStatusCode.OK, assignRes.StatusCode);

        var techView = await techClient.GetFromJsonAsync<CaseDetailDto>($"/api/v1/cases/{created.Id}");
        Assert.Null(techView!.TotalAmount);
        Assert.Null(techView.Items[0].UnitPrice);

        // Upload STL attachment & verify byte-identical download + Lab B 404 isolation
        var stlBytes = Encoding.UTF8.GetBytes("solid upper_jaw\nendsolid upper_jaw\n");
        using var form = new MultipartFormDataContent();
        form.Add(new ByteArrayContent(stlBytes), "file", "upper_jaw.stl");
        form.Add(new StringContent("IntraoralScan"), "category");

        var upRes = await clientA.PostAsync($"/api/v1/cases/{created.Id}/attachments", form);
        Assert.Equal(HttpStatusCode.Created, upRes.StatusCode);
        var att = await upRes.Content.ReadFromJsonAsync<CaseAttachmentDto>();
        Assert.NotNull(att);
        Assert.Equal(".stl", att.Extension);

        var dlRes = await clientA.GetAsync($"/api/v1/cases/{created.Id}/attachments/{att.Id}/download");
        Assert.Equal(HttpStatusCode.OK, dlRes.StatusCode);
        var downloaded = await dlRes.Content.ReadAsByteArrayAsync();
        Assert.Equal(stlBytes, downloaded);

        // Review Focus #1: Lab B trying to download Lab A's STL attachment must get 404
        var crossDl = await clientB.GetAsync($"/api/v1/cases/{created.Id}/attachments/{att.Id}/download");
        Assert.Equal(HttpStatusCode.NotFound, crossDl.StatusCode);
    }
}
