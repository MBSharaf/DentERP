using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using DentERP.Application.LabProfile;
using DentERP.Domain.Entities;

namespace DentERP.Infrastructure.Eta;

/// <summary>
/// Implements Egypt Tax Authority (ETA) canonical serialization (v1.0 &amp; e-Receipt v1.2),
/// SHA-256 hashing, Invoice v1.0 mapping, and e-Receipt v1.2 UUID chaining per official ETA SDK.
/// </summary>
public static class EtaCanonicalSerializer
{
    public static string Serialize(string json)
    {
        using var doc = JsonDocument.Parse(json);
        var sb = new StringBuilder(json.Length);
        SerializeElement(doc.RootElement, sb);
        return sb.ToString();
    }

    public static string ComputeSha256Hex(string canonicalString)
    {
        var bytes = Encoding.UTF8.GetBytes(canonicalString);
        var hash = SHA256.HashData(bytes);
        return Convert.ToHexString(hash).ToLowerInvariant();
    }

    /// <summary>Embeds the CAdES-BES signatures array into an already-built JSON document without reformatting existing numeric literals.</summary>
    public static string EmbedSignaturePreservingPayload(string unsignedDocumentJson, string signatureType, string signatureBase64)
    {
        var trimmed = unsignedDocumentJson.TrimEnd();
        if (!trimmed.EndsWith('}'))
            throw new InvalidOperationException("Unsigned ETA document JSON must end with '}'.");

        var escapedSig = JsonEncodedText.Encode(signatureBase64).ToString();
        var escapedType = JsonEncodedText.Encode(signatureType).ToString();
        return $"{trimmed[..^1]},\"signatures\":[{{\"signatureType\":\"{escapedType}\",\"value\":\"{escapedSig}\"}}]}}";
    }

