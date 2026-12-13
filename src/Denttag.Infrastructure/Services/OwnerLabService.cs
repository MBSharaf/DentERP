using Denttag.Application.Abstractions;
using Denttag.Application.Accounting;
using Denttag.Application.Platform;
using Denttag.Application.Common;
using Denttag.Application.Tenants;
using Denttag.Domain.Entities;
using Denttag.Domain.Enums;
using Denttag.Domain.Exceptions;
using Denttag.Infrastructure.Identity;
using Denttag.Infrastructure.Persistence;
using Denttag.Infrastructure.Persistence.Seeders;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace Denttag.Infrastructure.Services;

/// <summary>An owner who runs several labs: lists them with headline figures and opens new branches.</summary>
public sealed class OwnerLabService(
    AppDbContext db,
    UserManager<AppUser> userManager,
    ICurrentUser currentUser,
    ITenantContext tenantContext,
    INotificationService notifications,
    IEnumerable<ITenantDataSeeder> seeders) : IOwnerLabService
{
    private const int MaxLabsPerOwner = 20;
    private const int MaxNameLength = 200;

    public async Task<PagedResult<OwnedLabDto>> ListMyLabsAsync(CancellationToken ct = default)
    {
        var owner = await RequireOwnerAsync(ct);
        var ids = await LabOwnershipRules.OwnedLabIdsAsync(db, owner, ct);
        var labs = await db.Laboratories.AsNoTracking().Where(l => ids.Contains(l.Id)).ToListAsync(ct);

        var openStatuses = new[] { CaseStatus.Delivered, CaseStatus.Completed, CaseStatus.Cancelled };
        var openCases = await db.DentalCases.IgnoreQueryFilters().AsNoTracking()
            .Where(c => ids.Contains(c.TenantId) && !c.IsDeleted && !openStatuses.Contains(c.Status))
            .GroupBy(c => c.TenantId)
            .Select(g => new { g.Key, Count = g.Count() })
            .ToDictionaryAsync(x => x.Key, x => x.Count, ct);

        var today = LabClock.Today();
        var monthStart = LabClock.StartOfDayUtc(new DateOnly(today.Year, today.Month, 1));
        var invoiced = await db.Invoices.IgnoreQueryFilters().AsNoTracking()
            .Where(i => ids.Contains(i.TenantId) && i.Status != InvoiceStatus.Draft && i.Status != InvoiceStatus.Voided
                        && i.IssueDateUtc >= monthStart)
            .GroupBy(i => i.TenantId)
            .Select(g => new { g.Key, Total = g.Sum(i => i.TotalAmount) })
            .ToDictionaryAsync(x => x.Key, x => x.Total, ct);

        var receivables = await db.JournalLines.IgnoreQueryFilters().AsNoTracking()
            .Where(l => ids.Contains(l.TenantId) && l.LedgerAccount!.Code == SystemAccountCodes.AccountsReceivable)
            .GroupBy(l => l.TenantId)
            .Select(g => new { g.Key, Balance = g.Sum(l => l.Debit - l.Credit) })
            .ToDictionaryAsync(x => x.Key, x => x.Balance, ct);

        var current = currentUser.TenantId ?? owner.TenantId;
        var items = ids
            .Select(id => labs.FirstOrDefault(l => l.Id == id))
            .OfType<Laboratory>()
            .Select(l => new OwnedLabDto(
                l.Id, l.NameAr, l.NameEn, l.Governorate, l.City,
                IsCurrent: l.Id == current,
                IsHome: l.Id == owner.TenantId,
                l.ApprovalStatus, l.SubscriptionStatus, l.SubscriptionEndsAtUtc,
                openCases.GetValueOrDefault(l.Id),
                invoiced.GetValueOrDefault(l.Id),
                receivables.GetValueOrDefault(l.Id)))
            .ToList();
        return PagedResult<OwnedLabDto>.Create(items, 1, Math.Max(1, items.Count), items.Count);
    }

    public async Task<OwnedLabDto> AddBranchAsync(CreateBranchLabRequest request, CancellationToken ct = default)
    {
        var owner = await RequireOwnerAsync(ct);
        if (owner.TenantId is null)
            throw new TenantViolationException("Laboratory context required.");

        var nameAr = request.NameAr?.Trim() ?? string.Empty;
        if (nameAr.Length == 0 || nameAr.Length > MaxNameLength)
            throw new DomainRuleException("اكتب اسم المعمل الجديد.", "invalid_name");
        if (string.IsNullOrWhiteSpace(request.Governorate) || string.IsNullOrWhiteSpace(request.City))
            throw new DomainRuleException("اكتب المحافظة والمدينة.", "invalid_location");
        if (!EgyptianPhoneNormalizer.IsValidEgyptianMobile(request.PhonePrimary))
            throw new DomainRuleException("يرجى إدخال رقم موبايل مصري صحيح للفرع.", "invalid_egyptian_phone");

        var normalizedPhone = EgyptianPhoneNormalizer.TryNormalize(request.PhonePrimary);
        if (await db.Laboratories.AnyAsync(l => l.NormalizedPhonePrimary == normalizedPhone, ct))
            throw new ConflictException("رقم الموبايل ده مسجل لمعمل تاني. كل فرع محتاج رقم خاص بيه.", "duplicate_phone");

        if (await db.LabOwnerships.CountAsync(o => o.UserId == owner.Id, ct) + 1 >= MaxLabsPerOwner)
            throw new DomainRuleException($"الحد الأقصى {MaxLabsPerOwner} معمل للمالك الواحد.", "too_many_labs");

        var nameEn = string.IsNullOrWhiteSpace(request.NameEn) ? nameAr : request.NameEn.Trim();
        var baseSlug = TenantOnboardingService.Slugify(nameEn);
        var slug = baseSlug;
        var suffix = 1;
        while (await db.Laboratories.AnyAsync(l => l.Slug == slug, ct))
            slug = $"{baseSlug}-{suffix++}";

        var home = await db.Laboratories.AsNoTracking().FirstAsync(l => l.Id == owner.TenantId.Value, ct);
        var now = DateTimeOffset.UtcNow;
        var lab = new Laboratory
        {
            Slug = slug,
            NameAr = nameAr,
            NameEn = nameEn,
            Governorate = request.Governorate.Trim(),
            City = request.City.Trim(),
            Address = string.IsNullOrWhiteSpace(request.Address) ? $"{request.City.Trim()}, {request.Governorate.Trim()}" : request.Address.Trim(),
            PhonePrimary = request.PhonePrimary.Trim(),
            NormalizedPhonePrimary = normalizedPhone,
            IsPhoneVerified = false,
            IsEmailVerified = home.IsEmailVerified,
            Email = owner.Email,
            TermsAcceptedAtUtc = now,
            TermsVersion = home.TermsVersion,
            MonthlySubscriptionPrice = home.MonthlySubscriptionPrice,
            IsActive = true,
        };
        // Each branch is its own subscription: the platform approves it and its trial starts then.
        lab.MarkPendingApproval();

        using (tenantContext.BeginScope(lab.Id, isPlatformAdmin: true))
        {
            db.Laboratories.Add(lab);
            db.LabOwnerships.Add(new LabOwnership { UserId = owner.Id, TenantId = lab.Id });
            db.AuditLogs.Add(new AuditLog
            {
                TenantId = owner.TenantId,
                ActorUserId = owner.Id,
                ActorName = owner.FullName,
                ActorRole = owner.Role,
                Action = "BranchLabCreated",
                EntityType = nameof(Laboratory),
                EntityId = lab.Id.ToString(),
                DetailsJson = System.Text.Json.JsonSerializer.Serialize(new { lab.NameAr, lab.Governorate, lab.City }),
            });
            await db.SaveChangesAsync(ct);

            foreach (var seeder in seeders.OrderBy(s => s.Order))
                await seeder.SeedAsync(lab.Id, ct);
        }

        await notifications.NotifyPlatformTeamAsync(
            "Tenants", "Info",
            "فرع جديد لمالك حالي",
            $"{owner.FullName} فتح فرع جديد: {lab.NameAr} ({lab.Governorate}) ومستني الموافقة. تليفون: {lab.PhonePrimary}",
            "lab-approvals", lab.Id.ToString(), ct);

        return new OwnedLabDto(
            lab.Id, lab.NameAr, lab.NameEn, lab.Governorate, lab.City,
            IsCurrent: false, IsHome: false,
            lab.ApprovalStatus, lab.SubscriptionStatus, lab.SubscriptionEndsAtUtc, 0, 0m, 0m);
    }

    private async Task<AppUser> RequireOwnerAsync(CancellationToken ct)
    {
        var userId = currentUser.UserId ?? throw new UnauthorizedAccessException("Not authenticated.");
        var user = await userManager.FindByIdAsync(userId.ToString())
                   ?? throw new UnauthorizedAccessException("User not found.");
        if (user.Role != AppRoles.LabOwner || !user.IsActive)
            throw new TenantViolationException("Only a lab owner can manage several labs.");
        return user;
    }
}
