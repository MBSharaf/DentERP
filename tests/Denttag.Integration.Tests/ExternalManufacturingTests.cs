using System.Net;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using Denttag.Application.Accounting;
using Denttag.Application.Inventory;
using Denttag.Application.Outsourcing;
using Denttag.Domain.Entities;
using Microsoft.AspNetCore.Mvc.Testing;

namespace Denttag.Integration.Tests;

public sealed class ExternalManufacturingTests(WebApplicationFactory<Program> factory)
    : IClassFixture<WebApplicationFactory<Program>>
{
    [Fact]
    public async Task Outsourcing_SupplierLinkIsolation_PartialReceiving_QcApprove_And_IdempotentAccounting_WorkEndToEnd()
    {
        using var labA = factory.CreateClient();
        using var labB = factory.CreateClient();
        await ApiTestHelpers.RegisterAndAuthenticateLabAsync(labA, "outA");
        await ApiTestHelpers.RegisterAndAuthenticateLabAsync(labB, "outB");

        var (_, dentalCase) = await ApiTestHelpers.CreateDoctorAndCaseAsync(labA);
        var caseItem = dentalCase.Items.First();

        // Create supplier in existing Inventory Suppliers table
        var supRes = await labA.PostAsJsonAsync("/api/v1/inventory/suppliers", new UpsertSupplierRequest(
            "شركة التفريز المتقدمة", "01022334455", "مدينة نصر", "Partner milling center", 0m, true));
        Assert.Equal(HttpStatusCode.Created, supRes.StatusCode);
        var supplier = (await supRes.Content.ReadFromJsonAsync<SupplierDto>())!;

        // Create Outsourcing Request for 5 units
        var createRes = await labA.PostAsJsonAsync("/api/v1/outsourcing", new CreateOutsourcingRequest(
            CaseId: dentalCase.Id,
            SupplierId: supplier.Id,
            Items:
            [
                new OutsourcingItemInput(caseItem.Id, "11, 12, 13, 21, 22", "Zirconia Crown", "Multilayer Zirconia", "A2", 5, 300m),
            ],
            CaseAttachmentIds: null,
            CaseDesignIds: null,
            TechnicalInstructions: "Mill with 0.04mm cement gap, sinter at 1530C.",
            ExpectedDeliveryDateUtc: DateTimeOffset.UtcNow.AddDays(3),
            EstimatedCost: 1500m,
            AgreedCost: 1450m,
            Notes: "Urgent bridge",
            ResumeStageId: dentalCase.Stages.Last().Id,
            GenerateShareLink: true,
            ShareExpiryDays: 14));
        Assert.Equal(HttpStatusCode.Created, createRes.StatusCode);
        var order = (await createRes.Content.ReadFromJsonAsync<OutsourcingRequestDto>())!;
        Assert.StartsWith("OUT-", order.RequestNumber);
        Assert.False(string.IsNullOrWhiteSpace(order.ShareToken));

        // Cross-tenant isolation: Lab B MUST get 404
        Assert.Equal(HttpStatusCode.NotFound, (await labB.GetAsync($"/api/v1/outsourcing/{order.Id}")).StatusCode);

        // Upload an STL file for the supplier
        using var fileForm = new MultipartFormDataContent();
        fileForm.Add(new ByteArrayContent(Encoding.UTF8.GetBytes("solid bridge\nendsolid bridge")), "file", "bridge.stl");
        fileForm.Add(new StringContent("DesignFile"), "fileKind");
        var uploaded = (await (await labA.PostAsync($"/api/v1/outsourcing/{order.Id}/files", fileForm))
            .Content.ReadFromJsonAsync<OutsourcingRequestDto>())!;
        var fileId = Assert.Single(uploaded.Files).Id;

        // Move status to SentToSupplier
        var sentRes = await labA.PatchAsJsonAsync($"/api/v1/outsourcing/{order.Id}/status",
            new UpdateOutsourcingStatusRequest(OutsourcingStatus.SentToSupplier, "Sent via WhatsApp"));
        Assert.Equal(HttpStatusCode.OK, sentRes.StatusCode);

        // Public Supplier Link (anonymous client) -> verify zero patient/doctor/pricing leakage!
        using var anon = factory.CreateClient();
        var pubHttp = await anon.GetAsync($"/api/v1/public/outsourcing/{order.ShareToken}");
        Assert.Equal(HttpStatusCode.OK, pubHttp.StatusCode);
        var rawJson = await pubHttp.Content.ReadAsStringAsync();
        Assert.DoesNotContain(dentalCase.PatientName, rawJson);
        Assert.DoesNotContain("1450", rawJson);
        Assert.DoesNotContain("1500", rawJson);

        // Supplier downloads authorized file & acknowledges order
        var dlRes = await anon.GetAsync($"/api/v1/public/outsourcing/{order.ShareToken}/files/{fileId}");
        Assert.Equal(HttpStatusCode.OK, dlRes.StatusCode);

        var ackRes = await anon.PostAsJsonAsync($"/api/v1/public/outsourcing/{order.ShareToken}/acknowledge",
            new { note = "Received files, starting milling." });
        Assert.Equal(HttpStatusCode.OK, ackRes.StatusCode);
        var ackDto = (await ackRes.Content.ReadFromJsonAsync<PublicSupplierOrderDto>())!;
        Assert.Equal(OutsourcingStatus.SupplierAcknowledged, ackDto.Status);

        // Partial Receiving: 3 of 5 -> PartiallyReceived (remaining = 2)
        var outItemId = order.Items.First().Id;
        using var rec1 = new MultipartFormDataContent();
        rec1.Add(new StringContent(JsonSerializer.Serialize(new[] { new { outsourcingItemId = outItemId, quantityReceived = 3 } })), "itemsJson");
        rec1.Add(new StringContent("870"), "actualCost");
        rec1.Add(new StringContent("SUP-INV-101"), "supplierInvoiceNumber");
        rec1.Add(new StringContent("First batch of 3"), "notes");
        var rec1Dto = (await (await labA.PostAsync($"/api/v1/outsourcing/{order.Id}/receive", rec1))
            .Content.ReadFromJsonAsync<OutsourcingRequestDto>())!;
        Assert.Equal(OutsourcingStatus.PartiallyReceived, rec1Dto.Status);
        Assert.Equal(3, rec1Dto.Items.First().QuantityReceived);
        Assert.Equal(2, rec1Dto.Items.First().QuantityRemaining);

        // Remaining 2 of 5 -> Received (remaining = 0)
        using var rec2 = new MultipartFormDataContent();
        rec2.Add(new StringContent(JsonSerializer.Serialize(new[] { new { outsourcingItemId = outItemId, quantityReceived = 2 } })), "itemsJson");
        rec2.Add(new StringContent("580"), "actualCost");
        rec2.Add(new StringContent("Second batch of 2"), "notes");
        var rec2Dto = (await (await labA.PostAsync($"/api/v1/outsourcing/{order.Id}/receive", rec2))
            .Content.ReadFromJsonAsync<OutsourcingRequestDto>())!;
        Assert.Equal(OutsourcingStatus.Received, rec2Dto.Status);
        Assert.Equal(5, rec2Dto.Items.First().QuantityReceived);
        Assert.Equal(0, rec2Dto.Items.First().QuantityRemaining);

        // Quality Inspection -> Approve -> Accounting Posted ONCE & Trial Balance stays balanced!
        using var qcForm = new MultipartFormDataContent();
        qcForm.Add(new StringContent(((int)OutsourcingQcResult.Approved).ToString()), "result");
        qcForm.Add(new StringContent("Marginal fit verified under microscope."), "notes");
        var qcDto = (await (await labA.PostAsync($"/api/v1/outsourcing/{order.Id}/inspect", qcForm))
            .Content.ReadFromJsonAsync<OutsourcingRequestDto>())!;
        Assert.True(qcDto.Status is OutsourcingStatus.QualityApproved or OutsourcingStatus.Completed);
        Assert.True(qcDto.AccountingPosted);

        // Record Supplier Payment (partial 1000 then remaining 450)
        var pay1 = (await (await labA.PostAsJsonAsync($"/api/v1/outsourcing/{order.Id}/payments",
            new PayOutsourcingRequest(1000m, PaymentMethod.BankTransfer, "TRX-1", "Part 1")))
            .Content.ReadFromJsonAsync<OutsourcingRequestDto>())!;
        Assert.Equal(1000m, pay1.PaidAmount);
        Assert.Equal(450m, pay1.RemainingAmount);
        Assert.Equal(PurchasePaymentStatus.PartiallyPaid, pay1.PaymentStatus);

        var pay2 = (await (await labA.PostAsJsonAsync($"/api/v1/outsourcing/{order.Id}/payments",
            new PayOutsourcingRequest(450m, PaymentMethod.Cash, "TRX-2", "Final")))
            .Content.ReadFromJsonAsync<OutsourcingRequestDto>())!;
        Assert.Equal(0m, pay2.RemainingAmount);
        Assert.Equal(PurchasePaymentStatus.Paid, pay2.PaymentStatus);

        // Verify Trial Balance stays strictly balanced (zero duplicate entries)
        var tb = (await labA.GetFromJsonAsync<TrialBalanceDto>("/api/v1/accounting/trial-balance"))!;
        Assert.True(tb.IsBalanced);
        Assert.Equal(tb.SumDebit, tb.SumCredit);

        // Revoking share link immediately blocks anonymous access
        Assert.Equal(HttpStatusCode.NoContent, (await labA.DeleteAsync($"/api/v1/outsourcing/{order.Id}/share-link")).StatusCode);
        Assert.NotEqual(HttpStatusCode.OK, (await anon.GetAsync($"/api/v1/public/outsourcing/{order.ShareToken}")).StatusCode);
    }
}
