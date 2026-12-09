using System.Net;
using Denttag.Application.Abstractions;

namespace Denttag.Infrastructure.Email;

/// <summary>Bilingual (Arabic first) bodies for account emails.</summary>
public static class AuthEmails
{
    public static EmailMessage Verification(string to, string fullName, string link) => Build(
        to,
        "أكّد بريدك الإلكتروني · Confirm your email — دنت تاج",
        $"أهلاً {fullName}،\nاضغط على الرابط ده عشان تأكد بريدك الإلكتروني في دنت تاج:",
        $"Hi {fullName}, open this link to confirm your Denttag email:",
        link,
        "لو مش انت اللي سجلت، تجاهل الرسالة دي. · If you did not sign up, ignore this email.",
        actionLabel: "تأكيد البريد · Confirm email");

    public static EmailMessage PasswordResetCode(string to, string fullName, string code, int validMinutes) => Build(
        to,
        "كود استعادة كلمة المرور · Password reset code — دنت تاج",
        $"أهلاً {fullName}،\nكود استعادة كلمة المرور بتاعك صالح {validMinutes} دقيقة ولمرة واحدة:",
        $"Hi {fullName}, your password reset code (valid {validMinutes} minutes, single use):",
        code,
        "لو مش انت اللي طلبت الكود، تجاهل الرسالة دي وكلمة المرور هتفضل زي ما هي. · If you did not ask for this, ignore it.",
        actionLabel: null);

    private static EmailMessage Build(string to, string subject, string arIntro, string enIntro, string payload, string footer, string? actionLabel)
    {
        var text = $"{arIntro}\n{enIntro}\n\n{payload}\n\n{footer}";
        var safePayload = WebUtility.HtmlEncode(payload);
        var payloadHtml = actionLabel is null
            ? $"<p style=\"font:700 30px/1.2 monospace;letter-spacing:8px;color:#303841;margin:24px 0\">{safePayload}</p>"
            : $"<p style=\"margin:24px 0\"><a href=\"{safePayload}\" style=\"background:#FF5722;color:#fff;padding:12px 22px;border-radius:12px;text-decoration:none;font-weight:700\">{WebUtility.HtmlEncode(actionLabel)}</a></p>"
              + $"<p style=\"font-size:12px;color:#6b7280;word-break:break-all\">{safePayload}</p>";
        var html =
            "<div dir=\"rtl\" style=\"font-family:Tahoma,Arial,sans-serif;max-width:520px;margin:auto;padding:24px;color:#303841\">"
            + "<p style=\"font-size:20px;font-weight:700;margin:0 0 16px\">دنت <span style=\"color:#FF5722\">تاج</span></p>"
            + $"<p style=\"white-space:pre-line\">{WebUtility.HtmlEncode(arIntro)}</p>"
            + $"<p dir=\"ltr\" style=\"text-align:left;color:#6b7280\">{WebUtility.HtmlEncode(enIntro)}</p>"
            + payloadHtml
            + $"<p style=\"font-size:12px;color:#6b7280\">{WebUtility.HtmlEncode(footer)}</p></div>";
        return new EmailMessage(to, subject, html, text);
    }
}
