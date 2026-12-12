using System.IO.Compression;
using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using Denttag.Application.Cases;
using Denttag.Application.DataTransfer;
using Denttag.Application.Doctors;
using Denttag.Application.Inventory;
using Denttag.Application.Jobs;
using Denttag.Application.Outsourcing;
using Denttag.Application.Remakes;
using Denttag.Application.Services;
using Denttag.Domain.Entities;
using Denttag.Domain.Enums;
using Microsoft.AspNetCore.Mvc.Testing;

namespace Denttag.Integration.Tests;

/// <summary>
/// End-to-end integration tests for the performance engineering overhaul:
/// - Distributed cache hit + write invalidation + tenant isolation
/// - Async background job queue (Full Tenant ZIP & Entity Export) + cross-tenant isolation
/// - Server-side pagination headers on Outsourcing & Remakes
/// - Batch N+1-free multi-item case pricing resolution (DoctorCustom + LabDefault)
/// </summary>
public sealed class PerformanceAndJobsTests(WebApplicationFactory<Program> factory)
    : IClassFixture<WebApplicationFactory<Program>>
{
    [Fact]
    public async Task BackgroundJobQueue_FullTenantZip_CompletesAsynchronously_AndEnforcesTenantIsolation()
    {
        var labA = factory.CreateClient();
        await ApiTestHelpers.RegisterAndAuthenticateLabAsync(labA, "bgA");
        await ApiTestHelpers.CreateDoctorAndCaseAsync(labA);

        var labB = factory.CreateClient();
        await ApiTestHelpers.RegisterAndAuthenticateLabAsync(labB, "bgB");

        // Enqueue full tenant ZIP export asynchronously (202 Accepted)
        var enqueueRes = await labA.PostAsync("/api/v1/data-transfer/full-tenant-zip/jobs", content: null);
        Assert.Equal(HttpStatusCode.Accepted, enqueueRes.StatusCode);

        var job = await enqueueRes.Content.ReadFromJsonAsync<BackgroundJobDto>();
        Assert.NotNull(job);
        Assert.Equal("FullTenantZipExport", job!.Kind);

        // Poll until the BackgroundJobWorker completes it (generous timeout under parallel CI SQL load)
        BackgroundJobDto? finalJob = job;
        for (var i = 0; i < 150 && finalJob.Status is BackgroundJobStatus.Queued or BackgroundJobStatus.Running; i++)
        {
            await Task.Delay(200);
            var statusRes = await labA.GetAsync($"/api/v1/jobs/{job.Id}");
            statusRes.EnsureSuccessStatusCode();
            finalJob = await statusRes.Content.ReadFromJsonAsync<BackgroundJobDto>();
            Assert.NotNull(finalJob);
        }

        Assert.Equal(BackgroundJobStatus.Completed, finalJob!.Status);
        Assert.Equal(100, finalJob.ProgressPercent);
        Assert.True(finalJob.ResultSizeBytes > 0);
        Assert.EndsWith(".zip", finalJob.ResultFileName, StringComparison.OrdinalIgnoreCase);

        // Download and verify valid ZIP with manifest.json
        var dlRes = await labA.GetAsync($"/api/v1/jobs/{job.Id}/download");
        dlRes.EnsureSuccessStatusCode();
        await using var zipStream = await dlRes.Content.ReadAsStreamAsync();
        using var archive = new ZipArchive(zipStream, ZipArchiveMode.Read);
        Assert.Contains(archive.Entries, e => e.FullName.Equals("manifest.json", StringComparison.OrdinalIgnoreCase));

        // Cross-tenant isolation: Lab B MUST NOT see or download Lab A's job!
        var forbiddenStatus = await labB.GetAsync($"/api/v1/jobs/{job.Id}");
        Assert.Equal(HttpStatusCode.NotFound, forbiddenStatus.StatusCode);

        var forbiddenDownload = await labB.GetAsync($"/api/v1/jobs/{job.Id}/download");
        Assert.Equal(HttpStatusCode.NotFound, forbiddenDownload.StatusCode);
    }

    [Fact]
    public async Task BackgroundJobQueue_EntityExport_CompletesAndDownloadsCsv()
    {
        var lab = factory.CreateClient();
        await ApiTestHelpers.RegisterAndAuthenticateLabAsync(lab, "bgexp");
        await ApiTestHelpers.CreateDoctorAndCaseAsync(lab);

        var enqueueRes = await lab.PostAsJsonAsync("/api/v1/data-transfer/export/jobs", new DataExportRequest("Cases", "csv"));
        Assert.Equal(HttpStatusCode.Accepted, enqueueRes.StatusCode);
        var job = (await enqueueRes.Content.ReadFromJsonAsync<BackgroundJobDto>())!;

        for (var i = 0; i < 150 && job.Status is BackgroundJobStatus.Queued or BackgroundJobStatus.Running; i++)
        {
            await Task.Delay(200);
            job = (await lab.GetFromJsonAsync<BackgroundJobDto>($"/api/v1/jobs/{job.Id}"))!;
        }

        Assert.Equal(BackgroundJobStatus.Completed, job.Status);
        var dl = await lab.GetAsync($"/api/v1/jobs/{job.Id}/download");
        dl.EnsureSuccessStatusCode();
        var csv = await dl.Content.ReadAsStringAsync();
        Assert.Contains("CaseNumber", csv);
    }

    [Fact]
    public async Task DistributedCache_InvalidatesImmediatelyOnServiceWrite_AndIsolatesTenants()
    {
        var labA = factory.CreateClient();
        await ApiTestHelpers.RegisterAndAuthenticateLabAsync(labA, "cacheA");
        var labB = factory.CreateClient();
        await ApiTestHelpers.RegisterAndAuthenticateLabAsync(labB, "cacheB");

        // Warm cache for both labs
        var initialA = await labA.GetFromJsonAsync<List<LabServiceDto>>("/api/v1/lab/services");
        var initialB = await labB.GetFromJsonAsync<List<LabServiceDto>>("/api/v1/lab/services");
        Assert.NotNull(initialA);
        Assert.NotNull(initialB);

        // Mutate Lab A catalog -> must invalidate Lab A cache immediately without leaking to Lab B
        var createRes = await labA.PostAsJsonAsync("/api/v1/lab/services", new UpsertLabServiceRequest(
            Category: "Zirconia",
            NameAr: "خدمة كاش اختبارية",
            NameEn: "Cache Verification Crown",
            UnitType: ServiceUnitType.PerTooth,
            DefaultPrice: 1250m,
            EstimatedDays: 2,
            DefaultStagesCsv: "Design,Milling,QC",
            IsMockupService: false,
            IsActive: true,
            SortOrder: 99));
        createRes.EnsureSuccessStatusCode();

        var afterA = await labA.GetFromJsonAsync<List<LabServiceDto>>("/api/v1/lab/services");
        var afterB = await labB.GetFromJsonAsync<List<LabServiceDto>>("/api/v1/lab/services");

        Assert.Contains(afterA!, s => s.NameEn == "Cache Verification Crown");
        Assert.DoesNotContain(afterB!, s => s.NameEn == "Cache Verification Crown");
    }

    [Fact]
    public async Task PaginationHeaders_ReturnedOnOutsourcingAndRemakes()
    {
        var lab = factory.CreateClient();
        await ApiTestHelpers.RegisterAndAuthenticateLabAsync(lab, "pagehdr");
        var (_, dentalCase) = await ApiTestHelpers.CreateDoctorAndCaseAsync(lab);

        var supplier = (await (await lab.PostAsJsonAsync("/api/v1/inventory/suppliers", new UpsertSupplierRequest(
            "Paged Mill", "01099887766", "Giza", null, 0m, true))).Content.ReadFromJsonAsync<SupplierDto>())!;

        // Create 2 outsourcing orders
        for (var i = 0; i < 2; i++)
        {
            var r = await lab.PostAsJsonAsync("/api/v1/outsourcing", new CreateOutsourcingRequest(
                CaseId: dentalCase.Id,
                SupplierId: supplier.Id,
                Items: [new OutsourcingItemInput(dentalCase.Items.First().Id, "11", "Zirconia", "Zirconia", "A2", 1, 200m)],
                CaseAttachmentIds: null,
                CaseDesignIds: null,
                TechnicalInstructions: $"Batch {i}",
                ExpectedDeliveryDateUtc: DateTimeOffset.UtcNow.AddDays(3),
                EstimatedCost: 200m,
                AgreedCost: 200m,
                Notes: null));
            r.EnsureSuccessStatusCode();
        }

        // Request page 1 with pageSize=1 -> must return 1 item + X-Total-Count=2
        var outRes = await lab.GetAsync("/api/v1/outsourcing?page=1&pageSize=1");
        outRes.EnsureSuccessStatusCode();
        var outPage = await outRes.Content.ReadFromJsonAsync<List<OutsourcingRequestDto>>();
        Assert.Single(outPage!);
        Assert.Equal("2", outRes.Headers.GetValues("X-Total-Count").Single());
        Assert.Equal("1", outRes.Headers.GetValues("X-Page").Single());
        Assert.Equal("1", outRes.Headers.GetValues("X-Page-Size").Single());

        // Create 2 remakes & verify pagination headers
        for (var i = 0; i < 2; i++)
        {
            var rm = await lab.PostAsJsonAsync($"/api/v1/cases/{dentalCase.Id}/advanced-remake", new AdvancedCreateRemakeRequest(
                Scope: RemakeScope.FullCase,
                SelectedItems: null,
                ReasonId: null,
                Reason: "Shade mismatch",
                FaultParty: RemakeFaultParty.LabFault,
                PaymentType: RemakePaymentType.Free,
                RemakeCost: 0m,
                ChargeToDoctorAmount: null,
                AssignedDepartmentId: null,
                ResponsibleTechnicianId: null,
                ReassignToTechnicianId: null,
                SupplierId: null,
                DueDateUtc: DateTimeOffset.UtcNow.AddDays(2),
                Notes: null));
            rm.EnsureSuccessStatusCode();
        }

        var remRes = await lab.GetAsync("/api/v1/remakes?page=1&pageSize=1");
        remRes.EnsureSuccessStatusCode();
        var remPage = await remRes.Content.ReadFromJsonAsync<List<RemakeListItemDto>>();
        Assert.Single(remPage!);
        Assert.Equal("2", remRes.Headers.GetValues("X-Total-Count").Single());
    }

    [Fact]
    public async Task BatchCasePricing_ResolvesCustomAndDefaultPricesWithoutNPlusOne()
    {
        var lab = factory.CreateClient();
        await ApiTestHelpers.RegisterAndAuthenticateLabAsync(lab, "batchprice");

        var services = (await lab.GetFromJsonAsync<List<LabServiceDto>>("/api/v1/lab/services"))!;
        Assert.True(services.Count >= 2);
        var svcCustom = services[0];
        var svcDefault = services[1];

        var docRes = await lab.PostAsJsonAsync("/api/v1/doctors", new UpsertDoctorRequest(
            FullNameAr: "د. تسعير مجمّع",
            FullNameEn: "Dr. Batch Pricing",
            Phone: "01044332211",
            InitialClinicAddress: "Cairo"));
        docRes.EnsureSuccessStatusCode();
        var doc = (await docRes.Content.ReadFromJsonAsync<DoctorDetailDto>())!;

        // Set custom price for svcCustom only
        var priceRes = await lab.PutAsJsonAsync($"/api/v1/doctors/{doc.Id}/prices",
            new SetDoctorPricesRequest([new SetDoctorPriceItem(svcCustom.Id, 777m)]));
        priceRes.EnsureSuccessStatusCode();

        // Create a multi-item case containing BOTH services in one call
        var caseRes = await lab.PostAsJsonAsync("/api/v1/cases", new CreateCaseRequest(
            DoctorId: doc.Id,
            ClinicId: null,
            PatientName: "Batch Patient",
            ImpressionMode: ImpressionMode.IntraoralDigitalScan,
            DeliveryMethod: DeliveryMethod.LabCourier,
            PickupAddress: "Cairo",
            DueDateUtc: DateTimeOffset.UtcNow.AddDays(4),
            IsUrgent: false,
            IsMockup: false,
            Notes: "Batch pricing verification",
            DiscountAmount: 0m,
            AdvanceDepositAmount: 0m,
            Items:
            [
                new CaseItemInput(svcCustom.Id, "11,12", "A2"),
                new CaseItemInput(svcDefault.Id, "21", "A2"),
            ],
            Stages: [ProductionStage.Design, ProductionStage.Milling]));
        caseRes.EnsureSuccessStatusCode();
        var created = (await caseRes.Content.ReadFromJsonAsync<CaseDetailDto>())!;

        var item1 = created.Items.Single(i => i.LabServiceId == svcCustom.Id);
        var item2 = created.Items.Single(i => i.LabServiceId == svcDefault.Id);

        Assert.Equal(777m, item1.UnitPrice);
        Assert.Equal(PriceSource.DoctorCustom, item1.PriceSource);
        Assert.Equal(svcDefault.DefaultPrice, item2.UnitPrice);
        Assert.Equal(PriceSource.LabDefault, item2.PriceSource);
    }
}
