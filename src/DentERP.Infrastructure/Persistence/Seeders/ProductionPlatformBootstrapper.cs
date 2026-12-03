using DentERP.Domain.Entities;
using DentERP.Domain.Enums;
using DentERP.Infrastructure.Identity;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;

namespace DentERP.Infrastructure.Persistence.Seeders;

/// <summary>
/// Safe production startup initializer. Never creates demo labs or weak passwords.
/// Bootstraps the initial CEO (PlatformAdmin) from environment variables if none exists,
/// ensures default PlatformPaymentConfig exists, and backfills NormalizedPhonePrimary.
/// </summary>
public static class ProductionPlatformBootstrapper
{
    public static async Task InitializeAsync(IServiceProvider rootServices, IConfiguration configuration)
    {
        using var scope = rootServices.CreateScope();
        var sp = scope.ServiceProvider;
        var logger = sp.GetRequiredService<ILoggerFactory>().CreateLogger("ProductionBootstrap");
        var db = sp.GetRequiredService<AppDbContext>();
        var userManager = sp.GetRequiredService<UserManager<AppUser>>();

        if (configuration.GetValue<bool>("Database:AutoMigrateOnStartup"))
        {
            logger.LogInformation("Applying pending EF Core database migrations...");
            await db.Database.MigrateAsync();
        }

        if (!await db.PlatformPaymentConfigs.AnyAsync())
        {
            db.PlatformPaymentConfigs.Add(new PlatformPaymentConfig());
            await db.SaveChangesAsync();
        }

        // Backfill NormalizedPhonePrimary on legacy rows cleanly
        var labsMissingNorm = await db.Laboratories
            .Where(l => l.NormalizedPhonePrimary == null && l.PhonePrimary != "")
            .ToListAsync();
        if (labsMissingNorm.Count > 0)
        {
            var used = await db.Laboratories
                .Where(l => l.NormalizedPhonePrimary != null)
                .Select(l => l.NormalizedPhonePrimary!)
                .ToHashSetAsync();
            foreach (var lab in labsMissingNorm)
            {
                var norm = EgyptianPhoneNormalizer.TryNormalize(lab.PhonePrimary);
                if (!string.IsNullOrEmpty(norm) && used.Add(norm))
                    lab.NormalizedPhonePrimary = norm;
            }
            await db.SaveChangesAsync();
        }

        // Bootstrap initial CEO from environment variables ONLY if zero PlatformAdmin accounts exist
        var ceoExists = await userManager.Users.AnyAsync(u => u.Role == AppRoles.PlatformAdmin);
        if (!ceoExists)
        {
            var ceoEmail = configuration["PlatformBootstrap:CeoEmail"]?.Trim();
            var ceoPassword = configuration["PlatformBootstrap:CeoPassword"];
            var ceoName = configuration["PlatformBootstrap:CeoFullName"]?.Trim();
            var ceoPhone = configuration["PlatformBootstrap:CeoPhone"]?.Trim() ?? "01000000000";

            if (!string.IsNullOrWhiteSpace(ceoEmail) && !string.IsNullOrWhiteSpace(ceoPassword))
            {
                var ceo = new AppUser
                {
                    TenantId = null,
                    UserName = ceoEmail,
                    Email = ceoEmail,
                    PhoneNumber = ceoPhone,
                    FullName = string.IsNullOrWhiteSpace(ceoName) ? "Dent ERP CEO" : ceoName,
                    Role = AppRoles.PlatformAdmin,
                    CanViewPrices = true,
                    EmailConfirmed = true,
                    IsActive = true,
                };
                var res = await userManager.CreateAsync(ceo, ceoPassword);
                if (res.Succeeded)
                    logger.LogInformation("Bootstrapped initial Platform CEO account for {Email}.", ceoEmail);
                else
                    logger.LogError("Failed to bootstrap Platform CEO: {Errors}", string.Join("; ", res.Errors.Select(e => e.Description)));
            }
            else
            {
                logger.LogWarning("No PlatformAdmin user exists yet. Set PlatformBootstrap__CeoEmail and PlatformBootstrap__CeoPassword env vars to bootstrap the CEO account.");
            }
        }
    }
}

public static class EgyptianPhoneNormalizer
{
    public static string? TryNormalize(string? raw)
    {
        if (string.IsNullOrWhiteSpace(raw))
            return null;

        var digits = new string(raw.Where(char.IsDigit).ToArray());
        if (digits.StartsWith("0020"))
            digits = digits[4..];
        else if (digits.StartsWith("20") && digits.Length == 12)
            digits = digits[2..];

        if (digits.Length == 10 && digits[0] == '1')
            digits = "0" + digits;

        if (digits.Length == 11 && (digits.StartsWith("010") || digits.StartsWith("011") || digits.StartsWith("012") || digits.StartsWith("015")))
            return "+20" + digits[1..];

        return digits.Length >= 8 ? "+" + digits : null;
    }

    public static bool IsValidEgyptianMobile(string? raw)
    {
        var norm = TryNormalize(raw);
        return norm is not null && norm.Length == 13 && norm.StartsWith("+201") &&
               (norm[4] == '0' || norm[4] == '1' || norm[4] == '2' || norm[4] == '5');
    }
}
