using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text;
using Denttag.Application.Auth;
using Denttag.Application.Cases;
using Denttag.Application.Common;
using Denttag.Application.Doctors;
using Denttag.Application.Platform;
using Denttag.Application.Services;
using Denttag.Application.Staff;
using Denttag.Domain.Entities;
using Denttag.Domain.Enums;
using Microsoft.AspNetCore.Hosting;
using Denttag.Domain.Rules;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.Configuration;

namespace Denttag.Integration.Tests;

public sealed class Dec8LaunchAndSecurityTests(WebApplicationFactory<Program> factory)
    : IClassFixture<WebApplicationFactory<Program>>
{
    [Fact]
    public async Task TechnicianCommissions_QualityRate_PostToExpenses_DoublePostGuard_And_ExcelExport()
    {
        using var client = factory.CreateClient();
        await ApiTestHelpers.RegisterAndAuthenticateLabAsync(client, "commlab");

        // 1. Create technician + doctor + service + case assigned to technician
        var techRes = await client.PostAsJsonAsync("/api/v1/lab/staff", new CreateStaffMemberRequest(
            FullName: "م. طارق زيركون",
            Email: $"tech.{Guid.NewGuid():N}@denttag.test",
            Phone: "01099887766",
            Password: "Password123!",
            Role: AppRoles.Technician,
            CanViewPrices: false,
            SpecialtyLabel: "فني زيركون"));
        techRes.EnsureSuccessStatusCode();
        var tech = (await techRes.Content.ReadFromJsonAsync<StaffMemberDto>())!;

        // 2. Configure technician compensation: Base 3000 + 50 EGP/unit, Fixed 100 EGP remake penalty
        var cfgRes = await client.PutAsJsonAsync($"/api/v1/lab/technician-commissions/configs/{tech.Id}",
            new UpsertTechnicianCompensationRequest(
                PayModel: TechnicianPayModel.BaseSalaryPlusPerUnit,
                BaseMonthlySalary: 3000m,
                DefaultRatePerUnit: 50m,
                ServiceRates: null,
                RemakePenaltyModel: RemakePenaltyModel.FixedAmountPerRemake,
                RemakePenaltyValue: 100m,
                Notes: "Test commission plan"));
        cfgRes.EnsureSuccessStatusCode();

        var docRes = await client.PostAsJsonAsync("/api/v1/doctors", new UpsertDoctorRequest(
            FullNameAr: "د. شريف عمولات",
            Phone: "01112223344",
            InitialClinicName: "عيادة الشروق",
            InitialClinicAddress: "الحي الثاني"));
        docRes.EnsureSuccessStatusCode();
        var doc = (await docRes.Content.ReadFromJsonAsync<DoctorDetailDto>())!;

        var services = (await client.GetFromJsonAsync<List<LabServiceDto>>("/api/v1/lab/services"))!;
        var svc = services.First(s => s.UnitType == ServiceUnitType.PerTooth);

        // Create 4-unit case assigned to tech and complete its first stage
        var caseRes = await client.PostAsJsonAsync("/api/v1/cases", new CreateCaseRequest(
            DoctorId: doc.Id,
            ClinicId: null,
            PatientName: "محمود إبراهيم",
            ImpressionMode: ImpressionMode.IntraoralDigitalScan,
            DeliveryMethod: DeliveryMethod.LabCourier,
            PickupAddress: "الشروق",
            DueDateUtc: DateTimeOffset.UtcNow.AddDays(3),
            IsUrgent: false,
            IsMockup: false,
            Notes: "",
            DiscountAmount: 0m,
            AdvanceDepositAmount: 0m,
            Items: [new CaseItemInput(svc.Id, "11,12,21,22", "A2")],
            Stages: [ProductionStage.Design],
            InitialTechnicianId: tech.Id));
        caseRes.EnsureSuccessStatusCode();
        var createdCase = (await caseRes.Content.ReadFromJsonAsync<CaseDetailDto>())!;

        var stage = createdCase.Stages.First();
        var doneRes = await client.PatchAsJsonAsync($"/api/v1/cases/{createdCase.Id}/stages/{stage.Id}",
            new UpdateCaseStageRequest(StageStatus.Completed, tech.Id, "Done cleanly"));
        doneRes.EnsureSuccessStatusCode();

        // Trigger 1 LabFault Remake attributed to tech
        var remakeRes = await client.PostAsJsonAsync($"/api/v1/cases/{createdCase.Id}/remake",
            new CreateRemakeRequest(
                Reason: "Shade adjustment",
                FaultParty: RemakeFaultParty.LabFault,
                DueDateUtc: DateTimeOffset.UtcNow.AddDays(1),
                Notes: null,
                ResponsibleTechnicianId: tech.Id,
                ReassignToTechnicianId: tech.Id));
        remakeRes.EnsureSuccessStatusCode();

        // 3. Query report: 3 days of a 3000 salary + (4 units * 50 = 200) - (1 remake * 100 = 100), Quality = 50% (1 good / 2 total)
        var fromUtc = DateTimeOffset.UtcNow.AddDays(-1);
        var toUtc = DateTimeOffset.UtcNow.AddDays(1);
        var report = (await client.GetFromJsonAsync<TechnicianProductivityReportDto>(
            $"/api/v1/lab/technician-commissions/report?fromUtc={Uri.EscapeDataString(fromUtc.ToString("O"))}&toUtc={Uri.EscapeDataString(toUtc.ToString("O"))}"))!;

        var row = Assert.Single(report.Rows, r => r.TechnicianUserId == tech.Id);
        Assert.Equal(1, row.CompletedCasesCount);
        Assert.Equal(4, row.TotalUnitsProduced);
        Assert.Equal(1, row.RemakesCausedCount);
        Assert.Equal(50.0m, row.QualityRatePercent);
        Assert.Equal(200m, row.GrossCommissionAmount);
        Assert.Equal(100m, row.RemakeDeductionAmount);
        var salary = PayrollProration.MonthlySalaryFor(
            3000m, DateOnly.FromDateTime(fromUtc.Date), DateOnly.FromDateTime(toUtc.Date));
        Assert.Equal(salary + 100m, row.NetPayoutAmount);

        // 4. Post settlement to expenses -> succeeds once, second time fails 409 Conflict (double-post guard!)
        var post1 = await client.PostAsJsonAsync("/api/v1/lab/technician-commissions/post-expense",
            new PostTechnicianSettlementRequest(tech.Id, fromUtc, toUtc, "تسوية الشهر"));
        Assert.Equal(HttpStatusCode.Created, post1.StatusCode);

        var post2 = await client.PostAsJsonAsync("/api/v1/lab/technician-commissions/post-expense",
            new PostTechnicianSettlementRequest(tech.Id, fromUtc, toUtc, "تسوية مكررة"));
        Assert.Equal(HttpStatusCode.Conflict, post2.StatusCode);

        // 5. Export Excel -> valid XLSX ZIP magic bytes (PK)
        var xlsxRes = await client.GetAsync("/api/v1/lab/technician-commissions/export-excel");
        xlsxRes.EnsureSuccessStatusCode();
        var bytes = await xlsxRes.Content.ReadAsByteArrayAsync();
        Assert.True(bytes.Length > 2000);
        Assert.Equal((byte)'P', bytes[0]);
        Assert.Equal((byte)'K', bytes[1]);
    }

    [Fact]
    public async Task QuickScan_ByNumber_And_3DUploads_RespectSecurityAndValidation()
    {
        using var client = factory.CreateClient();
        await ApiTestHelpers.RegisterAndAuthenticateLabAsync(client, "scanlab");

        var docRes = await client.PostAsJsonAsync("/api/v1/doctors", new UpsertDoctorRequest(
            "د. هاني سكان", Phone: "01223344556", InitialClinicName: "عيادة النور", InitialClinicAddress: "شارع 9"));
        docRes.EnsureSuccessStatusCode();
        var doc = (await docRes.Content.ReadFromJsonAsync<DoctorDetailDto>())!;
        var svc = (await client.GetFromJsonAsync<List<LabServiceDto>>("/api/v1/lab/services"))!.First(s => s.UnitType == ServiceUnitType.PerTooth);

        var caseRes = await client.PostAsJsonAsync("/api/v1/cases", new CreateCaseRequest(
            doc.Id, null, "أحمد فؤاد", ImpressionMode.IntraoralDigitalScan, DeliveryMethod.LabCourier, "المعادي",
            DateTimeOffset.UtcNow.AddDays(3), false, false, "", 0m, 0m,
            [new CaseItemInput(svc.Id, "11", "A1")], Stages: [ProductionStage.Design]));
        caseRes.EnsureSuccessStatusCode();
        var created = (await caseRes.Content.ReadFromJsonAsync<CaseDetailDto>())!;

        // 1. Lookup by raw CaseNumber AND by DENTTAG:CASE:<number> QR payload
        var qrLookup = await client.GetFromJsonAsync<CaseDetailDto>($"/api/v1/cases/by-number/{Uri.EscapeDataString("DENTTAG:CASE:" + created.CaseNumber)}");
        Assert.NotNull(qrLookup);
        Assert.Equal(created.Id, qrLookup!.Id);

        // 2. Upload valid ASCII STL -> 201 Created
        var validStl = "solid crown\nfacet normal 0 0 1\nouter loop\nvertex 0 0 0\nvertex 10 0 0\nvertex 0 10 0\nendloop\nendfacet\nendsolid crown\n";
        using (var form = new MultipartFormDataContent())
        {
            var fc = new ByteArrayContent(Encoding.ASCII.GetBytes(validStl));
            fc.Headers.ContentType = new MediaTypeHeaderValue("model/stl");
            form.Add(fc, "file", "upper-crown.stl");
            var upRes = await client.PostAsync($"/api/v1/cases/{created.Id}/attachments", form);
            Assert.Equal(HttpStatusCode.Created, upRes.StatusCode);
        }

        // 3. Upload valid PLY -> 201 Created
        var validPly = "ply\nformat ascii 1.0\nelement vertex 3\nproperty float x\nproperty float y\nproperty float z\nend_header\n0 0 0\n1 0 0\n0 1 0\n";
        using (var form = new MultipartFormDataContent())
        {
            var fc = new ByteArrayContent(Encoding.ASCII.GetBytes(validPly));
            fc.Headers.ContentType = new MediaTypeHeaderValue("application/octet-stream");
            form.Add(fc, "file", "jaw.ply");
            var upRes = await client.PostAsync($"/api/v1/cases/{created.Id}/attachments", form);
            Assert.Equal(HttpStatusCode.Created, upRes.StatusCode);
        }

        // 4. Upload XSS <script> disguised as .stl -> 400 Bad Request!
        using (var form = new MultipartFormDataContent())
        {
            var fc = new ByteArrayContent(Encoding.ASCII.GetBytes("<script>alert(1)</script>"));
            form.Add(fc, "file", "evil.stl");
            var evilRes = await client.PostAsync($"/api/v1/cases/{created.Id}/attachments", form);
            Assert.Equal(HttpStatusCode.BadRequest, evilRes.StatusCode);
        }

        // 5. Upload ELF binary disguised as .obj -> 400 Bad Request!
        using (var form = new MultipartFormDataContent())
        {
            var fc = new ByteArrayContent([0x7F, (byte)'E', (byte)'L', (byte)'F', 0x02, 0x01]);
            form.Add(fc, "file", "malware.obj");
            var elfRes = await client.PostAsync($"/api/v1/cases/{created.Id}/attachments", form);
            Assert.Equal(HttpStatusCode.BadRequest, elfRes.StatusCode);
        }
    }

    [Fact]
    public async Task Registration_EnforcesTerms_ValidEgyptianPhone_AndBlocksDuplicateTrialPhone()
    {
        using var client = factory.CreateClient();
        var tag = Guid.NewGuid().ToString("N")[..8];
        var phone = $"015{Random.Shared.Next(10000000, 99999999)}";

        // 1. Missing AcceptTerms -> 400
        var noTerms = await client.PostAsJsonAsync("/api/v1/auth/register-lab", new RegisterLabRequest(
            $"معمل بدون شروط {tag}", $"NoTerms {tag}", "Cairo", "Maadi", phone, "Owner", $"nt.{tag}@denttag.test", "Password123!", AcceptTerms: false));
        Assert.Equal(HttpStatusCode.BadRequest, noTerms.StatusCode);

        // 2. Invalid phone -> 400
        var badPhone = await client.PostAsJsonAsync("/api/v1/auth/register-lab", new RegisterLabRequest(
            $"معمل رقم خطأ {tag}", $"BadPhone {tag}", "Cairo", "Maadi", "12345", "Owner", $"bp.{tag}@denttag.test", "Password123!", AcceptTerms: true));
        Assert.Equal(HttpStatusCode.BadRequest, badPhone.StatusCode);

        // 3. First valid registration -> 201
        var first = await client.PostAsJsonAsync("/api/v1/auth/register-lab", new RegisterLabRequest(
            $"معمل أصلي {tag}", $"Orig {tag}", "Cairo", "Maadi", phone, "Owner One", $"orig.{tag}@denttag.test", "Password123!", AcceptTerms: true));
        Assert.Equal(HttpStatusCode.Created, first.StatusCode);

        // 4. Second registration with SAME phone in +20 format (free-trial abuse!) -> 409 Conflict!
        var dupPhone = await client.PostAsJsonAsync("/api/v1/auth/register-lab", new RegisterLabRequest(
            $"معمل مكرر {tag}", $"Dup {tag}", "Cairo", "Maadi", "+2" + phone, "Owner Two", $"dup.{tag}@denttag.test", "Password123!", AcceptTerms: true));
        Assert.Equal(HttpStatusCode.Conflict, dupPhone.StatusCode);
    }

    [Fact]
    public async Task ForgotAndResetPassword_SupervisedOtp_Works_And_RevokesOldTokens()
    {
        using var ownerClient = factory.CreateClient();
        await ApiTestHelpers.RegisterAndAuthenticateLabAsync(ownerClient, "resetlab");

        var staffEmail = $"staff.{Guid.NewGuid():N}@denttag.test";
        var createRes = await ownerClient.PostAsJsonAsync("/api/v1/lab/staff", new CreateStaffMemberRequest(
            "فني ناسي الباسورد", staffEmail, "01077665544", "OldPass@123", AppRoles.Technician, false));
        createRes.EnsureSuccessStatusCode();

        // Login as technician to get a refresh token that MUST be revoked upon password reset
        using var anonClient = factory.CreateClient();
        var oldLoginRes = await anonClient.PostAsJsonAsync("/api/v1/auth/login", new LoginRequest(staffEmail, "OldPass@123"));
        oldLoginRes.EnsureSuccessStatusCode();
        var oldAuth = (await oldLoginRes.Content.ReadFromJsonAsync<AuthResponse>())!;

        // 1. Technician submits forgot-password request (public endpoint)
        var forgotRes = await anonClient.PostAsJsonAsync("/api/v1/auth/forgot-password",
            new ForgotPasswordRequest(staffEmail, "01077665544"));
        forgotRes.EnsureSuccessStatusCode();

        // 2. LabOwner sees the request and issues 6-digit OTP
        var pending = (await ownerClient.GetFromJsonAsync<List<PasswordResetRequestDto>>("/api/v1/auth/reset-requests"))!;
        var targetReq = Assert.Single(pending, r => r.Email == staffEmail && r.Status == "PendingApproval");

        var issueRes = await ownerClient.PostAsync($"/api/v1/auth/reset-requests/{targetReq.Id}/issue-code", null);
        issueRes.EnsureSuccessStatusCode();
        var issued = (await issueRes.Content.ReadFromJsonAsync<IssueResetCodeResponse>())!;
        Assert.Equal(6, issued.OneTimeCode.Length);

        // 3. Wrong code rejected
        var wrongRes = await anonClient.PostAsJsonAsync("/api/v1/auth/reset-password",
            new ResetPasswordWithCodeRequest(staffEmail, "000000", "NewPass@456"));
        Assert.Equal(HttpStatusCode.BadRequest, wrongRes.StatusCode);

        // 4. Correct code resets password cleanly
        var okReset = await anonClient.PostAsJsonAsync("/api/v1/auth/reset-password",
            new ResetPasswordWithCodeRequest(staffEmail, issued.OneTimeCode, "NewPass@456"));
        Assert.Equal(HttpStatusCode.NoContent, okReset.StatusCode);

        // 5. Old refresh token MUST now be rejected (401)
        var refreshRes = await anonClient.PostAsJsonAsync("/api/v1/auth/refresh", new RefreshTokenRequest(oldAuth.RefreshToken));
        Assert.Equal(HttpStatusCode.Unauthorized, refreshRes.StatusCode);

        // 6. Login with new password succeeds
        var newLogin = await anonClient.PostAsJsonAsync("/api/v1/auth/login", new LoginRequest(staffEmail, "NewPass@456"));
        newLogin.EnsureSuccessStatusCode();
    }

    [Fact]
    public async Task SecurityHeaders_CeoSystemHealth_And_RateLimiting_AreEnforced()
    {
        // Create isolated test factory with strict low Auth rate limit = 4 req/min to verify 429 cleanly
        using var strictFactory = factory.WithWebHostBuilder(b =>
        {
            b.ConfigureAppConfiguration((_, cfg) =>
            {
                cfg.AddInMemoryCollection(new Dictionary<string, string?>
                {
                    ["RateLimiting:AuthStrictPermitLimit"] = "4",
                });
            });
        });

        using var client = strictFactory.CreateClient();
        var healthRes = await client.GetAsync("/health");
        healthRes.EnsureSuccessStatusCode();
        Assert.Equal("nosniff", healthRes.Headers.GetValues("X-Content-Type-Options").First());
        Assert.Equal("DENY", healthRes.Headers.GetValues("X-Frame-Options").First());
        Assert.True(healthRes.Headers.Contains("X-Correlation-Id"));
        Assert.True(healthRes.Headers.Contains("Permissions-Policy"));

        // Exceed auth-strict limit (4 attempts allowed, 5th MUST return 429 TooManyRequests)
        HttpStatusCode lastStatus = HttpStatusCode.OK;
        for (var i = 0; i < 6; i++)
        {
            var r = await client.PostAsJsonAsync("/api/v1/auth/login", new LoginRequest("nonexistent@denttag.test", "Wrong@123"));
            lastStatus = r.StatusCode;
            if (lastStatus == HttpStatusCode.TooManyRequests) break;
        }
        Assert.Equal(HttpStatusCode.TooManyRequests, lastStatus);

        // Verify CEO System Health endpoint works for PlatformAdmin and blocks LabOwner with 403
        using var ceoClient = factory.CreateClient();
        var ceoLogin = await ceoClient.PostAsJsonAsync("/api/v1/auth/login", new LoginRequest("admin@denttag.eg", "Admin@12345"));
        ceoLogin.EnsureSuccessStatusCode();
        var ceoAuth = (await ceoLogin.Content.ReadFromJsonAsync<AuthResponse>())!;
        ceoClient.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", ceoAuth.AccessToken);

        var sysHealth = await ceoClient.GetFromJsonAsync<SystemHealthReportDto>("/api/v1/platform/system-health");
        Assert.NotNull(sysHealth);
        Assert.True(sysHealth!.DatabaseHealthy);
        Assert.True(sysHealth.TotalLabs >= 1);

        using var labClient = factory.CreateClient();
        await ApiTestHelpers.RegisterAndAuthenticateLabAsync(labClient, "nohealth");
        var forbidden = await labClient.GetAsync("/api/v1/platform/system-health");
        Assert.Equal(HttpStatusCode.Forbidden, forbidden.StatusCode);
    }
}
