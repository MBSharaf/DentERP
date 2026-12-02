namespace DentERP.Application.LabProfile;

public sealed record CustomInvoiceField(string Key, string LabelAr, string LabelEn, string Value);

public sealed record PaymentInstructionItem(string Method, string Details);

public sealed record InvoiceDisplayOptions(
    bool ShowPatientName = true,
    bool ShowTeethFdi = true,
    bool ShowShade = true,
    bool ShowStamp = true,
    bool ShowPaymentInstructions = true,
    bool ShowQrCode = true);

public sealed record LabProfileDto(
    Guid Id,
    string Slug,
    string NameAr,
    string NameEn,
    string? TaglineAr,
    string? TaglineEn,
    bool HasLogo,
    bool HasStamp,
    string Governorate,
    string City,
    string Address,
    string PhonePrimary,
    string? PhoneSecondary,
    string? WhatsApp,
    string? Email,
    string? Website,
    string? TaxRegistrationNumber,
    string? CommercialRegister,
    string? EtaActivityCode,
    string EtaBranchCode,
    decimal DefaultVatRate,
    string CurrencyCode,
    string InvoicePrefix,
    string CasePrefix,
    string? InvoiceFooterAr,
    string? InvoiceFooterEn,
    IReadOnlyList<PaymentInstructionItem> PaymentInstructions,
    IReadOnlyList<CustomInvoiceField> CustomInvoiceFields,
    InvoiceDisplayOptions DisplayOptions);

public sealed record UpdateLabProfileRequest(
    string NameAr,
    string NameEn,
    string? TaglineAr,
    string? TaglineEn,
    string Governorate,
    string City,
    string Address,
    string PhonePrimary,
    string? PhoneSecondary,
    string? WhatsApp,
    string? Email,
    string? Website,
    string? TaxRegistrationNumber,
    string? CommercialRegister,
    string? EtaActivityCode,
    string EtaBranchCode,
    decimal DefaultVatRate,
    string InvoicePrefix,
    string CasePrefix,
    string? InvoiceFooterAr,
    string? InvoiceFooterEn,
    IReadOnlyList<PaymentInstructionItem> PaymentInstructions,
    IReadOnlyList<CustomInvoiceField> CustomInvoiceFields,
    InvoiceDisplayOptions DisplayOptions);

public interface ILabProfileService
{
    Task<LabProfileDto> GetProfileAsync(CancellationToken ct = default);
    Task<LabProfileDto> UpdateProfileAsync(UpdateLabProfileRequest request, CancellationToken ct = default);
    Task<LabProfileDto> UploadBrandAssetAsync(string assetKind, string fileName, Stream content, long length, CancellationToken ct = default);
    Task<LabProfileDto> DeleteBrandAssetAsync(string assetKind, CancellationToken ct = default);
    Task<(Stream Content, string ContentType)?> OpenBrandAssetAsync(string assetKind, CancellationToken ct = default);
}
