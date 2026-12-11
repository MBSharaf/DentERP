using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text;
using Denttag.Application.Cases;
using Denttag.Application.Common;
using Denttag.Application.Portal;
using Denttag.Application.Services;
using Denttag.Application.Workflows;
using Denttag.Domain.Entities;
using Microsoft.AspNetCore.Mvc.Testing;

namespace Denttag.Integration.Tests;

public sealed class DoctorPortalAndDesignRevisionTests(WebApplicationFactory<Program> factory)
    : IClassFixture<WebApplicationFactory<Program>>
{
    private static readonly byte[] MinimalPng =
    [
        0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A,
        0x00, 0x00, 0x00, 0x0D, 0x49, 0x48, 0x44, 0x52,
        0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
        0x08, 0x02, 0x00, 0x00, 0x00, 0x90, 0x77, 0x53, 0xDE,
    ];

    [Fact]
    public async Task PortalLink_SettingsMasking_InternalNoteIsolation_And_DesignRevisionCycle_WorkEndToEnd()
    {
        using var owner = factory.CreateClient();
        await ApiTestHelpers.RegisterAndAuthenticateLabAsync(owner, "dprev");

        // Build workflow with Design -> Doctor Approval -> Milling
        var depts = (await owner.GetFromJsonAsync<List<DepartmentDto>>("/api/v1/departments"))!;
        var designDept = depts.First();

        var wfRes = await owner.PostAsJsonAsync("/api/v1/workflows", new UpsertWorkflowTemplateRequest(
            "WF-VEN-APPR", "مسار فينير بموافقة", "Veneer With Approval", "Facette Approbation", null,
            IsDefault: false, IsActive: true,
            Stages:
            [
                new WorkflowTemplateStageInput("design", "التصميم", "Design", "Conception", 1, designDept.Id, ProductionStage.Design, EstimatedHours: 3m, IsMandatory: true, RequiresManagerApproval: false, RequiresDoctorApproval: false, AllowReturnToPrevious: true),
                new WorkflowTemplateStageInput("doc_approval", "موافقة الطبيب", "Doctor Approval", "Approbation Dentiste", 2, designDept.Id, ProductionStage.Design, EstimatedHours: 24m, IsMandatory: true, RequiresManagerApproval: false, RequiresDoctorApproval: true, AllowReturnToPrevious: true),
                new WorkflowTemplateStageInput("milling", "التفريز", "Milling", "Usinage", 3, designDept.Id, ProductionStage.Milling, EstimatedHours: 4m, IsMandatory: true, RequiresManagerApproval: false, RequiresDoctorApproval: false, AllowReturnToPrevious: true),
            ]));
        Assert.Equal(HttpStatusCode.Created, wfRes.StatusCode);
        var wf = (await wfRes.Content.ReadFromJsonAsync<WorkflowTemplateDto>())!;

        var svc = (await (await owner.PostAsJsonAsync("/api/v1/lab/services", new UpsertLabServiceRequest(
            "فينير", "فينير إيماكس بموافقة", "Emax Veneer Approval", ServiceUnitType.PerTooth, 2500m, 4,
            "Design,Milling", false, true, Code: "VEN-APPR", Material: "E.max", WorkflowTemplateId: wf.Id, RequiresDoctorApproval: true)))
            .Content.ReadFromJsonAsync<LabServiceDto>())!;

        var (doctorA, _) = await ApiTestHelpers.CreateDoctorAndCaseAsync(owner);
        var (_, caseB) = await ApiTestHelpers.CreateDoctorAndCaseAsync(owner);

        // Create case on doctorA using the approval workflow
        var caseRes = await owner.PostAsJsonAsync("/api/v1/cases", new CreateCaseRequest(
            doctorA.Id, doctorA.Clinics.First().Id, "مريض الخصوصية الكاملة",
            ImpressionMode.IntraoralDigitalScan, DeliveryMethod.LabCourier, "المعادي",
            DateTimeOffset.UtcNow.AddDays(5), false, false, "", 0m, 0m,
            [new CaseItemInput(svc.Id, "11, 21", "BL2")], WorkflowTemplateId: wf.Id));
        Assert.Equal(HttpStatusCode.Created, caseRes.StatusCode);
        var caseA = (await caseRes.Content.ReadFromJsonAsync<CaseDetailDto>())!;

        // 1. Generate Unique Doctor Portal Link & exchange for Doctor JWT
        var linkRes = await owner.PostAsJsonAsync($"/api/v1/doctors/{doctorA.Id}/portal-link", new GeneratePortalLinkRequest(30));
        Assert.Equal(HttpStatusCode.OK, linkRes.StatusCode);
        var link = (await linkRes.Content.ReadFromJsonAsync<DoctorPortalLinkDto>())!;
        Assert.True(link.HasActiveLink);
        Assert.False(string.IsNullOrWhiteSpace(link.Token));

        using var doctor = factory.CreateClient();
        var exRes = await doctor.PostAsJsonAsync("/api/v1/portal/link/exchange", new { token = link.Token });
        Assert.Equal(HttpStatusCode.OK, exRes.StatusCode);
        var session = (await exRes.Content.ReadFromJsonAsync<PortalLinkSessionDto>())!;
        doctor.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", session.AccessToken);

        // 2. Dashboard KPIs & strict cross-doctor isolation
        var dash = (await doctor.GetFromJsonAsync<PortalDashboardDto>("/api/v1/portal/dashboard"))!;
        Assert.True(dash.TotalCases >= 2);
        Assert.Equal(HttpStatusCode.NotFound, (await doctor.GetAsync($"/api/v1/portal/cases/{caseB.Id}")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await doctor.GetAsync("/api/v1/cases")).StatusCode);

        // 3. Case messaging strict separation: Lab internal note MUST NEVER appear in Doctor Portal!
        using var pubForm = new MultipartFormDataContent();
        pubForm.Add(new StringContent("مرحباً دكتور، الحالة قيد التصميم"), "body");
        pubForm.Add(new StringContent("false"), "isInternalLabNote");
        Assert.Equal(HttpStatusCode.Created, (await owner.PostAsync($"/api/v1/cases/{caseA.Id}/messages", pubForm)).StatusCode);

        using var internalForm = new MultipartFormDataContent();
        internalForm.Add(new StringContent("SECRET INTERNAL LAB COST NOTE 9999"), "body");
        internalForm.Add(new StringContent("true"), "isInternalLabNote");
        Assert.Equal(HttpStatusCode.Created, (await owner.PostAsync($"/api/v1/cases/{caseA.Id}/messages", internalForm)).StatusCode);

        var docMsgs = (await doctor.GetFromJsonAsync<List<CaseMessageDto>>($"/api/v1/portal/cases/{caseA.Id}/messages"))!;
        Assert.Single(docMsgs);
        Assert.DoesNotContain(docMsgs, m => m.Body.Contains("SECRET INTERNAL"));

        // Doctor sends a reply back to lab
        using var docReply = new MultipartFormDataContent();
        docReply.Add(new StringContent("شكراً، بانتظار التصميم"), "body");
        Assert.Equal(HttpStatusCode.Created, (await doctor.PostAsync($"/api/v1/portal/cases/{caseA.Id}/messages", docReply)).StatusCode);

        var labPublicMsgs = (await owner.GetFromJsonAsync<List<CaseMessageDto>>($"/api/v1/cases/{caseA.Id}/messages?internalOnly=false"))!;
        Assert.Equal(2, labPublicMsgs.Count);
        var labInternalMsgs = (await owner.GetFromJsonAsync<List<CaseMessageDto>>($"/api/v1/cases/{caseA.Id}/messages?internalOnly=true"))!;
        Assert.Single(labInternalMsgs);

        // 4. Design Versioning: Upload STL as Draft (not visible yet to doctor) -> Send for Doctor Approval -> Doctor sees v1
        using var v1Form = new MultipartFormDataContent();
        v1Form.Add(new ByteArrayContent(Encoding.UTF8.GetBytes("solid veneer_v1\nendsolid veneer_v1")), "file", "veneer_v1.stl");
        v1Form.Add(new StringContent("Draft v1 STL"), "message");
        v1Form.Add(new StringContent("false"), "sendForApproval");
        var v1Res = await owner.PostAsync($"/api/v1/cases/{caseA.Id}/designs", v1Form);
        Assert.Equal(HttpStatusCode.Created, v1Res.StatusCode);
        var v1 = (await v1Res.Content.ReadFromJsonAsync<CaseDesignDto>())!;
        Assert.Equal(DesignReviewStatus.Draft, v1.Status);
        Assert.Equal(1, v1.Version);

        // Draft must NOT be exposed to doctor yet!
        var docDesignsBeforeSend = (await doctor.GetFromJsonAsync<List<CaseDesignDto>>($"/api/v1/portal/cases/{caseA.Id}/designs"))!;
        Assert.Empty(docDesignsBeforeSend);

        // Send v1 to doctor
        var sentV1 = await (await owner.PostAsync($"/api/v1/cases/{caseA.Id}/designs/{v1.Id}/send", null))
            .Content.ReadFromJsonAsync<CaseDesignDto>();
        Assert.Equal(DesignReviewStatus.PendingReview, sentV1!.Status);

        // Doctor requests modification with mandatory reason + PNG reference image
        using var modForm = new MultipartFormDataContent();
        modForm.Add(new StringContent("Reduce incisal length by 0.5mm on tooth 11"), "reason");
        modForm.Add(new ByteArrayContent(MinimalPng), "referenceImage", "ref.png");
        var modRes = await doctor.PostAsync($"/api/v1/portal/designs/{v1.Id}/request-modification", modForm);
        Assert.Equal(HttpStatusCode.OK, modRes.StatusCode);
        var v1Mod = (await modRes.Content.ReadFromJsonAsync<CaseDesignDto>())!;
        Assert.Equal(DesignReviewStatus.ModificationRequested, v1Mod.Status);
        Assert.True(v1Mod.HasReferenceAttachment);

        // Case should auto-return to Design stage
        var caseAfterMod = (await owner.GetFromJsonAsync<CaseDetailDto>($"/api/v1/cases/{caseA.Id}"))!;
        var designStageAfterMod = caseAfterMod.Stages.First(s => s.StageCode == "design");
        Assert.Equal(StageStatus.RevisionRequired, designStageAfterMod.Status);

        // Upload v2 revision linked to v1 and send for approval
        using var v2Form = new MultipartFormDataContent();
        v2Form.Add(new ByteArrayContent(MinimalPng), "file", "veneer_v2.png");
        v2Form.Add(new StringContent("Updated v2 per doctor feedback"), "message");
        v2Form.Add(new StringContent("true"), "sendForApproval");
        v2Form.Add(new StringContent(v1.Id.ToString()), "revisionOfDesignId");
        var v2 = (await (await owner.PostAsync($"/api/v1/cases/{caseA.Id}/designs", v2Form))
            .Content.ReadFromJsonAsync<CaseDesignDto>())!;
        Assert.Equal(2, v2.Version);
        Assert.Equal(v1.Id, v2.RevisionOfDesignId);
        Assert.Equal(DesignReviewStatus.PendingReview, v2.Status);

        // Doctor approves v2 -> unlocks Doctor Approval workflow stage!
        var apprRes = await doctor.PostAsync($"/api/v1/portal/designs/{v2.Id}/approve", null);
        Assert.Equal(HttpStatusCode.OK, apprRes.StatusCode);
        var v2Appr = (await apprRes.Content.ReadFromJsonAsync<CaseDesignDto>())!;
        Assert.Equal(DesignReviewStatus.Approved, v2Appr.Status);

        var caseAfterApprove = (await owner.GetFromJsonAsync<CaseDetailDto>($"/api/v1/cases/{caseA.Id}"))!;
        // The approval stage is still ahead of the case: the doctor's approval must not jump the
        // workflow and complete it (the lab finishes it with its own stage action once it gets there).
        var approvalStage = caseAfterApprove.Stages.First(s => s.RequiresDoctorApproval);
        Assert.NotEqual(StageStatus.Completed, approvalStage.Status);

        // 5. Portal Settings Privacy Masking
        var settingsUpdate = await owner.PutAsJsonAsync($"/api/v1/lab/portal-settings?doctorId={doctorA.Id}",
            new DoctorPortalSettingsDto(
                ShowProductionTimeline: true,
                ShowPatientInformation: false,
                ShowDesigns: true,
                AllowFileDownloads: false,
                AllowComments: false,
                AllowModificationRequests: true,
                AllowDesignApproval: true,
                ShowDeliveredCases: true));
        Assert.Equal(HttpStatusCode.OK, settingsUpdate.StatusCode);

        var maskedDetail = (await doctor.GetFromJsonAsync<PortalCaseDetailDto>($"/api/v1/portal/cases/{caseA.Id}"))!;
        Assert.DoesNotContain("مريض الخصوصية", maskedDetail.PatientDisplay);
        Assert.StartsWith("PT-", maskedDetail.PatientDisplay);

        // Downloads disabled by settings -> rejected!
        var blockedDl = await doctor.GetAsync($"/api/v1/portal/designs/{v2.Id}/download");
        Assert.True(blockedDl.StatusCode is HttpStatusCode.BadRequest or HttpStatusCode.Forbidden);

        // 6. Revoking Doctor Portal Link MUST immediately invalidate the existing JWT!
        Assert.Equal(HttpStatusCode.NoContent, (await owner.DeleteAsync($"/api/v1/doctors/{doctorA.Id}/portal-link")).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await doctor.GetAsync("/api/v1/portal/dashboard")).StatusCode);
        Assert.NotEqual(HttpStatusCode.OK, (await doctor.PostAsJsonAsync("/api/v1/portal/link/exchange", new { token = link.Token })).StatusCode);
    }
}
