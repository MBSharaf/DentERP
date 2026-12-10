using System.IO.Compression;
using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using Denttag.Application.Accounting;
using Denttag.Application.Auth;
using Denttag.Application.DataTransfer;
using Denttag.Application.Platform;
using Denttag.Application.Staff;
using Denttag.Domain.Entities;
using Denttag.Domain.Enums;
using Microsoft.AspNetCore.Mvc.Testing;

namespace Denttag.Integration.Tests;

public sealed class NotificationAndDataTransferTests(WebApplicationFactory<Program> factory)
    : IClassFixture<WebApplicationFactory<Program>>
{
    [Fact]
    public async Task Notifications_PermissionFiltering_SmartReminderDeduplication_And_DataTransferSecurity_WorkEndToEnd()
    {
        using var labA = factory.CreateClient();
        using var labB = factory.CreateClient();
        await ApiTestHelpers.RegisterAndAuthenticateLabAsync(labA, "ntdtA");
        await ApiTestHelpers.RegisterAndAuthenticateLabAsync(labB, "ntdtB");

        // Seed Tenant B distinctive secret data to prove ZERO cross-tenant leak in Tenant A's Full Backup ZIP
        var (docB, _) = await ApiTestHelpers.CreateDoctorAndCaseAsync(labB);

        // Create a Technician (NO CanViewFinance!) and a LabManager inside Lab A
        var techEmail = $"tech.{Guid.NewGuid():N}@denttag.test";
        var mgrEmail = $"mgr.{Guid.NewGuid():N}@denttag.test";
        (await labA.PostAsJsonAsync("/api/v1/lab/staff", new CreateStaffMemberRequest(
            "Tech Ali", techEmail, "01055511122", "Tech@12345", AppRoles.Technician))).EnsureSuccessStatusCode();
        (await labA.PostAsJsonAsync("/api/v1/lab/staff", new CreateStaffMemberRequest(
            "Mgr Sara", mgrEmail, "01055533344", "Mgr@123456", AppRoles.LabManager))).EnsureSuccessStatusCode();

        using var tech = factory.CreateClient();
        var techAuth = (await (await tech.PostAsJsonAsync("/api/v1/auth/login", new LoginRequest(techEmail, "Tech@12345")))
            .Content.ReadFromJsonAsync<AuthResponse>())!;
        tech.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", techAuth.AccessToken);

        using var mgr = factory.CreateClient();
        var mgrAuth = (await (await mgr.PostAsJsonAsync("/api/v1/auth/login", new LoginRequest(mgrEmail, "Mgr@123456")))
            .Content.ReadFromJsonAsync<AuthResponse>())!;
        mgr.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", mgrAuth.AccessToken);

        // 1. Trigger a Financial notification (Payment recorded) -> LabOwner MUST see it, Technician MUST NOT!
        var (docA, _) = await ApiTestHelpers.CreateDoctorAndCaseAsync(labA);
        (await labA.PostAsJsonAsync("/api/v1/payments", new RecordPaymentRequest(
            docA.Id, 1500m, PaymentMethod.Cash, null, "REF-FIN", "Paid", AutoAllocateFifo: true))).EnsureSuccessStatusCode();

        var ownerFeed = (await labA.GetFromJsonAsync<NotificationsFeedDto>("/api/v1/notifications?category=Financial"))!;
        Assert.Contains(ownerFeed.Items, n => n.EventType == "PaymentRecorded");

        var techFeed = (await tech.GetFromJsonAsync<NotificationsFeedDto>("/api/v1/notifications"))!;
        Assert.DoesNotContain(techFeed.Items, n => n.Category == "Financial" || n.EventType == "PaymentRecorded");

        // 2. Notification Preferences + Smart Reminders Deduplication
        var prefRes = await labA.PutAsJsonAsync("/api/v1/notifications/preferences",
            new NotificationPreferencesDto(["Production", "Cases", "DesignApproval", "Financial", "Inventory"], true, true, false, false));
        Assert.Equal(HttpStatusCode.OK, prefRes.StatusCode);

        var rulesRes = await labA.PutAsJsonAsync("/api/v1/notifications/reminder-rules",
            new SmartReminderRuleDto(24, 48, 24, 24, 24, 30, true));
        Assert.Equal(HttpStatusCode.OK, rulesRes.StatusCode);

        // Run smart reminders twice -> second run must produce zero duplicate alerts
        var run1 = (await (await labA.PostAsync("/api/v1/notifications/run-reminders", null))
            .Content.ReadFromJsonAsync<SmartReminderRunSummaryDto>())!;
        var run2 = (await (await labA.PostAsync("/api/v1/notifications/run-reminders", null))
            .Content.ReadFromJsonAsync<SmartReminderRunSummaryDto>())!;
        Assert.Equal(0, run2.DesignRemindersSent + run2.CaseOverdueRemindersSent + run2.SupplierOverdueRemindersSent + run2.LowStockRemindersSent + run2.ReceivablesRemindersSent);
        _ = run1;

        // 3. Doctor CSV UTF-8 Import (Arabic + French + Duplicate + Error row)
        var csv = "\uFEFFDoctor Name,Phone,Email,Clinic Name,Branch,Address,Specialization,Default Pricing,Notes,Status\n" +
                  "د. كريم محمود,01098765432,karim@clinic.eg,عيادة النخبة,المعادي,شارع 9,Prosthodontics,10,VIP,Active\n" +
                  "Dr. François Dubois,+33612345678,francois@cabinet.fr,Cabinet Lumière,Paris,12 Rue de Rivoli,Implantologie,5,Note FR,Active\n" +
                  $"Duplicate Doc,{docA.Phone},dup@clinic.eg,Dup Clinic,Cairo,Addr,General,0,,Active\n" +
                  "Bad Row,12,not-an-email,Clinic,Cairo,Addr,General,abc,,Active\n";

        var mapping = new DoctorImportMapping(
            "Doctor Name", "Phone", "Email", "Clinic Name", "Branch", "Address",
            "Specialization", "Default Pricing", "Notes", "Status");
        var mappingJson = JsonSerializer.Serialize(mapping, new JsonSerializerOptions(JsonSerializerDefaults.Web));

        using var previewForm = new MultipartFormDataContent();
        previewForm.Add(new ByteArrayContent(Encoding.UTF8.GetBytes(csv)), "file", "doctors.csv");
        var preview = (await (await labA.PostAsync("/api/v1/data-transfer/doctors/preview", previewForm))
            .Content.ReadFromJsonAsync<CsvPreviewResponse>())!;
        Assert.Equal(4, preview.TotalRows);
        Assert.Equal("Doctor Name", preview.SuggestedMapping["doctorName"]);

        using var valForm = new MultipartFormDataContent();
        valForm.Add(new ByteArrayContent(Encoding.UTF8.GetBytes(csv)), "file", "doctors.csv");
        valForm.Add(new StringContent(mappingJson), "mappingJson");
        var validation = (await (await labA.PostAsync("/api/v1/data-transfer/doctors/validate", valForm))
            .Content.ReadFromJsonAsync<DoctorImportValidationSummary>())!;
        Assert.Equal(2, validation.ValidNewCount);
        Assert.Equal(1, validation.DuplicateCount);
        Assert.Equal(1, validation.ErrorCount);

        using var impForm = new MultipartFormDataContent();
        impForm.Add(new ByteArrayContent(Encoding.UTF8.GetBytes(csv)), "file", "doctors.csv");
        impForm.Add(new StringContent(mappingJson), "mappingJson");
        impForm.Add(new StringContent(((int)DuplicateHandlingMode.Skip).ToString()), "duplicateMode");
        var impRes = (await (await labA.PostAsync("/api/v1/data-transfer/doctors/import", impForm))
            .Content.ReadFromJsonAsync<DoctorImportResultDto>())!;
        Assert.Equal(2, impRes.ImportedCount);
        Assert.Equal(1, impRes.SkippedCount);
        Assert.Equal(1, impRes.FailedCount);
        Assert.False(string.IsNullOrWhiteSpace(impRes.ErrorCsvBase64));

        // 4. Data Export Center + RBAC Check
        var expCsv = await labA.GetAsync("/api/v1/data-transfer/export?entity=Doctors&format=csv");
        Assert.Equal(HttpStatusCode.OK, expCsv.StatusCode);
        var expCsvText = Encoding.UTF8.GetString(await expCsv.Content.ReadAsByteArrayAsync());
        Assert.Contains("د. كريم محمود", expCsvText);
        Assert.Contains("Dr. François Dubois", expCsvText);

        var expXlsx = await labA.GetAsync("/api/v1/data-transfer/export?entity=Workflows&format=xlsx");
        Assert.Equal(HttpStatusCode.OK, expXlsx.StatusCode);

        // Technician MUST be blocked from exporting Financial Invoices!
        var techFinExport = await tech.GetAsync("/api/v1/data-transfer/export?entity=Invoices&format=csv");
        Assert.True(techFinExport.StatusCode is HttpStatusCode.Forbidden or HttpStatusCode.Unauthorized);

        // 5. Full Tenant ZIP Export — LabManager blocked (403); LabOwner succeeds with ZERO secrets & ZERO Tenant B data!
        Assert.Equal(HttpStatusCode.Forbidden, (await mgr.GetAsync("/api/v1/data-transfer/full-tenant-zip")).StatusCode);

        var zipRes = await labA.GetAsync("/api/v1/data-transfer/full-tenant-zip");
        Assert.Equal(HttpStatusCode.OK, zipRes.StatusCode);
        var zipBytes = await zipRes.Content.ReadAsByteArrayAsync();

        using var zipStream = new MemoryStream(zipBytes);
        using var zip = new ZipArchive(zipStream, ZipArchiveMode.Read);
        Assert.NotNull(zip.GetEntry("manifest.json"));
        Assert.NotNull(zip.GetEntry("data/doctors.json"));
        Assert.NotNull(zip.GetEntry("data/cases.json"));
        Assert.NotNull(zip.GetEntry("data/employees.json"));

        foreach (var entry in zip.Entries)
        {
            if (!entry.FullName.EndsWith(".json", StringComparison.OrdinalIgnoreCase)
                && !entry.FullName.EndsWith(".csv", StringComparison.OrdinalIgnoreCase))
                continue;

            using var reader = new StreamReader(entry.Open(), Encoding.UTF8);
            var text = await reader.ReadToEndAsync();
            // Zero credential/secret leakage
            Assert.DoesNotContain("passwordHash", text, StringComparison.OrdinalIgnoreCase);
            Assert.DoesNotContain("financePinHash", text, StringComparison.OrdinalIgnoreCase);
            Assert.DoesNotContain("securityStamp", text, StringComparison.OrdinalIgnoreCase);
            Assert.DoesNotContain("protectedToken", text, StringComparison.OrdinalIgnoreCase);
            Assert.DoesNotContain("protectedShareToken", text, StringComparison.OrdinalIgnoreCase);
            Assert.DoesNotContain("shareTokenHash", text, StringComparison.OrdinalIgnoreCase);
            // Zero cross-tenant leakage
            Assert.DoesNotContain(docB.Id.ToString(), text, StringComparison.OrdinalIgnoreCase);
            Assert.DoesNotContain(docB.Phone, text, StringComparison.OrdinalIgnoreCase);
        }
    }
}
