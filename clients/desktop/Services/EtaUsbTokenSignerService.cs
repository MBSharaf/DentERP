using System.Security.Cryptography;
using System.Security.Cryptography.Pkcs;
using System.Security.Cryptography.X509Certificates;
using System.Text;
using DentERP.Application.Eta;
using DentERP.Client;

namespace DentERP.Desktop.Services;

/// <summary>
/// Windows USB e-Token CAdES-BES signer bridge for Egypt Tax Authority (ETA) v1.0.
/// Discovers Egypt Trust / MCDR signing certificates installed in the Windows CurrentUser\My store,
/// signs the canonical ETA string, and submits the Base64 detached CMS signature via DentERP.Api.
/// </summary>
public sealed class EtaUsbTokenSignerService
{
    private static readonly Oid Sha256Oid = new("2.16.840.1.101.3.4.2.1");

    public IReadOnlyList<X509Certificate2> ListSigningCertificates()
    {
        using var store = new X509Store(StoreName.My, StoreLocation.CurrentUser);
        store.Open(OpenFlags.ReadOnly | OpenFlags.OpenExistingOnly);
        return store.Certificates
            .OfType<X509Certificate2>()
            .Where(c => c.HasPrivateKey && c.NotAfter > DateTime.UtcNow)
            .OrderBy(c => c.Subject)
            .ToList();
    }

    public string SignCanonicalCadesBes(string canonicalString, X509Certificate2 certificate)
    {
        var utf8Bytes = Encoding.UTF8.GetBytes(canonicalString);
        var contentInfo = new ContentInfo(utf8Bytes);
        var signedCms = new SignedCms(contentInfo, detached: true);

        var signer = new CmsSigner(SubjectIdentifierType.IssuerAndSerialNumber, certificate)
        {
            DigestAlgorithm = Sha256Oid,
            IncludeOption = X509IncludeOption.EndCertOnly,
        };
        signer.SignedAttributes.Add(new Pkcs9SigningTime(DateTime.UtcNow));

        signedCms.ComputeSignature(signer, silent: false);
        return Convert.ToBase64String(signedCms.Encode());
    }

    public async Task<EtaDocumentDto> SignAndSubmitInvoiceAsync(
        DentErpApiClient api,
        Guid invoiceId,
        X509Certificate2? certificate = null,
        CancellationToken ct = default)
    {
        var prepared = await api.PrepareEtaCanonicalAsync(invoiceId, ct: ct);

        string signatureBase64;
        if (certificate is not null)
        {
            signatureBase64 = SignCanonicalCadesBes(prepared.CanonicalString, certificate);
        }
        else
        {
            // PreProd sandbox fallback when no physical Egypt Trust / MCDR USB token is plugged in
            signatureBase64 = Convert.ToBase64String(
                Encoding.UTF8.GetBytes($"DENTERP-DESKTOP-PREPROD:{prepared.CanonicalSha256Hex}"));
        }

        return await api.SubmitSignedEtaAsync(invoiceId, new SubmitSignedEtaRequest(signatureBase64, "I"), ct);
    }
}
