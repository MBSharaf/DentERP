using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Denttag.Application.Payments;

namespace Denttag.Integration.Tests;

/// <summary>
/// The sample transaction from Paymob's "HMAC Transaction Callback" docs:
/// https://developers.paymob.com/paymob-docs/developers/webhook-callbacks-and-hmac/hmac/hmac-transaction-callback
/// </summary>
public sealed class PaymobSignatureTests
{
    private const string Secret = "test-hmac-secret";

    private const string DocsConcatenation =
        "1000002024-06-13T11:33:44.592345EGPfalsefalse1920364654097558truefalsefalsefalsetruefalse217503754302852false2346MasterCardcardtrue";

    private const string SampleCallback = """
        {
          "type": "TRANSACTION",
          "obj": {
            "id": 192036465,
            "pending": false,
            "amount_cents": 100000,
            "success": true,
            "is_auth": false,
            "is_capture": false,
            "is_standalone_payment": true,
            "is_voided": false,
            "is_refunded": false,
            "is_3d_secure": true,
            "integration_id": 4097558,
            "has_parent_transaction": false,
            "order": { "id": 217503754, "merchant_order_id": "c0ffee00-0000-0000-0000-000000000001" },
            "created_at": "2024-06-13T11:33:44.592345",
            "currency": "EGP",
            "source_data": { "pan": "2346", "type": "card", "sub_type": "MasterCard" },
            "error_occured": false,
            "owner": 302852
          }
        }
        """;

    [Fact]
    public void Concatenation_MatchesThePaymobDocsExample()
    {
        using var doc = JsonDocument.Parse(SampleCallback);

        Assert.Equal(DocsConcatenation, PaymobSignature.ConcatenateTransaction(doc.RootElement.GetProperty("obj")));
    }

    [Fact]
    public void Verify_AcceptsAnHmacSha512OfTheConcatenation_AndRejectsAnythingElse()
    {
        using var doc = JsonDocument.Parse(SampleCallback);
        var obj = doc.RootElement.GetProperty("obj");
        var expected = Convert.ToHexStringLower(
            HMACSHA512.HashData(Encoding.UTF8.GetBytes(Secret), Encoding.UTF8.GetBytes(DocsConcatenation)));

        Assert.True(PaymobSignature.VerifyTransaction(obj, expected, Secret));
        Assert.True(PaymobSignature.VerifyTransaction(obj, expected.ToUpperInvariant(), Secret));
        Assert.False(PaymobSignature.VerifyTransaction(obj, expected, "another-secret"));
        Assert.False(PaymobSignature.VerifyTransaction(obj, null, Secret));
        Assert.False(PaymobSignature.VerifyTransaction(obj, "abc", Secret));
    }
}
