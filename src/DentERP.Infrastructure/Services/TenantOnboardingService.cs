using System.Text.RegularExpressions;
using DentERP.Application.Abstractions;
using DentERP.Application.Common;
using DentERP.Application.Tenants;
using DentERP.Domain.Entities;
using DentERP.Domain.Enums;
using DentERP.Domain.Exceptions;
using DentERP.Infrastructure.Identity;
using DentERP.Infrastructure.Persistence;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace DentERP.Infrastructure.Services;

public sealed partial class TenantOnboardingService(
    AppDbContext db,
    UserManager<AppUser> userManager,
    ITenantContext tenantContext,
    IEnumerable<ITenantDataSeeder> seeders) : ITenantOnboardingService
{
    public async Task<LabTenantSummaryDto> ProvisionLabAsync(CreateLabTenantRequest request, CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(request.LabNameAr) || string.IsNullOrWhiteSpace(request.LabNameEn))
            throw new DomainRuleException("Both Arabic and English laboratory names are required.");

        var normalizedEmail = request.OwnerEmail.Trim().ToUpperInvariant();
        if (await userManager.Users.AnyAsync(u => u.NormalizedEmail == normalizedEmail, ct))
            throw new ConflictException($"Email '{request.OwnerEmail}' is already registered.", "duplicate_email");

        var baseSlug = Slugify(request.LabNameEn);
        var slug = baseSlug;
        var suffix = 1;
        while (await db.Laboratories.AnyAsync(l => l.Slug == slug, ct))
        {
            slug = $"{baseSlug}-{suffix++}";
        }

        var lab = new Laboratory
        {
            Slug = slug,
            NameAr = request.LabNameAr.Trim(),
            NameEn = request.LabNameEn.Trim(),
            Governorate = request.Governorate.Trim(),
            City = request.City.Trim(),
            Address = request.Address.Trim(),
            PhonePrimary = request.PhonePrimary.Trim(),
            Email = request.OwnerEmail.Trim(),
            SubscriptionPlan = request.SubscriptionPlan,
            SubscriptionStatus = SubscriptionStatus.Trial,
            SubscriptionEndsAtUtc = DateTimeOffset.UtcNow.AddDays(Math.Max(1, request.TrialDays)),
            IsActive = true,
        };

        using (tenantContext.BeginScope(lab.Id, isPlatformAdmin: true))
        {
            db.Laboratories.Add(lab);
            await db.SaveChangesAsync(ct);

            var owner = new AppUser
            {
                TenantId = lab.Id,
                UserName = request.OwnerEmail.Trim(),
                Email = request.OwnerEmail.Trim(),
                PhoneNumber = request.PhonePrimary.Trim(),
                FullName = request.OwnerFullName.Trim(),
                Role = AppRoles.LabOwner,
                CanViewPrices = true,
                EmailConfirmed = true,
                IsActive = true,
            };

            var createResult = await userManager.CreateAsync(owner, request.OwnerPassword);
            if (!createResult.Succeeded)
            {
                db.Laboratories.Remove(lab);
                await db.SaveChangesAsync(ct);
                throw new DomainRuleException(
                    string.Join("; ", createResult.Errors.Select(e => e.Description)),
                    "owner_creation_failed");
            }

            foreach (var seeder in seeders.OrderBy(s => s.Order))
            {
                await seeder.SeedAsync(lab.Id, ct);
            }
        }

        return MapSummary(lab);
    }

    public async Task<PagedResult<LabTenantSummaryDto>> ListTenantsAsync(
        PagedQuery query,
        string? search,
        CancellationToken ct = default)
    {
        var q = db.Laboratories.AsNoTracking();
        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim();
            q = q.Where(l =>
                l.NameAr.Contains(term) ||
                l.NameEn.Contains(term) ||
                l.Slug.Contains(term) ||
                l.PhonePrimary.Contains(term));
        }

        var total = await q.CountAsync(ct);
        var items = await q
            .OrderByDescending(l => l.CreatedAtUtc)
            .Skip(query.Skip)
            .Take(query.NormalizedPageSize)
            .Select(l => MapSummary(l))
            .ToListAsync(ct);

        return PagedResult<LabTenantSummaryDto>.Create(items, query.NormalizedPage, query.NormalizedPageSize, total);
    }

    public async Task<LabTenantSummaryDto> UpdateSubscriptionAsync(
        Guid tenantId,
        UpdateTenantSubscriptionRequest request,
        CancellationToken ct = default)
    {
        var lab = await db.Laboratories.FirstOrDefaultAsync(l => l.Id == tenantId, ct)
                  ?? throw new NotFoundException(nameof(Laboratory), tenantId);

        lab.SubscriptionPlan = request.SubscriptionPlan.Trim();
        lab.SubscriptionStatus = request.SubscriptionStatus;
        lab.SubscriptionEndsAtUtc = request.SubscriptionEndsAtUtc;
        lab.IsActive = request.IsActive;

        await db.SaveChangesAsync(ct);
        return MapSummary(lab);
    }

    private static LabTenantSummaryDto MapSummary(Laboratory l) => new(
        l.Id,
        l.Slug,
        l.NameAr,
        l.NameEn,
        l.Governorate,
        l.PhonePrimary,
        l.SubscriptionPlan,
        l.SubscriptionStatus,
        l.SubscriptionEndsAtUtc,
        l.IsActive,
        l.CreatedAtUtc);

    private static string Slugify(string value)
    {
        var lower = value.Trim().ToLowerInvariant();
        var cleaned = NonSlugChars().Replace(lower, "-").Trim('-');
        return string.IsNullOrWhiteSpace(cleaned) ? $"lab-{Guid.NewGuid():N}"[..12] : cleaned[..Math.Min(cleaned.Length, 60)];
    }

    [GeneratedRegex("[^a-z0-9]+")]
    private static partial Regex NonSlugChars();
}
