using System.Net;
using System.Net.Http.Json;
using Denttag.Application.Cases;
using Denttag.Application.Common;
using Denttag.Application.Doctors;
using Denttag.Application.Services;
using Denttag.Domain.Entities;
using Denttag.Domain.Enums;
using Microsoft.AspNetCore.Mvc.Testing;

namespace Denttag.Integration.Tests;

/// <summary>
/// Removing a clinic branch archives it: it leaves the doctor's branch lists, but cases
/// already registered on it keep its name, and the doctor always keeps a main branch.
/// </summary>
public sealed class DoctorClinicArchiveTests(WebApplicationFactory<Program> factory)
    : IClassFixture<WebApplicationFactory<Program>>
{
    [Fact]
    public async Task RemovingABranch_KeepsItsNameOnExistingCases_AndHidesItFromTheDoctor()
    {
        using var client = factory.CreateClient();
        await ApiTestHelpers.RegisterAndAuthenticateLabAsync(client, "branchkeep");
        var (doctor, created) = await ApiTestHelpers.CreateDoctorAndCaseAsync(client);
        var mainBranch = doctor.Clinics.Single();
        var second = await AddBranchAsync(client, doctor.Id, "فرع زايد");

        var res = await client.DeleteAsync($"/api/v1/doctors/{doctor.Id}/clinics/{mainBranch.Id}");
        Assert.Equal(HttpStatusCode.NoContent, res.StatusCode);

        var after = await client.GetFromJsonAsync<DoctorDetailDto>($"/api/v1/doctors/{doctor.Id}");
        Assert.NotNull(after);
        var remaining = Assert.Single(after.Clinics);
        Assert.Equal(second.Id, remaining.Id);

        var list = await client.GetFromJsonAsync<PagedResult<DoctorSummaryDto>>("/api/v1/doctors?pageSize=50");
        Assert.NotNull(list);
        Assert.Equal(second.Id, Assert.Single(list.Items.Single(d => d.Id == doctor.Id).Clinics).Id);

        var caseDetail = await client.GetFromJsonAsync<CaseDetailDto>($"/api/v1/cases/{created.Id}");
        Assert.NotNull(caseDetail);
        Assert.Equal(mainBranch.Name, caseDetail.ClinicName);
    }

    [Fact]
    public async Task RemovingTheMainBranch_MakesAnotherBranchTheMainOne()
    {
        using var client = factory.CreateClient();
        await ApiTestHelpers.RegisterAndAuthenticateLabAsync(client, "branchmain");
        var (doctor, _) = await ApiTestHelpers.CreateDoctorAndCaseAsync(client);
        var mainBranch = doctor.Clinics.Single(c => c.IsDefault);
        var second = await AddBranchAsync(client, doctor.Id, "فرع التجمع");

        (await client.DeleteAsync($"/api/v1/doctors/{doctor.Id}/clinics/{mainBranch.Id}")).EnsureSuccessStatusCode();

        var after = await client.GetFromJsonAsync<DoctorDetailDto>($"/api/v1/doctors/{doctor.Id}");
        Assert.NotNull(after);
        Assert.True(Assert.Single(after.Clinics, c => c.Id == second.Id).IsDefault);
    }

    [Fact]
    public async Task TheLastBranch_CannotBeRemoved()
    {
        using var client = factory.CreateClient();
        await ApiTestHelpers.RegisterAndAuthenticateLabAsync(client, "branchlast");
        var (doctor, _) = await ApiTestHelpers.CreateDoctorAndCaseAsync(client);

        var res = await client.DeleteAsync($"/api/v1/doctors/{doctor.Id}/clinics/{doctor.Clinics.Single().Id}");

        Assert.Equal(HttpStatusCode.BadRequest, res.StatusCode);
        Assert.Contains("last_clinic", await res.Content.ReadAsStringAsync());
    }

    [Fact]
    public async Task ARemovedBranch_CannotTakeNewCases_AndIsNotPickedByDefault()
    {
        using var client = factory.CreateClient();
        await ApiTestHelpers.RegisterAndAuthenticateLabAsync(client, "branchnew");
        var (doctor, _) = await ApiTestHelpers.CreateDoctorAndCaseAsync(client);
        var removed = doctor.Clinics.Single();
        var second = await AddBranchAsync(client, doctor.Id, "فرع المهندسين");
        (await client.DeleteAsync($"/api/v1/doctors/{doctor.Id}/clinics/{removed.Id}")).EnsureSuccessStatusCode();

        var services = await client.GetFromJsonAsync<List<LabServiceDto>>("/api/v1/lab/services");
        var serviceId = services!.First(s => !s.IsMockupService).Id;

        var onRemoved = await client.PostAsJsonAsync("/api/v1/cases", NewCase(doctor.Id, removed.Id, serviceId));
        Assert.Equal(HttpStatusCode.NotFound, onRemoved.StatusCode);

        var withoutBranch = await client.PostAsJsonAsync("/api/v1/cases", NewCase(doctor.Id, clinicId: null, serviceId));
        withoutBranch.EnsureSuccessStatusCode();
        var created = await withoutBranch.Content.ReadFromJsonAsync<CaseDetailDto>();
        Assert.Equal(second.Name, created!.ClinicName);
    }

    private static async Task<DoctorClinicDto> AddBranchAsync(HttpClient client, Guid doctorId, string name)
    {
        var res = await client.PostAsJsonAsync($"/api/v1/doctors/{doctorId}/clinics",
            new UpsertDoctorClinicRequest(name, "الجيزة", "الجيزة", "شارع 26 يوليو"));
        res.EnsureSuccessStatusCode();
        return (await res.Content.ReadFromJsonAsync<DoctorClinicDto>())!;
    }

    private static CreateCaseRequest NewCase(Guid doctorId, Guid? clinicId, Guid serviceId) => new(
        DoctorId: doctorId,
        ClinicId: clinicId,
        PatientName: "مريض فرع",
        ImpressionMode: ImpressionMode.IntraoralDigitalScan,
        DeliveryMethod: DeliveryMethod.LabCourier,
        PickupAddress: "الجيزة",
        DueDateUtc: DateTimeOffset.UtcNow.AddDays(3),
        IsUrgent: false,
        IsMockup: false,
        Notes: "",
        DiscountAmount: 0m,
        AdvanceDepositAmount: 0m,
        Items: [new CaseItemInput(serviceId, "11", "A2")],
        Stages: [ProductionStage.Design]);
}