    public static string BuildInvoiceV1Json(Invoice invoice, LabProfileDto lab, Doctor doctor, string documentType)
    {
        var docTypeCode = documentType is "I" or "C" or "D" ? documentType : "I";
        var issuedUtc = invoice.IssueDateUtc.ToUniversalTime().ToString("yyyy-MM-dd'T'HH:mm:ss'Z'", CultureInfo.InvariantCulture);

        var lineNodes = new JsonArray();
        decimal totalSales = 0m;
        decimal totalDiscount = 0m;
        decimal totalNet = 0m;
        decimal totalVat = 0m;
        decimal grandTotal = 0m;

        foreach (var line in invoice.Lines)
        {
            var qty = Round5(line.Quantity);
            var unitEgp = Round5(line.UnitPrice);
            var salesTotal = Round5(qty * unitEgp);
            var discAmount = Round5(line.DiscountAmount);
            var netTotal = Round5(salesTotal - discAmount);
            var vatAmount = Round5(netTotal * (line.VatRate / 100m));
            var lineTotal = Round5(netTotal + vatAmount);

            totalSales = Round5(totalSales + salesTotal);
            totalDiscount = Round5(totalDiscount + discAmount);
            totalNet = Round5(totalNet + netTotal);
            totalVat = Round5(totalVat + vatAmount);
            grandTotal = Round5(grandTotal + lineTotal);

            var taxableItems = new JsonArray();
            if (line.VatRate > 0m)
            {
                taxableItems.Add(new JsonObject
                {
                    ["taxType"] = "T1",
                    ["amount"] = vatAmount,
                    ["subType"] = "V009",
                    ["rate"] = Round5(line.VatRate),
                });
            }
            else
            {
                taxableItems.Add(new JsonObject
                {
                    ["taxType"] = "T1",
                    ["amount"] = 0.00000m,
                    ["subType"] = "V003",
                    ["rate"] = 0.00000m,
                });
            }

            lineNodes.Add(new JsonObject
            {
                ["description"] = string.IsNullOrWhiteSpace(line.DescriptionAr) ? line.DescriptionEn : line.DescriptionAr,
                ["itemType"] = "EGS",
                ["itemCode"] = string.IsNullOrWhiteSpace(line.EtaItemCodeSnapshot) ? "EG-DENT-001" : line.EtaItemCodeSnapshot,
                ["unitType"] = "EA",
                ["quantity"] = qty,
                ["internalCode"] = line.CaseNumberSnapshot,
                ["salesTotal"] = salesTotal,
                ["total"] = lineTotal,
                ["valueDifference"] = 0.00000m,
                ["totalTaxableFees"] = 0.00000m,
                ["netTotal"] = netTotal,
                ["itemsDiscount"] = 0.00000m,
                ["unitValue"] = new JsonObject
                {
                    ["currencySold"] = "EGP",
                    ["amountEGP"] = unitEgp,
                },
                ["discount"] = new JsonObject
                {
                    ["rate"] = salesTotal > 0m ? Round5((discAmount / salesTotal) * 100m) : 0.00000m,
                    ["amount"] = discAmount,
                },
                ["taxableItems"] = taxableItems,
            });
        }

        var taxTotals = new JsonArray
        {
            new JsonObject
            {
                ["taxType"] = "T1",
                ["amount"] = totalVat,
            },
        };

        var root = new JsonObject
        {
            ["issuer"] = new JsonObject
            {
                ["address"] = new JsonObject
                {
                    ["branchID"] = string.IsNullOrWhiteSpace(lab.EtaBranchCode) ? "0" : lab.EtaBranchCode,
                    ["country"] = "EG",
                    ["governate"] = string.IsNullOrWhiteSpace(lab.Governorate) ? "Cairo" : lab.Governorate,
                    ["regionCity"] = string.IsNullOrWhiteSpace(lab.City) ? "Cairo" : lab.City,
                    ["street"] = string.IsNullOrWhiteSpace(lab.Address) ? "Main St" : lab.Address,
                    ["buildingNumber"] = "1",
                },
                ["type"] = "B",
                ["id"] = string.IsNullOrWhiteSpace(lab.TaxRegistrationNumber) ? "000000000" : lab.TaxRegistrationNumber,
                ["name"] = lab.NameAr,
            },
            ["receiver"] = new JsonObject
            {
                ["address"] = new JsonObject
                {
                    ["country"] = "EG",
                    ["governate"] = "Cairo",
                    ["regionCity"] = "Cairo",
                    ["street"] = "Clinic",
                    ["buildingNumber"] = "1",
                },
                ["type"] = doctor.EtaReceiverType is "B" or "P" or "F" ? doctor.EtaReceiverType : "P",
                ["id"] = doctor.TaxRegistrationNumber ?? string.Empty,
                ["name"] = doctor.FullNameAr,
            },
            ["documentType"] = docTypeCode,
            ["documentTypeVersion"] = "1.0",
            ["dateTimeIssued"] = issuedUtc,
            ["taxpayerActivityCode"] = string.IsNullOrWhiteSpace(lab.EtaActivityCode) ? "8690" : lab.EtaActivityCode,
            ["internalId"] = invoice.InvoiceNumber,
            ["invoiceLines"] = lineNodes,
            ["totalDiscountAmount"] = totalDiscount,
            ["totalSalesAmount"] = totalSales,
            ["netAmount"] = totalNet,
            ["taxTotals"] = taxTotals,
            ["totalAmount"] = grandTotal,
            ["extraDiscountAmount"] = 0.00000m,
            ["totalItemsDiscountAmount"] = 0.00000m,
        };

        return root.ToJsonString(new JsonSerializerOptions { WriteIndented = false });
    }

