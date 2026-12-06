using System.Net.Http.Headers;
using System.Net.Http.Json;
using DentERP.Application.Auth;
using DentERP.Application.Cases;
using DentERP.Application.Doctors;
using DentERP.Application.Services;
using DentERP.Domain.Entities;
using DentERP.Domain.Enums;

namespace DentERP.Integration.Tests;

public static class ApiTestHelpers
{
    public static async Task<AuthResponse> RegisterAndAuthenticateLabAsync(
        HttpClient client,
        string prefix = "lab")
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
            OwnerEmail: $"{prefix}.{tag}@denterp.test",
            Password: "Password123!",
            AcceptTerms: true);

        var res = await client.PostAsJsonAsync("/api/v1/auth/register-lab", req);
        res.EnsureSuccessStatusCode();

        var auth = await res.Content.ReadFromJsonAsync<AuthResponse>()
                   ?? throw new InvalidOperationException("Failed to deserialize AuthResponse.");
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", auth.AccessToken);
        return auth;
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
