using System.IO;
using System.Text.Json;
using Denttag.Application.Cases;
using Denttag.Client;
using Microsoft.Data.Sqlite;

namespace Denttag.Desktop.Services;

public sealed record QueuedCaseDraft(long Id, string PatientName, string PayloadJson, DateTimeOffset CreatedAtUtc);

/// <summary>SQLite offline queue so reception desks can register dental cases even if internet drops, then sync automatically.</summary>
public sealed class OfflineDraftQueueService
{
    private readonly string _connectionString;

    public OfflineDraftQueueService()
    {
        var folder = Path.Combine(
            Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
            "Denttag");
        Directory.CreateDirectory(folder);
        _connectionString = $"Data Source={Path.Combine(folder, "offline_queue.db")}";
        EnsureSchema();
    }

    private void EnsureSchema()
    {
        using var conn = new SqliteConnection(_connectionString);
        conn.Open();
        using var cmd = conn.CreateCommand();
        cmd.CommandText = """
            CREATE TABLE IF NOT EXISTS QueuedCases (
                Id INTEGER PRIMARY KEY AUTOINCREMENT,
                PatientName TEXT NOT NULL,
                PayloadJson TEXT NOT NULL,
                CreatedAtUtc TEXT NOT NULL
            );
            """;
        cmd.ExecuteNonQuery();
    }

    public async Task EnqueueAsync(CreateCaseRequest request, CancellationToken ct = default)
    {
        await using var conn = new SqliteConnection(_connectionString);
        await conn.OpenAsync(ct);
        await using var cmd = conn.CreateCommand();
        cmd.CommandText = "INSERT INTO QueuedCases (PatientName, PayloadJson, CreatedAtUtc) VALUES ($p, $j, $d)";
        cmd.Parameters.AddWithValue("$p", request.PatientName);
        cmd.Parameters.AddWithValue("$j", JsonSerializer.Serialize(request));
        cmd.Parameters.AddWithValue("$d", DateTimeOffset.UtcNow.ToString("O"));
        await cmd.ExecuteNonQueryAsync(ct);
    }

    public async Task<IReadOnlyList<QueuedCaseDraft>> ListPendingAsync(CancellationToken ct = default)
    {
        var items = new List<QueuedCaseDraft>();
        await using var conn = new SqliteConnection(_connectionString);
        await conn.OpenAsync(ct);
        await using var cmd = conn.CreateCommand();
        cmd.CommandText = "SELECT Id, PatientName, PayloadJson, CreatedAtUtc FROM QueuedCases ORDER BY Id ASC";
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        while (await reader.ReadAsync(ct))
        {
            items.Add(new QueuedCaseDraft(
                reader.GetInt64(0),
                reader.GetString(1),
                reader.GetString(2),
                DateTimeOffset.Parse(reader.GetString(3))));
        }
        return items;
    }

    public async Task<int> SyncAllAsync(DenttagApiClient api, CancellationToken ct = default)
    {
        var pending = await ListPendingAsync(ct);
        var synced = 0;

        foreach (var item in pending)
        {
            var req = JsonSerializer.Deserialize<CreateCaseRequest>(item.PayloadJson);
            if (req is null) continue;
            await api.CreateCaseAsync(req, ct);

            await using var conn = new SqliteConnection(_connectionString);
            await conn.OpenAsync(ct);
            await using var del = conn.CreateCommand();
            del.CommandText = "DELETE FROM QueuedCases WHERE Id = $id";
            del.Parameters.AddWithValue("$id", item.Id);
            await del.ExecuteNonQueryAsync(ct);
            synced++;
        }

        return synced;
    }
}
