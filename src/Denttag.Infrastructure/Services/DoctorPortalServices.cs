using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using Denttag.Application.Abstractions;
using Denttag.Application.Common;
using Denttag.Application.Platform;
using Denttag.Application.Portal;
using Denttag.Application.Staff;
using Denttag.Domain.Entities;
using Denttag.Domain.Enums;
using Denttag.Domain.Exceptions;
using Denttag.Infrastructure.Identity;
using Denttag.Infrastructure.Persistence;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace Denttag.Infrastructure.Services;

/// <summary>Stores and validates multi-format design files (STL, OBJ, PLY, PDF, PNG, JPG, WEBP, HTML) up to 50 MB.</summary>
public sealed class CaseDesignStore(AppDbContext db, IFileStorageService storage)
{
    private const int SniffBytes = 4096;

    public async Task<CaseDesign> SaveAsync(
        Guid tenantId,
        Guid caseId,
        string fileName,
        Stream content,
        long length,
        string? message,
        DesignDirection direction,
        Guid? uploaderId,
        string uploaderName,
        CancellationToken ct,
        bool sendForApproval = true,
        Guid? revisionOfDesignId = null)
    {
        var safeName = CaseDesign.ValidateFileName(fileName);
        if (length <= 0 || length > CaseDesign.MaxSizeBytes)
            throw new DomainRuleException("حجم ملف التصميم لازم يكون أقل من 50 ميجا.", "design_too_large");

        var buffer = new MemoryStream();
        await content.CopyToAsync(buffer, ct);
        if (buffer.Length <= 0 || buffer.Length > CaseDesign.MaxSizeBytes)
            throw new DomainRuleException("حجم ملف التصميم لازم يكون أقل من 50 ميجا.", "design_too_large");

        var rawExt = Path.GetExtension(safeName).ToLowerInvariant();
        string normalizedExt;
        string contentType;

        if (rawExt is ".html" or ".htm")
        {
            EnsureLooksLikeHtml(buffer.GetBuffer().AsSpan(0, (int)Math.Min(buffer.Length, SniffBytes)));
            normalizedExt = ".html";
            contentType = "text/html";
        }
        else
        {
            (normalizedExt, contentType) = FileSignatureValidator.Validate(
                safeName,
                buffer.GetBuffer().AsSpan(0, (int)Math.Min(buffer.Length, 32)),
                buffer.Length,
                imagesOnly: false);
        }

        buffer.Position = 0;
        var stored = await storage.SaveAsync(tenantId, normalizedExt, buffer, ct);
        var version = await db.CaseDesigns.CountAsync(d => d.CaseId == caseId && d.Direction == direction, ct) + 1;
        var now = DateTimeOffset.UtcNow;

        DesignReviewStatus initialStatus;
        bool isSent;
        DateTimeOffset? sentAt;
        if (direction == DesignDirection.DoctorToLab)
        {
            initialStatus = DesignReviewStatus.Shared;
            isSent = true;
            sentAt = now;
        }
        else if (sendForApproval)
        {
            initialStatus = DesignReviewStatus.PendingReview;
            isSent = true;
            sentAt = now;
        }
        else
        {
            initialStatus = DesignReviewStatus.Draft;
            isSent = false;
            sentAt = null;
        }

        var design = new CaseDesign
        {
            TenantId = tenantId,
            CaseId = caseId,
            Version = version,
            Direction = direction,
            FileName = safeName,
            Extension = normalizedExt,
            ContentType = contentType,
            StorageKey = stored.StorageKey,
            SizeBytes = stored.SizeBytes,
            Message = string.IsNullOrWhiteSpace(message) ? null : message.Trim(),
            UploadedByUserId = uploaderId,
            UploadedByName = uploaderName,
            IsSentToDoctor = isSent,
            SentToDoctorAtUtc = sentAt,
            RevisionOfDesignId = revisionOfDesignId,
            Status = initialStatus,
        };
        db.CaseDesigns.Add(design);
        await db.SaveChangesAsync(ct);
        return design;
    }

    public async Task<(string StorageKey, string FileName, string ContentType, long SizeBytes)> SaveAuxiliaryFileAsync(
        Guid tenantId,
        string fileName,
        Stream content,
        long length,
        bool imagesOnly,
        CancellationToken ct)
    {
        var buffer = new MemoryStream();
        await content.CopyToAsync(buffer, ct);
        var (ext, ctType) = FileSignatureValidator.Validate(
            fileName,
            buffer.GetBuffer().AsSpan(0, (int)Math.Min(buffer.Length, 32)),
            buffer.Length,
            imagesOnly: imagesOnly);
        buffer.Position = 0;
        var stored = await storage.SaveAsync(tenantId, ext, buffer, ct);
        return (stored.StorageKey, Path.GetFileName(fileName), ctType, stored.SizeBytes);
    }

    public async Task<DesignFile> OpenAsync(CaseDesign design, CancellationToken ct) =>
        new(await storage.OpenReadAsync(design.StorageKey, ct), design.FileName, string.IsNullOrWhiteSpace(design.ContentType) ? "application/octet-stream" : design.ContentType);

    public async Task<DesignFile> OpenRawAsync(string storageKey, string fileName, string contentType, CancellationToken ct) =>
        new(await storage.OpenReadAsync(storageKey, ct), fileName, contentType);

    private static void EnsureLooksLikeHtml(ReadOnlySpan<byte> head)
    {
        if (head.IndexOf((byte)0) >= 0)
            throw new DomainRuleException("الملف ده مش HTML.", "design_must_be_html");

        var text = Encoding.UTF8.GetString(head).ToLowerInvariant();
        if (!text.Contains("<html") && !text.Contains("<!doctype html") && !text.Contains("<body") && !text.Contains("<head"))
            throw new DomainRuleException("الملف ده مش HTML.", "design_must_be_html");
    }

    public static CaseDesignDto Map(CaseDesign d) => new(
        d.Id,
        d.CaseId,
        d.Version,
        d.Direction,
        d.FileName,
        d.SizeBytes,
        d.Message,
        d.UploadedByName,
        d.CreatedAtUtc,
        d.Status,
        d.RejectionReason,
        d.ReviewedByName,
        d.ReviewedAtUtc,
        string.IsNullOrWhiteSpace(d.Extension) ? Path.GetExtension(d.FileName).ToLowerInvariant() : d.Extension,
        string.IsNullOrWhiteSpace(d.ContentType) ? "text/html" : d.ContentType,
        d.IsSentToDoctor,
        d.SentToDoctorAtUtc,
        d.RevisionOfDesignId,
        !string.IsNullOrWhiteSpace(d.ReferenceAttachmentStorageKey),
        d.ReferenceAttachmentFileName,
        d.Comments?.OrderBy(c => c.CreatedAtUtc).Select(c => new DesignCommentDto(
            c.Id, c.CaseDesignId, c.AuthorType, c.AuthorName, c.Comment,
            !string.IsNullOrWhiteSpace(c.ReferenceStorageKey), c.ReferenceFileName, c.CreatedAtUtc)).ToList());
}

