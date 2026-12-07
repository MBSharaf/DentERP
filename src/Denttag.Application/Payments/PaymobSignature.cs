using System.Security.Cryptography;
using System.Text;
using System.Text.Json;

namespace Denttag.Application.Payments;

/// <summary>
/// Verifies Paymob's "Transaction Processed" callback HMAC: HMAC-SHA512 (hex) of these fields of
/// <c>obj</c>, concatenated in this exact order, keyed with the account's HMAC secret.
/// See https://developers.paymob.com/paymob-docs/developers/webhook-callbacks-and-hmac/hmac/hmac-transaction-callback
/// </summary>
public static class PaymobSignature
{
    private static readonly string[] TransactionFields =
    [
        "amount_cents",
        "created_at",
        "currency",
        "error_occured",
        "has_parent_transaction",
        "id",
        "integration_id",
        "is_3d_secure",
        "is_auth",
        "is_capture",
        "is_refunded",
        "is_standalone_payment",
        "is_voided",
        "order.id",
        "owner",
        "pending",
        "source_data.pan",
        "source_data.sub_type",
        "source_data.type",
        "success",
    ];

    public static string ConcatenateTransaction(JsonElement obj)
    {
        var builder = new StringBuilder();
        foreach (var path in TransactionFields)
            builder.Append(ValueAt(obj, path));
        return builder.ToString();
    }

    public static string ComputeTransaction(JsonElement obj, string secret) =>
        Convert.ToHexStringLower(HMACSHA512.HashData(
            Encoding.UTF8.GetBytes(secret),
            Encoding.UTF8.GetBytes(ConcatenateTransaction(obj))));

    public static bool VerifyTransaction(JsonElement obj, string? hmac, string secret)
    {
        if (string.IsNullOrWhiteSpace(hmac) || string.IsNullOrEmpty(secret))
            return false;

        var expected = Encoding.ASCII.GetBytes(ComputeTransaction(obj, secret));
        var received = Encoding.ASCII.GetBytes(hmac.Trim().ToLowerInvariant());
        return CryptographicOperations.FixedTimeEquals(expected, received);
    }

    private static string ValueAt(JsonElement obj, string path)
    {
        var current = obj;
        foreach (var part in path.Split('.'))
        {
            if (current.ValueKind != JsonValueKind.Object || !current.TryGetProperty(part, out current))
                return string.Empty;
        }

        return current.ValueKind switch
        {
            JsonValueKind.True => "true",
            JsonValueKind.False => "false",
            JsonValueKind.String => current.GetString() ?? string.Empty,
            JsonValueKind.Number => current.GetRawText(),
            JsonValueKind.Null or JsonValueKind.Undefined => string.Empty,
            _ => current.GetRawText(),
        };
    }
}
