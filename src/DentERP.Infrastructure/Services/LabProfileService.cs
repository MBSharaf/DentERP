using System.Text.Json;
using DentERP.Application.Abstractions;
using DentERP.Application.LabProfile;
using DentERP.Domain.Entities;
using DentERP.Domain.Exceptions;
using DentERP.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace DentERP.Infrastructure.Services;

public sealed class LabProfileService(
    AppDbContext db,
    ITenantContext tenantContext,
    IFileStorageService storage) : ILabProfileService
{
    private static readonly JsonSerializerOptions JsonOpts = new(JsonSerializerDefaults.Web);

    public async Task<LabProfileDto> GetProfileAsync(CancellationToken ct = default)
    {
        var tenantId = tenantContext.GetRequiredTenantId();
        var lab = await db.Laboratories.AsNoTracking().FirstOrDefaultAsync(l => l.Id == tenantId, ct)
                  ?? throw new NotFoundException(nameof(Laboratory), tenantId);
        return Map(lab);
    }

    public async Task<LabProfileDto> UpdateProfileAsync(UpdateLabProfileRequest request, CancellationToken ct = default)
    {
        var tenantId = tenantContext.GetRequiredTenantId();
        var lab = await db.Laboratories.FirstOrDefaultAsync(l => l.Id == tenantId, ct)
                  ?? throw new NotFoundException(nameof(Laboratory), tenantId);

        if (string.IsNullOrWhiteSpace(request.NameAr) || string.IsNullOrWhiteSpace(request.NameEn))
            throw new DomainRuleException("Laboratory Arabic and English names are required.");

        if (!string.IsNullOrWhiteSpace(request.TaxRegistrationNumber))
        {
            var digits = new string(request.TaxRegistrationNumber.Where(char.IsDigit).ToArray());
            if (digits.Length != 9)
                throw new DomainRuleException("Egyptian Tax Registration Number must be exactly 9 digits.", "invalid_tax_number");
            lab.TaxRegistrationNumber = digits;
        }
        else
        {
            lab.TaxRegistrationNumber = null;
        }

        if (request.DefaultVatRate is < 0m or > 30m)
            throw new DomainRuleException("VAT rate must be between 0 and 30%.");

        lab.NameAr = request.NameAr.Trim();
        lab.NameEn = request.NameEn.Trim();
        lab.TaglineAr = request.TaglineAr?.Trim();
        lab.TaglineEn = request.TaglineEn?.Trim();
        lab.Governorate = request.Governorate.Trim();
        lab.City = request.City.Trim();
        lab.Address = request.Address.Trim();
        lab.PhonePrimary = request.PhonePrimary.Trim();
        lab.PhoneSecondary = request.PhoneSecondary?.Trim();
        lab.WhatsApp = request.WhatsApp?.Trim();
        lab.Email = request.Email?.Trim();
        lab.Website = request.Website?.Trim();
        lab.CommercialRegister = request.CommercialRegister?.Trim();
        lab.EtaActivityCode = string.IsNullOrWhiteSpace(request.EtaActivityCode) ? "8690" : request.EtaActivityCode.Trim();
        lab.EtaBranchCode = string.IsNullOrWhiteSpace(request.EtaBranchCode) ? "0" : request.EtaBranchCode.Trim();
        lab.DefaultVatRate = request.DefaultVatRate;
        lab.InvoicePrefix = string.IsNullOrWhiteSpace(request.InvoicePrefix) ? "INV" : request.InvoicePrefix.Trim().ToUpperInvariant();
        lab.CasePrefix = string.IsNullOrWhiteSpace(request.CasePrefix) ? "CASE" : request.CasePrefix.Trim().ToUpperInvariant();
        lab.InvoiceFooterAr = request.InvoiceFooterAr?.Trim();
        lab.InvoiceFooterEn = request.InvoiceFooterEn?.Trim();
        lab.PaymentInstructionsJson = JsonSerializer.Serialize(request.PaymentInstructions ?? [], JsonOpts);
        lab.CustomInvoiceFieldsJson = JsonSerializer.Serialize(request.CustomInvoiceFields ?? [], JsonOpts);
        lab.InvoiceDisplayOptionsJson = JsonSerializer.Serialize(request.DisplayOptions ?? new InvoiceDisplayOptions(), JsonOpts);

        await db.SaveChangesAsync(ct);
        return Map(lab);
    }

    public async Task<LabProfileDto> UploadBrandAssetAsync(
        string assetKind,
        string fileName,
        Stream content,
        long length,
        CancellationToken ct = default)
    {
        var tenantId = tenantContext.GetRequiredTenantId();
        var lab = await db.Laboratories.FirstOrDefaultAsync(l => l.Id == tenantId, ct)
                  ?? throw new NotFoundException(nameof(Laboratory), tenantId);

        using var ms = new MemoryStream();
        await content.CopyToAsync(ms, ct);
        var bytes = ms.ToArray();
        var (ext, _) = FileSignatureValidator.Validate(fileName, bytes.AsSpan(0, Math.Min(32, bytes.Length)), bytes.Length, imagesOnly: true);

        ms.Position = 0;
        var stored = await storage.SaveAsync(tenantId, ext, ms, ct);

        if (assetKind.Equals("logo", StringComparison.OrdinalIgnoreCase))
        {
            if (!string.IsNullOrEmpty(lab.LogoStorageKey))
                await storage.DeleteAsync(lab.LogoStorageKey, ct);
            lab.LogoStorageKey = stored.StorageKey;
        }
        else if (assetKind.Equals("stamp", StringComparison.OrdinalIgnoreCase))
        {
            if (!string.IsNullOrEmpty(lab.StampStorageKey))
                await storage.DeleteAsync(lab.StampStorageKey, ct);
            lab.StampStorageKey = stored.StorageKey;
        }
        else
        {
            throw new DomainRuleException("Asset kind must be 'logo' or 'stamp'.");
        }

        await db.SaveChangesAsync(ct);
        return Map(lab);
    }

    public async Task<LabProfileDto> DeleteBrandAssetAsync(string assetKind, CancellationToken ct = default)
    {
        var tenantId = tenantContext.GetRequiredTenantId();
        var lab = await db.Laboratories.FirstOrDefaultAsync(l => l.Id == tenantId, ct)
                  ?? throw new NotFoundException(nameof(Laboratory), tenantId);

        if (assetKind.Equals("logo", StringComparison.OrdinalIgnoreCase) && !string.IsNullOrEmpty(lab.LogoStorageKey))
        {
            await storage.DeleteAsync(lab.LogoStorageKey, ct);
            lab.LogoStorageKey = null;
        }
        else if (assetKind.Equals("stamp", StringComparison.OrdinalIgnoreCase) && !string.IsNullOrEmpty(lab.StampStorageKey))
        {
            await storage.DeleteAsync(lab.StampStorageKey, ct);
            lab.StampStorageKey = null;
        }

        await db.SaveChangesAsync(ct);
        return Map(lab);
    }

    public async Task<(Stream Content, string ContentType)?> OpenBrandAssetAsync(string assetKind, CancellationToken ct = default)
    {
        var tenantId = tenantContext.GetRequiredTenantId();
        var lab = await db.Laboratories.AsNoTracking().FirstOrDefaultAsync(l => l.Id == tenantId, ct);
        if (lab is null) return null;

        var key = assetKind.Equals("logo", StringComparison.OrdinalIgnoreCase) ? lab.LogoStorageKey
            : assetKind.Equals("stamp", StringComparison.OrdinalIgnoreCase) ? lab.StampStorageKey
            : null;
        if (string.IsNullOrWhiteSpace(key) || !await storage.ExistsAsync(key, ct))
            return null;

        var ext = Path.GetExtension(key).ToLowerInvariant();
        var contentType = ext switch
        {
            ".png" => "image/png",
            ".webp" => "image/webp",
            _ => "image/jpeg",
        };
        return (await storage.OpenReadAsync(key, ct), contentType);
    }

    public static LabProfileDto Map(Laboratory lab) => new(
        lab.Id,
        lab.Slug,
        lab.NameAr,
        lab.NameEn,
        lab.TaglineAr,
        lab.TaglineEn,
        !string.IsNullOrWhiteSpace(lab.LogoStorageKey),
        !string.IsNullOrWhiteSpace(lab.StampStorageKey),
        lab.Governorate,
        lab.City,
        lab.Address,
        lab.PhonePrimary,
        lab.PhoneSecondary,
        lab.WhatsApp,
        lab.Email,
        lab.Website,
        lab.TaxRegistrationNumber,
        lab.CommercialRegister,
        lab.EtaActivityCode,
        lab.EtaBranchCode,
        lab.DefaultVatRate,
        lab.CurrencyCode,
        lab.InvoicePrefix,
        lab.CasePrefix,
        lab.InvoiceFooterAr,
        lab.InvoiceFooterEn,
        DeserializeOrDefault<List<PaymentInstructionItem>>(lab.PaymentInstructionsJson, []),
        DeserializeOrDefault<List<CustomInvoiceField>>(lab.CustomInvoiceFieldsJson, []),
        DeserializeOrDefault(lab.InvoiceDisplayOptionsJson, new InvoiceDisplayOptions()));

    private static T DeserializeOrDefault<T>(string? json, T fallback)
    {
        if (string.IsNullOrWhiteSpace(json)) return fallback;
        try { return JsonSerializer.Deserialize<T>(json, JsonOpts) ?? fallback; }
        catch { return fallback; }
    }
}
