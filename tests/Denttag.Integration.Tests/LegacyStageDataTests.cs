using System.Net;
using System.Net.Http.Json;
using Denttag.Application.Cases;
using Denttag.Domain.Entities;
using Denttag.Infrastructure.Migrations;
using Denttag.Infrastructure.Persistence;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace Denttag.Integration.Tests;

/// <summary>Stages created before dynamic workflows, and the paths that still create stages the old way.</summary>
public sealed class LegacyStageDataTests(WebApplicationFactory<Program> factory)
    : IClassFixture<WebApplicationFactory<Program>>
{
    [Fact]
    public async Task Remake_KeepsTheOriginalStageRules()
    {
        using var client = factory.CreateClient();
        await ApiTestHelpers.RegisterAndAuthenticateLabAsync(client, "legacyRemake");
        var (_, original) = await ApiTestHelpers.CreateDoctorAndCaseAsync(client);

        var res = await client.PostAsJsonAsync($"/api/v1/cases/{original.Id}/remake",
            new CreateRemakeRequest("Shade mismatch", RemakeFaultParty.LabFault, DateTimeOffset.UtcNow.AddDays(2)));
        Assert.Equal(HttpStatusCode.Created, res.StatusCode);
        var remake = (await res.Content.ReadFromJsonAsync<CaseDetailDto>())!;

        Assert.Equal(original.Stages.Count, remake.Stages.Count);
        foreach (var (from, to) in original.Stages.Zip(remake.Stages))
        {
            Assert.False(string.IsNullOrEmpty(to.StageCode));
            Assert.Equal(from.StageCode, to.StageCode);
            Assert.Equal(from.IsMandatory, to.IsMandatory);
            Assert.Equal(from.AllowReturnToPrevious, to.AllowReturnToPrevious);
            Assert.Equal(from.RequiresManagerApproval, to.RequiresManagerApproval);
            Assert.Equal(from.RequiresDoctorApproval, to.RequiresDoctorApproval);
        }
    }

    [Fact]
    public async Task Backfill_GivesPreWorkflowStagesTheLegacyRules()
    {
        using var client = factory.CreateClient();
        await ApiTestHelpers.RegisterAndAuthenticateLabAsync(client, "legacyBackfill");
        var (_, dentalCase) = await ApiTestHelpers.CreateDoctorAndCaseAsync(client);
        var stageId = dentalCase.Stages.First().Id;

        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();

        // What a stage created before the workflow migration looks like after it ran.
        await db.Database.ExecuteSqlRawAsync(
            "UPDATE CaseStages SET StageCode = '', StageNameAr = '', StageNameEn = '', IsMandatory = 0, AllowReturnToPrevious = 0 WHERE Id = {0}",
            stageId);

        await db.Database.ExecuteSqlRawAsync(BackfillLegacyCaseStages.Sql);

        var stage = await db.CaseStages.IgnoreQueryFilters().AsNoTracking().SingleAsync(s => s.Id == stageId);
        Assert.Equal(stage.Stage.ToString().ToLowerInvariant(), stage.StageCode);
        Assert.True(stage.IsMandatory);
        Assert.True(stage.AllowReturnToPrevious);
        Assert.False(string.IsNullOrEmpty(stage.StageNameAr));
        Assert.False(string.IsNullOrEmpty(stage.StageNameEn));
    }
}
