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
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace Denttag.Infrastructure.Services;

/// <summary>Stores and validates HTML design files shared by the lab and the doctor portal.</summary>
public sealed class CaseDesignStore(AppDbContext db, IFileStorageService storage)
{
    private const int SniffBytes = 4096;

    public async Task<CaseDesign> SaveAsync(
        Guid tenantId, Guid caseId, string fileName, Stream content, long length, string? message,
        DesignDirection direction, Guid? uploaderId, string uploaderName, CancellationToken ct)
    {
        var safeName = CaseDesign.ValidateFileName(fileName);
        if (length <= 0 || length > CaseDesign.MaxSizeBytes)
            throw new DomainRuleException("حجم ملف التصميم لازم يكون أقل من 20 ميجا.", "design_too_large");

        var buffer = new MemoryStream();
        await content.CopyToAsync(buffer, ct);
        if (buffer.Length > CaseDesign.MaxSizeBytes)
            throw new DomainRuleException("حجم ملف التصميم لازم يكون أقل من 20 ميجا.", "design_too_large");
        EnsureLooksLikeHtml(buffer.GetBuffer().AsSpan(0, (int)Math.Min(buffer.Length, SniffBytes)));
        buffer.Position = 0;

        var stored = await storage.SaveAsync(tenantId, ".html", buffer, ct);
        var version = await db.CaseDesigns.CountAsync(d => d.CaseId == caseId && d.Direction == direction, ct) + 1;

        var design = new CaseDesign
        {
            TenantId = tenantId,
            CaseId = caseId,
            Version = version,
            Direction = direction,
            FileName = safeName,
            StorageKey = stored.StorageKey,
            SizeBytes = stored.SizeBytes,
            Message = string.IsNullOrWhiteSpace(message) ? null : message.Trim(),
            UploadedByUserId = uploaderId,
            UploadedByName = uploaderName,
            Status = direction == DesignDirection.LabToDoctor ? DesignReviewStatus.PendingReview : DesignReviewStatus.Shared,
        };
        db.CaseDesigns.Add(design);
        await db.SaveChangesAsync(ct);
        return design;
    }

    public async Task<DesignFile> OpenAsync(CaseDesign design, CancellationToken ct) =>
        new(await storage.OpenReadAsync(design.StorageKey, ct), design.FileName);

    /// <summary>Rejects binaries renamed to .html: the start of the file must be text containing an HTML tag.</summary>
    private static void EnsureLooksLikeHtml(ReadOnlySpan<byte> head)
    {
        if (head.IndexOf((byte)0) >= 0)
            throw new DomainRuleException("الملف ده مش HTML.", "design_must_be_html");

        var text = Encoding.UTF8.GetString(head).ToLowerInvariant();
        if (!text.Contains("<html") && !text.Contains("<!doctype html") && !text.Contains("<body") && !text.Contains("<head"))
            throw new DomainRuleException("الملف ده مش HTML.", "design_must_be_html");
    }

    public static CaseDesignDto Map(CaseDesign d) => new(
        d.Id, d.CaseId, d.Version, d.Direction, d.FileName, d.SizeBytes, d.Message,
        d.UploadedByName, d.CreatedAtUtc, d.Status, d.RejectionReason, d.ReviewedByName, d.ReviewedAtUtc);
}

public sealed class CaseDesignService(
    AppDbContext db,
    UserManager<AppUser> userManager,
    ITenantContext tenantContext,
    ICurrentUser currentUser,
    IUserAccessResolver accessResolver,
    CaseDesignStore store) : ICaseDesignService
{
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

        // One active doctor login per mobile number inside a lab.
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
        if (user is null)
            return;

        user.IsActive = false;
        await userManager.UpdateAsync(user);
        accessResolver.Invalidate(user.Id);
        await RevokeSessionsAsync(user.Id, ct);
    }

    public async Task<CaseDesignDto> UploadFromLabAsync(Guid caseId, string fileName, Stream content, long length, string? message, CancellationToken ct = default)
    {
        var tenantId = tenantContext.GetRequiredTenantId();
        if (!await db.DentalCases.AnyAsync(c => c.Id == caseId, ct))
            throw new NotFoundException("DentalCase", caseId);

        var design = await store.SaveAsync(tenantId, caseId, fileName, content, length, message,
            DesignDirection.LabToDoctor, currentUser.UserId, currentUser.FullName, ct);
        return CaseDesignStore.Map(design);
    }

    public async Task<IReadOnlyList<CaseDesignDto>> ListForLabAsync(Guid caseId, CancellationToken ct = default)
    {
        if (!await db.DentalCases.AnyAsync(c => c.Id == caseId, ct))
            throw new NotFoundException("DentalCase", caseId);

        var designs = await db.CaseDesigns.AsNoTracking()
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
}

