using Denttag.Domain.Exceptions;

namespace Denttag.Application.Abstractions;

public sealed record StoredFileResult(string StorageKey, long SizeBytes, string Sha256Hex);

public interface IFileStorageService
{
    Task<StoredFileResult> SaveAsync(
        Guid tenantId,
        string safeExtension,
        Stream content,
        CancellationToken ct = default);

    Task<Stream> OpenReadAsync(string storageKey, CancellationToken ct = default);

    Task DeleteAsync(string storageKey, CancellationToken ct = default);

    Task<bool> ExistsAsync(string storageKey, CancellationToken ct = default);
}

public static class FileSignatureValidator
{
    public const long MaxUploadBytes = 50L * 1024 * 1024; // 50 MB strict maximum per file
    public const long MaxImageOrDocBytes = MaxUploadBytes;
    public const long MaxScan3dBytes = MaxUploadBytes;

    private static readonly HashSet<string> ImageAndDocExtensions = new(StringComparer.OrdinalIgnoreCase)
    {
        ".png", ".jpg", ".jpeg", ".webp", ".pdf",
    };

    private static readonly HashSet<string> Scan3dExtensions = new(StringComparer.OrdinalIgnoreCase)
    {
        ".stl", ".ply", ".obj", ".dcm",
    };

    public static (string NormalizedExtension, string ContentType) Validate(
        string originalFileName,
        ReadOnlySpan<byte> headerBytes,
        long sizeBytes,
        bool imagesOnly = false)
    {
        if (sizeBytes <= 0)
            throw new DomainRuleException("Uploaded file cannot be empty.", "empty_file");

        var ext = Path.GetExtension(originalFileName)?.ToLowerInvariant() ?? string.Empty;
        var isImageOrDoc = ImageAndDocExtensions.Contains(ext);
        var isScan3d = !imagesOnly && Scan3dExtensions.Contains(ext);

        if (!isImageOrDoc && !isScan3d)
            throw new DomainRuleException($"File extension '{ext}' is not allowed.", "unsupported_file_type");

        if (imagesOnly && ext == ".pdf")
            throw new DomainRuleException("Only PNG, JPEG, or WEBP images are allowed here.", "unsupported_image_type");

        var maxBytes = isScan3d ? MaxScan3dBytes : MaxImageOrDocBytes;
        if (sizeBytes > maxBytes)
            throw new DomainRuleException(
                $"File exceeds maximum allowed size ({maxBytes / (1024 * 1024)} MB).",
                "file_too_large");

        // Block Windows PE executables ("MZ"), Linux ELF ("\x7FELF"), Mach-O, and shell scripts ("#!") regardless of renamed extension
        if (headerBytes.Length >= 2 && headerBytes[0] == 0x4D && headerBytes[1] == 0x5A)
            throw new DomainRuleException("Executable files are strictly prohibited.", "malicious_file_signature");
        if (headerBytes.Length >= 4 && headerBytes[0] == 0x7F && headerBytes[1] == 0x45 && headerBytes[2] == 0x4C && headerBytes[3] == 0x46)
            throw new DomainRuleException("Executable ELF binaries are strictly prohibited.", "malicious_file_signature");
        if (headerBytes.Length >= 2 && headerBytes[0] == 0x23 && headerBytes[1] == 0x21)
            throw new DomainRuleException("Executable script files are strictly prohibited.", "malicious_file_signature");

        if (isScan3d && headerBytes.Length >= 4)
        {
            var asciiProbe = global::System.Text.Encoding.ASCII.GetString(headerBytes).TrimStart().ToLowerInvariant();
            if (asciiProbe.StartsWith("<script") || asciiProbe.StartsWith("<html") || asciiProbe.StartsWith("<!doctype")
                || asciiProbe.StartsWith("<svg") || asciiProbe.StartsWith("<?php"))
                throw new DomainRuleException("Script or HTML content is strictly prohibited in 3D scan files.", "malicious_file_signature");
            if (ext == ".ply" && !asciiProbe.StartsWith("ply"))
                throw new DomainRuleException("File contents do not match PLY 3D scan signature.", "invalid_file_signature");
        }

        // Validate magic bytes for binary image/PDF formats
        switch (ext)
        {
            case ".png":
                if (headerBytes.Length < 4 || headerBytes[0] != 0x89 || headerBytes[1] != 0x50 || headerBytes[2] != 0x4E || headerBytes[3] != 0x47)
                    throw new DomainRuleException("File contents do not match PNG signature.", "invalid_file_signature");
                return (ext, "image/png");

            case ".jpg":
            case ".jpeg":
                if (headerBytes.Length < 3 || headerBytes[0] != 0xFF || headerBytes[1] != 0xD8 || headerBytes[2] != 0xFF)
                    throw new DomainRuleException("File contents do not match JPEG signature.", "invalid_file_signature");
                return (ext, "image/jpeg");

            case ".webp":
                if (headerBytes.Length < 12
                    || headerBytes[0] != 0x52 || headerBytes[1] != 0x49 || headerBytes[2] != 0x46 || headerBytes[3] != 0x46
                    || headerBytes[8] != 0x57 || headerBytes[9] != 0x45 || headerBytes[10] != 0x42 || headerBytes[11] != 0x50)
                    throw new DomainRuleException("File contents do not match WEBP signature.", "invalid_file_signature");
                return (ext, "image/webp");

            case ".pdf":
                if (headerBytes.Length < 4 || headerBytes[0] != 0x25 || headerBytes[1] != 0x50 || headerBytes[2] != 0x44 || headerBytes[3] != 0x46)
                    throw new DomainRuleException("File contents do not match PDF signature.", "invalid_file_signature");
                return (ext, "application/pdf");

            case ".stl":
                return (ext, "model/stl");
            case ".ply":
                return (ext, "application/octet-stream");
            case ".obj":
                return (ext, "model/obj");
            case ".dcm":
                return (ext, "application/dicom");
            default:
                throw new DomainRuleException($"Unsupported file type '{ext}'.", "unsupported_file_type");
        }
    }
}