    public static (string ReceiptJson, string ReceiptUuid, string QrPayload) BuildReceiptV12(
        Invoice invoice,
        LabProfileDto lab,
        Doctor doctor,
        string previousReceiptUuid,
        string posSerial,
        EtaEnvironment env)
    {
        var issuedUtc = invoice.IssueDateUtc.ToUniversalTime().ToString("yyyy-MM-dd'T'HH:mm:ss'Z'", CultureInfo.InvariantCulture);
        var rin = string.IsNullOrWhiteSpace(lab.TaxRegistrationNumber) ? "000000000" : lab.TaxRegistrationNumber;

        var items = new JsonArray();
        decimal totalSale = 0m, totalNet = 0m, totalVat = 0m, totalAmount = 0m;
        foreach (var line in invoice.Lines)
        {
            var qty = Round5(line.Quantity);
            var price = Round5(line.UnitPrice);
            var sale = Round5(qty * price);
            var net = Round5(sale - line.DiscountAmount);
            var vat = Round5(net * (line.VatRate / 100m));
            var tot = Round5(net + vat);
            totalSale = Round5(totalSale + sale);
            totalNet = Round5(totalNet + net);
            totalVat = Round5(totalVat + vat);
            totalAmount = Round5(totalAmount + tot);

            items.Add(new JsonObject
            {
                ["internalCode"] = line.CaseNumberSnapshot,
                ["description"] = line.DescriptionAr,
                ["itemType"] = "EGS",
                ["itemCode"] = string.IsNullOrWhiteSpace(line.EtaItemCodeSnapshot) ? "EG-DENT-001" : line.EtaItemCodeSnapshot,
                ["unitType"] = "EA",
                ["quantity"] = qty,
                ["unitPrice"] = price,
                ["netSale"] = net,
                ["totalSale"] = sale,
                ["total"] = tot,
                ["taxableItems"] = new JsonArray
                {
                    new JsonObject
                    {
                        ["taxType"] = "T1",
                        ["amount"] = vat,
                        ["subType"] = line.VatRate > 0m ? "V009" : "V003",
                        ["rate"] = Round5(line.VatRate),
                    },
                },
            });
        }

        var receipt = new JsonObject
        {
            ["header"] = new JsonObject
            {
                ["dateTimeIssued"] = issuedUtc,
                ["receiptNumber"] = invoice.InvoiceNumber,
                ["uuid"] = "",
                ["previousUUID"] = previousReceiptUuid ?? "",
                ["currency"] = "EGP",
                ["exchangeRate"] = 0,
            },
            ["documentType"] = new JsonObject
            {
                ["receiptType"] = "s",
                ["typeVersion"] = "1.2",
            },
            ["seller"] = new JsonObject
            {
                ["rin"] = rin,
                ["companyTradeName"] = lab.NameAr,
                ["branchCode"] = string.IsNullOrWhiteSpace(lab.EtaBranchCode) ? "0" : lab.EtaBranchCode,
                ["deviceSerialNumber"] = string.IsNullOrWhiteSpace(posSerial) ? "DENTERP-POS-01" : posSerial,
                ["activityCode"] = string.IsNullOrWhiteSpace(lab.EtaActivityCode) ? "8690" : lab.EtaActivityCode,
            },
            ["buyer"] = new JsonObject
            {
                ["type"] = "P",
                ["id"] = doctor.TaxRegistrationNumber ?? "",
                ["name"] = doctor.FullNameAr,
            },
            ["itemData"] = items,
            ["totalSales"] = totalSale,
            ["netAmount"] = totalNet,
            ["feesAmount"] = 0.0,
            ["totalAmount"] = totalAmount,
            ["taxTotals"] = new JsonArray
            {
                new JsonObject { ["taxType"] = "T1", ["amount"] = totalVat },
            },
            ["paymentMethod"] = "C",
            ["adjustment"] = 0.0,
        };

        var unsignedJson = receipt.ToJsonString(new JsonSerializerOptions { WriteIndented = false });
        var uuid = ComputeSha256Hex(Serialize(unsignedJson));
        ((JsonObject)receipt["header"]!)["uuid"] = uuid;
        var finalJson = receipt.ToJsonString(new JsonSerializerOptions { WriteIndented = false });

        var portal = env == EtaEnvironment.Production
            ? "https://invoicing.eta.gov.eg"
            : "https://preprod.invoicing.eta.gov.eg";
        var qr = $"{portal}/receipts/search/{uuid}/share/{issuedUtc}#Total:{totalAmount.ToString("0.00", CultureInfo.InvariantCulture)},IssuerRIN:{rin}";
        return (finalJson, uuid, qr);
    }

    private static decimal Round5(decimal value) => decimal.Round(value, 5, MidpointRounding.AwayFromZero);

    private static void SerializeElement(JsonElement e, StringBuilder sb)
    {
        switch (e.ValueKind)
        {
            case JsonValueKind.Object:
                foreach (var prop in e.EnumerateObject())
                {
                    var name = prop.Name.ToUpperInvariant();
                    if (prop.Value.ValueKind == JsonValueKind.Array)
                    {
                        sb.Append('"').Append(name).Append('"');
                        foreach (var item in prop.Value.EnumerateArray())
                        {
                            sb.Append('"').Append(name).Append('"');
                            SerializeElement(item, sb);
                        }
                    }
                    else
                    {
                        sb.Append('"').Append(name).Append('"');
                        SerializeElement(prop.Value, sb);
                    }
                }
                break;

            case JsonValueKind.String:
                sb.Append('"').Append(e.GetString()).Append('"');
                break;

            case JsonValueKind.Null:
                sb.Append("\"\"");
                break;

            default:
                sb.Append('"').Append(e.GetRawText()).Append('"');
                break;
        }
    }
}
