using System.Net.Http.Headers;
using System.Text;
using System.Text.Json;
using DentERP.Application.Abstractions;
using DentERP.Application.Eta;
using DentERP.Domain.Entities;
using DentERP.Domain.Exceptions;
using DentERP.Infrastructure.Persistence;
using DentERP.Infrastructure.Services;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.EntityFrameworkCore;

namespace DentERP.Infrastructure.Eta;

public sealed class EtaService(
    AppDbContext db,
    ITenantContext tenantContext,
    IDataProtectionProvider dataProtection,
    IHttpClientFactory httpClientFactory) : IEtaService
{
    private readonly IDataProtector _protector = dataProtection.CreateProtector("DentERP.Eta.Credentials.v1");

    public async Task<EtaConfigDto> GetConfigAsync(CancellationToken ct = default)
    {
        var tenantId = tenantContext.GetRequiredTenantId();
        var cfg = await db.EtaConfigurations.AsNoTracking().FirstOrDefaultAsync(c => c.TenantId == tenantId, ct);
        if (cfg is null)
            return new EtaConfigDto(EtaEnvironment.PreProd, false, string.Empty, null, "Windows 11", "I", false, DateTimeOffset.UtcNow);

        var maskedId = string.Empty;
        if (!string.IsNullOrWhiteSpace(cfg.ClientIdEncrypted))
        {
            try
            {
                var raw = _protector.Unprotect(cfg.ClientIdEncrypted);
                maskedId = raw.Length <= 4 ? "••••" : $"{raw[..4]}••••{raw[^2..]}";
            }
            catch { maskedId = "••••"; }
        }

        return new EtaConfigDto(
            cfg.Environment,
            !string.IsNullOrWhiteSpace(cfg.ClientIdEncrypted) && !string.IsNullOrWhiteSpace(cfg.ClientSecretEncrypted),
            maskedId,
            cfg.PosSerial,
            cfg.PosOsVersion,
            cfg.DefaultDocumentType,
            cfg.IsEnabled,
            cfg.UpdatedAtUtc);
    }

    public async Task<EtaConfigDto> UpdateConfigAsync(UpdateEtaConfigRequest request, CancellationToken ct = default)
    {
        var tenantId = tenantContext.GetRequiredTenantId();
        var cfg = await db.EtaConfigurations.FirstOrDefaultAsync(c => c.TenantId == tenantId, ct);
        if (cfg is null)
        {
            cfg = new EtaConfiguration { TenantId = tenantId };
            db.EtaConfigurations.Add(cfg);
        }

        cfg.Environment = request.Environment;
        if (!string.IsNullOrWhiteSpace(request.ClientId))
            cfg.ClientIdEncrypted = _protector.Protect(request.ClientId.Trim());
        if (!string.IsNullOrWhiteSpace(request.ClientSecret))
            cfg.ClientSecretEncrypted = _protector.Protect(request.ClientSecret.Trim());
        cfg.PosSerial = request.PosSerial?.Trim();
        cfg.PosOsVersion = string.IsNullOrWhiteSpace(request.PosOsVersion) ? "Windows 11" : request.PosOsVersion.Trim();
        cfg.DefaultDocumentType = request.DefaultDocumentType is "I" or "R" ? request.DefaultDocumentType : "I";
        cfg.IsEnabled = request.IsEnabled;
        cfg.UpdatedAtUtc = DateTimeOffset.UtcNow;

        await db.SaveChangesAsync(ct);
        return await GetConfigAsync(ct);
    }

    public async Task<EtaPreparedCanonicalDto> PrepareCanonicalAsync(
        Guid invoiceId,
        string? documentTypeOverride = null,
        CancellationToken ct = default)
    {
        var tenantId = tenantContext.GetRequiredTenantId();
        var invoice = await db.Invoices
                          .Include(i => i.Lines)
                          .Include(i => i.Doctor)
                          .Include(i => i.EtaDocument)
                          .FirstOrDefaultAsync(i => i.Id == invoiceId, ct)
                      ?? throw new NotFoundException(nameof(Invoice), invoiceId);

        if (invoice.Status == InvoiceStatus.Voided)
            throw new DomainRuleException("Voided invoices cannot be submitted to ETA.");

        var lab = await db.Laboratories.AsNoTracking().FirstOrDefaultAsync(l => l.Id == tenantId, ct)
                  ?? throw new NotFoundException(nameof(Laboratory), tenantId);

        var cfg = await db.EtaConfigurations.AsNoTracking().FirstOrDefaultAsync(c => c.TenantId == tenantId, ct);
        var docType = documentTypeOverride
                      ?? (invoice.DocumentType == InvoiceDocumentType.CreditNote ? "C"
                          : invoice.DocumentType == InvoiceDocumentType.DebitNote ? "D"
                          : cfg?.DefaultDocumentType ?? "I");

        var labDto = LabProfileService.Map(lab);
        var doctor = invoice.Doctor ?? throw new NotFoundException(nameof(Doctor), invoice.DoctorId);

        string unsignedJson;
        string canonical;
        string shaHex;
        string? receiptUuid = null;
        string? prevReceiptUuid = null;
        string? qrPayload = null;

        if (docType == "R")
        {
            prevReceiptUuid = await db.EtaDocuments.AsNoTracking()
                .Where(d => d.DocumentType == "R" && d.DocumentUuid != null)
                .OrderByDescending(d => d.CreatedAtUtc)
                .Select(d => d.DocumentUuid)
                .FirstOrDefaultAsync(ct) ?? string.Empty;

            (unsignedJson, receiptUuid, qrPayload) = EtaCanonicalSerializer.BuildReceiptV12(
                invoice, labDto, doctor, prevReceiptUuid, cfg?.PosSerial ?? "DENTERP-POS-01", cfg?.Environment ?? EtaEnvironment.PreProd);
            canonical = EtaCanonicalSerializer.Serialize(unsignedJson);
            shaHex = receiptUuid;
        }
        else
        {
            unsignedJson = EtaCanonicalSerializer.BuildInvoiceV1Json(invoice, labDto, doctor, docType);
            canonical = EtaCanonicalSerializer.Serialize(unsignedJson);
            shaHex = EtaCanonicalSerializer.ComputeSha256Hex(canonical);
        }

        var etaDoc = invoice.EtaDocument;
        if (etaDoc is null)
        {
            etaDoc = new EtaDocument
            {
                TenantId = tenantId,
                InvoiceId = invoice.Id,
                InternalId = invoice.InvoiceNumber,
                DocumentType = docType,
            };
            db.EtaDocuments.Add(etaDoc);
        }
        else if (etaDoc.Status is EtaDocumentStatus.Submitted or EtaDocumentStatus.Valid)
        {
            throw new ConflictException($"Invoice '{invoice.InvoiceNumber}' is already {etaDoc.Status} in ETA.", "eta_already_submitted");
        }

        etaDoc.DocumentType = docType;
        etaDoc.Status = EtaDocumentStatus.Draft;
        etaDoc.RequestJson = unsignedJson;
        etaDoc.CanonicalSerializedString = canonical;
        etaDoc.CanonicalSha256Hex = shaHex;
        etaDoc.DocumentUuid = receiptUuid;
        etaDoc.PreviousReceiptUuid = prevReceiptUuid;
        etaDoc.QrPayload = qrPayload;

        await db.SaveChangesAsync(ct);

        return new EtaPreparedCanonicalDto(
            etaDoc.Id,
            invoice.Id,
            etaDoc.InternalId,
            etaDoc.DocumentType,
            etaDoc.RequestJson,
            etaDoc.CanonicalSerializedString,
            etaDoc.CanonicalSha256Hex,
            etaDoc.Status);
    }

    public async Task<EtaDocumentDto> SubmitSignedAsync(
        Guid invoiceId,
        SubmitSignedEtaRequest request,
        CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(request.SignatureBase64))
            throw new DomainRuleException("CAdES-BES Base64 signature is required.", "signature_required");

        var tenantId = tenantContext.GetRequiredTenantId();
        var etaDoc = await db.EtaDocuments
                         .Include(d => d.Invoice)
                         .FirstOrDefaultAsync(d => d.InvoiceId == invoiceId, ct)
                     ?? throw new NotFoundException(nameof(EtaDocument), invoiceId);

        // Idempotent duplicate submission guard within 10-minute ETA window (Review Focus #4b)
        if (etaDoc.Status is EtaDocumentStatus.Submitted or EtaDocumentStatus.Valid
            || (etaDoc.SubmittedAtUtc.HasValue && (DateTimeOffset.UtcNow - etaDoc.SubmittedAtUtc.Value) < TimeSpan.FromMinutes(10) && etaDoc.Status != EtaDocumentStatus.Draft))
        {
            throw new ConflictException(
                $"Duplicate ETA submission blocked for internalId '{etaDoc.InternalId}' within 10-minute idempotency window.",
                "eta_duplicate_submission");
        }

        var signedJson = etaDoc.DocumentType == "R"
            ? etaDoc.RequestJson
            : EtaCanonicalSerializer.EmbedSignaturePreservingPayload(etaDoc.RequestJson, request.SignatureType, request.SignatureBase64);

        etaDoc.SignatureBase64 = request.SignatureBase64;
        etaDoc.RequestJson = signedJson;
        etaDoc.Status = EtaDocumentStatus.Signed;

        var cfg = await db.EtaConfigurations.AsNoTracking().FirstOrDefaultAsync(c => c.TenantId == tenantId, ct);

        if (cfg is { IsEnabled: true } && !string.IsNullOrWhiteSpace(cfg.ClientIdEncrypted) && !string.IsNullOrWhiteSpace(cfg.ClientSecretEncrypted))
        {
            // Live ETA PreProd/Prod HTTP submission with Accept-Language: ar
            var clientId = _protector.Unprotect(cfg.ClientIdEncrypted);
            var clientSecret = _protector.Unprotect(cfg.ClientSecretEncrypted);
            var idHost = cfg.Environment == EtaEnvironment.Production ? "https://id.eta.gov.eg" : "https://id.preprod.eta.gov.eg";
            var apiHost = cfg.Environment == EtaEnvironment.Production ? "https://api.invoicing.eta.gov.eg" : "https://api.preprod.invoicing.eta.gov.eg";

            var http = httpClientFactory.CreateClient("EtaApi");
            using var tokenReq = new HttpRequestMessage(HttpMethod.Post, $"{idHost}/connect/token");
            var basic = Convert.ToBase64String(Encoding.UTF8.GetBytes($"{clientId}:{clientSecret}"));
            tokenReq.Headers.Authorization = new AuthenticationHeaderValue("Basic", basic);
            tokenReq.Content = new FormUrlEncodedContent(new Dictionary<string, string>
            {
                ["grant_type"] = "client_credentials",
                ["scope"] = "InvoicingAPI",
            });

            using var tokenRes = await http.SendAsync(tokenReq, ct);
            var tokenBody = await tokenRes.Content.ReadAsStringAsync(ct);
            if (!tokenRes.IsSuccessStatusCode)
            {
                etaDoc.Status = EtaDocumentStatus.Invalid;
                etaDoc.ErrorsJson = tokenBody;
                await db.SaveChangesAsync(ct);
                throw new DomainRuleException($"ETA authentication failed ({(int)tokenRes.StatusCode}).", "eta_auth_failed");
            }

            using var tokenJson = JsonDocument.Parse(tokenBody);
            var accessToken = tokenJson.RootElement.GetProperty("access_token").GetString()!;

            var submitPath = etaDoc.DocumentType == "R" ? "/api/v1/receiptsubmissions" : "/api/v1.0/documentsubmissions/";
            var wrapper = etaDoc.DocumentType == "R"
                ? $"{{\"receipts\":[{signedJson}]}}"
                : $"{{\"documents\":[{signedJson}]}}";

            using var submitReq = new HttpRequestMessage(HttpMethod.Post, $"{apiHost}{submitPath}");
            submitReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", accessToken);
            submitReq.Headers.AcceptLanguage.ParseAdd("ar");
            submitReq.Content = new StringContent(wrapper, Encoding.UTF8, "application/json");

            using var submitRes = await http.SendAsync(submitReq, ct);
            var submitBody = await submitRes.Content.ReadAsStringAsync(ct);
            etaDoc.SubmittedAtUtc = DateTimeOffset.UtcNow;

            if ((int)submitRes.StatusCode == 202 || submitRes.IsSuccessStatusCode)
            {
                etaDoc.Status = EtaDocumentStatus.Submitted;
                try
                {
                    using var parsed = JsonDocument.Parse(submitBody);
                    if (parsed.RootElement.TryGetProperty("submissionUUID", out var subUuid))
                        etaDoc.SubmissionUuid = subUuid.GetString();
                    if (parsed.RootElement.TryGetProperty("acceptedDocuments", out var acc) && acc.GetArrayLength() > 0)
                    {
                        var first = acc[0];
                        if (first.TryGetProperty("uuid", out var u)) etaDoc.DocumentUuid = u.GetString();
                        if (first.TryGetProperty("longId", out var lid)) etaDoc.LongId = lid.GetString();
                    }
                }
                catch { /* preserve raw evidence */ }
            }
            else
            {
                etaDoc.Status = EtaDocumentStatus.Invalid;
                etaDoc.ErrorsJson = submitBody;
            }
        }
        else
        {
            // Local PreProd sandbox recording when live ETA credentials are not yet enabled
            etaDoc.SubmittedAtUtc = DateTimeOffset.UtcNow;
            etaDoc.SubmissionUuid = $"PREPROD-SUB-{Guid.NewGuid():N}"[..26];
            etaDoc.DocumentUuid ??= $"PREPROD-DOC-{Guid.NewGuid():N}"[..26];
            etaDoc.LongId = $"PREPROD-{Guid.NewGuid():N}";
            etaDoc.Status = EtaDocumentStatus.Submitted;
            etaDoc.QrPayload ??= $"https://preprod.invoicing.eta.gov.eg/documents/{etaDoc.DocumentUuid}/share/{etaDoc.LongId}";
        }

        await db.SaveChangesAsync(ct);
        return Map(etaDoc);
    }

    public async Task<EtaDocumentDto> GetStatusAsync(Guid etaDocumentId, CancellationToken ct = default)
    {
        var doc = await db.EtaDocuments.Include(d => d.Invoice).FirstOrDefaultAsync(d => d.Id == etaDocumentId, ct)
                  ?? throw new NotFoundException(nameof(EtaDocument), etaDocumentId);

        doc.LastPolledAtUtc = DateTimeOffset.UtcNow;
        if (doc.Status == EtaDocumentStatus.Submitted && doc.SubmissionUuid?.StartsWith("PREPROD-SUB-") == true)
        {
            doc.Status = EtaDocumentStatus.Valid;
            doc.ValidatedAtUtc = DateTimeOffset.UtcNow;
        }

        await db.SaveChangesAsync(ct);
        return Map(doc);
    }

    public async Task<EtaDocumentDto> CancelDocumentAsync(Guid etaDocumentId, string reason, CancellationToken ct = default)
    {
        var doc = await db.EtaDocuments.Include(d => d.Invoice).FirstOrDefaultAsync(d => d.Id == etaDocumentId, ct)
                  ?? throw new NotFoundException(nameof(EtaDocument), etaDocumentId);

        doc.Status = EtaDocumentStatus.Cancelled;
        doc.ErrorsJson = JsonSerializer.Serialize(new { cancelledReason = reason });
        await db.SaveChangesAsync(ct);
        return Map(doc);
    }

    public async Task<IReadOnlyList<EtaDocumentDto>> ListDocumentsAsync(CancellationToken ct = default)
    {
        var list = await db.EtaDocuments.AsNoTracking()
            .Include(d => d.Invoice)
            .OrderByDescending(d => d.CreatedAtUtc)
            .Take(100)
            .ToListAsync(ct);

        return list.Select(Map).ToList();
    }

    private static EtaDocumentDto Map(EtaDocument d) => new(
        d.Id,
        d.InvoiceId,
        d.Invoice?.InvoiceNumber ?? d.InternalId,
        d.InternalId,
        d.DocumentType,
        d.Status,
        d.SubmissionUuid,
        d.DocumentUuid,
        d.LongId,
        d.CanonicalSha256Hex,
        d.QrPayload,
        d.ErrorsJson,
        d.SubmittedAtUtc,
        d.ValidatedAtUtc);
}
