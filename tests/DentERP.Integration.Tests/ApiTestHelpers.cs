using System.Net.Http.Headers;
using System.Net.Http.Json;
using DentERP.Application.Auth;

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
}
