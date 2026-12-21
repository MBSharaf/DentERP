using System.Net.Http.Headers;
using System.Net.Http.Json;
using Denttag.Application.Auth;
using Denttag.Application.Cases;
using Denttag.Application.Doctors;
using Denttag.Application.Services;
using Denttag.Application.Tenants;
using Denttag.Domain.Entities;
using Denttag.Domain.Enums;

namespace Denttag.Integration.Tests;

public static class ApiTestHelpers
{
    private static readonly SemaphoreSlim AdminTokenLock = new(1, 1);
    private static AuthResponse? _adminAuth;

    /// <summary>The password every lab registered by <see cref="RegisterAndAuthenticateLabAsync"/> uses.</summary>
    public const string DefaultPassword = "Password123!";

    /// <summary>
    /// Registers a lab through the public sign-up. New labs wait for platform approval, so by default the
    /// platform admin approves it straight away (pass approve: false to keep it pending).
    /// </summary>
    public static async Task<AuthResponse> RegisterAndAuthenticateLabAsync(
        HttpClient client,
        string prefix = "lab",
        bool approve = true)
    {
        var tag = Guid.NewGuid().ToString("N")[..8];
        var uniquePhone = $"010{Random.Shared.Next(10000000, 99999999)}";
        var req = new RegisterLabRequest(
            LabNameAr: $"معمل {prefix} {tag}",
            LabNameEn: $"{prefix} Lab {tag}",
            Governorate: "Cairo",
            City: "Nasr City",
            PhonePrimary: uniquePhone,
            OwnerFullName: $"Owner {tag}",
            OwnerEmail: $"{prefix}.{tag}@denttag.test",
            Password: DefaultPassword,
            AcceptTerms: true);

        var res = await client.PostAsJsonAsync("/api/v1/auth/register-lab", req);
        res.EnsureSuccessStatusCode();

        var auth = await res.Content.ReadFromJsonAsync<AuthResponse>()
                   ?? throw new InvalidOperationException("Failed to deserialize AuthResponse.");
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", auth.AccessToken);
        if (approve)
            await ApproveLabAsync(client, auth.User.TenantId!.Value);
        return auth;
    }

    /// <summary>Approves a pending lab as the seeded platform admin, without touching the client's own auth.</summary>
    public static async Task ApproveLabAsync(HttpClient client, Guid labId)
    {
        for (var attempt = 0; ; attempt++)
        {
            var token = await PlatformAdminTokenAsync(client, forceNew: attempt > 0);
            using var req = new HttpRequestMessage(HttpMethod.Post, $"/api/v1/admin/lab-approvals/{labId}/approve")
            {
                Content = JsonContent.Create(new ApproveLabRequest(null)),
            };
            req.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
            using var res = await client.SendAsync(req);
            if (res.StatusCode == System.Net.HttpStatusCode.Unauthorized && attempt == 0)
                continue; // cached admin session was revoked by another test: sign in again
            if (!res.IsSuccessStatusCode)
                throw new InvalidOperationException($"Lab approval failed ({(int)res.StatusCode}): {await res.Content.ReadAsStringAsync()}");
            return;
        }
    }

    /// <summary>GET as the seeded platform admin, without touching the client's own auth.</summary>
    public static async Task<T> PlatformAdminGetAsync<T>(HttpClient client, string url)
    {
        for (var attempt = 0; ; attempt++)
        {
            var token = await PlatformAdminTokenAsync(client, forceNew: attempt > 0);
            using var req = new HttpRequestMessage(HttpMethod.Get, url);
            req.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
            using var res = await client.SendAsync(req);
            if (res.StatusCode == System.Net.HttpStatusCode.Unauthorized && attempt == 0)
                continue;
            if (!res.IsSuccessStatusCode)
                throw new InvalidOperationException($"GET {url} failed ({(int)res.StatusCode}): {await res.Content.ReadAsStringAsync()}");
            return (await res.Content.ReadFromJsonAsync<T>())!;
        }
    }

    /// <summary>POST as the seeded platform admin, without touching the client's own auth.</summary>
    public static Task<HttpResponseMessage> PlatformAdminPostAsync(HttpClient client, string url, object body) =>
        PlatformAdminSendAsync(client, HttpMethod.Post, url, body);

    /// <summary>Any request as the seeded platform admin, without touching the client's own auth.</summary>
    public static async Task<HttpResponseMessage> PlatformAdminSendAsync(HttpClient client, HttpMethod method, string url, object? body = null)
    {
        for (var attempt = 0; ; attempt++)
        {
            var token = await PlatformAdminTokenAsync(client, forceNew: attempt > 0);
            using var req = new HttpRequestMessage(method, url) { Content = body is null ? null : JsonContent.Create(body) };
            req.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
            var res = await client.SendAsync(req);
            if (res.StatusCode == System.Net.HttpStatusCode.Unauthorized && attempt == 0)
            {
                res.Dispose();
                continue;
            }
            return res;
        }
    }

