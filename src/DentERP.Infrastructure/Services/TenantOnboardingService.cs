using System.Text.RegularExpressions;
using DentERP.Application.Abstractions;
using DentERP.Application.Auth;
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
    ICurrentUser currentUser,
    IEnumerable<ITenantDataSeeder> seeders) : ITenantOnboardingService
{
    public async Task<LabTenantSummaryDto> ProvisionLabAsync(CreateLabTenantRequest request, CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(request.LabNameAr))
            throw new DomainRuleException("Arabic laboratory name is required.");

        var nameEn = string.IsNullOrWhiteSpace(request.LabNameEn) ? request.LabNameAr.Trim() : request.LabNameEn.Trim();

        var normalizedEmail = request.OwnerEmail.Trim().ToUpperInvariant();
        if (await userManager.Users.AnyAsync(u => u.NormalizedEmail == normalizedEmail, ct))
            throw new ConflictException($"Email '{request.OwnerEmail}' is already registered.", "duplicate_email");

        var baseSlug = Slugify(nameEn);
        var slug = baseSlug;
        var suffix = 1;
        while (await db.Laboratories.AnyAsync(l => l.Slug == slug, ct))
        {
            slug = $"{baseSlug}-{suffix++}";
        }

        var now = DateTimeOffset.UtcNow;
        var trialDays = Math.Max(1, request.TrialDays);
        var monthlyPrice = request.MonthlyPriceEgp > 0 ? request.MonthlyPriceEgp : 2000m;

        var lab = new Laboratory
        {
            Slug = slug,
            NameAr = request.LabNameAr.Trim(),
            NameEn = nameEn,
            Governorate = request.Governorate.Trim(),
            City = request.City.Trim(),
            Address = request.Address.Trim(),
            PhonePrimary = request.PhonePrimary.Trim(),
            Email = request.OwnerEmail.Trim(),
            SubscriptionPlan = string.IsNullOrWhiteSpace(request.SubscriptionPlan) ? "Dent ERP Monthly" : request.SubscriptionPlan.Trim(),
            MonthlySubscriptionPrice = monthlyPrice,
            SubscriptionStatus = SubscriptionStatus.Trial,
            TrialStartedAtUtc = now,
            SubscriptionEndsAtUtc = now.AddDays(trialDays),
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
        var labs = await q
            .OrderByDescending(l => l.CreatedAtUtc)
            .Skip(query.Skip)
            .Take(query.NormalizedPageSize)
            .ToListAsync(ct);

        var items = labs.Select(MapSummary).ToList();
        return PagedResult<LabTenantSummaryDto>.Create(items, query.NormalizedPage, query.NormalizedPageSize, total);
    }

    public async Task<LabTenantSummaryDto> UpdateSubscriptionAsync(
        Guid tenantId,
        UpdateTenantSubscriptionRequest request,
        CancellationToken ct = default)
    {
        var lab = await db.Laboratories.FirstOrDefaultAsync(l => l.Id == tenantId, ct)
                  ?? throw new NotFoundException(nameof(Laboratory), tenantId);

        lab.SubscriptionPlan = string.IsNullOrWhiteSpace(request.SubscriptionPlan) ? "Dent ERP Monthly" : request.SubscriptionPlan.Trim();
        lab.SubscriptionStatus = request.SubscriptionStatus;
        lab.SubscriptionEndsAtUtc = request.SubscriptionEndsAtUtc;
        lab.IsActive = request.IsActive;
        if (request.MonthlyPriceEgp is > 0)
            lab.MonthlySubscriptionPrice = request.MonthlyPriceEgp.Value;
        if (request.RenewalReference is not null)
            lab.LastRenewalReference = request.RenewalReference.Trim();

        db.AuditLogs.Add(new AuditLog
        {
            TenantId = lab.Id,
            ActorUserId = currentUser.UserId,
            ActorName = currentUser.FullName,
            ActorRole = currentUser.Role ?? AppRoles.PlatformAdmin,
            Action = "SubscriptionUpdated",
            EntityType = nameof(Laboratory),
            EntityId = lab.Id.ToString(),
            DetailsJson = $"{{\"status\":\"{lab.SubscriptionStatus}\",\"endsAtUtc\":\"{lab.SubscriptionEndsAtUtc:O}\"}}",
        });

        await db.SaveChangesAsync(ct);
        return MapSummary(lab);
    }

    public async Task<TenantSubscriptionDto> GetMySubscriptionAsync(CancellationToken ct = default)
    {
        if (!AppRoles.CanViewSubscription(currentUser.Role))
            throw new TenantViolationException("Only the Lab Owner or Manager/Supervisor can view subscription billing details.");

        var tenantId = currentUser.TenantId ?? throw new TenantViolationException("Laboratory context required.");
        var lab = await db.Laboratories.AsNoTracking()
                      .FirstOrDefaultAsync(l => l.Id == tenantId, ct)
                  ?? throw new NotFoundException(nameof(Laboratory), tenantId);

        return AuthService.MapSubscription(lab);
    }

    public async Task<TenantSubscriptionDto> SubmitRenewalReferenceAsync(RenewSubscriptionRequest request, CancellationToken ct = default)
    {
        if (!AppRoles.CanViewSubscription(currentUser.Role))
            throw new TenantViolationException("Only the Lab Owner or Manager/Supervisor can submit subscription renewal requests.");

        var tenantId = currentUser.TenantId ?? throw new TenantViolationException("Laboratory context required.");
        var lab = await db.Laboratories.FirstOrDefaultAsync(l => l.Id == tenantId, ct)
                  ?? throw new NotFoundException(nameof(Laboratory), tenantId);

        var months = Math.Clamp(request.Months, 1, 12);
        var amount = months * (lab.MonthlySubscriptionPrice > 0 ? lab.MonthlySubscriptionPrice : 2000m);
        var method = string.IsNullOrWhiteSpace(request.PaymentMethod) ? "InstaPay" : request.PaymentMethod.Trim();
        var refText = string.IsNullOrWhiteSpace(request.TransferReference)
            ? $"Pending: {method} ({months}m · {amount:0} EGP)"
            : $"{method} · {request.TransferReference.Trim()} ({months}m · {amount:0} EGP)";

        lab.LastRenewalReference = refText.Length > 195 ? refText[..195] : refText;

        db.AuditLogs.Add(new AuditLog
        {
            TenantId = lab.Id,
            ActorUserId = currentUser.UserId,
            ActorName = currentUser.FullName,
            ActorRole = currentUser.Role ?? AppRoles.LabOwner,
            Action = "SubscriptionRenewalRequested",
            EntityType = nameof(Laboratory),
            EntityId = lab.Id.ToString(),
            DetailsJson = $"{{\"months\":{months},\"amountEgp\":{amount:0},\"method\":\"{method}\"}}",
        });

        await db.SaveChangesAsync(ct);
        return AuthService.MapSubscription(lab);
    }

    public async Task<LabTenantSummaryDto> ExtendSubscriptionMonthsAsync(
        Guid tenantId,
        int months,
        string? reference = null,
        CancellationToken ct = default)
    {
        var lab = await db.Laboratories.FirstOrDefaultAsync(l => l.Id == tenantId, ct)
                  ?? throw new NotFoundException(nameof(Laboratory), tenantId);

        var safeMonths = Math.Clamp(months, 1, 24);
        var now = DateTimeOffset.UtcNow;
        var baseDate = lab.SubscriptionEndsAtUtc > now ? lab.SubscriptionEndsAtUtc : now;
        lab.SubscriptionEndsAtUtc = baseDate.AddDays(safeMonths * 30);
        lab.SubscriptionStatus = SubscriptionStatus.Active;
        lab.IsActive = true;
        if (lab.MonthlySubscriptionPrice <= 0) lab.MonthlySubscriptionPrice = 2000m;

        var amount = safeMonths * lab.MonthlySubscriptionPrice;
        lab.LastRenewalReference = string.IsNullOrWhiteSpace(reference)
            ? $"Renewed +{safeMonths}m ({amount:0} EGP) on {now:yyyy-MM-dd}"
            : reference.Trim();

        db.AuditLogs.Add(new AuditLog
        {
            TenantId = lab.Id,
            ActorUserId = currentUser.UserId,
            ActorName = currentUser.FullName,
            ActorRole = currentUser.Role ?? AppRoles.PlatformAdmin,
            Action = "SubscriptionExtended",
            EntityType = nameof(Laboratory),
            EntityId = lab.Id.ToString(),
            DetailsJson = $"{{\"months\":{safeMonths},\"amountEgp\":{amount:0},\"newEndsAtUtc\":\"{lab.SubscriptionEndsAtUtc:O}\"}}",
        });

        await db.SaveChangesAsync(ct);
        return MapSummary(lab);
    }

    private static LabTenantSummaryDto MapSummary(Laboratory l)
    {
        var now = DateTimeOffset.UtcNow;
        var remaining = l.SubscriptionEndsAtUtc - now;
        var isExpired = l.SubscriptionStatus == SubscriptionStatus.Suspended || remaining <= TimeSpan.Zero;
        var days = isExpired ? 0 : (int)Math.Ceiling(remaining.TotalDays);
        var started = l.TrialStartedAtUtc == default ? l.CreatedAtUtc : l.TrialStartedAtUtc;

        return new(
            l.Id,
            l.Slug,
            l.NameAr,
            l.NameEn,
            l.Governorate,
            l.PhonePrimary,
            string.IsNullOrWhiteSpace(l.SubscriptionPlan) ? "Dent ERP Monthly" : l.SubscriptionPlan,
            l.MonthlySubscriptionPrice > 0 ? l.MonthlySubscriptionPrice : 2000m,
            l.SubscriptionStatus,
            started,
            l.SubscriptionEndsAtUtc,
            isExpired,
            days,
            l.LastRenewalReference,
            l.IsActive,
            l.CreatedAtUtc);
    }

    private static string Slugify(string value)
    {
        var lower = value.Trim().ToLowerInvariant();
        var cleaned = NonSlugChars().Replace(lower, "-").Trim('-');
        return string.IsNullOrWhiteSpace(cleaned) ? $"lab-{Guid.NewGuid():N}"[..12] : cleaned[..Math.Min(cleaned.Length, 60)];
    }

    [GeneratedRegex("[^a-z0-9]+")]
    private static partial Regex NonSlugChars();
}