public sealed class CaseDesignService(
    AppDbContext db,
    UserManager<AppUser> userManager,
    ITenantContext tenantContext,
    ICurrentUser currentUser,
    IUserAccessResolver accessResolver,
    IDataProtectionProvider dataProtection,
    INotificationService notifications,
    CaseDesignStore store) : ICaseDesignService
{
    private readonly IDataProtector _linkProtector = dataProtection.CreateProtector("Denttag.DoctorPortalLinks.v1");

    public async Task<DoctorPortalAccessDto> GetPortalAccessAsync(Guid doctorId, CancellationToken ct = default)
    {
        await EnsureDoctorAsync(doctorId, ct);
        var user = await FindDoctorUserAsync(doctorId, ct);
        return ToDto(user);
    }

    public async Task<DoctorPortalAccessDto> EnablePortalAccessAsync(Guid doctorId, EnableDoctorPortalRequest request, CancellationToken ct = default)
    {
        var tenantId = tenantContext.GetRequiredTenantId();
        var doctor = await EnsureDoctorAsync(doctorId, ct);
        var phone = NormalizePhone(request.Phone);

        var clash = await userManager.Users.AnyAsync(
            u => u.TenantId == tenantId && u.Role == AppRoles.Doctor && u.PhoneNumber == phone && u.DoctorId != doctorId, ct);
        if (clash)
            throw new ConflictException("رقم الموبايل ده مستخدم لدكتور تاني في المعمل.", "doctor_phone_in_use");

        var user = await FindDoctorUserAsync(doctorId, ct);
        if (user is null)
        {
            user = new AppUser
            {
                TenantId = tenantId,
                DoctorId = doctorId,
                Role = AppRoles.Doctor,
                FullName = doctor.FullNameAr,
                UserName = $"doctor.{doctorId:N}@portal.denttag.local",
                Email = $"doctor.{doctorId:N}@portal.denttag.local",
                EmailConfirmed = true,
                PhoneNumber = phone,
                CanViewPrices = false,
                IsActive = true,
                MustChangePassword = true,
            };
            var created = await userManager.CreateAsync(user, request.Password);
            if (!created.Succeeded)
                throw new DomainRuleException(string.Join("; ", created.Errors.Select(e => e.Description)), "weak_password");
        }
        else
        {
            user.PhoneNumber = phone;
            user.FullName = doctor.FullNameAr;
            user.IsActive = true;
            user.MustChangePassword = true;
            var token = await userManager.GeneratePasswordResetTokenAsync(user);
            var reset = await userManager.ResetPasswordAsync(user, token, request.Password);
            if (!reset.Succeeded)
                throw new DomainRuleException(string.Join("; ", reset.Errors.Select(e => e.Description)), "weak_password");
            await userManager.UpdateAsync(user);
            await RevokeSessionsAsync(user.Id, ct);
        }

        accessResolver.Invalidate(user.Id);
        return ToDto(user);
    }

    public async Task DisablePortalAccessAsync(Guid doctorId, CancellationToken ct = default)
    {
        await EnsureDoctorAsync(doctorId, ct);
        var user = await FindDoctorUserAsync(doctorId, ct);
        if (user is null) return;

        user.IsActive = false;
        await userManager.UpdateAsync(user);
        accessResolver.Invalidate(user.Id);
        await RevokeSessionsAsync(user.Id, ct);
    }

    // ---- Secure Unique Doctor Portal Link ----

    public async Task<DoctorPortalLinkDto> GetPortalLinkAsync(Guid doctorId, CancellationToken ct = default)
    {
        await EnsureDoctorAsync(doctorId, ct);
        var now = DateTimeOffset.UtcNow;
        var link = await db.DoctorPortalLinks.AsNoTracking()
            .Where(l => l.DoctorId == doctorId && !l.IsRevoked)
            .OrderByDescending(l => l.CreatedAtUtc)
            .FirstOrDefaultAsync(ct);

        if (link is null)
            return new DoctorPortalLinkDto(null, doctorId, false, null, null, false, null, 0, null, null);

        string? rawToken = null;
        if (link.IsUsableAt(now))
        {
            try { rawToken = _linkProtector.Unprotect(link.ProtectedToken); }
            catch { rawToken = null; }
        }

        return new DoctorPortalLinkDto(
            link.Id,
            link.DoctorId,
            link.IsUsableAt(now) && rawToken is not null,
            rawToken,
            link.ExpiresAtUtc,
            link.IsRevoked,
            link.LastAccessedAtUtc,
            link.AccessCount,
            link.CreatedAtUtc,
            link.CreatedByName);
    }

    public async Task<DoctorPortalLinkDto> GeneratePortalLinkAsync(Guid doctorId, GeneratePortalLinkRequest request, CancellationToken ct = default)
    {
        var tenantId = tenantContext.GetRequiredTenantId();
        await EnsureDoctorAsync(doctorId, ct);

        var now = DateTimeOffset.UtcNow;
        // Revoke any previous active links for this doctor so only one link is active at a time
        await db.DoctorPortalLinks
            .Where(l => l.DoctorId == doctorId && !l.IsRevoked)
            .ExecuteUpdateAsync(s => s
                .SetProperty(l => l.IsRevoked, true)
                .SetProperty(l => l.RevokedAtUtc, now), ct);

        // A link shared over WhatsApp must not live forever: default 90 days, never past 2 years or in the past.
        const int DefaultLinkDays = 90, MaxLinkDays = 730;
        DateTimeOffset expiresAt = request.ExpiresAtUtc
                                   ?? now.AddDays(request.ExpiresInDays is > 0 ? Math.Min(request.ExpiresInDays.Value, MaxLinkDays) : DefaultLinkDays);
        if (expiresAt <= now)
            throw new DomainRuleException("تاريخ انتهاء الرابط يجب أن يكون في المستقبل.", "invalid_link_expiry");
        if (expiresAt > now.AddDays(MaxLinkDays)) expiresAt = now.AddDays(MaxLinkDays);

        var rawBytes = RandomNumberGenerator.GetBytes(32);
        var rawToken = Convert.ToBase64String(rawBytes).Replace('+', '-').Replace('/', '_').TrimEnd('=');
        var hash = JwtTokenService.HashToken(rawToken);
        var protectedToken = _linkProtector.Protect(rawToken);

        var entity = new DoctorPortalLink
        {
            TenantId = tenantId,
            DoctorId = doctorId,
            TokenHash = hash,
            ProtectedToken = protectedToken,
            ExpiresAtUtc = expiresAt,
            IsRevoked = false,
            CreatedByUserId = currentUser.UserId ?? Guid.Empty,
            CreatedByName = currentUser.FullName,
        };

        db.DoctorPortalLinks.Add(entity);
        await db.SaveChangesAsync(ct);

        return new DoctorPortalLinkDto(
            entity.Id, entity.DoctorId, true, rawToken, entity.ExpiresAtUtc, false, null, 0, entity.CreatedAtUtc, entity.CreatedByName);
    }

    public async Task RevokePortalLinkAsync(Guid doctorId, CancellationToken ct = default)
    {
        await EnsureDoctorAsync(doctorId, ct);
        var now = DateTimeOffset.UtcNow;
        await db.DoctorPortalLinks
            .Where(l => l.DoctorId == doctorId && !l.IsRevoked)
            .ExecuteUpdateAsync(s => s
                .SetProperty(l => l.IsRevoked, true)
                .SetProperty(l => l.RevokedAtUtc, now), ct);
    }

    // ---- Doctor Portal Settings ----

    public async Task<DoctorPortalSettingsDto> GetPortalSettingsAsync(Guid? doctorId = null, CancellationToken ct = default)
    {
        if (doctorId.HasValue)
        {
            var specific = await db.DoctorPortalSettings.AsNoTracking().FirstOrDefaultAsync(s => s.DoctorId == doctorId.Value, ct);
            if (specific is not null) return MapSettings(specific);
        }

        var tenantDefault = await db.DoctorPortalSettings.AsNoTracking().FirstOrDefaultAsync(s => s.DoctorId == null, ct);
        return tenantDefault is null ? new DoctorPortalSettingsDto() : MapSettings(tenantDefault);
    }

    public async Task<DoctorPortalSettingsDto> UpdatePortalSettingsAsync(DoctorPortalSettingsDto settings, Guid? doctorId = null, CancellationToken ct = default)
    {
        var tenantId = tenantContext.GetRequiredTenantId();
        if (doctorId.HasValue) await EnsureDoctorAsync(doctorId.Value, ct);

        var entity = await db.DoctorPortalSettings.FirstOrDefaultAsync(s => s.DoctorId == doctorId, ct);
        if (entity is null)
        {
            entity = new DoctorPortalSettings { TenantId = tenantId, DoctorId = doctorId };
            db.DoctorPortalSettings.Add(entity);
        }

        entity.ShowProductionTimeline = settings.ShowProductionTimeline;
        entity.ShowPatientInformation = settings.ShowPatientInformation;
        entity.ShowDesigns = settings.ShowDesigns;
        entity.AllowFileDownloads = settings.AllowFileDownloads;
        entity.AllowComments = settings.AllowComments;
        entity.AllowModificationRequests = settings.AllowModificationRequests;
        entity.AllowDesignApproval = settings.AllowDesignApproval;
        entity.ShowDeliveredCases = settings.ShowDeliveredCases;

        await db.SaveChangesAsync(ct);
        return MapSettings(entity);
    }

    // ---- Design Uploads, Revisions & Comments ----

    public async Task<CaseDesignDto> UploadFromLabAsync(
        Guid caseId, string fileName, Stream content, long length, string? message,
        CancellationToken ct = default, bool sendForApproval = true, Guid? revisionOfDesignId = null)
    {
        var tenantId = tenantContext.GetRequiredTenantId();
        var dentalCase = await db.DentalCases.AsNoTracking().FirstOrDefaultAsync(c => c.Id == caseId, ct)
                         ?? throw new NotFoundException("DentalCase", caseId);

        if (revisionOfDesignId.HasValue)
        {
            var exists = await db.CaseDesigns.AsNoTracking().AnyAsync(d => d.Id == revisionOfDesignId.Value && d.CaseId == caseId, ct);
            if (!exists) revisionOfDesignId = null;
        }

        var design = await store.SaveAsync(
            tenantId, caseId, fileName, content, length, message,
            DesignDirection.LabToDoctor, currentUser.UserId, currentUser.FullName, ct,
            sendForApproval: sendForApproval, revisionOfDesignId: revisionOfDesignId);

        var isRevision = revisionOfDesignId.HasValue || design.Version > 1;
        await notifications.NotifyEventAsync(
            tenantId,
            null,
            "LabLeadership",
            "DesignApproval",
            "Info",
            isRevision ? "DesignRevisionUploaded" : "DesignUploaded",
            isRevision ? $"تم رفع إصدار تصميم جديد v{design.Version} — {dentalCase.CaseNumber}" : $"تم رفع تصميم جديد — {dentalCase.CaseNumber}",
            $"المصمم: {currentUser.FullName} · الملف: {design.FileName}" + (sendForApproval ? " (أُرسل للطبيب للموافقة)" : " (مسودة)"),
            $"Design v{design.Version} uploaded — {dentalCase.CaseNumber}",
            $"By {currentUser.FullName} · {design.FileName}",
            $"Conception v{design.Version} envoyée — {dentalCase.CaseNumber}",
            $"Par {currentUser.FullName} · {design.FileName}",
            "cases",
            caseId.ToString(),
            ct: ct);

        return CaseDesignStore.Map(design);
    }

    public async Task<CaseDesignDto> SendDesignForApprovalAsync(Guid caseId, Guid designId, CancellationToken ct = default)
    {
        var design = await db.CaseDesigns.Include(d => d.Comments).FirstOrDefaultAsync(d => d.Id == designId && d.CaseId == caseId, ct)
                     ?? throw new NotFoundException("CaseDesign", designId);

        design.SendForApproval(DateTimeOffset.UtcNow);
        var caseNum = await db.DentalCases.Where(c => c.Id == caseId).Select(c => c.CaseNumber).FirstOrDefaultAsync(ct) ?? "";
        await db.SaveChangesAsync(ct);

        await notifications.NotifyEventAsync(
            design.TenantId, null, "LabLeadership", "DesignApproval", "Info", "DesignSentToDoctor",
            $"تم إرسال التصميم v{design.Version} لموافقة الطبيب — {caseNum}",
            $"الملف: {design.FileName} في انتظار رد الطبيب على البوابة.",
            $"Design v{design.Version} sent for doctor approval — {caseNum}",
            $"{design.FileName} is awaiting doctor review.",
            $"Conception v{design.Version} envoyée au praticien — {caseNum}",
            $"{design.FileName} en attente de validation.",
            "cases", caseId.ToString(), ct: ct);

        return CaseDesignStore.Map(design);
    }

    public async Task<IReadOnlyList<CaseDesignDto>> ListForLabAsync(Guid caseId, CancellationToken ct = default)
    {
        if (!await db.DentalCases.AnyAsync(c => c.Id == caseId, ct))
            throw new NotFoundException("DentalCase", caseId);

        var designs = await db.CaseDesigns.AsNoTracking()
            .Include(d => d.Comments)
            .Where(d => d.CaseId == caseId)
            .OrderByDescending(d => d.CreatedAtUtc)
            .ToListAsync(ct);
        return designs.Select(CaseDesignStore.Map).ToList();
    }

    public async Task<DesignFile> DownloadForLabAsync(Guid caseId, Guid designId, CancellationToken ct = default)
    {
        var design = await db.CaseDesigns.AsNoTracking().FirstOrDefaultAsync(d => d.Id == designId && d.CaseId == caseId, ct)
                     ?? throw new NotFoundException("CaseDesign", designId);
        return await store.OpenAsync(design, ct);
    }

    public async Task<DesignFile> DownloadDesignReferenceForLabAsync(Guid caseId, Guid designId, CancellationToken ct = default)
    {
        var design = await db.CaseDesigns.AsNoTracking().FirstOrDefaultAsync(d => d.Id == designId && d.CaseId == caseId, ct)
                     ?? throw new NotFoundException("CaseDesign", designId);
        if (string.IsNullOrWhiteSpace(design.ReferenceAttachmentStorageKey))
            throw new NotFoundException("DesignReference", designId);
        return await store.OpenRawAsync(design.ReferenceAttachmentStorageKey, design.ReferenceAttachmentFileName ?? "reference.png", design.ReferenceAttachmentContentType ?? "image/png", ct);
    }

    public async Task<DesignCommentDto> AddDesignCommentFromLabAsync(
        Guid caseId, Guid designId, string comment, Stream? refStream, string? refName, long? refLen, CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(comment))
            throw new DomainRuleException("نص التعليق مطلوب.", "comment_required");

        var design = await db.CaseDesigns.AsNoTracking().FirstOrDefaultAsync(d => d.Id == designId && d.CaseId == caseId, ct)
                     ?? throw new NotFoundException("CaseDesign", designId);

        string? key = null, fileName = null, ctType = null;
        if (refStream is not null && !string.IsNullOrWhiteSpace(refName) && (refLen ?? 0) > 0)
        {
            (key, fileName, ctType, _) = await store.SaveAuxiliaryFileAsync(design.TenantId, refName, refStream, refLen!.Value, imagesOnly: false, ct);
        }

        var entity = new DesignComment
        {
            TenantId = design.TenantId,
            CaseDesignId = design.Id,
            AuthorType = MessageSenderType.LabStaff,
            AuthorUserId = currentUser.UserId,
            AuthorName = currentUser.FullName,
            Comment = comment.Trim(),
            ReferenceStorageKey = key,
            ReferenceFileName = fileName,
            ReferenceContentType = ctType,
        };
        db.DesignComments.Add(entity);
        await db.SaveChangesAsync(ct);

        return new DesignCommentDto(entity.Id, entity.CaseDesignId, entity.AuthorType, entity.AuthorName, entity.Comment, key is not null, fileName, entity.CreatedAtUtc);
    }

    public async Task<DesignFile> DownloadDesignCommentAttachmentForLabAsync(Guid caseId, Guid designId, Guid commentId, CancellationToken ct = default)
    {
        var c = await db.DesignComments.AsNoTracking()
                    .FirstOrDefaultAsync(x => x.Id == commentId && x.CaseDesignId == designId && x.CaseDesign!.CaseId == caseId, ct)
                ?? throw new NotFoundException("DesignComment", commentId);
        if (string.IsNullOrWhiteSpace(c.ReferenceStorageKey))
            throw new NotFoundException("DesignCommentAttachment", commentId);
        return await store.OpenRawAsync(c.ReferenceStorageKey, c.ReferenceFileName ?? "attachment", c.ReferenceContentType ?? "application/octet-stream", ct);
    }

    // ---- Lab Case Messaging (Doctor Chat vs Internal Notes strictly separated) ----

    public async Task<IReadOnlyList<CaseMessageDto>> ListCaseMessagesForLabAsync(Guid caseId, bool? internalOnly = null, CancellationToken ct = default)
    {
        if (!await db.DentalCases.AnyAsync(c => c.Id == caseId, ct))
            throw new NotFoundException("DentalCase", caseId);

        var q = db.CaseMessages.AsNoTracking().Where(m => m.CaseId == caseId);
        if (internalOnly.HasValue) q = q.Where(m => m.IsInternalLabNote == internalOnly.Value);

        return await q.OrderBy(m => m.CreatedAtUtc)
            .Select(m => new CaseMessageDto(
                m.Id, m.CaseId, m.SenderType, m.SenderName, m.Body, m.IsInternalLabNote,
                m.AttachmentStorageKey != null, m.AttachmentFileName, m.AttachmentContentType, m.AttachmentSizeBytes, m.CreatedAtUtc))
            .ToListAsync(ct);
    }

    public async Task<CaseMessageDto> SendCaseMessageFromLabAsync(
        Guid caseId, string body, bool isInternalLabNote, Stream? attStream, string? attName, long? attLen, CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(body) && attStream is null)
            throw new DomainRuleException("محتوى الرسالة أو المرفق مطلوب.", "message_empty");

        var tenantId = tenantContext.GetRequiredTenantId();
        if (!await db.DentalCases.AnyAsync(c => c.Id == caseId, ct))
            throw new NotFoundException("DentalCase", caseId);

        string? key = null, fileName = null, ctType = null;
        long? size = null;
        if (attStream is not null && !string.IsNullOrWhiteSpace(attName) && (attLen ?? 0) > 0)
        {
            (key, fileName, ctType, var sz) = await store.SaveAuxiliaryFileAsync(tenantId, attName, attStream, attLen!.Value, imagesOnly: false, ct);
            size = sz;
        }

        var msg = new CaseMessage
        {
            TenantId = tenantId,
            CaseId = caseId,
            SenderType = MessageSenderType.LabStaff,
            SenderUserId = currentUser.UserId,
            SenderName = currentUser.FullName,
            Body = string.IsNullOrWhiteSpace(body) ? (fileName ?? "Attachment") : body.Trim(),
            IsInternalLabNote = isInternalLabNote,
            AttachmentStorageKey = key,
            AttachmentFileName = fileName,
            AttachmentContentType = ctType,
            AttachmentSizeBytes = size,
            ReadByLabAtUtc = DateTimeOffset.UtcNow,
        };
        db.CaseMessages.Add(msg);
        await db.SaveChangesAsync(ct);

        return new CaseMessageDto(msg.Id, msg.CaseId, msg.SenderType, msg.SenderName, msg.Body, msg.IsInternalLabNote, key is not null, fileName, ctType, size, msg.CreatedAtUtc);
    }

    public async Task<DesignFile> DownloadCaseMessageAttachmentForLabAsync(Guid caseId, Guid messageId, CancellationToken ct = default)
    {
        var msg = await db.CaseMessages.AsNoTracking().FirstOrDefaultAsync(m => m.Id == messageId && m.CaseId == caseId, ct)
                  ?? throw new NotFoundException("CaseMessage", messageId);
        if (string.IsNullOrWhiteSpace(msg.AttachmentStorageKey))
            throw new NotFoundException("CaseMessageAttachment", messageId);
        return await store.OpenRawAsync(msg.AttachmentStorageKey, msg.AttachmentFileName ?? "file", msg.AttachmentContentType ?? "application/octet-stream", ct);
    }

    private async Task<Doctor> EnsureDoctorAsync(Guid doctorId, CancellationToken ct) =>
        await db.Doctors.AsNoTracking().FirstOrDefaultAsync(d => d.Id == doctorId, ct)
        ?? throw new NotFoundException("Doctor", doctorId);

    private Task<AppUser?> FindDoctorUserAsync(Guid doctorId, CancellationToken ct)
    {
        var tenantId = tenantContext.GetRequiredTenantId();
        return userManager.Users.FirstOrDefaultAsync(
            u => u.TenantId == tenantId && u.Role == AppRoles.Doctor && u.DoctorId == doctorId, ct);
    }

    private Task<int> RevokeSessionsAsync(Guid userId, CancellationToken ct)
    {
        var now = DateTimeOffset.UtcNow;
        return db.RefreshTokens.Where(t => t.UserId == userId && t.RevokedAtUtc == null)
            .ExecuteUpdateAsync(s => s.SetProperty(t => t.RevokedAtUtc, now), ct);
    }

    private static string NormalizePhone(string phone)
    {
        var digits = new string((phone ?? string.Empty).Where(char.IsDigit).ToArray());
        if (digits.Length is < 8 or > 15)
            throw new DomainRuleException("رقم الموبايل غير صحيح.", "invalid_phone");
        return digits;
    }

    private static DoctorPortalAccessDto ToDto(AppUser? user) =>
        user is null
            ? new DoctorPortalAccessDto(false, null, null, false)
            : new DoctorPortalAccessDto(user.IsActive, user.PhoneNumber, user.Id, user.MustChangePassword);

    public static DoctorPortalSettingsDto MapSettings(DoctorPortalSettings s) => new(
        s.ShowProductionTimeline,
        s.ShowPatientInformation,
        s.ShowDesigns,
        s.AllowFileDownloads,
        s.AllowComments,
        s.AllowModificationRequests,
        s.AllowDesignApproval,
        s.ShowDeliveredCases);
}

