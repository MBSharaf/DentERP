using DentERP.Domain.Entities;

namespace DentERP.Application.Eta;

public sealed record EtaConfigDto(
    EtaEnvironment Environment,
    bool HasCredentials,
    string MaskedClientId,
    string? PosSerial,
    string? PosOsVersion,
    string DefaultDocumentType,
    bool IsEnabled,
    DateTimeOffset UpdatedAtUtc);

public sealed record UpdateEtaConfigRequest(
    EtaEnvironment Environment,
    string? ClientId,
    string? ClientSecret,
    string? PosSerial,
    string? PosOsVersion,
    string DefaultDocumentType,
    bool IsEnabled);

public sealed record EtaPreparedCanonicalDto(
    Guid EtaDocumentId,
    Guid InvoiceId,
    string InternalId,
    string DocumentType,
    string UnsignedDocumentJson,
    string CanonicalString,
    string CanonicalSha256Hex,
    EtaDocumentStatus Status);

public sealed record SubmitSignedEtaRequest(
    string SignatureBase64,
    string SignatureType = "I");

public sealed record EtaDocumentDto(
    Guid Id,
    Guid InvoiceId,
    string InvoiceNumber,
    string InternalId,
    string DocumentType,
    EtaDocumentStatus Status,
    string? SubmissionUuid,
    string? DocumentUuid,
    string? LongId,
    string CanonicalSha256Hex,
    string? QrPayload,
    string? ErrorsJson,
    DateTimeOffset? SubmittedAtUtc,
    DateTimeOffset? ValidatedAtUtc);

public interface IEtaService
{
    Task<EtaConfigDto> GetConfigAsync(CancellationToken ct = default);
    Task<EtaConfigDto> UpdateConfigAsync(UpdateEtaConfigRequest request, CancellationToken ct = default);
    Task<EtaPreparedCanonicalDto> PrepareCanonicalAsync(Guid invoiceId, string? documentTypeOverride = null, CancellationToken ct = default);
    Task<EtaDocumentDto> SubmitSignedAsync(Guid invoiceId, SubmitSignedEtaRequest request, CancellationToken ct = default);
    Task<EtaDocumentDto> GetStatusAsync(Guid etaDocumentId, CancellationToken ct = default);
    Task<EtaDocumentDto> CancelDocumentAsync(Guid etaDocumentId, string reason, CancellationToken ct = default);
    Task<IReadOnlyList<EtaDocumentDto>> ListDocumentsAsync(CancellationToken ct = default);
}
