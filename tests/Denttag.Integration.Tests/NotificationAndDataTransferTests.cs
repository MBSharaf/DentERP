using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using Denttag.Application.Accounting;
using Denttag.Application.Auth;
using Denttag.Application.Platform;
using Denttag.Application.Staff;
using Denttag.Domain.Entities;
using Denttag.Domain.Enums;
using ClosedXML.Excel;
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

        // 3. Full lab workbook: owner only, formatted sheets, this lab's data only.
        Assert.Equal(HttpStatusCode.Forbidden, (await mgr.GetAsync("/api/v1/data-transfer/lab-workbook")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await tech.GetAsync("/api/v1/data-transfer/lab-workbook")).StatusCode);

        var wbRes = await labA.GetAsync("/api/v1/data-transfer/lab-workbook");
        Assert.Equal(HttpStatusCode.OK, wbRes.StatusCode);
        Assert.Equal("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", wbRes.Content.Headers.ContentType?.MediaType);

        using var wbStream = new MemoryStream(await wbRes.Content.ReadAsByteArrayAsync());
        using var workbook = new XLWorkbook(wbStream);
        Assert.Equal(["بيانات المعمل", "الحالات", "بنود الحالات", "الدكاترة"], workbook.Worksheets.Select(w => w.Name).ToArray());
        Assert.All(workbook.Worksheets, w => Assert.True(w.RightToLeft));

        var allText = string.Join("\n", workbook.Worksheets.SelectMany(w => w.CellsUsed()).Select(c => c.GetFormattedString()));
        Assert.Contains(docA.Phone, allText);
        Assert.DoesNotContain(docB.Phone, allText);

        var casesSheet = workbook.Worksheet("الحالات");
        Assert.Equal("رقم الحالة", casesSheet.Cell(4, 1).GetString());
        Assert.Equal("الإجمالي", casesSheet.LastRowUsed()!.Cell(1).GetString());
    }
}