    /// <summary>Reports an InstaPay transfer as the lab, then confirms it as the platform admin.</summary>
    public static async Task<Denttag.Application.Payments.CheckoutStatusDto> PaySubscriptionAsync(
        HttpClient lab, string planCode, string? promoCode = null)
    {
        var submitted = await lab.PostAsJsonAsync("/api/v1/lab/subscription/payments",
            new Denttag.Application.Payments.SubmitPaymentRequest(planCode, promoCode, "InstaPay", $"IPN-{Guid.NewGuid():N}"[..20], null));
        if (!submitted.IsSuccessStatusCode)
            throw new InvalidOperationException($"Payment report failed ({(int)submitted.StatusCode}): {await submitted.Content.ReadAsStringAsync()}");
        var payment = (await submitted.Content.ReadFromJsonAsync<Denttag.Application.Payments.CheckoutStatusDto>())!;

        using var approved = await PlatformAdminPostAsync(lab, $"/api/v1/admin/subscription-payments/{payment.CheckoutId}/approve", new { });
        if (!approved.IsSuccessStatusCode)
            throw new InvalidOperationException($"Payment approval failed ({(int)approved.StatusCode}): {await approved.Content.ReadAsStringAsync()}");
        return payment;
    }

    // One admin sign-in shared by all tests (JWTs are valid on every test host), to stay under the auth rate limit.
    private static async Task<string> PlatformAdminTokenAsync(HttpClient client, bool forceNew)
    {
        await AdminTokenLock.WaitAsync();
        try
        {
            if (forceNew || _adminAuth is null || _adminAuth.AccessTokenExpiresAtUtc <= DateTimeOffset.UtcNow.AddMinutes(1))
            {
                using var req = new HttpRequestMessage(HttpMethod.Post, "/api/v1/auth/login")
                {
                    Content = JsonContent.Create(new LoginRequest("admin@denttag.eg", "Admin@12345")),
                };
                using var res = await client.SendAsync(req);
                res.EnsureSuccessStatusCode();
                _adminAuth = await res.Content.ReadFromJsonAsync<AuthResponse>()
                             ?? throw new InvalidOperationException("Admin login returned nothing.");
            }
            return _adminAuth.AccessToken;
        }
        finally
        {
            AdminTokenLock.Release();
        }
    }

    /// <summary>Creates a doctor and a one-unit case for that doctor in the authenticated lab.</summary>
    public static async Task<(DoctorDetailDto Doctor, CaseDetailDto Case)> CreateDoctorAndCaseAsync(
        HttpClient client,
        string? doctorPhone = null)
    {
        var services = await client.GetFromJsonAsync<List<LabServiceDto>>("/api/v1/lab/services")
                       ?? throw new InvalidOperationException("No lab services.");
        var service = services.First();

        var docRes = await client.PostAsJsonAsync("/api/v1/doctors", new UpsertDoctorRequest(
            FullNameAr: "د. اختبار",
            FullNameEn: "Dr. Test",
            Phone: doctorPhone ?? $"012{Random.Shared.Next(10000000, 99999999)}",
            InitialClinicAddress: "القاهرة"));
        docRes.EnsureSuccessStatusCode();
        var doctor = (await docRes.Content.ReadFromJsonAsync<DoctorDetailDto>())!;

        var caseRes = await client.PostAsJsonAsync("/api/v1/cases", new CreateCaseRequest(
            DoctorId: doctor.Id,
            ClinicId: doctor.Clinics.First().Id,
            PatientName: "مريض اختبار",
            ImpressionMode: ImpressionMode.IntraoralDigitalScan,
            DeliveryMethod: DeliveryMethod.LabCourier,
            PickupAddress: "القاهرة",
            DueDateUtc: DateTimeOffset.UtcNow.AddDays(3),
            IsUrgent: false,
            IsMockup: false,
            Notes: "",
            DiscountAmount: 0m,
            AdvanceDepositAmount: 0m,
            Items: [new CaseItemInput(service.Id, "11", "A2")],
            Stages: [ProductionStage.Design]));
        if (!caseRes.IsSuccessStatusCode)
            throw new InvalidOperationException($"Case creation failed: {(int)caseRes.StatusCode} {await caseRes.Content.ReadAsStringAsync()}");
        var created = (await caseRes.Content.ReadFromJsonAsync<CaseDetailDto>())!;
        return (doctor, created);
    }
}
