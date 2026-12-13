using Denttag.Application.Abstractions;
using Denttag.Application.Accounting;
using Denttag.Domain.Entities;
using Denttag.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace Denttag.Infrastructure.Persistence.Seeders;

public sealed class DefaultChartOfAccountsSeeder(AppDbContext db) : ITenantDataSeeder
{
    public int Order => 20;

    public static readonly (string Code, string Ar, string En, AccountType Type)[] StandardAccounts =
    [
        (SystemAccountCodes.Cash, "الخزنة (كاش)", "Cash drawer", AccountType.Asset),
        (SystemAccountCodes.Wallets, "إنستا باي والمحافظ", "InstaPay & wallets", AccountType.Asset),
        (SystemAccountCodes.Bank, "البنك", "Bank", AccountType.Asset),
        (SystemAccountCodes.AccountsReceivable, "ذمم الدكاترة (العملاء)", "Accounts Receivable — Doctors", AccountType.Asset),
        (SystemAccountCodes.DoctorAdvances, "دفعات مقدمة من الدكاترة", "Doctor Advance Deposits", AccountType.Liability),
        (SystemAccountCodes.AccountsPayable, "دائنون — مستحقات شركات الخامات", "Accounts Payable — Material Suppliers", AccountType.Liability),
        (SystemAccountCodes.ProstheticRevenue, "إيرادات التركيبات والحالات", "Prosthetic Cases Revenue", AccountType.Revenue),
        (SystemAccountCodes.SalesDiscounts, "خصومات مسموح بها", "Sales Discounts", AccountType.Revenue),
        (SystemAccountCodes.MaterialsExpense, "خامات ومستهلكات المعمل", "Dental Materials & Consumables", AccountType.Expense),
        (SystemAccountCodes.TechnicianWages, "أجور وعمولات الفنيين", "Technician Wages & Commissions", AccountType.Expense),
        (SystemAccountCodes.OperatingExpenses, "مصروفات تشغيلية وإدارية", "Operating & Overhead Expenses", AccountType.Expense),
        (SystemAccountCodes.OpeningBalanceEquity, "أرصدة أول المدة (رأس المال)", "Opening balance equity", AccountType.Equity),
        (SystemAccountCodes.CashOverShort, "عجز وزيادة الخزنة", "Cash over / short", AccountType.Expense),
        (SystemAccountCodes.ChequesUnderCollection, "شيكات تحت التحصيل", "Cheques under collection", AccountType.Asset),
        (SystemAccountCodes.FixedAssets, "الأصول الثابتة (أجهزة ومعدات)", "Fixed assets — equipment", AccountType.Asset),
        (SystemAccountCodes.AccumulatedDepreciation, "مجمع الإهلاك", "Accumulated depreciation", AccountType.Asset),
        (SystemAccountCodes.RetainedEarnings, "أرباح مرحّلة", "Retained earnings", AccountType.Equity),
        (SystemAccountCodes.AssetDisposalGainLoss, "أرباح وخسائر بيع أصول", "Gain / loss on asset disposal", AccountType.Revenue),
        (SystemAccountCodes.DepreciationExpense, "مصروف الإهلاك", "Depreciation expense", AccountType.Expense),
    ];

    public async Task SeedAsync(Guid tenantId, CancellationToken ct = default)
    {
        var existingCodes = await db.LedgerAccounts.IgnoreQueryFilters()
            .Where(a => a.TenantId == tenantId)
            .Select(a => a.Code)
            .ToListAsync(ct);

        var set = existingCodes.ToHashSet(StringComparer.Ordinal);
        var added = false;

        foreach (var (code, ar, en, type) in StandardAccounts)
        {
            if (set.Contains(code)) continue;
            db.LedgerAccounts.Add(new LedgerAccount
            {
                TenantId = tenantId,
                Code = code,
                NameAr = ar,
                NameEn = en,
                AccountType = type,
                IsSystemAccount = true,
            });
            added = true;
        }

        if (added)
            await db.SaveChangesAsync(ct);
    }
}
