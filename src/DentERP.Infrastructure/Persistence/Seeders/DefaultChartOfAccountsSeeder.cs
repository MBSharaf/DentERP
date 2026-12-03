using DentERP.Application.Abstractions;
using DentERP.Application.Accounting;
using DentERP.Domain.Entities;
using DentERP.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace DentERP.Infrastructure.Persistence.Seeders;

public sealed class DefaultChartOfAccountsSeeder(AppDbContext db) : ITenantDataSeeder
{
    public int Order => 20;

    public static readonly (string Code, string Ar, string En, AccountType Type)[] StandardAccounts =
    [
        (SystemAccountCodes.Cash, "الخزينة النقدية", "Cash Treasury", AccountType.Asset),
        (SystemAccountCodes.BankAndWallets, "البنك / إنستا باي / المحافظ", "Bank / InstaPay / Wallets", AccountType.Asset),
        (SystemAccountCodes.AccountsReceivable, "ذمم الدكاترة (العملاء)", "Accounts Receivable — Doctors", AccountType.Asset),
        (SystemAccountCodes.VatPayable, "ضريبة القيمة المضافة المستحقة", "VAT Payable", AccountType.Liability),
        (SystemAccountCodes.DoctorAdvances, "دفعات مقدمة من الدكاترة", "Doctor Advance Deposits", AccountType.Liability),
        (SystemAccountCodes.AccountsPayable, "دائنون — مستحقات شركات الخامات", "Accounts Payable — Material Suppliers", AccountType.Liability),
        (SystemAccountCodes.ProstheticRevenue, "إيرادات التركيبات والحالات", "Prosthetic Cases Revenue", AccountType.Revenue),
        (SystemAccountCodes.SalesDiscounts, "خصومات مسموح بها", "Sales Discounts", AccountType.Revenue),
        (SystemAccountCodes.MaterialsExpense, "خامات ومستهلكات المعمل", "Dental Materials & Consumables", AccountType.Expense),
        (SystemAccountCodes.TechnicianWages, "أجور وعمولات الفنيين", "Technician Wages & Commissions", AccountType.Expense),
        (SystemAccountCodes.OperatingExpenses, "مصروفات تشغيلية وإدارية", "Operating & Overhead Expenses", AccountType.Expense),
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
