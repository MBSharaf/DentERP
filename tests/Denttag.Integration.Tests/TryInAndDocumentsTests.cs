using System.Net;
using System.Net.Http.Json;
using System.Text;
using Denttag.Application.Cases;
using Denttag.Application.Common;
using Denttag.Application.Doctors;
using Denttag.Application.Invoices;
using Denttag.Application.Services;
using Denttag.Domain.Entities;
using Microsoft.AspNetCore.Mvc.Testing;

namespace Denttag.Integration.Tests;

public sealed partial class TryInAndDocumentsTests(WebApplicationFactory<Program> factory)
    : IClassFixture<WebApplicationFactory<Program>>
{
    [Fact]
    public async Task CaseWithThreeRestorationTypes_IsPricedPerType_AndItsTicketStaysOnOnePage()
    {
        using var client = factory.CreateClient();
        await ApiTestHelpers.RegisterAndAuthenticateLabAsync(client, "multitype");
        var createDoctor = await client.PostAsJsonAsync("/api/v1/doctors", new UpsertDoctorRequest(
            FullNameAr: "د. نهى فؤاد", Phone: $"010{Random.Shared.Next(10000000, 99999999)}", InitialClinicName: "عيادة المعادي"));
        var doctor = (await createDoctor.Content.ReadFromJsonAsync<DoctorDetailDto>())!;
        var services = (await client.GetFromJsonAsync<List<LabServiceDto>>("/api/v1/lab/services"))!
            .Where(s => s is { UnitType: ServiceUnitType.PerTooth, IsMockupService: false }).Take(3).ToList();
        const string odontogram = """{"version":2,"toothRoles":{"44":"reduced_crown","45":"reduced_pontic","46":"anatomic_crown"},"connectors":["46-45","45-44"],"implants":["46"]}""";

        var createCase = await client.PostAsJsonAsync("/api/v1/cases", new CreateCaseRequest(
            doctor.Id, null, "منى علي", ImpressionMode.IntraoralDigitalScan, DeliveryMethod.LabCourier, "", DateTimeOffset.UtcNow.AddDays(4),
            IsUrgent: false, IsMockup: false, Notes: "", DiscountAmount: 0m, AdvanceDepositAmount: 0m,
            Items:
            [
                new CaseItemInput(services[0].Id, "44, 45, 46", "A2", ShadeNotes: "46: A3", OdontogramJson: odontogram),
                new CaseItemInput(services[1].Id, "11, 21", "BL1"),
                new CaseItemInput(services[2].Id, "36", "A2"),
            ]));

        Assert.Equal(HttpStatusCode.Created, createCase.StatusCode);
        var created = (await createCase.Content.ReadFromJsonAsync<CaseDetailDto>())!;
        Assert.Equal(services[0].DefaultPrice * 3 + services[1].DefaultPrice * 2 + services[2].DefaultPrice, created.TotalAmount);
        var bridge = Assert.Single(created.Items, i => i.LabServiceId == services[0].Id);
        Assert.Equal((odontogram, "46: A3"), (bridge.OdontogramJson, bridge.ShadeNotes));

        foreach (var document in new[] { "job-ticket.pdf", "receipt.pdf" })
        {
            var pdf = Encoding.Latin1.GetString(await client.GetByteArrayAsync($"/api/v1/cases/{created.Id}/{document}?lang=ar"));
            Assert.Single(PageObject().Matches(pdf));
        }
    }

    [System.Text.RegularExpressions.GeneratedRegex(@"/Type\s*/Page\b")]
    private static partial System.Text.RegularExpressions.Regex PageObject();

    [Fact]
    public async Task DoctorCodeSearch_TryInLifecycle_AndAllThreePdfDocuments_WorkEndToEnd()
    {
        using var client = factory.CreateClient();
        await ApiTestHelpers.RegisterAndAuthenticateLabAsync(client, "tryinpdf");

        // 1. Create Doctor with explicit custom code
        var docReq = new UpsertDoctorRequest(
            FullNameAr: "د. سامح أبو رحاب",
            Phone: $"010{Random.Shared.Next(10000000, 99999999)}",
            InitialClinicName: "عيادة سوهاج التخصصية",
            InitialClinicGovernorate: "سوهاج",
            InitialClinicCity: "سوهاج",
            InitialClinicAddress: "شارع الجمهورية - برج الأطباء",
            Code: "5315");

        var createDoc = await client.PostAsJsonAsync("/api/v1/doctors", docReq);
        Assert.Equal(HttpStatusCode.Created, createDoc.StatusCode);
        var doctor = (await createDoc.Content.ReadFromJsonAsync<DoctorDetailDto>())!;
        Assert.Equal("5315", doctor.Code);
        Assert.Single(doctor.Clinics);

        // 2. Duplicate code must be rejected with 409 Conflict
        var dupDoc = await client.PostAsJsonAsync("/api/v1/doctors", docReq with { FullNameAr = "د. آخر" });
        Assert.Equal(HttpStatusCode.Conflict, dupDoc.StatusCode);

        // 3. Lookup doctor by code (exact endpoint + list search)
        var byCodeRes = await client.GetAsync("/api/v1/doctors/by-code/5315");
        Assert.Equal(HttpStatusCode.OK, byCodeRes.StatusCode);
        var byCode = (await byCodeRes.Content.ReadFromJsonAsync<DoctorDetailDto>())!;
        Assert.Equal(doctor.Id, byCode.Id);
        Assert.Equal("عيادة سوهاج التخصصية", byCode.Clinics[0].Name);

        var listByCode = (await client.GetFromJsonAsync<PagedResult<DoctorSummaryDto>>("/api/v1/doctors?search=5315"))!;
        Assert.Contains(listByCode.Items, d => d.Id == doctor.Id && d.Code == "5315");

        // 4. Create case synced with doctor & clinic
        var services = (await client.GetFromJsonAsync<List<LabServiceDto>>("/api/v1/lab/services"))!;
        var svc = services.First(s => s.UnitType == ServiceUnitType.PerTooth);
        var caseRes = await client.PostAsJsonAsync("/api/v1/cases", new CreateCaseRequest(
            DoctorId: doctor.Id,
            ClinicId: doctor.Clinics[0].Id,
            PatientName: "أم عمر",
            ImpressionMode: ImpressionMode.IntraoralDigitalScan,
            DeliveryMethod: DeliveryMethod.LabCourier,
            PickupAddress: "شارع الجمهورية - برج الأطباء",
            DueDateUtc: DateTimeOffset.UtcNow.AddDays(4),
            IsUrgent: false,
            IsMockup: false,
            Notes: "WITH METAL BAR",
            DiscountAmount: 0m,
            AdvanceDepositAmount: 0m,
            Items: [new CaseItemInput(svc.Id, "11, 12, 13, 21, 22, 23, 31, 41", "3M2")]));
        Assert.Equal(HttpStatusCode.Created, caseRes.StatusCode);
        var createdCase = (await caseRes.Content.ReadFromJsonAsync<CaseDetailDto>())!;
        Assert.Equal("5315", createdCase.DoctorCode);
        Assert.False(createdCase.HasTryIn);

        // Search case by Doctor Code
        var casesByDocCode = (await client.GetFromJsonAsync<PagedResult<CaseSummaryDto>>("/api/v1/cases?q=5315"))!;
        Assert.Contains(casesByDocCode.Items, c => c.Id == createdCase.Id && c.DoctorCode == "5315");

        // 5. Try-In Lifecycle: Send out -> Verify Try-In Dashboard -> Return & Approve
        var sentDate = DateTimeOffset.UtcNow.AddDays(-1);
        var sendRes = await client.PostAsJsonAsync($"/api/v1/cases/{createdCase.Id}/try-in/send",
            new SendCaseForTryInRequest(sentDate, "بروفة فريم زيركون"));
        Assert.Equal(HttpStatusCode.OK, sendRes.StatusCode);
        var afterSend = (await sendRes.Content.ReadFromJsonAsync<CaseDetailDto>())!;
        Assert.True(afterSend.HasTryIn);
        Assert.Equal(TryInStatus.SentForTryIn, afterSend.TryInStatus);
        Assert.Equal(1, afterSend.TryInCount);
        Assert.NotNull(afterSend.TryInSentAtUtc);
        Assert.Null(afterSend.TryInReturnedAtUtc);

        var dashOut = (await client.GetFromJsonAsync<TryInDashboardDto>("/api/v1/cases/try-ins?q=5315"))!;
        Assert.Equal(1, dashOut.OutAtClinicCount);
        Assert.Contains(dashOut.Items.Items, r => r.CaseId == createdCase.Id && r.DoctorCode == "5315");

        var returnDate = DateTimeOffset.UtcNow;
        var retRes = await client.PostAsJsonAsync($"/api/v1/cases/{createdCase.Id}/try-in/return",
            new ReturnCaseFromTryInRequest(returnDate, ApprovedAfterTryIn: true, DoctorFeedback: "الإطباق واللون ممتازين"));
        Assert.Equal(HttpStatusCode.OK, retRes.StatusCode);
        var afterReturn = (await retRes.Content.ReadFromJsonAsync<CaseDetailDto>())!;
        Assert.Equal(TryInStatus.ApprovedAfterTryIn, afterReturn.TryInStatus);
        Assert.NotNull(afterReturn.TryInReturnedAtUtc);
        Assert.NotNull(afterReturn.TryInLogs);
        Assert.Single(afterReturn.TryInLogs!);
        Assert.True(afterReturn.TryInLogs![0].ApprovedAfterTryIn);

        var dashApproved = (await client.GetFromJsonAsync<TryInDashboardDto>("/api/v1/cases/try-ins"))!;
        Assert.Equal(1, dashApproved.ApprovedCount);

        // 6. Issue Invoice & verify invoice search by Doctor Code
        var invRes = await client.PostAsJsonAsync("/api/v1/invoices/single-case",
            new IssueSingleCaseInvoiceRequest(createdCase.Id));
        Assert.Equal(HttpStatusCode.Created, invRes.StatusCode);
        var invoice = (await invRes.Content.ReadFromJsonAsync<InvoiceDetailDto>())!;

        var invByCode = (await client.GetFromJsonAsync<PagedResult<InvoiceSummaryDto>>("/api/v1/invoices?q=5315"))!;
        Assert.Contains(invByCode.Items, i => i.Id == invoice.Id);

        // 7. Render ALL 3 PDF types and verify valid non-empty PDF documents
        static void AssertValidPdf(byte[] bytes)
        {
            Assert.True(bytes.Length > 1500, $"Expected valid PDF > 1500 bytes, got {bytes.Length}");
            Assert.Equal("%PDF-", Encoding.ASCII.GetString(bytes, 0, 5));
        }

        var ticketResp = await client.GetAsync($"/api/v1/cases/{createdCase.Id}/job-ticket.pdf?lang=ar");
        Assert.Equal(HttpStatusCode.OK, ticketResp.StatusCode);
        AssertValidPdf(await ticketResp.Content.ReadAsByteArrayAsync());

        var caseReceiptResp = await client.GetAsync($"/api/v1/cases/{createdCase.Id}/receipt.pdf?lang=ar");
        Assert.Equal(HttpStatusCode.OK, caseReceiptResp.StatusCode);
        AssertValidPdf(await caseReceiptResp.Content.ReadAsByteArrayAsync());

        var invReceiptResp = await client.GetAsync($"/api/v1/invoices/{invoice.Id}/pdf?format=receipt&lang=ar");
        Assert.Equal(HttpStatusCode.OK, invReceiptResp.StatusCode);
        AssertValidPdf(await invReceiptResp.Content.ReadAsByteArrayAsync());

        var mainInvoiceResp = await client.GetAsync($"/api/v1/invoices/{invoice.Id}/pdf?format=invoice&lang=ar");
        Assert.Equal(HttpStatusCode.OK, mainInvoiceResp.StatusCode);
        AssertValidPdf(await mainInvoiceResp.Content.ReadAsByteArrayAsync());
    }

    [Fact]
    public async Task SelectiveInvoicingAndDateFilters_BillOnlySelectedCasesAndFilterByWindow()
    {
        using var client = factory.CreateClient();
        await ApiTestHelpers.RegisterAndAuthenticateLabAsync(client, "selinv");

        var (doctor, c1) = await ApiTestHelpers.CreateDoctorAndCaseAsync(client);
        var services = (await client.GetFromJsonAsync<List<LabServiceDto>>("/api/v1/lab/services"))!;
        var svc = services.First(s => s.UnitType == ServiceUnitType.PerTooth);

        var c2 = (await (await client.PostAsJsonAsync("/api/v1/cases", new CreateCaseRequest(
            DoctorId: doctor.Id, ClinicId: c1.ClinicId, PatientName: "مريض 2",
            ImpressionMode: ImpressionMode.IntraoralDigitalScan, DeliveryMethod: DeliveryMethod.LabCourier,
            PickupAddress: "القاهرة", DueDateUtc: DateTimeOffset.UtcNow.AddDays(3),
            IsUrgent: false, IsMockup: false, Notes: "", DiscountAmount: 0m, AdvanceDepositAmount: 0m,
            Items: [new CaseItemInput(svc.Id, "21, 22", "A2")]))).Content.ReadFromJsonAsync<CaseDetailDto>())!;

        var c3 = (await (await client.PostAsJsonAsync("/api/v1/cases", new CreateCaseRequest(
            DoctorId: doctor.Id, ClinicId: c1.ClinicId, PatientName: "مريض 3",
            ImpressionMode: ImpressionMode.IntraoralDigitalScan, DeliveryMethod: DeliveryMethod.LabCourier,
            PickupAddress: "القاهرة", DueDateUtc: DateTimeOffset.UtcNow.AddDays(3),
            IsUrgent: false, IsMockup: false, Notes: "", DiscountAmount: 0m, AdvanceDepositAmount: 0m,
            Items: [new CaseItemInput(svc.Id, "31", "A3")]))).Content.ReadFromJsonAsync<CaseDetailDto>())!;

        // 1. Bill ONLY c1 and c3 (leave c2 uninvoiced!)
        var consRes = await client.PostAsJsonAsync("/api/v1/invoices/consolidated",
            new IssueConsolidatedInvoiceRequest(doctor.Id, [c1.Id, c3.Id]));
        Assert.Equal(HttpStatusCode.Created, consRes.StatusCode);
        var inv = (await consRes.Content.ReadFromJsonAsync<InvoiceDetailDto>())!;
        Assert.Equal(2, inv.Lines.Select(l => l.CaseId).Distinct().Count());
        Assert.Contains(inv.Lines, l => l.CaseId == c1.Id);
        Assert.Contains(inv.Lines, l => l.CaseId == c3.Id);
        Assert.DoesNotContain(inv.Lines, l => l.CaseId == c2.Id);

        // 2. Verify c2 remains uninvoiced while c1 & c3 are invoiced
        var uninvoiced = (await client.GetFromJsonAsync<PagedResult<CaseSummaryDto>>(
            $"/api/v1/cases?doctorId={doctor.Id}&billingState=uninvoiced"))!;
        Assert.Single(uninvoiced.Items);
        Assert.Equal(c2.Id, uninvoiced.Items[0].Id);

        // 3. Date-range filtering: current week returns the invoice; far-past month returns 0
        var fromNow = Uri.EscapeDataString(DateTimeOffset.UtcNow.AddDays(-7).ToString("O"));
        var toNow = Uri.EscapeDataString(DateTimeOffset.UtcNow.AddDays(1).ToString("O"));
        var inWindow = (await client.GetFromJsonAsync<PagedResult<InvoiceSummaryDto>>(
            $"/api/v1/invoices?doctorId={doctor.Id}&fromDate={fromNow}&toDate={toNow}"))!;
        Assert.Contains(inWindow.Items, i => i.Id == inv.Id);

        var pastFrom = Uri.EscapeDataString("2020-01-01T00:00:00Z");
        var pastTo = Uri.EscapeDataString("2020-01-31T23:59:59Z");
        var outWindow = (await client.GetFromJsonAsync<PagedResult<InvoiceSummaryDto>>(
            $"/api/v1/invoices?doctorId={doctor.Id}&fromDate={pastFrom}&toDate={pastTo}"))!;
        Assert.Empty(outWindow.Items);
    }
}