public sealed class DoctorPortalService(
    AppDbContext db,
    UserManager<AppUser> userManager,
    ICurrentUser currentUser,
    INotificationService notifications,
    CaseDesignStore store) : IDoctorPortalService
{
    public async Task<PagedResult<PortalCaseDto>> ListMyCasesAsync(PagedQuery query, CancellationToken ct = default)
    {
        var doctorId = await RequireDoctorAsync(ct);
        var q = db.DentalCases.AsNoTracking().Where(c => c.DoctorId == doctorId);
        var total = await q.CountAsync(ct);
        var items = await q
            .OrderByDescending(c => c.CreatedAtUtc)
            .Skip(query.Skip)
            .Take(query.NormalizedPageSize)
            .Select(c => new PortalCaseDto(
                c.Id,
                c.CaseNumber,
                c.PatientName,
                c.Status,
                c.CreatedAtUtc,
                c.DueDateUtc,
                db.CaseDesigns.Count(d => d.CaseId == c.Id && d.Status == DesignReviewStatus.PendingReview),
                db.CaseDesigns.Where(d => d.CaseId == c.Id && d.Direction == DesignDirection.LabToDoctor)
                    .OrderByDescending(d => d.CreatedAtUtc)
                    .Select(d => (DesignReviewStatus?)d.Status)
                    .FirstOrDefault()))
            .ToListAsync(ct);
        return PagedResult<PortalCaseDto>.Create(items, query.NormalizedPage, query.NormalizedPageSize, total);
    }

    public async Task<IReadOnlyList<CaseDesignDto>> ListDesignsAsync(Guid caseId, CancellationToken ct = default)
    {
        await RequireOwnCaseAsync(caseId, ct);
        var designs = await db.CaseDesigns.AsNoTracking()
            .Where(d => d.CaseId == caseId)
            .OrderByDescending(d => d.CreatedAtUtc)
            .ToListAsync(ct);
        return designs.Select(CaseDesignStore.Map).ToList();
    }

    public async Task<DesignFile> DownloadAsync(Guid designId, CancellationToken ct = default)
    {
        var design = await RequireOwnDesignAsync(designId, tracked: false, ct);
        return await store.OpenAsync(design, ct);
    }

    public async Task<CaseDesignDto> ApproveAsync(Guid designId, CancellationToken ct = default)
    {
        var design = await RequireOwnDesignAsync(designId, tracked: true, ct);
        design.Approve(currentUser.FullName, DateTimeOffset.UtcNow);
        await db.SaveChangesAsync(ct);
        await NotifyLabAsync(design, "Success", "✅ الدكتور وافق على التصميم",
            $"الدكتور {currentUser.FullName} وافق على التصميم {design.FileName}.", ct);
        return CaseDesignStore.Map(design);
    }

    public async Task<CaseDesignDto> RejectAsync(Guid designId, RejectDesignRequest request, CancellationToken ct = default)
    {
        var design = await RequireOwnDesignAsync(designId, tracked: true, ct);
        design.Reject(request.Reason, currentUser.FullName, DateTimeOffset.UtcNow);
        await db.SaveChangesAsync(ct);
        await NotifyLabAsync(design, "Warning", "❌ الدكتور رفض التصميم",
            $"الدكتور {currentUser.FullName} رفض التصميم {design.FileName}. السبب: {design.RejectionReason}", ct);
        return CaseDesignStore.Map(design);
    }

    public async Task<CaseDesignDto> UploadToLabAsync(Guid caseId, string fileName, Stream content, long length, string? message, CancellationToken ct = default)
    {
        var dentalCase = await RequireOwnCaseAsync(caseId, ct);
        var design = await store.SaveAsync(dentalCase.TenantId, caseId, fileName, content, length, message,
            DesignDirection.DoctorToLab, currentUser.UserId, currentUser.FullName, ct);
        await NotifyLabAsync(design, "Info", "📎 ملف جديد من الدكتور",
            $"الدكتور {currentUser.FullName} بعت ملف {design.FileName}.", ct);
        return CaseDesignStore.Map(design);
    }

    private async Task NotifyLabAsync(CaseDesign design, string severity, string title, string body, CancellationToken ct)
    {
        var caseNumber = await db.DentalCases.Where(c => c.Id == design.CaseId).Select(c => c.CaseNumber).FirstAsync(ct);
        var fullBody = $"{body} (حالة {caseNumber})";
        var entityId = design.CaseId.ToString();
        await notifications.NotifyRoleAsync(design.TenantId, AppRoles.LabOwner, "Case", severity, title, fullBody, "cases", entityId, ct);
        if (design.Direction == DesignDirection.LabToDoctor && design.UploadedByUserId is { } uploader)
            await notifications.NotifyUserAsync(design.TenantId, uploader, "Case", severity, title, fullBody, "cases", entityId, ct);
    }

    private async Task<Guid> RequireDoctorAsync(CancellationToken ct)
    {
        var userId = currentUser.UserId ?? throw new UnauthorizedAccessException("Not authenticated.");
        var user = await userManager.Users.AsNoTracking().FirstOrDefaultAsync(u => u.Id == userId, ct)
                   ?? throw new UnauthorizedAccessException("User not found.");
        if (user.Role != AppRoles.Doctor || user.DoctorId is null)
            throw new ForbiddenAccessException("Doctor portal only.", "doctor_portal_only");
        if (user.MustChangePassword)
            throw new ForbiddenAccessException("غيّر كلمة المرور الأول قبل استخدام البوابة.", "password_change_required");
        return user.DoctorId.Value;
    }

    private async Task<DentalCase> RequireOwnCaseAsync(Guid caseId, CancellationToken ct)
    {
        var doctorId = await RequireDoctorAsync(ct);
        return await db.DentalCases.AsNoTracking().FirstOrDefaultAsync(c => c.Id == caseId && c.DoctorId == doctorId, ct)
               ?? throw new NotFoundException("DentalCase", caseId);
    }

    private async Task<CaseDesign> RequireOwnDesignAsync(Guid designId, bool tracked, CancellationToken ct)
    {
        var doctorId = await RequireDoctorAsync(ct);
        var q = tracked ? db.CaseDesigns : db.CaseDesigns.AsNoTracking();
        return await q.FirstOrDefaultAsync(d => d.Id == designId && d.Case!.DoctorId == doctorId, ct)
               ?? throw new NotFoundException("CaseDesign", designId);
    }
}
