using System.Security.Cryptography;
using Denttag.Application.Abstractions;
using Microsoft.Extensions.Configuration;

namespace Denttag.Infrastructure.Storage;

public sealed class LocalFileStorageService(IConfiguration configuration) : IFileStorageService
{
    private readonly string _rootPath = Path.GetFullPath(
        configuration["Storage:RootPath"] ?? Path.Combine(AppContext.BaseDirectory, "storage"));

    public async Task<StoredFileResult> SaveAsync(
        Guid tenantId,
        string safeExtension,
        Stream content,
        CancellationToken ct = default)
    {
        var now = DateTimeOffset.UtcNow;
        var relativeKey = Path.Combine(
            tenantId.ToString("N"),
            now.Year.ToString("D4"),
            now.Month.ToString("D2"),
            $"{Guid.NewGuid():N}{safeExtension}");

        var fullPath = ResolveSafeFullPath(relativeKey);
        Directory.CreateDirectory(Path.GetDirectoryName(fullPath)!);

        using var sha = IncrementalHash.CreateHash(HashAlgorithmName.SHA256);
        long totalBytes = 0;
        await using (var fs = new FileStream(fullPath, FileMode.CreateNew, FileAccess.Write, FileShare.None, 81920, true))
        {
            var buffer = new byte[81920];
            int read;
            while ((read = await content.ReadAsync(buffer, ct)) > 0)
            {
                await fs.WriteAsync(buffer.AsMemory(0, read), ct);
                sha.AppendData(buffer, 0, read);
                totalBytes += read;
            }
        }

        var normalizedKey = relativeKey.Replace('\\', '/');
        var hex = Convert.ToHexString(sha.GetHashAndReset()).ToLowerInvariant();
        return new StoredFileResult(normalizedKey, totalBytes, hex);
    }

    public Task<Stream> OpenReadAsync(string storageKey, CancellationToken ct = default)
    {
        var fullPath = ResolveSafeFullPath(storageKey);
        if (!File.Exists(fullPath))
            throw new FileNotFoundException("Stored file was not found.", storageKey);

        Stream stream = new FileStream(fullPath, FileMode.Open, FileAccess.Read, FileShare.Read, 81920, true);
        return Task.FromResult(stream);
    }

    public Task DeleteAsync(string storageKey, CancellationToken ct = default)
    {
        var fullPath = ResolveSafeFullPath(storageKey);
        if (File.Exists(fullPath))
            File.Delete(fullPath);
        return Task.CompletedTask;
    }

    public Task<bool> ExistsAsync(string storageKey, CancellationToken ct = default)
    {
        var fullPath = ResolveSafeFullPath(storageKey);
        return Task.FromResult(File.Exists(fullPath));
    }

    private string ResolveSafeFullPath(string storageKey)
    {
        var sanitized = storageKey.Replace('/', Path.DirectorySeparatorChar);
        var fullPath = Path.GetFullPath(Path.Combine(_rootPath, sanitized));
        if (!fullPath.StartsWith(_rootPath, StringComparison.OrdinalIgnoreCase))
            throw new UnauthorizedAccessException("Storage path traversal attempt blocked.");
        return fullPath;
    }
}
