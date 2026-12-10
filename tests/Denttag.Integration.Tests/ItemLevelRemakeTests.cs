using System.Net;
using System.Net.Http.Json;
using Denttag.Application.Cases;
using Denttag.Application.Remakes;
using Denttag.Application.Services;
using Denttag.Domain.Entities;
using Microsoft.AspNetCore.Mvc.Testing;

namespace Denttag.Integration.Tests;

public sealed class ItemLevelRemakeTests(WebApplicationFactory<Program> factory)
    : IClassFixture<WebApplicationFactory<Program>>
{
    [Fact]
    public async Task PartialItemRemake_CustomReasons_PricingModes_And_RemakeReports_WorkEndToEnd()
    {
        using var owner = factory.CreateClient();
        await ApiTestHelpers.RegisterAndAuthenticateLabAsync(owner, "remake");

        // 1. Seeded 12 customizable remake reasons + create a custom reason
        var reasons = (await owner.GetFromJsonAsync<List<RemakeReasonOptionDto>>("/api/v1/remakes/reasons"))!;
        Assert.True(reasons.Count >= 12);

        var customReasonRes = await owner.PostAsJsonAsync("/api/v1/remakes/reasons", new UpsertRemakeReasonRequest(
            "CUSTOM_GLAZE", "مشكلة تلميع خاصة", "Custom Glaze Issue", "Problème de glaçage", true));
        Assert.Equal(HttpStatusCode.Created, customReasonRes.StatusCode);
        var customReason = (await customReasonRes.Content.ReadFromJsonAsync<RemakeReasonOptionDto>())!;

        // 2. Create a multi-tooth case: Tooth 11, 12, 14 Zirconia + Tooth 13 Veneer
        var (doctor, _) = await ApiTestHelpers.CreateDoctorAndCaseAsync(owner);
        var services = (await owner.GetFromJsonAsync<List<LabServiceDto>>("/api/v1/lab/services"))!;
        var zircSvc = services.First();
        var veneerSvc = services.Skip(1).FirstOrDefault() ?? zircSvc;

        var origRes = await owner.PostAsJsonAsync("/api/v1/cases", new CreateCaseRequest(
            doctor.Id, doctor.Clinics.First().Id, "مريض إعادة التصنيع الجزئي",
            ImpressionMode.IntraoralDigitalScan, DeliveryMethod.LabCourier, "المهندسين",
            DateTimeOffset.UtcNow.AddDays(4), false, false, "", 0m, 0m,
            [
                new CaseItemInput(zircSvc.Id, "11, 12, 14", "A2"),
                new CaseItemInput(veneerSvc.Id, "13", "A1"),
            ]));
        Assert.Equal(HttpStatusCode.Created, origRes.StatusCode);
        var origCase = (await origRes.Content.ReadFromJsonAsync<CaseDetailDto>())!;
        var zircItem = origCase.Items.First(i => i.ToothNumbersCsv.Contains("12"));

        // 3. Invalid tooth selection ("99" not in original case item) MUST fail with 400!
        var badPartial = await owner.PostAsJsonAsync($"/api/v1/cases/{origCase.Id}/advanced-remake",
            new AdvancedCreateRemakeRequest(
                RemakeScope.PartialItems,
                [new PartialRemakeItemInput(zircItem.Id, "99")],
                customReason.Id, customReason.NameEn,
                RemakeFaultParty.LabFault, RemakePaymentType.Free, 300m, 0m,
                null, null, null, null, DateTimeOffset.UtcNow.AddDays(2)));
        Assert.Equal(HttpStatusCode.BadRequest, badPartial.StatusCode);

        // 4. Partial Remake for ONLY Tooth 12 (Free Remake — Lab Fault)
        var partialRes = await owner.PostAsJsonAsync($"/api/v1/cases/{origCase.Id}/advanced-remake",
            new AdvancedCreateRemakeRequest(
                RemakeScope.PartialItems,
                [new PartialRemakeItemInput(zircItem.Id, "12", MaterialOverride: "Multilayer Zirconia HT", ShadeOverride: "A1")],
                customReason.Id, customReason.NameEn,
                RemakeFaultParty.LabFault, RemakePaymentType.Free, 350m, 0m,
                null, null, null, null, DateTimeOffset.UtcNow.AddDays(2), "Only tooth 12 margin short"));
        Assert.Equal(HttpStatusCode.Created, partialRes.StatusCode);
        var partialRemake = (await partialRes.Content.ReadFromJsonAsync<CaseDetailDto>())!;
        Assert.Equal(origCase.Id, partialRemake.ParentCaseId);
        Assert.Equal(0m, partialRemake.TotalAmount); // Free remake -> 0 billed to doctor!
        var remItem = Assert.Single(partialRemake.Items);
        Assert.Equal("12", remItem.ToothNumbersCsv);
        Assert.Equal(1, remItem.UnitCount);
        Assert.Equal("A1", remItem.Shade);

        // Original case items remain completely untouched (still 3 + 1 units)!
        var origAfter = (await owner.GetFromJsonAsync<CaseDetailDto>($"/api/v1/cases/{origCase.Id}"))!;
        Assert.Equal(2, origAfter.Items.Count);
        Assert.Equal(3, origAfter.Items.First(i => i.Id == zircItem.Id).UnitCount);

        // 5. Partially Paid Remake (Clinic Fault)
        var paidRes = await owner.PostAsJsonAsync($"/api/v1/cases/{origCase.Id}/advanced-remake",
            new AdvancedCreateRemakeRequest(
                RemakeScope.PartialItems,
                [new PartialRemakeItemInput(zircItem.Id, "14")],
                reasons.First().Id, reasons.First().NameEn,
                RemakeFaultParty.ClinicFault, RemakePaymentType.PartiallyPaid, 300m, 600m,
                null, null, null, null, DateTimeOffset.UtcNow.AddDays(2)));
        Assert.Equal(HttpStatusCode.Created, paidRes.StatusCode);
        var paidRemake = (await paidRes.Content.ReadFromJsonAsync<CaseDetailDto>())!;
        Assert.Equal(600m, paidRemake.TotalAmount);

        // 6. Verify Remake List & Remake Report breakdowns
        var list = (await owner.GetFromJsonAsync<List<RemakeListItemDto>>("/api/v1/remakes"))!;
        Assert.Equal(2, list.Count);
        Assert.All(list, r => Assert.Equal(RemakeScope.PartialItems, r.Scope));

        var report = (await owner.GetFromJsonAsync<RemakeReportDto>("/api/v1/remakes/reports"))!;
        Assert.Equal(2, report.TotalRemakes);
        Assert.Equal(2, report.PartialItemRemakes);
        Assert.Equal(1, report.FreeCount);
        Assert.Equal(1, report.PartiallyPaidCount);
        Assert.Equal(650m, report.TotalRemakeCost);
        Assert.Equal(600m, report.TotalChargedToDoctors);
        Assert.NotEmpty(report.ByDoctor);
        Assert.NotEmpty(report.ByFaultParty);
        Assert.NotEmpty(report.ByReason);
    }
}
