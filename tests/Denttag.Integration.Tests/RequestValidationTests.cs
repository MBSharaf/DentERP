using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Denttag.Application.Cases;
using Denttag.Application.Doctors;
using Denttag.Application.Inventory;
using Denttag.Domain.Entities;
using Denttag.Domain.Enums;
using Microsoft.AspNetCore.Mvc.Testing;

namespace Denttag.Integration.Tests;

/// <summary>Bad input is refused at the API edge with a readable 400, before any service or database work.</summary>
public sealed class RequestValidationTests(WebApplicationFactory<Program> factory)
    : IClassFixture<WebApplicationFactory<Program>>
{
    [Fact]
    public async Task CaseWithoutPatientOrItems_IsRefusedWithArabicDetail()
    {
        using var client = factory.CreateClient();
        await ApiTestHelpers.RegisterAndAuthenticateLabAsync(client, "valcase");
        var (doctor, _) = await ApiTestHelpers.CreateDoctorAndCaseAsync(client);

        var res = await client.PostAsJsonAsync("/api/v1/cases", new CreateCaseRequest(
            doctor.Id, null, "  ", ImpressionMode.IntraoralDigitalScan, DeliveryMethod.LabCourier, "",
            DateTimeOffset.UtcNow.AddDays(2), false, false, "", -5m, 0m, []));

        var problem = await AssertValidationProblemAsync(res);
        Assert.Contains("اسم المريض", problem.GetProperty("detail").GetString());
        Assert.True(problem.GetProperty("errors").TryGetProperty("PatientName", out _));
        Assert.True(problem.GetProperty("errors").TryGetProperty("Items", out _));
        Assert.True(problem.GetProperty("errors").TryGetProperty("DiscountAmount", out _));
    }

    [Fact]
    public async Task TooLongSupplierName_Is400NotADatabaseError()
    {
        using var client = factory.CreateClient();
        await ApiTestHelpers.RegisterAndAuthenticateLabAsync(client, "valsup");

        var res = await client.PostAsJsonAsync("/api/v1/inventory/suppliers",
            new UpsertSupplierRequest(new string('م', 200)));

        var problem = await AssertValidationProblemAsync(res);
        Assert.True(problem.GetProperty("errors").TryGetProperty("Name", out _));
    }

    [Fact]
    public async Task DoctorWithBadEmailAndDiscount_IsRefused()
    {
        using var client = factory.CreateClient();
        await ApiTestHelpers.RegisterAndAuthenticateLabAsync(client, "valdoc");

        var res = await client.PostAsJsonAsync("/api/v1/doctors", new UpsertDoctorRequest(
            "د. تجربة", Phone: "01012345678", Email: "not-an-email", DefaultDiscountPercent: 150m));

        var problem = await AssertValidationProblemAsync(res);
        Assert.True(problem.GetProperty("errors").TryGetProperty("Email", out _));
        Assert.True(problem.GetProperty("errors").TryGetProperty("DefaultDiscountPercent", out _));
    }

    [Fact]
    public async Task SupplierPaymentOfZero_IsRefused()
    {
        using var client = factory.CreateClient();
        await ApiTestHelpers.RegisterAndAuthenticateLabAsync(client, "valpay");

        var res = await client.PostAsJsonAsync("/api/v1/inventory/supplier-payments",
            new RecordSupplierPaymentRequest(Guid.NewGuid(), 0m, PaymentMethod.Cash));

        await AssertValidationProblemAsync(res);
    }

    private static async Task<JsonElement> AssertValidationProblemAsync(HttpResponseMessage res)
    {
        var body = await res.Content.ReadAsStringAsync();
        Assert.True(res.StatusCode == HttpStatusCode.BadRequest, $"{(int)res.StatusCode}: {body}");
        var json = JsonDocument.Parse(body).RootElement;
        Assert.Equal("validation_failed", json.GetProperty("code").GetString());
        Assert.False(string.IsNullOrWhiteSpace(json.GetProperty("detail").GetString()));
        return json;
    }
}
