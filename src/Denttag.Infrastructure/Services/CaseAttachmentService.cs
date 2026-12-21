using System.Text.Json;
using Denttag.Application.Abstractions;
using Denttag.Application.Cases;
using Denttag.Application.Common;
using Denttag.Application.Doctors;
using Denttag.Application.Platform;
using Denttag.Domain.Entities;
using Denttag.Domain.Enums;
using Denttag.Domain.Exceptions;
using Denttag.Domain.Rules;
using Denttag.Infrastructure.Identity;
using Denttag.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace Denttag.Infrastructure.Services;

public sealed class CaseAttachmentService(
    AppDbContext db,
    ITenantContext tenantContext,
    ICurrentUser currentUser,
    IFileStorageService storage) : ICaseAttachmentService
{
    public async Task<IReadOnlyList<CaseAttachmentDto>> ListAsync(Guid caseId, CancellationToken ct = default)
    {
        if (!await db.DentalCases.AnyAsync(c => c.Id == caseId, ct))
            throw new NotFoundException(nameof(DentalCase), caseId);

        return await db.CaseAttachments.AsNoTracking()
            .Where(a => a.CaseId == caseId)
            .OrderByDescending(a => a.CreatedAtUtc)
            .Select(a => new CaseAttachmentDto(
                a.Id, a.CaseId, a.Stage, a.Category, a.OriginalFileName, a.ContentType,
                a.Extension, a.SizeBytes, a.Sha256Hex, a.Caption, a.UploadedByName, a.CreatedAtUtc))
            .ToListAsync(ct);
    }

    public async Task<CaseAttachmentDto> UploadAsync(
        Guid caseId,
        string fileName,
        Stream content,
        long sizeBytes,
        AttachmentCategory category,
        ProductionStage? stage,
        string? caption,
        CancellationToken ct = default)
    {
        var tenantId = tenantContext.GetRequiredTenantId();
        if (!await db.DentalCases.AnyAsync(c => c.Id == caseId, ct))
            throw new NotFoundException(nameof(DentalCase), caseId);

        var header = new byte[32];
        int headerRead;
        Stream uploadStream;
        if (content.CanSeek)
        {
            headerRead = await content.ReadAsync(header, ct);
            content.Position = 0;
            uploadStream = content;
        }
        else
        {
            var ms = new MemoryStream();
            await content.CopyToAsync(ms, ct);
            ms.Position = 0;
            headerRead = await ms.ReadAsync(header, ct);
            ms.Position = 0;
            sizeBytes = ms.Length;
            uploadStream = ms;
        }

        var (ext, contentType) = FileSignatureValidator.Validate(fileName, header.AsSpan(0, headerRead), sizeBytes);
        var stored = await storage.SaveAsync(tenantId, ext, uploadStream, ct);

        if (!ReferenceEquals(uploadStream, content))
            await uploadStream.DisposeAsync();

        var attachment = new CaseAttachment
        {
            TenantId = tenantId,
            CaseId = caseId,
            Stage = stage,
            Category = category,
            OriginalFileName = Path.GetFileName(fileName),
            StorageKey = stored.StorageKey,
            ContentType = contentType,
            Extension = ext,
            SizeBytes = stored.SizeBytes,
            Sha256Hex = stored.Sha256Hex,
            Caption = caption?.Trim(),
            UploadedByUserId = currentUser.UserId ?? Guid.Empty,
            UploadedByName = currentUser.FullName,
        };

        db.CaseAttachments.Add(attachment);
        await db.SaveChangesAsync(ct);

        return new CaseAttachmentDto(
            attachment.Id, attachment.CaseId, attachment.Stage, attachment.Category,
            attachment.OriginalFileName, attachment.ContentType, attachment.Extension,
            attachment.SizeBytes, attachment.Sha256Hex, attachment.Caption,
            attachment.UploadedByName, attachment.CreatedAtUtc);
    }

    public async Task<(Stream Content, string ContentType, string FileName)> DownloadAsync(
        Guid caseId,
        Guid attachmentId,
        CancellationToken ct = default)
    {
        var att = await db.CaseAttachments.AsNoTracking()
                      .FirstOrDefaultAsync(a => a.Id == attachmentId && a.CaseId == caseId, ct)
                  ?? throw new NotFoundException(nameof(CaseAttachment), attachmentId);

        var stream = await storage.OpenReadAsync(att.StorageKey, ct);
        return (stream, att.ContentType, att.OriginalFileName);
    }

    public async Task DeleteAsync(Guid caseId, Guid attachmentId, CancellationToken ct = default)
    {
        var att = await db.CaseAttachments
                      .FirstOrDefaultAsync(a => a.Id == attachmentId && a.CaseId == caseId, ct)
                  ?? throw new NotFoundException(nameof(CaseAttachment), attachmentId);

        att.IsDeleted = true;
        att.DeletedAtUtc = DateTimeOffset.UtcNow;
        await db.SaveChangesAsync(ct);
    }
}
