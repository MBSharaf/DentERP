using System.Net;
using System.Net.Http.Json;
using System.Text;
using DentERP.Application.Cases;
using DentERP.Application.Doctors;
using DentERP.Application.Eta;
using DentERP.Application.Invoices;
using DentERP.Application.Services;
using DentERP.Domain.Entities;
using DentERP.Infrastructure.Eta;
using Microsoft.AspNetCore.Mvc.Testing;

namespace DentERP.Integration.Tests;

public sealed class EtaCanonicalSerializerTests
{
    [Fact]
    public void CanonicalSerializer_MatchesOfficialEtaUppercasedArrayDuplicationSpec()
    {
        const string sample = """{"issuer":{"id":"123456789"},"invoiceLines":[{"quantity":2.00000,"total":2800.00000}],"totalAmount":2800.00000}""";

        var canonical = EtaCanonicalSerializer.Serialize(sample);

        Assert.Equal(
            "\"ISSUER\"\"ID\"\"123456789\"\"INVOICELINES\"\"INVOICELINES\"\"QUANTITY\"\"2.00000\"\"TOTAL\"\"2800.00000\"\"TOTALAMOUNT\"\"2800.00000\"",
            canonical);

        var hash = EtaCanonicalSerializer.ComputeSha256Hex(canonical);
        Assert.Equal(64, hash.Length);
        Assert.Equal(hash, EtaCanonicalSerializer.ComputeSha256Hex(canonical));
    }

    [Fact]
    public void EmbedSignature_PreservesExactOriginalNumericLiterals()
    {
        const string unsigned = """{"internalId":"INV-1","totalAmount":10.50}""";
        var signed = EtaCanonicalSerializer.EmbedSignaturePreservingPayload(unsigned, "I", "BASE64SIG==");

        Assert.Contains("\"totalAmount\":10.50,", signed);
        Assert.Contains("\"signatures\":[{\"signatureType\":\"I\",\"value\":\"BASE64SIG==\"}]", signed);
    }
}

public sealed class EtaWorkflowTests(WebApplicationFactory<Program> factory)
    : IClassFixture<WebApplicationFactory<Program>>
{
    [Fact]
    public async Task EtaConfigEncryption_CanonicalPrep_SignedSubmit_And_DuplicateGuard_Pass()
    {
        using var client = factory.CreateClient();
        await ApiTestHelpers.RegisterAndAuthenticateLabAsync(client, "etalab");

        // 1. Save encrypted ETA config and verify secret is never echoed back
        var cfgRes = await client.PutAsJsonAsync("/api/v1/eta/config", new UpdateEtaConfigRequest(
            EtaEnvironment.PreProd,
            ClientId: "eta-client-id-998877",
            ClientSecret: "super-secret-eta-value",
            PosSerial: "DENT-POS-01",
            PosOsVersion: "Windows 11",
            DefaultDocumentType: "I",
            IsEnabled: false));
        Assert.Equal(HttpStatusCode.OK, cfgRes.StatusCode);
        var cfgText = await cfgRes.Content.ReadAsStringAsync();
        Assert.DoesNotContain("super-secret-eta-value", cfgText);
        Assert.DoesNotContain("eta-client-id-998877", cfgText);

        // 2. Create case + invoice
        var services = await client.GetFromJsonAsync<List<LabServiceDto>>("/api/v1/lab/services");
        var zirc = services!.First(s => s.NameEn.Contains("Zirconia Monolithic"));
        var doc = await (await client.PostAsJsonAsync("/api/v1/doctors", new UpsertDoctorRequest(
            "د. أيمن فؤاد", "Dr. Ayman Fouad", "01066554433", TaxRegistrationNumber: "333444555", EtaReceiverType: "B")))
            .Content.ReadFromJsonAsync<DoctorDetailDto>();

        var c = await (await client.PostAsJsonAsync("/api/v1/cases", new CreateCaseRequest(
            doc!.Id, null, "Patient ETA", ImpressionMode.IntraoralDigitalScan, DeliveryMethod.Pickup, "",
            DateTimeOffset.UtcNow.AddDays(3), false, false, "", 0m, 0m,
            [new CaseItemInput(zirc.Id, "11, 21", "A2")])))
            .Content.ReadFromJsonAsync<CaseDetailDto>();

        var inv = await (await client.PostAsJsonAsync("/api/v1/invoices/single-case",
            new IssueSingleCaseInvoiceRequest(c!.Id, VatRate: 14m)))
            .Content.ReadFromJsonAsync<InvoiceDetailDto>();

        // 3. Prepare canonical string for USB e-Token signing
        var prepRes = await client.PostAsync($"/api/v1/eta/invoices/{inv!.Id}/prepare-canonical", null);
        Assert.Equal(HttpStatusCode.OK, prepRes.StatusCode);
        var prepared = await prepRes.Content.ReadFromJsonAsync<EtaPreparedCanonicalDto>();
        Assert.NotNull(prepared);
        Assert.Equal(64, prepared.CanonicalSha256Hex.Length);
        Assert.Contains("\"INTERNALID\"", prepared.CanonicalString);

        // 4. Submit signed payload (simulated CAdES-BES base64 signature)
        var fakeSig = Convert.ToBase64String(Encoding.UTF8.GetBytes("CADES-BES-PREPROD-SIGNATURE"));
        var subRes = await client.PostAsJsonAsync($"/api/v1/eta/invoices/{inv.Id}/submit-signed",
            new SubmitSignedEtaRequest(fakeSig));
        Assert.Equal(HttpStatusCode.OK, subRes.StatusCode);
        var etaDoc = await subRes.Content.ReadFromJsonAsync<EtaDocumentDto>();
        Assert.Equal(EtaDocumentStatus.Submitted, etaDoc!.Status);

        // 5. Review Focus #4b: Duplicate submission within 10-minute window must fail with 409
        var dupSub = await client.PostAsJsonAsync($"/api/v1/eta/invoices/{inv.Id}/submit-signed",
            new SubmitSignedEtaRequest(fakeSig));
        Assert.Equal(HttpStatusCode.Conflict, dupSub.StatusCode);

        // 6. Status polling transitions PreProd submission to Valid
        var statusDoc = await client.GetFromJsonAsync<EtaDocumentDto>($"/api/v1/eta/documents/{etaDoc.Id}/status");
        Assert.Equal(EtaDocumentStatus.Valid, statusDoc!.Status);
    }
}
