using System.Net;
using System.Net.Http.Json;
using Denttag.Application.Cases;
using Denttag.Application.Doctors;
using Denttag.Application.Services;
using Denttag.Application.Workflows;
using Denttag.Domain.Entities;
using Microsoft.AspNetCore.Mvc.Testing;

namespace Denttag.Integration.Tests;

public sealed class DynamicWorkflowTests(WebApplicationFactory<Program> factory)
    : IClassFixture<WebApplicationFactory<Program>>
{
    [Fact]
    public async Task DynamicWorkflow_Departments_SnapshotIsolation_StageActions_And_DeptDashboard_WorkEndToEnd()
    {
        using var clientA = factory.CreateClient();
        using var clientB = factory.CreateClient();

        await ApiTestHelpers.RegisterAndAuthenticateLabAsync(clientA, "wflabA");
        await ApiTestHelpers.RegisterAndAuthenticateLabAsync(clientB, "wflabB");

        // 1. Create two custom departments
        var deptCadRes = await clientA.PostAsJsonAsync("/api/v1/departments", new UpsertDepartmentRequest(
            "CAD-CUSTOM", "قسم التصميم المخصص", "Custom CAD", "CAO Perso", "CAD dept", "#76ABAE", "Cube"));
        Assert.Equal(HttpStatusCode.Created, deptCadRes.StatusCode);
        var deptCad = (await deptCadRes.Content.ReadFromJsonAsync<DepartmentDto>())!;

        var deptCamRes = await clientA.PostAsJsonAsync("/api/v1/departments", new UpsertDepartmentRequest(
            "CAM-CUSTOM", "قسم التفريز المخصص", "Custom CAM", "FAO Perso", "CAM dept", "#4E8C90", "Gear"));
        var deptCam = (await deptCamRes.Content.ReadFromJsonAsync<DepartmentDto>())!;

        // Tenant B must not see Tenant A's department
        var crossDept = await clientB.GetAsync($"/api/v1/departments/{deptCad.Id}");
        Assert.Equal(HttpStatusCode.NotFound, crossDept.StatusCode);

        // 2. Build a 3-stage custom workflow (Stage 2 requires Manager Approval & is Mandatory)
        var wfRes = await clientA.PostAsJsonAsync("/api/v1/workflows", new UpsertWorkflowTemplateRequest(
            "WF-ZIR-CUSTOM", "مسار زيركون خاص", "Custom Zirconia Flow", "Flux Zircone", "3 stages",
            IsDefault: false, IsActive: true,
            Stages:
            [
                new WorkflowTemplateStageInput("design", "التصميم", "Design", "Conception", 1, deptCad.Id, ProductionStage.Design, EstimatedHours: 3m, IsMandatory: true, AllowReturnToPrevious: false),
                new WorkflowTemplateStageInput("milling", "التفريز", "Milling", "Usinage", 2, deptCam.Id, ProductionStage.Milling, EstimatedHours: 4m, IsMandatory: true, RequiresManagerApproval: true, AllowReturnToPrevious: true),
                new WorkflowTemplateStageInput("qc", "الجودة", "QC", "Contrôle", 3, deptCam.Id, ProductionStage.QC, EstimatedHours: 1m, IsMandatory: true, AllowReturnToPrevious: true),
            ]));
        Assert.Equal(HttpStatusCode.Created, wfRes.StatusCode);
        var wf = (await wfRes.Content.ReadFromJsonAsync<WorkflowTemplateDto>())!;
        Assert.Equal(3, wf.Stages.Count);

        // 3. Create a custom service linked to this workflow
        var svcRes = await clientA.PostAsJsonAsync("/api/v1/lab/services", new UpsertLabServiceRequest(
            Category: "زيركون", NameAr: "تاج زيركون مخصص", NameEn: "Custom Zirconia Crown",
            UnitType: ServiceUnitType.PerTooth, DefaultPrice: 1900m, EstimatedDays: 4,
            DefaultStagesCsv: "Design,Milling,QC", IsMockupService: false, IsActive: true,
            Code: "ZIR-CUST", Material: "Multilayer Zirconia", WorkflowTemplateId: wf.Id));
        Assert.Equal(HttpStatusCode.Created, svcRes.StatusCode);
        var svc = (await svcRes.Content.ReadFromJsonAsync<LabServiceDto>())!;
        Assert.Equal(wf.Id, svc.WorkflowTemplateId);

        // 4. Create doctor & case using the service -> automatically inherits its 3-stage custom workflow!
        var doc = (await (await clientA.PostAsJsonAsync("/api/v1/doctors", new UpsertDoctorRequest(
            FullNameAr: "د. سارة حسام", Phone: "01199887766", InitialClinicAddress: "الزمالك"))).Content.ReadFromJsonAsync<DoctorDetailDto>())!;

        var caseRes = await clientA.PostAsJsonAsync("/api/v1/cases", new CreateCaseRequest(
            doc.Id, doc.Clinics.First().Id, "مريض المسار الديناميكي",
            ImpressionMode.IntraoralDigitalScan, DeliveryMethod.LabCourier, "الزمالك",
            DateTimeOffset.UtcNow.AddDays(4), IsUrgent: true, IsMockup: false, Notes: "",
            DiscountAmount: 0m, AdvanceDepositAmount: 0m,
            Items: [new CaseItemInput(svc.Id, "11, 21", "A1")]));
        Assert.Equal(HttpStatusCode.Created, caseRes.StatusCode);
        var createdCase = (await caseRes.Content.ReadFromJsonAsync<CaseDetailDto>())!;
        Assert.Equal(wf.Id, createdCase.WorkflowTemplateId);
        Assert.Equal(3, createdCase.Stages.Count);
        Assert.Equal(deptCad.Id, createdCase.CurrentDepartmentId);

        // 5. Modify the workflow template to 4 stages -> existing case MUST remain 3 stages (immutable snapshot!)
        var updateWf = await clientA.PutAsJsonAsync($"/api/v1/workflows/{wf.Id}", new UpsertWorkflowTemplateRequest(
            "WF-ZIR-CUSTOM", "مسار زيركون محدث", "Updated Flow", null, "4 stages",
            IsDefault: false, IsActive: true,
            Stages:
            [
                new WorkflowTemplateStageInput("reception", "استقبال", "Reception", null, 1, deptCad.Id),
                new WorkflowTemplateStageInput("design", "التصميم", "Design", null, 2, deptCad.Id),
                new WorkflowTemplateStageInput("milling", "التفريز", "Milling", null, 3, deptCam.Id),
                new WorkflowTemplateStageInput("qc", "الجودة", "QC", null, 4, deptCam.Id),
            ]));
        Assert.Equal(HttpStatusCode.OK, updateWf.StatusCode);
        var reloadedCase = await clientA.GetFromJsonAsync<CaseDetailDto>($"/api/v1/cases/{createdCase.Id}");
        Assert.Equal(3, reloadedCase!.Stages.Count);

        // 6. Verify Department Dashboard shows case in CAD department
        var cadDash = await clientA.GetFromJsonAsync<DepartmentDashboardDto>($"/api/v1/departments/{deptCad.Id}/dashboard");
        Assert.NotNull(cadDash);
        Assert.Contains(cadDash.Cases, c => c.CaseId == createdCase.Id);

        // 7. Guardrail: trying to skip mandatory Stage 2 (Design -> QC) must fail with 400!
        var st1 = createdCase.Stages[0];
        var st2 = createdCase.Stages[1];
        var st3 = createdCase.Stages[2];
        var skipRes = await clientA.PostAsJsonAsync($"/api/v1/cases/{createdCase.Id}/stages/{st1.Id}/action",
            new StageActionRequest(StageActionType.TransferToNextStage, TargetStageId: st3.Id));
        Assert.Equal(HttpStatusCode.BadRequest, skipRes.StatusCode);

        // 8. Start -> Pause -> Resume -> Transfer Next (Design -> Milling)
        Assert.Equal(HttpStatusCode.OK, (await clientA.PostAsJsonAsync($"/api/v1/cases/{createdCase.Id}/stages/{st1.Id}/action",
            new StageActionRequest(StageActionType.StartWork))).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await clientA.PostAsJsonAsync($"/api/v1/cases/{createdCase.Id}/stages/{st1.Id}/action",
            new StageActionRequest(StageActionType.PauseWork))).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await clientA.PostAsJsonAsync($"/api/v1/cases/{createdCase.Id}/stages/{st1.Id}/action",
            new StageActionRequest(StageActionType.ResumeWork))).StatusCode);
        var transferRes = await clientA.PostAsJsonAsync($"/api/v1/cases/{createdCase.Id}/stages/{st1.Id}/action",
            new StageActionRequest(StageActionType.TransferToNextStage));
        Assert.Equal(HttpStatusCode.OK, transferRes.StatusCode);
        var afterTransfer = (await transferRes.Content.ReadFromJsonAsync<CaseDetailDto>())!;
        Assert.Equal(deptCam.Id, afterTransfer.CurrentDepartmentId);

        // 9. Stage 2 requires Manager Approval -> Complete before approval must fail, after approval succeeds!
        var preApproveComplete = await clientA.PostAsJsonAsync($"/api/v1/cases/{createdCase.Id}/stages/{st2.Id}/action",
            new StageActionRequest(StageActionType.CompleteStage));
        Assert.Equal(HttpStatusCode.BadRequest, preApproveComplete.StatusCode);

        Assert.Equal(HttpStatusCode.OK, (await clientA.PostAsJsonAsync($"/api/v1/cases/{createdCase.Id}/stages/{st2.Id}/action",
            new StageActionRequest(StageActionType.ManagerApprove))).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await clientA.PostAsJsonAsync($"/api/v1/cases/{createdCase.Id}/stages/{st2.Id}/action",
            new StageActionRequest(StageActionType.CompleteStage))).StatusCode);

        // 10. Stage Action Audit Logs must capture all actions
        var logs = await clientA.GetFromJsonAsync<List<CaseStageActionLogDto>>($"/api/v1/cases/{createdCase.Id}/stage-logs");
        Assert.NotNull(logs);
        Assert.True(logs.Count >= 6);
    }
}
