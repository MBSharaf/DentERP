using Denttag.Application.Abstractions;
using Denttag.Application.Accounting;
using Denttag.Application.Common;
using Denttag.Application.Inventory;
using Denttag.Application.Platform;
using Denttag.Domain.Entities;
using Denttag.Domain.Exceptions;
using Denttag.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace Denttag.Infrastructure.Services;

public sealed class InventoryService(
    AppDbContext db,
    ITenantContext tenantContext,
    ICurrentUser currentUser,
    IAccountingEngine accounting,
    ITenantSequenceGenerator sequences,
    INotificationService notifications) : IInventoryService
{
    public async Task<InventoryOverviewDto> GetOverviewAsync(CancellationToken ct = default)
    {
        var now = DateTimeOffset.UtcNow;
        var monthStart = LabClock.StartOfMonthUtc(now);

        // Pure SQL scalar aggregations (never materialize full InventoryItems / Purchases / SupplierPayments tables into RAM!)
        var activeItemsQ = db.InventoryItems.AsNoTracking().Where(i => i.IsActive);
        var totalProducts = await activeItemsQ.CountAsync(ct);
        var lowStock = await activeItemsQ.CountAsync(i => i.QuantityOnHand <= i.ReorderLevel, ct);
        var totalStockValue = await activeItemsQ
            .Select(i => (decimal?)(i.QuantityOnHand * i.UnitCost))
            .SumAsync(ct) ?? 0m;

        var activeSuppliersQ = db.Suppliers.AsNoTracking().Where(s => s.IsActive);
        var suppliersCount = await activeSuppliersQ.CountAsync(ct);
        var totalOpening = await activeSuppliersQ
            .Select(s => (decimal?)s.OpeningBalance)
            .SumAsync(ct) ?? 0m;

        var monthPurchased = await db.MaterialPurchases.AsNoTracking()
            .Where(p => p.PurchaseDateUtc >= monthStart)
            .Select(p => (decimal?)p.TotalAmount)
            .SumAsync(ct) ?? 0m;

        var purchaseDebt = await db.MaterialPurchases.AsNoTracking()
            .Where(p => p.BalanceDue > 0m)
            .Select(p => (decimal?)p.BalanceDue)
            .SumAsync(ct) ?? 0m;

        var unapplied = await db.SupplierPayments.AsNoTracking()
            .Where(p => p.UnappliedAmount > 0m && p.Supplier!.IsActive)
            .Select(p => (decimal?)p.UnappliedAmount)
            .SumAsync(ct) ?? 0m;

        var totalDebt = totalOpening + purchaseDebt - unapplied;

        return new InventoryOverviewDto(
            TotalProducts: totalProducts,
            LowStockCount: lowStock,
            TotalStockValue: decimal.Round(totalStockValue, 2),
            TotalMaterialsPurchasedThisMonth: decimal.Round(monthPurchased, 2),
            TotalSupplierPayables: decimal.Round(Math.Max(0m, totalDebt), 2),
            SuppliersCount: suppliersCount);
    }

    public Task<IReadOnlyList<SupplierDto>> ListSuppliersAsync(CancellationToken ct = default) =>
        QuerySuppliersAsync(null, ct);

    /// <summary>Supplier balances, summed per supplier in SQL rather than by loading every purchase and payment.</summary>
    private async Task<IReadOnlyList<SupplierDto>> QuerySuppliersAsync(Guid? supplierId, CancellationToken ct)
    {
        var suppliersQ = db.Suppliers.AsNoTracking();
        var purchasesQ = db.MaterialPurchases.AsNoTracking();
        var unappliedPaymentsQ = db.SupplierPayments.AsNoTracking().Where(p => p.UnappliedAmount > 0m);
        var itemsQ = db.InventoryItems.AsNoTracking().Where(i => i.SupplierId != null && i.IsActive);
        if (supplierId is { } id)
        {
            suppliersQ = suppliersQ.Where(s => s.Id == id);
            purchasesQ = purchasesQ.Where(p => p.SupplierId == id);
            unappliedPaymentsQ = unappliedPaymentsQ.Where(p => p.SupplierId == id);
            itemsQ = itemsQ.Where(i => i.SupplierId == id);
        }

        var suppliers = await suppliersQ.OrderBy(s => s.Name).ToListAsync(ct);
        var purchaseTotals = await purchasesQ
            .GroupBy(p => p.SupplierId)
            .Select(g => new { SupplierId = g.Key, Total = g.Sum(p => p.TotalAmount), Paid = g.Sum(p => p.PaidAmount), Due = g.Sum(p => p.BalanceDue) })
            .ToDictionaryAsync(x => x.SupplierId, ct);
        // Only what no purchase absorbed: the applied part is already inside the purchases' PaidAmount.
        var unappliedPayments = await unappliedPaymentsQ
            .GroupBy(p => p.SupplierId)
            .Select(g => new { SupplierId = g.Key, Amount = g.Sum(p => p.UnappliedAmount) })
            .ToDictionaryAsync(x => x.SupplierId, x => x.Amount, ct);
        var itemCounts = await itemsQ
            .GroupBy(i => i.SupplierId!.Value)
            .Select(g => new { SupplierId = g.Key, Count = g.Count() })
            .ToDictionaryAsync(x => x.SupplierId, x => x.Count, ct);

        return suppliers.Select(s =>
        {
            purchaseTotals.TryGetValue(s.Id, out var bought);
            unappliedPayments.TryGetValue(s.Id, out var paidDirectly);
            itemCounts.TryGetValue(s.Id, out var count);
            var totalPurchased = bought?.Total ?? 0m;
            var totalPaid = (bought?.Paid ?? 0m) + paidDirectly;
            var balance = Math.Max(0m, s.OpeningBalance + (bought?.Due ?? 0m) - paidDirectly);

            return new SupplierDto(
                s.Id,
                s.Name,
                s.Phone,
                s.Address,
                s.Notes,
                decimal.Round(s.OpeningBalance, 2),
                decimal.Round(totalPurchased, 2),
                decimal.Round(totalPaid, 2),
                decimal.Round(balance, 2),
                count,
                s.IsActive);
        }).ToList();
    }

    public async Task<SupplierDto> UpsertSupplierAsync(Guid? id, UpsertSupplierRequest request, CancellationToken ct = default)
    {
        var tenantId = tenantContext.GetRequiredTenantId();
        if (string.IsNullOrWhiteSpace(request.Name))
            throw new DomainRuleException("Supplier company name is required.");

        Supplier entity;
        if (id.HasValue)
        {
            entity = await db.Suppliers.FirstOrDefaultAsync(s => s.Id == id.Value, ct)
                     ?? throw new NotFoundException(nameof(Supplier), id.Value);
        }
        else
        {
            entity = new Supplier { TenantId = tenantId };
            db.Suppliers.Add(entity);
        }

        entity.Name = request.Name.Trim();
        entity.Phone = request.Phone?.Trim();
        entity.Address = request.Address?.Trim();
        entity.Notes = request.Notes?.Trim();
        entity.OpeningBalance = decimal.Round(Math.Max(0m, request.OpeningBalance), 5, MidpointRounding.AwayFromZero);
        entity.IsActive = request.IsActive;

        await db.SaveChangesAsync(ct);
        return (await QuerySuppliersAsync(entity.Id, ct))[0];
    }

    public async Task<PagedResult<InventoryItemDto>> ListItemsAsync(
        PagedQuery query,
        string? search,
        string? category,
        bool lowStockOnly = false,
        CancellationToken ct = default)
    {
        var q = db.InventoryItems.AsNoTracking().Where(i => i.IsActive).AsQueryable();

        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim();
            q = q.Where(i =>
                i.Name.Contains(term) ||
                i.SupplierNameSnapshot.Contains(term) ||
                i.Category.Contains(term) ||
                (i.Sku != null && i.Sku.Contains(term)) ||
                (i.ShadeOrSpec != null && i.ShadeOrSpec.Contains(term)));
        }

        if (!string.IsNullOrWhiteSpace(category))
            q = q.Where(i => i.Category == category.Trim());

        if (lowStockOnly)
            q = q.Where(i => i.QuantityOnHand <= i.ReorderLevel);

        var total = await q.CountAsync(ct);
        var list = await q
            .OrderBy(i => i.Category)
            .ThenBy(i => i.Name)
            .Skip(query.Skip)
            .Take(query.NormalizedPageSize)
            .ToListAsync(ct);

        var dtos = list.Select(MapItem).ToList();
        return PagedResult<InventoryItemDto>.Create(dtos, query.NormalizedPage, query.NormalizedPageSize, total);
    }

    public async Task<InventoryItemDto> UpsertItemAsync(Guid? id, UpsertInventoryItemRequest request, CancellationToken ct = default)
    {
        var tenantId = tenantContext.GetRequiredTenantId();
        if (string.IsNullOrWhiteSpace(request.Name))
            throw new DomainRuleException("Product name is required.");
        if (request.UnitCost < 0m || request.QuantityOnHand < 0m)
            throw new DomainRuleException("Unit cost and quantity cannot be negative.");

        Supplier? supplier = null;
        if (request.SupplierId.HasValue)
        {
            supplier = await db.Suppliers.FirstOrDefaultAsync(s => s.Id == request.SupplierId.Value, ct);
        }
        else if (!string.IsNullOrWhiteSpace(request.SupplierName))
        {
            supplier = await FindOrCreateSupplierAsync(tenantId, request.SupplierName.Trim(), null, ct);
        }

        InventoryItem item;
        if (id.HasValue)
        {
            item = await db.InventoryItems.FirstOrDefaultAsync(i => i.Id == id.Value, ct)
                   ?? throw new NotFoundException(nameof(InventoryItem), id.Value);
        }
        else
        {
            item = new InventoryItem { TenantId = tenantId };
            db.InventoryItems.Add(item);
        }

        item.Name = request.Name.Trim();
        item.Category = string.IsNullOrWhiteSpace(request.Category) ? "خامات معمل" : request.Category.Trim();
        item.Unit = string.IsNullOrWhiteSpace(request.Unit) ? "قطعة" : request.Unit.Trim();
        item.UnitCost = decimal.Round(request.UnitCost, 5, MidpointRounding.AwayFromZero);
        item.QuantityOnHand = decimal.Round(request.QuantityOnHand, 5, MidpointRounding.AwayFromZero);
        item.ReorderLevel = decimal.Round(Math.Max(0m, request.ReorderLevel), 5, MidpointRounding.AwayFromZero);
        item.SupplierId = supplier?.Id;
        item.SupplierNameSnapshot = supplier?.Name ?? request.SupplierName?.Trim() ?? string.Empty;
        item.Sku = request.Sku?.Trim();
        item.ShadeOrSpec = request.ShadeOrSpec?.Trim();
        item.BatchNumber = request.BatchNumber?.Trim();
        item.ExpiryDateUtc = request.ExpiryDateUtc;
        item.Notes = request.Notes?.Trim();
        item.IsActive = request.IsActive;

        await db.SaveChangesAsync(ct);
        return MapItem(item);
    }

    public async Task DeleteItemAsync(Guid id, CancellationToken ct = default)
    {
        var item = await db.InventoryItems.FirstOrDefaultAsync(i => i.Id == id, ct)
                   ?? throw new NotFoundException(nameof(InventoryItem), id);
        item.IsDeleted = true;
        item.IsActive = false;
        item.DeletedAtUtc = DateTimeOffset.UtcNow;
        await db.SaveChangesAsync(ct);
    }

    public async Task<PagedResult<MaterialPurchaseDto>> ListPurchasesAsync(
        PagedQuery query,
        Guid? supplierId,
        CancellationToken ct = default)
    {
        var q = db.MaterialPurchases.AsNoTracking()
            .Include(p => p.Lines)
            .AsQueryable();

        if (supplierId.HasValue) q = q.Where(p => p.SupplierId == supplierId.Value);

        var total = await q.CountAsync(ct);
        var list = await q
            .OrderByDescending(p => p.PurchaseDateUtc)
            .Skip(query.Skip)
            .Take(query.NormalizedPageSize)
            .ToListAsync(ct);

        var items = list.Select(MapPurchase).ToList();
        return PagedResult<MaterialPurchaseDto>.Create(items, query.NormalizedPage, query.NormalizedPageSize, total);
    }

    public async Task<MaterialPurchaseDto> RecordPurchaseAsync(RecordMaterialPurchaseRequest request, CancellationToken ct = default)
    {
        var tenantId = tenantContext.GetRequiredTenantId();
        if (request.Lines is null || request.Lines.Count == 0)
            throw new DomainRuleException("At least one material product line is required.");

        var supplier = await ResolvePurchaseSupplierAsync(tenantId, request, ct);
        var purchaseDate = request.PurchaseDateUtc ?? DateTimeOffset.UtcNow;
        var seq = await sequences.NextPurchaseAsync(tenantId, ct);
        var purchase = new MaterialPurchase
        {
            TenantId = tenantId,
            PurchaseNumber = $"PO-{purchaseDate.Year}-{seq:D5}",
            SupplierId = supplier.Id,
            SupplierNameSnapshot = supplier.Name,
            PurchaseDateUtc = purchaseDate,
            SupplierInvoiceRef = request.SupplierInvoiceRef?.Trim(),
            PaymentMethod = request.PaymentMethod,
            Notes = request.Notes?.Trim(),
            CreatedByUserId = currentUser.UserId ?? Guid.Empty,
        };

        var items = await LoadPurchaseItemsAsync(supplier.Id, request.Lines, ct);
        foreach (var line in request.Lines)
            ReceivePurchaseLine(purchase, supplier, items, line);

        ApplyPurchasePayment(purchase, request.PaidAmount);
        db.MaterialPurchases.Add(purchase);
        if (purchase.TotalAmount > 0m)
            await PostPurchaseJournalAsync(purchase, request.PaymentMethod, ct);
        await db.SaveChangesAsync(ct);

        await notifications.NotifyEventAsync(
            tenantId, null, "LabInventory", "Inventory", "Success", "PurchaseReceived",
            titleAr: $"تم استلام فاتورة مشتريات خامات: {purchase.PurchaseNumber}",
            bodyAr: $"المورد: {supplier.Name} - الإجمالي: {purchase.TotalAmount:N2} ({purchase.Lines.Count} صنف).",
            titleEn: $"Material purchase received: {purchase.PurchaseNumber}",
            bodyEn: $"Supplier: {supplier.Name} - Total: {purchase.TotalAmount:N2} ({purchase.Lines.Count} items).",
            titleFr: $"Achat matériel reçu : {purchase.PurchaseNumber}",
            bodyFr: $"Fournisseur : {supplier.Name} - Total : {purchase.TotalAmount:N2}.",
            actionRoute: "inventory",
            entityId: purchase.Id.ToString(),
            requiresPermission: "CanManageInventory",
            ct: ct);

        return MapPurchase(purchase);
    }

    private const string DefaultMaterialCategory = "خامات معمل";
    private const string DefaultMaterialUnit = "قطعة";
    private const decimal DefaultReorderLevel = 2m;

    /// <summary>The products a purchase touches, found by id or by name for this supplier.</summary>
    private sealed record PurchaseItemMaps(Dictionary<Guid, InventoryItem> ById, Dictionary<string, InventoryItem> ByName);

    private async Task<Supplier> ResolvePurchaseSupplierAsync(Guid tenantId, RecordMaterialPurchaseRequest request, CancellationToken ct)
    {
        if (request.SupplierId is { } supplierId)
            return await db.Suppliers.FirstOrDefaultAsync(s => s.Id == supplierId, ct)
                   ?? throw new NotFoundException(nameof(Supplier), supplierId);
        if (string.IsNullOrWhiteSpace(request.SupplierName))
            throw new DomainRuleException("Supplier company name is required.");
        return await FindOrCreateSupplierAsync(tenantId, request.SupplierName.Trim(), request.SupplierPhone, ct);
    }

    /// <summary>
    /// Two lookups for the whole invoice instead of two per line. New products join the name map,
    /// so a product repeated on several lines is created once.
    /// </summary>
    private async Task<PurchaseItemMaps> LoadPurchaseItemsAsync(Guid supplierId, IReadOnlyList<MaterialPurchaseLineInput> lines, CancellationToken ct)
    {
        var requestedIds = lines.Where(l => l.InventoryItemId.HasValue).Select(l => l.InventoryItemId!.Value).Distinct().ToList();
        var byId = requestedIds.Count == 0
            ? new Dictionary<Guid, InventoryItem>()
            : await db.InventoryItems.Where(i => requestedIds.Contains(i.Id)).ToDictionaryAsync(i => i.Id, ct);
        var lineNames = lines.Select(l => l.ProductName.Trim()).Distinct().ToList();
        var byName = (await db.InventoryItems
                .Where(i => i.SupplierId == supplierId && lineNames.Contains(i.Name))
                .ToListAsync(ct))
            .GroupBy(i => i.Name)
            .ToDictionary(g => g.Key, g => g.First());
        return new PurchaseItemMaps(byId, byName);
    }

    /// <summary>Adds the stock, records the movement and the purchase line, and moves the total.</summary>
    private void ReceivePurchaseLine(MaterialPurchase purchase, Supplier supplier, PurchaseItemMaps items, MaterialPurchaseLineInput line)
    {
        if (line.Quantity <= 0m || line.UnitPrice < 0m)
            throw new DomainRuleException("Quantity must be positive and unit price cannot be negative.");

        var item = FindOrCreatePurchaseItem(purchase.TenantId, supplier, items, line);
        var qty = decimal.Round(line.Quantity, 5, MidpointRounding.AwayFromZero);
        var price = decimal.Round(line.UnitPrice, 5, MidpointRounding.AwayFromZero);
        var lineTotal = decimal.Round(qty * price, 5, MidpointRounding.AwayFromZero);

        item.QuantityOnHand = decimal.Round(item.QuantityOnHand + qty, 5, MidpointRounding.AwayFromZero);
        item.UnitCost = price;
        item.SupplierId = supplier.Id;
        item.SupplierNameSnapshot = supplier.Name;
        if (!string.IsNullOrWhiteSpace(line.BatchNumber)) item.BatchNumber = line.BatchNumber.Trim();
        if (line.ExpiryDateUtc.HasValue) item.ExpiryDateUtc = line.ExpiryDateUtc;

        purchase.Lines.Add(new MaterialPurchaseLine
        {
            TenantId = purchase.TenantId,
            InventoryItem = item,
            ProductNameSnapshot = item.Name,
            UnitSnapshot = item.Unit,
            Quantity = qty,
            UnitPrice = price,
            LineTotal = lineTotal,
        });
        db.StockMovements.Add(new StockMovement
        {
            TenantId = purchase.TenantId,
            InventoryItem = item,
            MovementType = StockMovementType.PurchaseIn,
            QuantityDelta = qty,
            UnitCost = price,
            Reference = purchase.PurchaseNumber,
            Notes = $"شراء من {supplier.Name}",
            ActorName = currentUser.FullName,
        });
        purchase.TotalAmount = decimal.Round(purchase.TotalAmount + lineTotal, 5, MidpointRounding.AwayFromZero);
    }

    private InventoryItem FindOrCreatePurchaseItem(Guid tenantId, Supplier supplier, PurchaseItemMaps items, MaterialPurchaseLineInput line)
    {
        var name = line.ProductName.Trim();
        InventoryItem? item = null;
        if (line.InventoryItemId is { } itemId)
            items.ById.TryGetValue(itemId, out item);
        if (item is null)
            items.ByName.TryGetValue(name, out item);
        if (item is not null) return item;

        item = new InventoryItem
        {
            TenantId = tenantId,
            Name = name,
            Category = string.IsNullOrWhiteSpace(line.Category) ? DefaultMaterialCategory : line.Category.Trim(),
            Unit = string.IsNullOrWhiteSpace(line.Unit) ? DefaultMaterialUnit : line.Unit.Trim(),
            SupplierId = supplier.Id,
            SupplierNameSnapshot = supplier.Name,
            UnitCost = decimal.Round(line.UnitPrice, 5, MidpointRounding.AwayFromZero),
            QuantityOnHand = 0m,
            ReorderLevel = DefaultReorderLevel,
            ShadeOrSpec = line.ShadeOrSpec?.Trim(),
            BatchNumber = line.BatchNumber?.Trim(),
            ExpiryDateUtc = line.ExpiryDateUtc,
            IsActive = true,
        };
        db.InventoryItems.Add(item);
        items.ByName[name] = item;
        return item;
    }

    private static void ApplyPurchasePayment(MaterialPurchase purchase, decimal requestedPaid)
    {
        var paid = decimal.Round(Math.Clamp(requestedPaid, 0m, purchase.TotalAmount), 5, MidpointRounding.AwayFromZero);
        purchase.PaidAmount = paid;
        purchase.BalanceDue = decimal.Round(purchase.TotalAmount - paid, 5, MidpointRounding.AwayFromZero);
        purchase.PaymentStatus = purchase.BalanceDue <= 0m ? PurchasePaymentStatus.Paid
            : paid > 0m ? PurchasePaymentStatus.PartiallyPaid
            : PurchasePaymentStatus.Unpaid;
    }

    /// <summary>Dr materials expense / Cr cash or bank for what was paid, Cr supplier payables for the rest.</summary>
    private Task PostPurchaseJournalAsync(MaterialPurchase purchase, PaymentMethod method, CancellationToken ct)
    {
        var lines = new List<PostJournalLineInput> { new(SystemAccountCodes.MaterialsExpense, purchase.TotalAmount, 0m) };
        if (purchase.PaidAmount > 0m)
            lines.Add(new(SystemAccountCodes.ForMethod(method), 0m, purchase.PaidAmount));
        if (purchase.BalanceDue > 0m)
            lines.Add(new(SystemAccountCodes.AccountsPayable, 0m, purchase.BalanceDue));

        return accounting.PostJournalAsync(new PostJournalRequest(
            SourceType: "MaterialPurchase",
            SourceId: purchase.Id,
            Description: $"Material Purchase {purchase.PurchaseNumber} from {purchase.SupplierNameSnapshot}",
            EntryDateUtc: purchase.PurchaseDateUtc,
            Lines: lines), ct);
    }

    public async Task<PagedResult<SupplierPaymentDto>> ListSupplierPaymentsAsync(
        PagedQuery query,
        Guid? supplierId,
        CancellationToken ct = default)
    {
        var q = db.SupplierPayments.AsNoTracking()
            .Include(p => p.Supplier)
            .AsQueryable();

        if (supplierId.HasValue) q = q.Where(p => p.SupplierId == supplierId.Value);

        var total = await q.CountAsync(ct);
        var items = await q
            .OrderByDescending(p => p.PaymentDateUtc)
            .Skip(query.Skip)
            .Take(query.NormalizedPageSize)
            .Select(p => new SupplierPaymentDto(
                p.Id,
                p.ReceiptNumber,
                p.SupplierId,
                p.Supplier != null ? p.Supplier.Name : string.Empty,
                p.MaterialPurchaseId,
                p.PaymentDateUtc,
                p.Method,
                p.Amount,
                p.ReferenceNumber,
                p.Notes))
            .ToListAsync(ct);

        return PagedResult<SupplierPaymentDto>.Create(items, query.NormalizedPage, query.NormalizedPageSize, total);
    }

    public async Task<SupplierPaymentDto> RecordSupplierPaymentAsync(RecordSupplierPaymentRequest request, CancellationToken ct = default)
    {
        var tenantId = tenantContext.GetRequiredTenantId();
        if (request.Amount <= 0m)
            throw new DomainRuleException("Payment amount must be greater than zero.");

        var supplier = await db.Suppliers.FirstOrDefaultAsync(s => s.Id == request.SupplierId, ct)
                       ?? throw new NotFoundException(nameof(Supplier), request.SupplierId);

        var payDate = request.PaymentDateUtc ?? DateTimeOffset.UtcNow;
        var amount = decimal.Round(request.Amount, 5, MidpointRounding.AwayFromZero);
        var seq = await sequences.NextReceiptAsync(tenantId, ct);

        var payment = new SupplierPayment
        {
            TenantId = tenantId,
            ReceiptNumber = $"SPAY-{payDate.Year}-{seq:D5}",
            SupplierId = supplier.Id,
            MaterialPurchaseId = request.MaterialPurchaseId,
            PaymentDateUtc = payDate,
            Method = request.Method,
            Amount = amount,
            ReferenceNumber = request.ReferenceNumber?.Trim(),
            Notes = request.Notes?.Trim(),
            PaidByUserId = currentUser.UserId ?? Guid.Empty,
        };

        // Apply FIFO against open purchases for this supplier
        var remaining = amount;
        if (request.MaterialPurchaseId.HasValue)
        {
            var specific = await db.MaterialPurchases.FirstOrDefaultAsync(
                p => p.Id == request.MaterialPurchaseId.Value && p.SupplierId == supplier.Id, ct);
            if (specific is not null && specific.BalanceDue > 0m)
            {
                var apply = Math.Min(remaining, specific.BalanceDue);
                specific.PaidAmount = decimal.Round(specific.PaidAmount + apply, 5);
                specific.BalanceDue = decimal.Round(specific.TotalAmount - specific.PaidAmount, 5);
                specific.PaymentStatus = specific.BalanceDue <= 0m ? PurchasePaymentStatus.Paid : PurchasePaymentStatus.PartiallyPaid;
                remaining -= apply;
            }
        }
        else
        {
            var openPurchases = await db.MaterialPurchases
                .Where(p => p.SupplierId == supplier.Id && p.BalanceDue > 0m)
                .OrderBy(p => p.PurchaseDateUtc)
                .ToListAsync(ct);

            foreach (var p in openPurchases)
            {
                if (remaining <= 0m) break;
                var apply = Math.Min(remaining, p.BalanceDue);
                p.PaidAmount = decimal.Round(p.PaidAmount + apply, 5);
                p.BalanceDue = decimal.Round(p.TotalAmount - p.PaidAmount, 5);
                p.PaymentStatus = p.BalanceDue <= 0m ? PurchasePaymentStatus.Paid : PurchasePaymentStatus.PartiallyPaid;
                remaining -= apply;
            }
        }

        payment.UnappliedAmount = decimal.Round(Math.Max(0m, remaining), 5);
        db.SupplierPayments.Add(payment);

        // Post balanced double-entry journal:
        // Dr 2300 AccountsPayable (reduces debt owed to supplier)
        //   Cr 1101/1102/1103 Cash/Wallets/Bank
        var cashOrBank = SystemAccountCodes.ForMethod(request.Method);

        await accounting.PostJournalAsync(new PostJournalRequest(
            SourceType: "SupplierPayment",
            SourceId: payment.Id,
            Description: $"Supplier payment {payment.ReceiptNumber} to {supplier.Name}",
            EntryDateUtc: payDate,
            Lines:
            [
                new(SystemAccountCodes.AccountsPayable, amount, 0m),
                new(cashOrBank, 0m, amount),
            ]), ct);

        await db.SaveChangesAsync(ct);

        await notifications.NotifyEventAsync(
            tenantId, null, "LabFinance", "Financial", "Info", "SupplierPaymentRecorded",
            titleAr: $"تم تسجيل دفعة للمورد {supplier.Name}",
            bodyAr: $"إيصال {payment.ReceiptNumber} بقيمة {amount:N2}.",
            titleEn: $"Supplier payment recorded: {supplier.Name}",
            bodyEn: $"Receipt {payment.ReceiptNumber} for {amount:N2}.",
            titleFr: $"Paiement fournisseur enregistré : {supplier.Name}",
            bodyFr: $"Reçu {payment.ReceiptNumber} de {amount:N2}.",
            actionRoute: "inventory",
            entityId: payment.Id.ToString(),
            requiresPermission: "CanViewFinance",
            ct: ct);

        return new SupplierPaymentDto(
            payment.Id,
            payment.ReceiptNumber,
            supplier.Id,
            supplier.Name,
            payment.MaterialPurchaseId,
            payment.PaymentDateUtc,
            payment.Method,
            payment.Amount,
            payment.ReferenceNumber,
            payment.Notes);
    }

    public async Task<StockMovementDto> RecordStockMovementAsync(StockAdjustmentRequest request, CancellationToken ct = default)
    {
        var tenantId = tenantContext.GetRequiredTenantId();
        var item = await db.InventoryItems.FirstOrDefaultAsync(i => i.Id == request.InventoryItemId, ct)
                   ?? throw new NotFoundException(nameof(InventoryItem), request.InventoryItemId);

        if (request.Quantity <= 0m)
            throw new DomainRuleException("Quantity must be greater than zero.");

        var delta = request.MovementType == StockMovementType.LabConsumptionOut
            ? -decimal.Round(request.Quantity, 5)
            : decimal.Round(request.Quantity, 5);

        if (item.QuantityOnHand + delta < 0m)
            throw new DomainRuleException($"Insufficient stock for '{item.Name}' (available: {item.QuantityOnHand:0.##}).");

        item.QuantityOnHand = decimal.Round(item.QuantityOnHand + delta, 5);

        var mv = new StockMovement
        {
            TenantId = tenantId,
            InventoryItemId = item.Id,
            MovementType = request.MovementType,
            QuantityDelta = delta,
            UnitCost = item.UnitCost,
            Reference = request.Reference?.Trim(),
            Notes = request.Notes?.Trim(),
            ActorName = currentUser.FullName,
        };

        db.StockMovements.Add(mv);
        await db.SaveChangesAsync(ct);

        if (item.QuantityOnHand <= item.ReorderLevel)
        {
            var isOut = item.QuantityOnHand <= 0m;
            await notifications.NotifyEventAsync(
                tenantId, null, "LabInventory", "Inventory", isOut ? "Urgent" : "Warning",
                isOut ? "MaterialOutOfStock" : "LowStockAlert",
                titleAr: isOut ? $"نفاد خامة من المخزن: {item.Name}" : $"انخفاض المخزون عن الحد الأدنى: {item.Name}",
                bodyAr: $"الكمية المتاحة الآن {item.QuantityOnHand:0.##} {item.Unit} (حد إعادة الطلب: {item.ReorderLevel:0.##}).",
                titleEn: isOut ? $"Material out of stock: {item.Name}" : $"Low stock alert: {item.Name}",
                bodyEn: $"Remaining {item.QuantityOnHand:0.##} {item.Unit} (reorder level: {item.ReorderLevel:0.##}).",
                titleFr: isOut ? $"Rupture de stock : {item.Name}" : $"Stock faible : {item.Name}",
                bodyFr: $"Quantité restante : {item.QuantityOnHand:0.##} {item.Unit} (seuil : {item.ReorderLevel:0.##}).",
                actionRoute: "inventory",
                entityId: item.Id.ToString(),
                requiresPermission: "CanManageInventory",
                ct: ct);
        }

        return new StockMovementDto(
            mv.Id, item.Id, item.Name, mv.MovementType, mv.QuantityDelta, mv.UnitCost,
            mv.Reference, mv.Notes, mv.ActorName, mv.CreatedAtUtc);
    }

    public async Task<PagedResult<StockMovementDto>> ListMovementsAsync(PagedQuery query, Guid? itemId, CancellationToken ct = default)
    {
        var q = db.StockMovements.AsNoTracking().Include(m => m.InventoryItem).AsQueryable();
        if (itemId.HasValue) q = q.Where(m => m.InventoryItemId == itemId.Value);

        var total = await q.CountAsync(ct);
        var items = await q
            .OrderByDescending(m => m.CreatedAtUtc)
            .Skip(query.Skip)
            .Take(query.NormalizedPageSize)
            .Select(m => new StockMovementDto(
                m.Id,
                m.InventoryItemId,
                m.InventoryItem != null ? m.InventoryItem.Name : string.Empty,
                m.MovementType,
                m.QuantityDelta,
                m.UnitCost,
                m.Reference,
                m.Notes,
                m.ActorName,
                m.CreatedAtUtc))
            .ToListAsync(ct);

        return PagedResult<StockMovementDto>.Create(items, query.NormalizedPage, query.NormalizedPageSize, total);
    }

    private async Task<Supplier> FindOrCreateSupplierAsync(Guid tenantId, string name, string? phone, CancellationToken ct)
    {
        var existing = await db.Suppliers.FirstOrDefaultAsync(s => s.Name == name, ct);
        if (existing is not null) return existing;

        var created = new Supplier
        {
            TenantId = tenantId,
            Name = name,
            Phone = phone?.Trim(),
            IsActive = true,
        };
        db.Suppliers.Add(created);
        await db.SaveChangesAsync(ct);
        return created;
    }

    private static InventoryItemDto MapItem(InventoryItem i) => new(
        i.Id,
        i.Name,
        i.Category,
        i.Sku,
        i.Unit,
        i.SupplierId,
        i.SupplierNameSnapshot,
        decimal.Round(i.UnitCost, 2),
        decimal.Round(i.QuantityOnHand, 2),
        decimal.Round(i.QuantityOnHand * i.UnitCost, 2),
        decimal.Round(i.ReorderLevel, 2),
        i.QuantityOnHand <= i.ReorderLevel,
        i.ShadeOrSpec,
        i.BatchNumber,
        i.ExpiryDateUtc,
        i.Notes,
        i.IsActive);

    private static MaterialPurchaseDto MapPurchase(MaterialPurchase p) => new(
        p.Id,
        p.PurchaseNumber,
        p.SupplierId,
        p.SupplierNameSnapshot,
        p.PurchaseDateUtc,
        p.SupplierInvoiceRef,
        decimal.Round(p.TotalAmount, 2),
        decimal.Round(p.PaidAmount, 2),
        decimal.Round(p.BalanceDue, 2),
        p.PaymentMethod,
        p.PaymentStatus,
        p.Notes,
        p.Lines.Select(l => new MaterialPurchaseLineDto(
            l.Id, l.InventoryItemId, l.ProductNameSnapshot, l.UnitSnapshot,
            decimal.Round(l.Quantity, 2), decimal.Round(l.UnitPrice, 2), decimal.Round(l.LineTotal, 2))).ToList());
}
