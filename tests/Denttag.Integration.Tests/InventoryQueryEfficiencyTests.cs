using System.Net.Http.Json;
using Denttag.Application.Common;
using Denttag.Application.Inventory;
using Denttag.Domain.Entities;
using Microsoft.AspNetCore.Mvc.Testing;

namespace Denttag.Integration.Tests;

/// <summary>Supplier balances are computed in SQL, and one purchase never creates the same product twice.</summary>
public sealed class InventoryQueryEfficiencyTests(WebApplicationFactory<Program> factory)
    : IClassFixture<WebApplicationFactory<Program>>
{
    [Fact]
    public async Task SupplierBalances_AddUp_AndRepeatedNewProductLines_ShareOneItem()
    {
        using var client = factory.CreateClient();
        await ApiTestHelpers.RegisterAndAuthenticateLabAsync(client, "invq");

        var first = await PurchaseAsync(client, null, "مورد الكفاءة", paid: 100m,
            Line("Disk A2", 2m, 300m), Line("Disk A2", 1m, 300m));
        Assert.Equal(900m, first.TotalAmount);
        Assert.Single(first.Lines.Select(l => l.InventoryItemId).Distinct());

        await PurchaseAsync(client, first.SupplierId, null, paid: 0m, Line("Burs", 5m, 20m));
        (await client.PostAsJsonAsync("/api/v1/inventory/supplier-payments",
            new RecordSupplierPaymentRequest(first.SupplierId, 50m, PaymentMethod.Cash))).EnsureSuccessStatusCode();

        var supplier = Assert.Single(
            (await client.GetFromJsonAsync<List<SupplierDto>>("/api/v1/inventory/suppliers"))!,
            s => s.Id == first.SupplierId);
        Assert.Equal(1000m, supplier.TotalPurchased);
        Assert.Equal(150m, supplier.TotalPaid);
        Assert.Equal(850m, supplier.BalanceOwed);
        Assert.Equal(2, supplier.ItemsCount);

        var items = (await client.GetFromJsonAsync<PagedResult<InventoryItemDto>>("/api/v1/inventory/items?search=Disk"))!;
        Assert.Equal(3m, Assert.Single(items.Items).QuantityOnHand);
    }

    private static MaterialPurchaseLineInput Line(string name, decimal qty, decimal price) =>
        new(null, name, "خامات", "قطعة", qty, price);

    private static async Task<MaterialPurchaseDto> PurchaseAsync(
        HttpClient client, Guid? supplierId, string? supplierName, decimal paid, params MaterialPurchaseLineInput[] lines)
    {
        var res = await client.PostAsJsonAsync("/api/v1/inventory/purchases", new RecordMaterialPurchaseRequest(
            supplierId, supplierName, null, null, null, paid, PaymentMethod.Cash, null, lines));
        Assert.True(res.IsSuccessStatusCode, await res.Content.ReadAsStringAsync());
        return (await res.Content.ReadFromJsonAsync<MaterialPurchaseDto>())!;
    }
}
