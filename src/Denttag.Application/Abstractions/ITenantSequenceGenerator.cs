namespace Denttag.Application.Abstractions;

/// <summary>Atomic per-tenant document numbering safe under heavy concurrent writes across thousands of labs.</summary>
public interface ITenantSequenceGenerator
{
    Task<(int Sequence, string Prefix)> NextCaseAsync(Guid tenantId, CancellationToken ct = default);
    Task<(int Sequence, string Prefix)> NextInvoiceAsync(Guid tenantId, CancellationToken ct = default);
    Task<int> NextReceiptAsync(Guid tenantId, CancellationToken ct = default);
    Task<int> NextJournalAsync(Guid tenantId, CancellationToken ct = default);
    Task<int> NextPurchaseAsync(Guid tenantId, CancellationToken ct = default);
    Task<int> NextBlockAsync(Guid tenantId, CancellationToken ct = default);
    Task<int> NextOutsourcingAsync(Guid tenantId, CancellationToken ct = default);
}