public sealed class DoctorPortalService(
    AppDbContext db,
    UserManager<AppUser> userManager,
    IHttpContextAccessor httpContextAccessor,
    ICurrentUser currentUser,
    JwtTokenService jwtTokens,
    IFileStorageService storage,
    INotificationService notifications,
    CaseDesignStore store) : IDoctorPortalService
{
    public async Task<PortalLinkSessionDto> ExchangePortalLinkAsync(string rawToken, CancellationToken ct = default)
    {
        var trimmed = (rawToken ?? string.Empty).Trim();
        if (trimmed.Length < 16)
            throw new UnauthorizedAccessException("رابط بوابة الطبيب غير صالح.");

        var hash = JwtTokenService.HashToken(trimmed);
        var now = DateTimeOffset.UtcNow;

        var link = await db.DoctorPortalLinks.IgnoreQueryFilters()
            .Include(l => l.Doctor)
            .FirstOrDefaultAsync(l => l.TokenHash == hash, ct);

        if (link is null || !link.IsUsableAt(now) || link.Doctor is null || link.Doctor.IsDeleted || link.Doctor.IsArchived)
            throw new UnauthorizedAccessException("رابط بوابة الطبيب منتهي الصلاحية أو تم إلغاؤه.");

        var lab = await db.Laboratories.AsNoTracking().FirstOrDefaultAsync(l => l.Id == link.TenantId, ct);
        if (lab is null || !lab.IsActive || lab.ApprovalStatus != LabApprovalStatus.Approved)
            throw new UnauthorizedAccessException("المعمل غير متاح حالياً.");

        link.LastAccessedAtUtc = now;
        link.AccessCount += 1;
        await db.SaveChangesAsync(ct);

        var settings = await ResolveSettingsAsync(link.TenantId, link.DoctorId, ct);
        var (jwt, expires) = jwtTokens.CreateDoctorPortalLinkToken(link.TenantId, link.DoctorId, link.Id, link.Doctor.FullNameAr, link.ExpiresAtUtc);

        return new PortalLinkSessionDto(
            jwt,
            expires,
            link.DoctorId,
            link.Doctor.FullNameAr,
            link.Doctor.FullNameEn,
            lab.NameAr,
            lab.NameEn,
            !string.IsNullOrWhiteSpace(lab.LogoStorageKey),
            settings);
    }

    public async Task<PortalDashboardDto> GetDashboardAsync(CancellationToken ct = default)
    {
        var (tenantId, doctorId, _) = await RequireDoctorIdentityAsync(ct);
        var lab = await db.Laboratories.AsNoTracking().FirstOrDefaultAsync(l => l.Id == tenantId, ct)
                  ?? throw new NotFoundException(nameof(Laboratory), tenantId);
        var doctor = await db.Doctors.AsNoTracking().FirstOrDefaultAsync(d => d.Id == doctorId, ct)
                     ?? throw new NotFoundException(nameof(Doctor), doctorId);
        var settings = await ResolveSettingsAsync(tenantId, doctorId, ct);

        var now = DateTimeOffset.UtcNow;
        var cases = await db.DentalCases.AsNoTracking()
            .Where(c => c.DoctorId == doctorId && c.Status != CaseStatus.Cancelled)
            .Select(c => new { c.Id, c.Status, c.DueDateUtc })
            .ToListAsync(ct);

        var pendingCaseIds = (await db.CaseDesigns.AsNoTracking()
            .Where(d => d.Direction == DesignDirection.LabToDoctor && d.Status == DesignReviewStatus.PendingReview && d.Case!.DoctorId == doctorId)
            .Select(d => d.CaseId)
            .Distinct()
            .ToListAsync(ct)).ToHashSet();

        var visibleCases = settings.ShowDeliveredCases
            ? cases
            : cases.Where(c => c.Status is not (CaseStatus.Delivered or CaseStatus.Completed)).ToList();

        return new PortalDashboardDto(
            lab.NameAr,
            lab.NameEn,
            lab.PhonePrimary,
            lab.WhatsApp,
            !string.IsNullOrWhiteSpace(lab.LogoStorageKey),
            doctor.Id,
            doctor.Code,
            doctor.FullNameAr,
            doctor.FullNameEn,
            doctor.Phone,
            settings,
            TotalCases: visibleCases.Count,
            NewCases: visibleCases.Count(c => c.Status == CaseStatus.Received),
            InProductionCases: visibleCases.Count(c => c.Status is CaseStatus.InProduction or CaseStatus.Remake or CaseStatus.OnHold),
            OverdueCases: visibleCases.Count(c => c.DueDateUtc < now && c.Status is not (CaseStatus.Delivered or CaseStatus.Completed)),
            WaitingApprovalCases: visibleCases.Count(c => pendingCaseIds.Contains(c.Id)),
            ReadyForDeliveryCases: visibleCases.Count(c => c.Status == CaseStatus.ReadyForDelivery),
            DeliveredCases: settings.ShowDeliveredCases ? visibleCases.Count(c => c.Status is CaseStatus.Delivered or CaseStatus.Completed) : 0);
    }

    public async Task<(Stream Content, string ContentType)?> OpenLabLogoAsync(CancellationToken ct = default)
    {
        var (tenantId, _, _) = await RequireDoctorIdentityAsync(ct);
        var lab = await db.Laboratories.AsNoTracking().FirstOrDefaultAsync(l => l.Id == tenantId, ct);
        if (lab is null || string.IsNullOrWhiteSpace(lab.LogoStorageKey) || !await storage.ExistsAsync(lab.LogoStorageKey, ct))
            return null;

        var ext = Path.GetExtension(lab.LogoStorageKey).ToLowerInvariant();
        var contentType = ext switch { ".png" => "image/png", ".webp" => "image/webp", _ => "image/jpeg" };
        return (await storage.OpenReadAsync(lab.LogoStorageKey, ct), contentType);
    }

    public async Task<PagedResult<PortalCaseDto>> ListMyCasesAsync(PortalCaseFilterQuery query, CancellationToken ct = default)
    {
        var (tenantId, doctorId, _) = await RequireDoctorIdentityAsync(ct);
        var settings = await ResolveSettingsAsync(tenantId, doctorId, ct);
        var now = DateTimeOffset.UtcNow;

        var q = db.DentalCases.AsNoTracking()
            .Where(c => c.DoctorId == doctorId && c.Status != CaseStatus.Cancelled);

        if (!settings.ShowDeliveredCases)
            q = q.Where(c => c.Status != CaseStatus.Delivered && c.Status != CaseStatus.Completed);

        if (!string.IsNullOrWhiteSpace(query.Q))
        {
            var term = query.Q.Trim();
            q = q.Where(c =>
                c.CaseNumber.Contains(term) ||
                (settings.ShowPatientInformation && c.PatientName.Contains(term)) ||
                c.Items.Any(i => i.ServiceNameSnapshotAr.Contains(term) || i.ServiceNameSnapshotEn.Contains(term)));
        }

        if (query.Status.HasValue) q = q.Where(c => c.Status == query.Status.Value);
        if (!string.IsNullOrWhiteSpace(query.Service))
        {
            var svc = query.Service.Trim();
            q = q.Where(c => c.Items.Any(i => i.ServiceNameSnapshotAr.Contains(svc) || i.ServiceNameSnapshotEn.Contains(svc)));
        }
        if (query.FromDate.HasValue) q = q.Where(c => c.CreatedAtUtc >= query.FromDate.Value);
        if (query.ToDate.HasValue) q = q.Where(c => c.CreatedAtUtc <= query.ToDate.Value);

        var bucket = query.Bucket?.ToLowerInvariant();
        if (bucket == "new") q = q.Where(c => c.Status == CaseStatus.Received);
        else if (bucket == "in_production") q = q.Where(c => c.Status == CaseStatus.InProduction || c.Status == CaseStatus.Remake || c.Status == CaseStatus.OnHold);
        else if (bucket == "overdue") q = q.Where(c => c.DueDateUtc < now && c.Status != CaseStatus.Delivered && c.Status != CaseStatus.Completed);
        else if (bucket == "waiting_approval") q = q.Where(c => db.CaseDesigns.Any(d => d.CaseId == c.Id && d.Direction == DesignDirection.LabToDoctor && d.Status == DesignReviewStatus.PendingReview));
        else if (bucket == "ready") q = q.Where(c => c.Status == CaseStatus.ReadyForDelivery);
        else if (bucket == "delivered") q = q.Where(c => c.Status == CaseStatus.Delivered || c.Status == CaseStatus.Completed);

        var total = await q.CountAsync(ct);
        if (total == 0)
            return PagedResult<PortalCaseDto>.Create([], query.NormalizedPage, query.NormalizedPageSize, 0);

        // Column-only SQL projection — excludes ShadeDiagramImageBase64 & WorkflowSnapshotJson blobs!
        var entities = await q
            .OrderByDescending(c => c.CreatedAtUtc)
            .Skip(query.Skip)
            .Take(query.NormalizedPageSize)
            .Select(c => new
            {
                c.Id,
                c.CaseNumber,
                c.PatientName,
                c.Status,
                c.CreatedAtUtc,
                c.DueDateUtc,
                c.CurrentStageNameAr,
                c.CurrentStageNameEn,
                c.IsUrgent,
                Items = c.Items.Select(i => new
                {
                    i.ServiceNameSnapshotAr,
                    i.ServiceNameSnapshotEn,
                    i.ToothNumbersCsv,
                    i.Shade,
                    i.MaterialSnapshot,
                    i.CategorySnapshot,
                }).ToList(),
                Stages = c.Stages.Select(s => new
                {
                    s.SortOrder,
                    s.Status,
                    s.Stage,
                    s.StageNameAr,
                    s.StageNameEn,
                }).ToList(),
            })
            .AsSplitQuery()
            .ToListAsync(ct);

        var caseIds = entities.Select(c => c.Id).ToList();
        var designStats = caseIds.Count == 0
            ? new Dictionary<Guid, (int Pending, DesignReviewStatus? Latest)>()
            : (await db.CaseDesigns.AsNoTracking()
                .Where(d => caseIds.Contains(d.CaseId) && d.Direction == DesignDirection.LabToDoctor && d.IsSentToDoctor)
                .OrderByDescending(d => d.CreatedAtUtc)
                .Select(d => new { d.CaseId, d.Status })
                .ToListAsync(ct))
                .GroupBy(d => d.CaseId)
                .ToDictionary(g => g.Key, g => (Pending: g.Count(x => x.Status == DesignReviewStatus.PendingReview), Latest: (DesignReviewStatus?)g.First().Status));

        var unreadMsgCounts = caseIds.Count == 0
            ? new Dictionary<Guid, int>()
            : await db.CaseMessages.AsNoTracking()
                .Where(m => caseIds.Contains(m.CaseId) && !m.IsInternalLabNote && m.SenderType == MessageSenderType.LabStaff && m.ReadByDoctorAtUtc == null)
                .GroupBy(m => m.CaseId)
                .Select(g => new { CaseId = g.Key, Count = g.Count() })
                .ToDictionaryAsync(x => x.CaseId, x => x.Count, ct);

        var items = entities.Select(c =>
        {
            var primary = c.Items.FirstOrDefault();
            var orderedStages = c.Stages.OrderBy(s => s.SortOrder).ToList();
            var activeStage = orderedStages.FirstOrDefault(s => s.Status is not (StageStatus.Completed or StageStatus.Skipped)) ?? orderedStages.LastOrDefault();
            var done = orderedStages.Count(s => s.Status is StageStatus.Completed or StageStatus.Skipped);
            var pct = orderedStages.Count == 0 ? 0 : (int)Math.Round(done * 100.0 / orderedStages.Count);
            designStats.TryGetValue(c.Id, out var ds);
            unreadMsgCounts.TryGetValue(c.Id, out var unread);

            return new PortalCaseDto(
                c.Id,
                c.CaseNumber,
                MaskPatientName(c.PatientName, c.CaseNumber, settings),
                c.Status,
                c.CreatedAtUtc,
                c.DueDateUtc,
                settings.ShowDesigns ? ds.Pending : 0,
                settings.ShowDesigns ? ds.Latest : null,
                primary?.ServiceNameSnapshotAr,
                primary?.ServiceNameSnapshotEn,
                string.Join(" | ", c.Items.Select(i => i.ToothNumbersCsv).Where(x => !string.IsNullOrEmpty(x))),
                primary?.Shade,
                primary?.MaterialSnapshot ?? primary?.CategorySnapshot,
                c.CurrentStageNameAr ?? (string.IsNullOrWhiteSpace(activeStage?.StageNameAr) ? activeStage?.Stage.ToString() : activeStage.StageNameAr),
                c.CurrentStageNameEn ?? (string.IsNullOrWhiteSpace(activeStage?.StageNameEn) ? activeStage?.Stage.ToString() : activeStage.StageNameEn),
                c.IsUrgent,
                c.DueDateUtc < now && c.Status is not (CaseStatus.Delivered or CaseStatus.Completed),
                pct,
                unread);
        }).ToList();

        return PagedResult<PortalCaseDto>.Create(items, query.NormalizedPage, query.NormalizedPageSize, total);
    }

    public async Task<PortalCaseDetailDto> GetCaseDetailAsync(Guid caseId, CancellationToken ct = default)
    {
        var (tenantId, doctorId, _) = await RequireDoctorIdentityAsync(ct);
        var settings = await ResolveSettingsAsync(tenantId, doctorId, ct);

        var c = await db.DentalCases.AsNoTracking()
                    .Include(x => x.Items)
                    .Include(x => x.Stages)
                    .Include(x => x.Attachments)
                    .Include(x => x.History)
                    .AsSplitQuery()
                    .FirstOrDefaultAsync(x => x.Id == caseId && x.DoctorId == doctorId, ct)
                ?? throw new NotFoundException("DentalCase", caseId);

        if (!settings.ShowDeliveredCases && c.Status is CaseStatus.Delivered or CaseStatus.Completed)
            throw new NotFoundException("DentalCase", caseId);

        var orderedStages = c.Stages.OrderBy(s => s.SortOrder).ToList();
        var done = orderedStages.Count(s => s.Status is StageStatus.Completed or StageStatus.Skipped);
        var pct = orderedStages.Count == 0 ? 0 : (int)Math.Round(done * 100.0 / orderedStages.Count);

        var timeline = settings.ShowProductionTimeline
            ? orderedStages.Select(s => new PortalStageTimelineDto(
                s.Id,
                s.SortOrder,
                string.IsNullOrWhiteSpace(s.StageCode) ? s.Stage.ToString().ToLowerInvariant() : s.StageCode,
                string.IsNullOrWhiteSpace(s.StageNameAr) ? s.Stage.ToString() : s.StageNameAr,
                string.IsNullOrWhiteSpace(s.StageNameEn) ? s.Stage.ToString() : s.StageNameEn,
                s.StageNameFr,
                s.DepartmentName,
                s.Status,
                s.StartedAtUtc,
                s.CompletedAtUtc)).ToList()
            : [];

        var designs = settings.ShowDesigns
            ? (await db.CaseDesigns.AsNoTracking()
                .Include(d => d.Comments)
                .Where(d => d.CaseId == caseId && (d.Direction == DesignDirection.DoctorToLab || d.IsSentToDoctor))
                .OrderByDescending(d => d.CreatedAtUtc)
                .ToListAsync(ct)).Select(CaseDesignStore.Map).ToList()
            : [];

        // STRICTLY filter out internal lab notes!
        var messages = await db.CaseMessages.AsNoTracking()
            .Where(m => m.CaseId == caseId && !m.IsInternalLabNote)
            .OrderBy(m => m.CreatedAtUtc)
            .Select(m => new CaseMessageDto(
                m.Id, m.CaseId, m.SenderType, m.SenderName, m.Body, false,
                m.AttachmentStorageKey != null, m.AttachmentFileName, m.AttachmentContentType, m.AttachmentSizeBytes, m.CreatedAtUtc))
            .ToListAsync(ct);

        // Mark lab messages as read by doctor
        await db.CaseMessages
            .Where(m => m.CaseId == caseId && !m.IsInternalLabNote && m.SenderType == MessageSenderType.LabStaff && m.ReadByDoctorAtUtc == null)
            .ExecuteUpdateAsync(s => s.SetProperty(m => m.ReadByDoctorAtUtc, DateTimeOffset.UtcNow), ct);

        return new PortalCaseDetailDto(
            c.Id,
            c.CaseNumber,
            MaskPatientName(c.PatientName, c.CaseNumber, settings),
            c.Status,
            c.CreatedAtUtc,
            c.DueDateUtc,
            c.IsUrgent,
            c.DueDateUtc < DateTimeOffset.UtcNow && c.Status is not (CaseStatus.Delivered or CaseStatus.Completed),
            c.Notes,
            pct,
            settings,
            c.Items.Select(i => new PortalCaseItemDto(i.Id, i.ServiceNameSnapshotAr, i.ServiceNameSnapshotEn, i.ToothNumbersCsv, i.UnitCount, i.Shade, i.MaterialSnapshot ?? i.CategorySnapshot)).ToList(),
            timeline,
            c.Attachments.OrderByDescending(a => a.CreatedAtUtc).Select(a => new PortalCaseAttachmentDto(a.Id, a.OriginalFileName, a.Extension, a.ContentType, a.SizeBytes, a.Caption, a.CreatedAtUtc)).ToList(),
            designs,
            c.History.OrderByDescending(h => h.CreatedAtUtc).Take(30).Select(h => new PortalCaseHistoryDto(h.Id, h.Action, h.Details, h.CreatedAtUtc)).ToList(),
            messages);
    }

    public async Task<DesignFile> DownloadCaseAttachmentAsync(Guid caseId, Guid attachmentId, CancellationToken ct = default)
    {
        var (tenantId, doctorId, _) = await RequireDoctorIdentityAsync(ct);
        var settings = await ResolveSettingsAsync(tenantId, doctorId, ct);
        if (!settings.AllowFileDownloads)
            throw new ForbiddenAccessException("تحميل الملفات غير متاح حسب إعدادات المعمل.", "downloads_disabled");

        await RequireOwnCaseAsync(caseId, ct);
        var att = await db.CaseAttachments.AsNoTracking().FirstOrDefaultAsync(a => a.Id == attachmentId && a.CaseId == caseId, ct)
                  ?? throw new NotFoundException("CaseAttachment", attachmentId);
        return await store.OpenRawAsync(att.StorageKey, att.OriginalFileName, att.ContentType, ct);
    }

    public async Task<IReadOnlyList<CaseDesignDto>> ListDesignsAsync(Guid caseId, CancellationToken ct = default)
    {
        var (tenantId, doctorId, _) = await RequireDoctorIdentityAsync(ct);
        var settings = await ResolveSettingsAsync(tenantId, doctorId, ct);
        await RequireOwnCaseAsync(caseId, ct);
        if (!settings.ShowDesigns) return [];

        var designs = await db.CaseDesigns.AsNoTracking()
            .Include(d => d.Comments)
            .Where(d => d.CaseId == caseId && (d.Direction == DesignDirection.DoctorToLab || d.IsSentToDoctor))
            .OrderByDescending(d => d.CreatedAtUtc)
            .ToListAsync(ct);
        return designs.Select(CaseDesignStore.Map).ToList();
    }

    public async Task<DesignFile> DownloadAsync(Guid designId, CancellationToken ct = default)
    {
        var (tenantId, doctorId, _) = await RequireDoctorIdentityAsync(ct);
        var settings = await ResolveSettingsAsync(tenantId, doctorId, ct);
        if (!settings.ShowDesigns || !settings.AllowFileDownloads)
            throw new ForbiddenAccessException("تحميل ملفات التصميمات غير مفعل في إعدادات البوابة.", "downloads_disabled");
        var design = await RequireOwnDesignAsync(designId, tracked: false, ct);
        return await store.OpenAsync(design, ct);
    }

    public async Task<CaseDesignDto> ApproveAsync(Guid designId, CancellationToken ct = default)
    {
        var (tenantId, doctorId, doctorName) = await RequireDoctorIdentityAsync(ct);
        var settings = await ResolveSettingsAsync(tenantId, doctorId, ct);
        if (!settings.AllowDesignApproval)
            throw new ForbiddenAccessException("الموافقة على التصميم غير مفعلة في إعدادات البوابة.", "approval_disabled");

        var design = await RequireOwnDesignAsync(designId, tracked: true, ct);
        var now = DateTimeOffset.UtcNow;
        design.Approve(doctorName, now, doctorId);

        // Unlock/complete any RequiresDoctorApproval workflow stage on the case!
        var dentalCase = await db.DentalCases.Include(c => c.Stages).FirstOrDefaultAsync(c => c.Id == design.CaseId, ct);
        if (dentalCase is not null)
        {
            // The approval only unblocks a stage that is waiting for it; finishing the stage (and any
            // manager approval it needs) stays with the lab's normal workflow action.
            var approvalStage = dentalCase.Stages
                .FirstOrDefault(s => s.RequiresDoctorApproval && s.Status == StageStatus.WaitingApproval);
            if (approvalStage is not null)
            {
                approvalStage.Status = StageStatus.InProgress;
                approvalStage.StartedAtUtc ??= now;
                WorkflowExecutionService.SyncCurrentCasePosition(dentalCase);
            }

            db.CaseHistories.Add(new CaseHistory
            {
                TenantId = dentalCase.TenantId,
                CaseId = dentalCase.Id,
                ActorUserId = currentUser.UserId ?? Guid.Empty,
                ActorName = doctorName,
                Action = "DesignApproved",
                Details = $"Doctor approved design v{design.Version} ({design.FileName})",
            });
        }

        await db.SaveChangesAsync(ct);
        await NotifyLabAsync(design, "DesignApproval", "Success", "DesignApproved",
            $"✅ الدكتور وافق على التصميم v{design.Version}",
            $"الدكتور {doctorName} وافق على التصميم {design.FileName}. يمكن المتابعة للمرحلة التالية.",
            $"Design v{design.Version} approved",
            $"Dr. {doctorName} approved {design.FileName}.", ct);
        return CaseDesignStore.Map(design);
    }

    public async Task<CaseDesignDto> RejectAsync(Guid designId, RejectDesignRequest request, CancellationToken ct = default) =>
        await RejectOrRequestModificationCoreAsync(designId, request.Reason, null, null, null, asModification: false, ct);

    public async Task<CaseDesignDto> RequestModificationAsync(
        Guid designId, string reason, Stream? refStream, string? refName, long? refLen, CancellationToken ct = default) =>
        await RejectOrRequestModificationCoreAsync(designId, reason, refStream, refName, refLen, asModification: true, ct);

    private async Task<CaseDesignDto> RejectOrRequestModificationCoreAsync(
        Guid designId, string reason, Stream? refStream, string? refName, long? refLen, bool asModification, CancellationToken ct)
    {
        var (tenantId, doctorId, doctorName) = await RequireDoctorIdentityAsync(ct);
        var settings = await ResolveSettingsAsync(tenantId, doctorId, ct);
        if (!settings.AllowModificationRequests)
            throw new ForbiddenAccessException("طلب تعديل التصميم غير مفعل في إعدادات البوابة.", "modifications_disabled");

        var design = await RequireOwnDesignAsync(designId, tracked: true, ct);
        var now = DateTimeOffset.UtcNow;
        design.Reject(reason, doctorName, now, doctorId, asModificationRequest: asModification);

        if (refStream is not null && !string.IsNullOrWhiteSpace(refName) && (refLen ?? 0) > 0)
        {
            var (key, safeName, ctType, _) = await store.SaveAuxiliaryFileAsync(design.TenantId, refName, refStream, refLen!.Value, imagesOnly: false, ct);
            design.ReferenceAttachmentStorageKey = key;
            design.ReferenceAttachmentFileName = safeName;
            design.ReferenceAttachmentContentType = ctType;
        }

        // Automatically return case to Design stage (RevisionRequired)!
        var dentalCase = await db.DentalCases.Include(c => c.Stages).FirstOrDefaultAsync(c => c.Id == design.CaseId, ct);
        if (dentalCase is not null)
        {
            var designStage = dentalCase.Stages.OrderBy(s => s.SortOrder)
                .FirstOrDefault(s => s.StageCode.Contains("design", StringComparison.OrdinalIgnoreCase) || s.Stage == ProductionStage.Design);
            if (designStage is not null)
            {
                designStage.Status = StageStatus.RevisionRequired;
                designStage.CompletedAtUtc = null;
                designStage.Notes = string.IsNullOrWhiteSpace(designStage.Notes)
                    ? $"طلب تعديل من الطبيب (v{design.Version}): {design.RejectionReason}"
                    : $"{designStage.Notes}\nطلب تعديل من الطبيب (v{design.Version}): {design.RejectionReason}";
                foreach (var after in dentalCase.Stages.Where(s => s.SortOrder > designStage.SortOrder && s.Status == StageStatus.InProgress))
                    after.Status = StageStatus.NotStarted;
                WorkflowExecutionService.SyncCurrentCasePosition(dentalCase);
            }

            db.CaseHistories.Add(new CaseHistory
            {
                TenantId = dentalCase.TenantId,
                CaseId = dentalCase.Id,
                ActorUserId = currentUser.UserId ?? Guid.Empty,
                ActorName = doctorName,
                Action = asModification ? "DesignModificationRequested" : "DesignRejected",
                Details = $"Design v{design.Version}: {design.RejectionReason}",
            });
        }

        await db.SaveChangesAsync(ct);
        await NotifyLabAsync(design, "DesignApproval", "Warning", "DesignModificationRequested",
            asModification ? $"🔄 طلب تعديل تصميم v{design.Version} من الدكتور" : $"❌ الدكتور رفض التصميم v{design.Version}",
            $"الدكتور {doctorName} طلب تعديل على {design.FileName}. السبب: {design.RejectionReason}",
            $"Design v{design.Version} modification requested",
            $"Dr. {doctorName}: {design.RejectionReason}", ct);
        return CaseDesignStore.Map(design);
    }

    public async Task<CaseDesignDto> UploadToLabAsync(Guid caseId, string fileName, Stream content, long length, string? message, CancellationToken ct = default)
    {
        var (_, _, doctorName) = await RequireDoctorIdentityAsync(ct);
        var dentalCase = await RequireOwnCaseAsync(caseId, ct);
        var design = await store.SaveAsync(dentalCase.TenantId, caseId, fileName, content, length, message,
            DesignDirection.DoctorToLab, currentUser.UserId, doctorName, ct);
        await NotifyLabAsync(design, "Doctors", "Info", "DoctorFileUploaded",
            "📎 ملف جديد من الدكتور",
            $"الدكتور {doctorName} بعت ملف {design.FileName}.",
            "New file from doctor",
            $"Dr. {doctorName} shared {design.FileName}.", ct);
        return CaseDesignStore.Map(design);
    }

    public async Task<DesignCommentDto> AddDesignCommentAsync(
        Guid designId, string comment, Stream? refStream, string? refName, long? refLen, CancellationToken ct = default)
    {
        var (tenantId, doctorId, doctorName) = await RequireDoctorIdentityAsync(ct);
        var settings = await ResolveSettingsAsync(tenantId, doctorId, ct);
        if (!settings.AllowComments)
            throw new ForbiddenAccessException("إرسال التعليقات غير مفعل.", "comments_disabled");
        if (string.IsNullOrWhiteSpace(comment))
            throw new DomainRuleException("التعليق مطلوب.", "comment_required");

        var design = await RequireOwnDesignAsync(designId, tracked: false, ct);
        string? key = null, fileName = null, ctType = null;
        if (refStream is not null && !string.IsNullOrWhiteSpace(refName) && (refLen ?? 0) > 0)
        {
            (key, fileName, ctType, _) = await store.SaveAuxiliaryFileAsync(design.TenantId, refName, refStream, refLen!.Value, imagesOnly: false, ct);
        }

        var entity = new DesignComment
        {
            TenantId = design.TenantId,
            CaseDesignId = design.Id,
            AuthorType = MessageSenderType.Doctor,
            AuthorDoctorId = doctorId,
            AuthorName = doctorName,
            Comment = comment.Trim(),
            ReferenceStorageKey = key,
            ReferenceFileName = fileName,
            ReferenceContentType = ctType,
        };
        db.DesignComments.Add(entity);
        await db.SaveChangesAsync(ct);

        await NotifyLabAsync(design, "DesignApproval", "Info", "DesignCommented",
            $"💬 تعليق جديد من الدكتور على التصميم v{design.Version}",
            $"الدكتور {doctorName}: {entity.Comment}",
            $"Doctor commented on design v{design.Version}",
            $"Dr. {doctorName}: {entity.Comment}", ct);

        return new DesignCommentDto(entity.Id, entity.CaseDesignId, entity.AuthorType, entity.AuthorName, entity.Comment, key is not null, fileName, entity.CreatedAtUtc);
    }

    public async Task<DesignFile> DownloadDesignCommentAttachmentAsync(Guid designId, Guid commentId, CancellationToken ct = default)
    {
        await EnsureDoctorDownloadsAllowedAsync(ct);
        var design = await RequireOwnDesignAsync(designId, tracked: false, ct);
        var c = await db.DesignComments.AsNoTracking().FirstOrDefaultAsync(x => x.Id == commentId && x.CaseDesignId == design.Id, ct)
                ?? throw new NotFoundException("DesignComment", commentId);
        if (string.IsNullOrWhiteSpace(c.ReferenceStorageKey))
            throw new NotFoundException("DesignCommentAttachment", commentId);
        return await store.OpenRawAsync(c.ReferenceStorageKey, c.ReferenceFileName ?? "reference", c.ReferenceContentType ?? "application/octet-stream", ct);
    }

    // ---- Doctor-Lab Case Messages (Strictly non-internal) ----

    public async Task<IReadOnlyList<CaseMessageDto>> ListMessagesAsync(Guid caseId, CancellationToken ct = default)
    {
        await RequireOwnCaseAsync(caseId, ct);
        return await db.CaseMessages.AsNoTracking()
            .Where(m => m.CaseId == caseId && !m.IsInternalLabNote)
            .OrderBy(m => m.CreatedAtUtc)
            .Select(m => new CaseMessageDto(
                m.Id, m.CaseId, m.SenderType, m.SenderName, m.Body, false,
                m.AttachmentStorageKey != null, m.AttachmentFileName, m.AttachmentContentType, m.AttachmentSizeBytes, m.CreatedAtUtc))
            .ToListAsync(ct);
    }

    public async Task<CaseMessageDto> SendMessageAsync(Guid caseId, string body, Stream? attStream, string? attName, long? attLen, CancellationToken ct = default)
    {
        var (tenantId, doctorId, doctorName) = await RequireDoctorIdentityAsync(ct);
        var settings = await ResolveSettingsAsync(tenantId, doctorId, ct);
        if (!settings.AllowComments)
            throw new ForbiddenAccessException("إرسال الرسائل غير مفعل في إعدادات البوابة.", "comments_disabled");
        if (string.IsNullOrWhiteSpace(body) && attStream is null)
            throw new DomainRuleException("اكتب رسالة أو أرفق ملفاً.", "message_empty");

        var dentalCase = await RequireOwnCaseAsync(caseId, ct);
        string? key = null, fileName = null, ctType = null;
        long? size = null;
        if (attStream is not null && !string.IsNullOrWhiteSpace(attName) && (attLen ?? 0) > 0)
        {
            (key, fileName, ctType, var sz) = await store.SaveAuxiliaryFileAsync(tenantId, attName, attStream, attLen!.Value, imagesOnly: false, ct);
            size = sz;
        }

        var msg = new CaseMessage
        {
            TenantId = tenantId,
            CaseId = caseId,
            SenderType = MessageSenderType.Doctor,
            SenderDoctorId = doctorId,
            SenderName = doctorName,
            Body = string.IsNullOrWhiteSpace(body) ? (fileName ?? "Attachment") : body.Trim(),
            IsInternalLabNote = false,
            AttachmentStorageKey = key,
            AttachmentFileName = fileName,
            AttachmentContentType = ctType,
            AttachmentSizeBytes = size,
            ReadByDoctorAtUtc = DateTimeOffset.UtcNow,
        };
        db.CaseMessages.Add(msg);
        await db.SaveChangesAsync(ct);

        await notifications.NotifyEventAsync(
            tenantId, null, "LabLeadership", "Doctors", "Info", "DoctorMessage",
            $"💬 رسالة جديدة من الدكتور {doctorName} — {dentalCase.CaseNumber}",
            msg.Body,
            $"New message from Dr. {doctorName} — {dentalCase.CaseNumber}",
            msg.Body,
            $"Nouveau message du Dr {doctorName} — {dentalCase.CaseNumber}",
            msg.Body,
            "cases", caseId.ToString(), ct: ct);

        return new CaseMessageDto(msg.Id, msg.CaseId, msg.SenderType, msg.SenderName, msg.Body, false, key is not null, fileName, ctType, size, msg.CreatedAtUtc);
    }

    public async Task<DesignFile> DownloadMessageAttachmentAsync(Guid caseId, Guid messageId, CancellationToken ct = default)
    {
        await EnsureDoctorDownloadsAllowedAsync(ct);
        await RequireOwnCaseAsync(caseId, ct);
        var msg = await db.CaseMessages.AsNoTracking()
                      .FirstOrDefaultAsync(m => m.Id == messageId && m.CaseId == caseId && !m.IsInternalLabNote, ct)
                  ?? throw new NotFoundException("CaseMessage", messageId);
        if (string.IsNullOrWhiteSpace(msg.AttachmentStorageKey))
            throw new NotFoundException("CaseMessageAttachment", messageId);
        return await store.OpenRawAsync(msg.AttachmentStorageKey, msg.AttachmentFileName ?? "file", msg.AttachmentContentType ?? "application/octet-stream", ct);
    }

    // ---- Helpers ----

    private async Task NotifyLabAsync(
        CaseDesign design, string category, string severity, string eventType,
        string titleAr, string bodyAr, string titleEn, string bodyEn, CancellationToken ct)
    {
        var caseNumber = await db.DentalCases.Where(c => c.Id == design.CaseId).Select(c => c.CaseNumber).FirstAsync(ct);
        var fullBodyAr = $"{bodyAr} (حالة {caseNumber})";
        var fullBodyEn = $"{bodyEn} ({caseNumber})";
        var entityId = design.CaseId.ToString();
        await notifications.NotifyEventAsync(design.TenantId, null, AppRoles.LabOwner, category, severity, eventType, titleAr, fullBodyAr, titleEn, fullBodyEn, null, null, "cases", entityId, ct: ct);
        if (design.Direction == DesignDirection.LabToDoctor && design.UploadedByUserId is { } uploader)
            await notifications.NotifyEventAsync(design.TenantId, uploader, null, category, severity, eventType, titleAr, fullBodyAr, titleEn, fullBodyEn, null, null, "cases", entityId, ct: ct);
    }

    private async Task<DoctorPortalSettingsDto> ResolveSettingsAsync(Guid tenantId, Guid doctorId, CancellationToken ct)
    {
        var specific = await db.DoctorPortalSettings.IgnoreQueryFilters().AsNoTracking()
            .FirstOrDefaultAsync(s => s.TenantId == tenantId && s.DoctorId == doctorId, ct);
        if (specific is not null) return CaseDesignService.MapSettings(specific);

        var labDefault = await db.DoctorPortalSettings.IgnoreQueryFilters().AsNoTracking()
            .FirstOrDefaultAsync(s => s.TenantId == tenantId && s.DoctorId == null, ct);
        return labDefault is null ? new DoctorPortalSettingsDto() : CaseDesignService.MapSettings(labDefault);
    }

    private static string MaskPatientName(string fullName, string caseNumber, DoctorPortalSettingsDto settings)
    {
        if (settings.ShowPatientInformation) return fullName;
        var suffix = caseNumber.Split('-').LastOrDefault() ?? "000";
        return $"PT-{suffix}";
    }

    private async Task<(Guid TenantId, Guid DoctorId, string DoctorName)> RequireDoctorIdentityAsync(CancellationToken ct)
    {
        var principal = httpContextAccessor.HttpContext?.User;
        if (principal?.Identity?.IsAuthenticated != true)
            throw new UnauthorizedAccessException("Not authenticated.");

        if (principal.FindFirstValue(ClaimTypes.Role) != AppRoles.Doctor)
            throw new ForbiddenAccessException("Doctor portal only.", "doctor_portal_only");

        // Path A: Doctor Portal Link JWT (doctor_id + portal_link_id claims)
        var linkClaim = principal.FindFirstValue(DentClaimTypes.PortalLinkId);
        var docClaim = principal.FindFirstValue(DentClaimTypes.DoctorId);
        var tenantClaim = principal.FindFirstValue(DentClaimTypes.TenantId);
        if (!string.IsNullOrWhiteSpace(linkClaim) && Guid.TryParse(docClaim, out var linkDoctorId) && Guid.TryParse(tenantClaim, out var linkTenantId))
        {
            var doc = await db.Doctors.AsNoTracking().FirstOrDefaultAsync(d => d.Id == linkDoctorId, ct)
                      ?? throw new UnauthorizedAccessException("Doctor not found.");
            return (linkTenantId, linkDoctorId, doc.FullNameAr);
        }

        // Path B: Legacy Doctor AppUser login
        var userId = currentUser.UserId ?? throw new UnauthorizedAccessException("Not authenticated.");
        var user = await userManager.Users.AsNoTracking().FirstOrDefaultAsync(u => u.Id == userId, ct)
                   ?? throw new UnauthorizedAccessException("User not found.");
        if (user.Role != AppRoles.Doctor || user.DoctorId is null || user.TenantId is null)
            throw new ForbiddenAccessException("Doctor portal only.", "doctor_portal_only");
        if (user.MustChangePassword)
            throw new ForbiddenAccessException("غيّر كلمة المرور الأول قبل استخدام البوابة.", "password_change_required");
        return (user.TenantId.Value, user.DoctorId.Value, user.FullName);
    }

    private async Task<DentalCase> RequireOwnCaseAsync(Guid caseId, CancellationToken ct)
    {
        var (_, doctorId, _) = await RequireDoctorIdentityAsync(ct);
        return await db.DentalCases.AsNoTracking().FirstOrDefaultAsync(c => c.Id == caseId && c.DoctorId == doctorId, ct)
               ?? throw new NotFoundException("DentalCase", caseId);
    }

    private async Task EnsureDoctorDownloadsAllowedAsync(CancellationToken ct)
    {
        var (tenantId, doctorId, _) = await RequireDoctorIdentityAsync(ct);
        if (!(await ResolveSettingsAsync(tenantId, doctorId, ct)).AllowFileDownloads)
            throw new ForbiddenAccessException("تحميل الملفات غير متاح حسب إعدادات المعمل.", "downloads_disabled");
    }

    private async Task<CaseDesign> RequireOwnDesignAsync(Guid designId, bool tracked, CancellationToken ct)
    {
        var (_, doctorId, _) = await RequireDoctorIdentityAsync(ct);
        var q = tracked ? db.CaseDesigns.Include(d => d.Comments) : db.CaseDesigns.AsNoTracking().Include(d => d.Comments);
        // A lab draft stays invisible to the doctor until the lab sends it.
        return await q.FirstOrDefaultAsync(d => d.Id == designId && d.Case!.DoctorId == doctorId
                                                && (d.Direction == DesignDirection.DoctorToLab || d.IsSentToDoctor), ct)
               ?? throw new NotFoundException("CaseDesign", designId);
    }
}
