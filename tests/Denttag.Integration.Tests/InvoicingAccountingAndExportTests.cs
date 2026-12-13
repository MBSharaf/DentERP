using ClosedXML.Excel;
using System.Net;
using System.Net.Http.Json;
using System.Text;
using Denttag.Application.Accounting;
using Denttag.Application.Cases;
using Denttag.Application.Dashboard;
using Denttag.Application.Doctors;
using Denttag.Application.Invoices;
using Denttag.Application.LabProfile;
using Denttag.Application.Services;
using Denttag.Domain.Entities;
using Microsoft.AspNetCore.Mvc.Testing;

namespace Denttag.Integration.Tests;

public sealed class InvoicingAccountingAndExportTests(WebApplicationFactory<Program> factory)
    : IClassFixture<WebApplicationFactory<Program>>
{
    [Fact]
    public async Task SingleAndConsolidatedBilling_DoubleBillingGuard_SnapshotPdf_Excel_And_BalancedAccounting_AllPass()
    {
        using var client = factory.CreateClient();
        await ApiTestHelpers.RegisterAndAuthenticateLabAsync(client, "finlab");

        var services = await client.GetFromJsonAsync<List<LabServiceDto>>("/api/v1/lab/services");
        var zirconia = services!.First(s => s.NameEn.Contains("Zirconia Monolithic")); // 1400 EGP

        var doc = await (await client.PostAsJsonAsync("/api/v1/doctors", new UpsertDoctorRequest(
            FullNameAr: "د. هاني سمير",
            FullNameEn: "Dr. Hany Samir",
            Phone: "01077778888",
            InitialClinicAddress: "الدقي، الجيزة"))).Content.ReadFromJsonAsync<DoctorDetailDto>();

        // Create 3 cases for Dr. Hany
        async Task<CaseDetailDto> MakeCase(string patient, string teeth)
        {
            var r = await client.PostAsJsonAsync("/api/v1/cases", new CreateCaseRequest(
                doc!.Id, doc.Clinics.First().Id, patient,
                ImpressionMode.IntraoralDigitalScan, DeliveryMethod.LabCourier, "الدقي",
                DateTimeOffset.UtcNow.AddDays(3), false, false, "", 0m, 0m,
                [new CaseItemInput(zirconia.Id, teeth, "A2")]));
            r.EnsureSuccessStatusCode();
            return (await r.Content.ReadFromJsonAsync<CaseDetailDto>())!;
        }

        var c1 = await MakeCase("Patient One", "11, 21");     // 2 * 1400 = 2800
        var c2 = await MakeCase("Patient Two", "14, 15, 16"); // 3 * 1400 = 4200
        var c3 = await MakeCase("Patient Three", "26");       // 1 * 1400 = 1400

        // 1. Doctor cases workbook: cases sheet + per-branch summary; doctors workbook: doctors + branches.
        var excelRes = await client.GetAsync($"/api/v1/doctors/{doc!.Id}/cases/export-excel?lang=ar");
        Assert.Equal(HttpStatusCode.OK, excelRes.StatusCode);
        using (var casesBook = new XLWorkbook(new MemoryStream(await excelRes.Content.ReadAsByteArrayAsync())))
        {
            Assert.Equal(["الحالات", "ملخص الفروع"], casesBook.Worksheets.Select(w => w.Name).ToArray());
            var sheet = casesBook.Worksheet("الحالات");
            Assert.Equal("رقم الحالة", sheet.Cell(4, 1).GetString());
            Assert.Equal(3, sheet.RowsUsed().Count(r => r.RowNumber() > 4 && r.Cell(1).GetString().StartsWith(c1.CaseNumber[..3])));
        }

        var doctorsRes = await client.GetAsync("/api/v1/doctors/export-excel");
        Assert.Equal(HttpStatusCode.OK, doctorsRes.StatusCode);
        using (var doctorsBook = new XLWorkbook(new MemoryStream(await doctorsRes.Content.ReadAsByteArrayAsync())))
        {
            Assert.Equal(["الدكاترة", "الفروع"], doctorsBook.Worksheets.Select(w => w.Name).ToArray());
            Assert.Contains(doctorsBook.Worksheet("الدكاترة").CellsUsed(), c => c.GetString() == doc.Phone);
        }

        // 2. Issue Consolidated Invoice for c1 + c2 (2800 + 4200 = 7000 EGP)
        var consRes = await client.PostAsJsonAsync("/api/v1/invoices/consolidated",
            new IssueConsolidatedInvoiceRequest(doc.Id, [c1.Id, c2.Id], DiscountAmount: 0m));
        Assert.Equal(HttpStatusCode.Created, consRes.StatusCode);
        var inv1 = await consRes.Content.ReadFromJsonAsync<InvoiceDetailDto>();
        Assert.NotNull(inv1);
        Assert.Equal(InvoiceMode.Consolidated, inv1.InvoiceMode);
        Assert.Equal(2, inv1.Lines.Count);
        Assert.Equal(7000m, inv1.TotalAmount);

        // 3. Review Focus #2: Double-billing attempt on c1 must fail with 409 Conflict
        var dupRes = await client.PostAsJsonAsync("/api/v1/invoices/single-case",
            new IssueSingleCaseInvoiceRequest(c1.Id));
        Assert.Equal(HttpStatusCode.Conflict, dupRes.StatusCode);

        // 4. Review Focus #3: Mutating Lab Profile name after inv1 does NOT change inv1 snapshot
        var originalProfile = await client.GetFromJsonAsync<LabProfileDto>("/api/v1/lab/profile");
        var originalNameEn = originalProfile!.NameEn;
        await client.PutAsJsonAsync("/api/v1/lab/profile", new UpdateLabProfileRequest(
            "معمل الاسم الجديد", "Renamed Lab Brand", null, null,
            "Cairo", "Maadi", "Road 9", "01000001111", null, null, null, null,
            "CR-555", "NEW", "NC", null, null, [], [], new InvoiceDisplayOptions()));

        var inv1Reloaded = await client.GetFromJsonAsync<InvoiceDetailDto>($"/api/v1/invoices/{inv1.Id}");
        Assert.Contains(originalNameEn, inv1Reloaded!.LabProfileSnapshotJson);
        Assert.DoesNotContain("Renamed Lab Brand", inv1Reloaded.LabProfileSnapshotJson);

        // Issue single-case invoice for c3 -> picks up new lab name
        var singleRes = await client.PostAsJsonAsync("/api/v1/invoices/single-case",
            new IssueSingleCaseInvoiceRequest(c3.Id));
        Assert.Equal(HttpStatusCode.Created, singleRes.StatusCode);
        var inv2 = await singleRes.Content.ReadFromJsonAsync<InvoiceDetailDto>();
        Assert.Contains("Renamed Lab Brand", inv2!.LabProfileSnapshotJson);

        // The three printed documents: A4 invoice, 80mm receipt listing the cases, A6 case ticket.
        foreach (var url in new[]
        {
            $"/api/v1/invoices/{inv1.Id}/pdf?format=invoice&lang=ar",
            $"/api/v1/invoices/{inv1.Id}/pdf?format=invoice&lang=en",
            $"/api/v1/invoices/{inv1.Id}/pdf?format=receipt&lang=ar",
            $"/api/v1/invoices/{inv2.Id}/pdf?format=receipt&lang=en",
            $"/api/v1/invoices/{inv2.Id}/pdf?format=thermal80&lang=ar", // old links keep working
            $"/api/v1/cases/{c1.Id}/job-ticket.pdf",
        })
        {
            var res = await client.GetAsync(url);
            var bytes = await res.Content.ReadAsByteArrayAsync();
            Assert.True(res.IsSuccessStatusCode, $"{url} failed ({res.StatusCode}): {Encoding.UTF8.GetString(bytes)}");
            Assert.Equal("%PDF-", Encoding.ASCII.GetString(bytes, 0, 5));
        }

        var receiptRes = await client.GetAsync($"/api/v1/invoices/{inv1.Id}/pdf?format=receipt");
        Assert.EndsWith("-receipt.pdf", receiptRes.Content.Headers.ContentDisposition?.FileName?.Trim('"'));
        var ticketRes = await client.GetAsync($"/api/v1/cases/{c1.Id}/job-ticket.pdf");
        Assert.EndsWith("-ticket.pdf", ticketRes.Content.Headers.ContentDisposition?.FileName?.Trim('"'));

        // 5. Review Focus #5: Over-allocation guard + FIFO payment + Expense + Balanced Trial Balance
        var badAlloc = await client.PostAsJsonAsync("/api/v1/payments", new RecordPaymentRequest(
            doc.Id, 2000m, PaymentMethod.InstaPay, AutoAllocateFifo: false,
            ManualAllocations: [new PaymentAllocationInput(inv2.Id, 2000m)])); // inv2 balance is 1400!
        Assert.Equal(HttpStatusCode.BadRequest, badAlloc.StatusCode);

        // Valid FIFO payment of 5000 EGP -> pays 5000 on inv1 (balance 2000, PartiallyPaid)
        var payRes = await client.PostAsJsonAsync("/api/v1/payments", new RecordPaymentRequest(
            doc.Id, 5000m, PaymentMethod.InstaPay, ReferenceNumber: "IPN-99102"));
        Assert.Equal(HttpStatusCode.Created, payRes.StatusCode);
        var inv1AfterPay = await client.GetFromJsonAsync<InvoiceDetailDto>($"/api/v1/invoices/{inv1.Id}");
        Assert.Equal(InvoiceStatus.PartiallyPaid, inv1AfterPay!.Status);
        Assert.Equal(2000m, inv1AfterPay.BalanceDue);

        // Record 1500 EGP materials expense
        var expRes = await client.PostAsJsonAsync("/api/v1/expenses", new UpsertExpenseRequest(
            ExpenseCategory.Materials, "VITA Egypt", "Zirconia blanks 98mm", 1500m, PaymentMethod.Cash));
        Assert.Equal(HttpStatusCode.Created, expRes.StatusCode);

        // Trial Balance MUST reconcile strictly (SumDebit == SumCredit)
        var tb = await client.GetFromJsonAsync<TrialBalanceDto>("/api/v1/accounting/trial-balance");
        Assert.NotNull(tb);
        Assert.True(tb.IsBalanced);
        Assert.Equal(tb.SumDebit, tb.SumCredit);
        Assert.True(tb.SumDebit > 0m);
        // Tax was removed from the product: no VAT Payable account in a new lab's chart.
        Assert.DoesNotContain(tb.Lines, l => l.Code == "2100");

        // Profit & Loss: GrossRevenue = 8400 (7000+1400), Expenses = 1500, NetProfit = 6900
        var pnl = await client.GetFromJsonAsync<ProfitAndLossDto>("/api/v1/accounting/pnl");
        Assert.NotNull(pnl);
        Assert.Equal(8400m, pnl.GrossRevenue);
        Assert.Equal(1500m, pnl.TotalExpenses);
        Assert.Equal(6900m, pnl.NetProfit);

        // Doctor Statement closing balance = 8400 - 5000 = 3400
        var stmt = await client.GetFromJsonAsync<DoctorStatementDto>($"/api/v1/doctors/{doc.Id}/statement");
        Assert.NotNull(stmt);
        Assert.Equal(3400m, stmt.ClosingBalance);

        // Executive Dashboard returns live aggregated data
        var dash = await client.GetFromJsonAsync<ExecutiveDashboardDto>("/api/v1/dashboard/executive");
        Assert.NotNull(dash);
        Assert.Equal(8400m, dash.MonthlyRevenue);
        Assert.Equal(3400m, dash.TotalReceivables);
    }
}
