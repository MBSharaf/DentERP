using System.Net;
using System.Net.Http.Json;
using Denttag.Application.Cases;
using Denttag.Application.Common;
using Denttag.Application.Doctors;
using Denttag.Application.Services;
using Denttag.Domain.Entities;
using Microsoft.AspNetCore.Mvc.Testing;

namespace Denttag.Integration.Tests;

public sealed class LabCustomStagesTests(WebApplicationFactory<Program> factory)
    : IClassFixture<WebApplicationFactory<Program>>
{
    [Fact]
    public async Task CustomStages_PersistPerLab_AttachToNewCases_AndWorkOnProductionBoard()
    {
        using var labA = factory.CreateClient();
        using var labB = factory.CreateClient();

        await ApiTestHelpers.RegisterAndAuthenticateLabAsync(labA, "stageA");
        await ApiTestHelpers.RegisterAndAuthenticateLabAsync(labB, "stageB");

        // 1. Both labs automatically receive the 5 built-in production stages
        var initialA = await labA.GetFromJsonAsync<List<LabProductionStageDto>>("/api/v1/cases/lab-stages");
        Assert.NotNull(initialA);
        Assert.Equal(5, initialA.Count);
        Assert.Contains(initialA, s => s.Code == "design" && s.IsBuiltIn);
        Assert.Contains(initialA, s => s.Code == "qc" && s.IsBuiltIn);

        // 2. Lab A adds a custom stage ("التلبيد / Sintering")
        var createRes = await labA.PostAsJsonAsync("/api/v1/cases/lab-stages",
            new CreateLabProductionStageRequest("التلبيد", "Sintering", "Frittage", "#7E22CE"));
        Assert.Equal(HttpStatusCode.Created, createRes.StatusCode);
        var customStage = await createRes.Content.ReadFromJsonAsync<LabProductionStageDto>();
        Assert.NotNull(customStage);
        Assert.False(customStage.IsBuiltIn);
        Assert.Equal("التلبيد", customStage.NameAr);
        Assert.Equal("sintering", customStage.Code);

        // 3. Tenant isolation: Lab B does NOT see Lab A's custom stage
        var stagesB = await labB.GetFromJsonAsync<List<LabProductionStageDto>>("/api/v1/cases/lab-stages");
        Assert.NotNull(stagesB);
        Assert.DoesNotContain(stagesB, s => s.Code == "sintering");

        // 4. Lab A creates a case using StageCodes including the custom stage
        var services = await labA.GetFromJsonAsync<List<LabServiceDto>>("/api/v1/lab/services");
        var docRes = await labA.PostAsJsonAsync("/api/v1/doctors", new UpsertDoctorRequest(
            FullNameAr: "د. عادل سالم",
            FullNameEn: "Dr. Adel Salem",
            Phone: "01055551234",
            InitialClinicAddress: "المعادي"));
        var doc = (await docRes.Content.ReadFromJsonAsync<DoctorDetailDto>())!;

        var caseRes = await labA.PostAsJsonAsync("/api/v1/cases", new CreateCaseRequest(
            DoctorId: doc.Id,
            ClinicId: doc.Clinics.First().Id,
            PatientName: "ياسر محمود",
            ImpressionMode: ImpressionMode.IntraoralDigitalScan,
            DeliveryMethod: DeliveryMethod.LabCourier,
            PickupAddress: "المعادي",
            DueDateUtc: DateTimeOffset.UtcNow.AddDays(3),
            IsUrgent: false,
            IsMockup: false,
            Notes: "Custom sintering stage test",
            DiscountAmount: 0m,
            AdvanceDepositAmount: 0m,
            Items: [new CaseItemInput(services![0].Id, "11, 21", "A2")],
            StageCodes: ["design", "milling", "sintering", "qc"]));

        Assert.Equal(HttpStatusCode.Created, caseRes.StatusCode);
        var created = (await caseRes.Content.ReadFromJsonAsync<CaseDetailDto>())!;
        Assert.Contains(created.Stages, s => s.StageCode == "sintering" && s.StageNameAr == "التلبيد");

        // 5. Move the case on the Production Board directly into the custom stage by TargetStageCode
        var moveRes = await labA.PatchAsJsonAsync($"/api/v1/cases/{created.Id}/move-stage",
            new MoveCaseStageRequest(TargetStage: 0, Notes: "Into furnace", TargetStageCode: "sintering"));
        Assert.Equal(HttpStatusCode.OK, moveRes.StatusCode);
        var moved = (await moveRes.Content.ReadFromJsonAsync<CaseDetailDto>())!;
        var sinteringStage = moved.Stages.Single(s => s.StageCode == "sintering");
        Assert.Equal(StageStatus.InProgress, sinteringStage.Status);
        Assert.All(moved.Stages.Where(s => s.SortOrder < sinteringStage.SortOrder),
            s => Assert.Equal(StageStatus.Completed, s.Status));

        // 6. Case list returns CurrentStageCode = "sintering" so the Production Board places the card in that column
        var list = await labA.GetFromJsonAsync<PagedResult<CaseSummaryDto>>("/api/v1/cases?pageSize=20");
        var summary = list!.Items.Single(x => x.Id == created.Id);
        Assert.Equal("sintering", summary.CurrentStageCode);
        Assert.Equal("التلبيد", summary.CurrentStageNameAr);

        // 7. Move to "ready" completes all stages including the custom stage
        var readyRes = await labA.PatchAsJsonAsync($"/api/v1/cases/{created.Id}/move-stage",
            new MoveCaseStageRequest(TargetStage: 99, TargetStageCode: "ready"));
        Assert.Equal(HttpStatusCode.OK, readyRes.StatusCode);
        var ready = (await readyRes.Content.ReadFromJsonAsync<CaseDetailDto>())!;
        Assert.Equal(CaseStatus.ReadyForDelivery, ready.Status);
        Assert.All(ready.Stages, s => Assert.Equal(StageStatus.Completed, s.Status));

        // 8. Built-in stage cannot be deleted, custom stage can be deleted (deactivated if referenced)
        var builtinId = initialA.First(s => s.IsBuiltIn).Id;
        var delBuiltin = await labA.DeleteAsync($"/api/v1/cases/lab-stages/{builtinId}");
        Assert.Equal(HttpStatusCode.BadRequest, delBuiltin.StatusCode);

        var delCustom = await labA.DeleteAsync($"/api/v1/cases/lab-stages/{customStage.Id}");
        Assert.Equal(HttpStatusCode.NoContent, delCustom.StatusCode);
        var afterDel = await labA.GetFromJsonAsync<List<LabProductionStageDto>>("/api/v1/cases/lab-stages");
        Assert.DoesNotContain(afterDel!, s => s.Code == "sintering");
    }

    [Fact]
    public async Task CaseWithOdontogramBridgeAndVita3DMasterShade_PersistsAccurately()
    {
        using var lab = factory.CreateClient();
        await ApiTestHelpers.RegisterAndAuthenticateLabAsync(lab, "odonto");

        var services = await lab.GetFromJsonAsync<List<LabServiceDto>>("/api/v1/lab/services");
        var docRes = await lab.PostAsJsonAsync("/api/v1/doctors", new UpsertDoctorRequest(
            FullNameAr: "د. سامح فتحي",
            FullNameEn: "Dr. Sameh Fathy",
            Phone: "01077772233",
            InitialClinicAddress: "المهندسين"));
        var doc = (await docRes.Content.ReadFromJsonAsync<DoctorDetailDto>())!;

        var odontogramJson = """{"connectionMode":"bridge","bridgeSubType":"pontic","toothRoles":{"14":"anatomic_crown","15":"pontic","16":"anatomic_crown"},"abutmentTeeth":["14","16"],"suspendedTeeth":["15"]}""";
        var caseRes = await lab.PostAsJsonAsync("/api/v1/cases", new CreateCaseRequest(
            DoctorId: doc.Id,
            ClinicId: doc.Clinics.First().Id,
            PatientName: "مريض جسر بونتيك",
            ImpressionMode: ImpressionMode.IntraoralDigitalScan,
            DeliveryMethod: DeliveryMethod.LabCourier,
            PickupAddress: "المهندسين",
            DueDateUtc: DateTimeOffset.UtcNow.AddDays(4),
            IsUrgent: false,
            IsMockup: false,
            Notes: "3-unit pontic bridge with 3M2 shade",
            DiscountAmount: 0m,
            AdvanceDepositAmount: 0m,
            Items: [new CaseItemInput(services![0].Id, "14, 15, 16", "3M2", OdontogramJson: odontogramJson)]));

        Assert.Equal(HttpStatusCode.Created, caseRes.StatusCode);
        var created = (await caseRes.Content.ReadFromJsonAsync<CaseDetailDto>())!;
        var item = Assert.Single(created.Items);
        Assert.Equal("3M2", item.Shade);
        Assert.Equal(3, item.UnitCount);
        Assert.Equal(odontogramJson, item.OdontogramJson);
    }
}
