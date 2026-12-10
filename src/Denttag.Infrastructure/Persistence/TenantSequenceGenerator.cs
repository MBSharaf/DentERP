using System.Data;
using Denttag.Application.Abstractions;
using Denttag.Domain.Exceptions;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;

namespace Denttag.Infrastructure.Persistence;

/// <summary>
/// Atomic SQL Server sequence generator using compile-time static SQL statements (zero dynamic SQL interpolation)
/// with UPDATE ... OUTPUT DELETED.*. Acquires only a brief single-row lock per tenant without RowVersion conflicts.
/// </summary>
public sealed class TenantSequenceGenerator(AppDbContext db) : ITenantSequenceGenerator
{
    private const string SqlNextCase =
        "UPDATE [Laboratories] SET [NextCaseNumber] = [NextCaseNumber] + 1 OUTPUT DELETED.[NextCaseNumber], DELETED.[CasePrefix] WHERE [Id] = @tenantId;";

    private const string SqlNextInvoice =
        "UPDATE [Laboratories] SET [NextInvoiceNumber] = [NextInvoiceNumber] + 1 OUTPUT DELETED.[NextInvoiceNumber], DELETED.[InvoicePrefix] WHERE [Id] = @tenantId;";

    private const string SqlNextReceipt =
        "UPDATE [Laboratories] SET [NextReceiptNumber] = [NextReceiptNumber] + 1 OUTPUT DELETED.[NextReceiptNumber] WHERE [Id] = @tenantId;";

    private const string SqlNextJournal =
        "UPDATE [Laboratories] SET [NextJournalNumber] = [NextJournalNumber] + 1 OUTPUT DELETED.[NextJournalNumber] WHERE [Id] = @tenantId;";

    private const string SqlNextPurchase =
        "UPDATE [Laboratories] SET [NextPurchaseNumber] = [NextPurchaseNumber] + 1 OUTPUT DELETED.[NextPurchaseNumber] WHERE [Id] = @tenantId;";

    private const string SqlNextBlock =
        "UPDATE [Laboratories] SET [NextBlockNumber] = [NextBlockNumber] + 1 OUTPUT DELETED.[NextBlockNumber] WHERE [Id] = @tenantId;";

    private const string SqlNextOutsourcing =
        "UPDATE [Laboratories] SET [NextOutsourcingNumber] = [NextOutsourcingNumber] + 1 OUTPUT DELETED.[NextOutsourcingNumber] WHERE [Id] = @tenantId;";

    public Task<int> NextBlockAsync(Guid tenantId, CancellationToken ct = default) =>
        IncrementOnlyAsync(tenantId, SqlNextBlock, ct);

    public Task<int> NextOutsourcingAsync(Guid tenantId, CancellationToken ct = default) =>
        IncrementOnlyAsync(tenantId, SqlNextOutsourcing, ct);

    public Task<(int Sequence, string Prefix)> NextCaseAsync(Guid tenantId, CancellationToken ct = default) =>
        IncrementWithPrefixAsync(tenantId, SqlNextCase, "CASE", ct);

    public Task<(int Sequence, string Prefix)> NextInvoiceAsync(Guid tenantId, CancellationToken ct = default) =>
        IncrementWithPrefixAsync(tenantId, SqlNextInvoice, "INV", ct);

    public Task<int> NextReceiptAsync(Guid tenantId, CancellationToken ct = default) =>
        IncrementOnlyAsync(tenantId, SqlNextReceipt, ct);

    public Task<int> NextJournalAsync(Guid tenantId, CancellationToken ct = default) =>
        IncrementOnlyAsync(tenantId, SqlNextJournal, ct);

    public Task<int> NextPurchaseAsync(Guid tenantId, CancellationToken ct = default) =>
        IncrementOnlyAsync(tenantId, SqlNextPurchase, ct);

    private async Task<(int Sequence, string Prefix)> IncrementWithPrefixAsync(
        Guid tenantId,
        string staticSql,
        string fallbackPrefix,
        CancellationToken ct)
    {
        var conn = db.Database.GetDbConnection();
        var shouldClose = conn.State != ConnectionState.Open;
        if (shouldClose)
            await conn.OpenAsync(ct);

        try
        {
            await using var cmd = conn.CreateCommand();
            cmd.CommandText = staticSql;
            if (db.Database.CurrentTransaction is not null)
                cmd.Transaction = db.Database.CurrentTransaction.GetDbTransaction();

            var p = cmd.CreateParameter();
            p.ParameterName = "@tenantId";
            p.Value = tenantId;
            cmd.Parameters.Add(p);

            await using var reader = await cmd.ExecuteReaderAsync(ct);
            if (!await reader.ReadAsync(ct))
                throw new NotFoundException("Laboratory", tenantId);

            var seq = reader.GetInt32(0);
            var prefix = reader.IsDBNull(1) || string.IsNullOrWhiteSpace(reader.GetString(1))
                ? fallbackPrefix
                : reader.GetString(1);
            return (seq, prefix);
        }
        finally
        {
            if (shouldClose)
                await conn.CloseAsync();
        }
    }

    private async Task<int> IncrementOnlyAsync(Guid tenantId, string staticSql, CancellationToken ct)
    {
        var conn = db.Database.GetDbConnection();
        var shouldClose = conn.State != ConnectionState.Open;
        if (shouldClose)
            await conn.OpenAsync(ct);

        try
        {
            await using var cmd = conn.CreateCommand();
            cmd.CommandText = staticSql;
            if (db.Database.CurrentTransaction is not null)
                cmd.Transaction = db.Database.CurrentTransaction.GetDbTransaction();

            var p = cmd.CreateParameter();
            p.ParameterName = "@tenantId";
            p.Value = tenantId;
            cmd.Parameters.Add(p);

            var scalar = await cmd.ExecuteScalarAsync(ct);
            if (scalar is null || scalar == DBNull.Value)
                throw new NotFoundException("Laboratory", tenantId);
            return Convert.ToInt32(scalar);
        }
        finally
        {
            if (shouldClose)
                await conn.CloseAsync();
        }
    }
}
