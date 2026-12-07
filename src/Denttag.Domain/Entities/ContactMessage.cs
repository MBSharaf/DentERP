using System.Text.RegularExpressions;
using Denttag.Domain.Exceptions;

namespace Denttag.Domain.Entities;

/// <summary>
/// A message sent from the public "Contact us" form. Platform-level (not tenant data):
/// the sender may not have an account yet.
/// </summary>
public sealed partial class ContactMessage
{
    public const int MaxNameLength = 120;
    public const int MaxEmailLength = 256;
    public const int MaxPhoneLength = 20;
    public const int MaxLabNameLength = 160;
    public const int MaxSubjectLength = 160;
    public const int MinMessageLength = 10;
    public const int MaxMessageLength = 4000;

    public Guid Id { get; private set; } = Guid.NewGuid();
    public string FullName { get; private set; } = string.Empty;
    public string? Email { get; private set; }
    public string? Phone { get; private set; }
    public string? LabName { get; private set; }
    public string? Subject { get; private set; }
    public string Message { get; private set; } = string.Empty;
    public bool IsRead { get; private set; }
    public DateTimeOffset? ReadAtUtc { get; private set; }
    public DateTimeOffset CreatedAtUtc { get; private set; } = DateTimeOffset.UtcNow;

    private ContactMessage() { }

    public static ContactMessage Create(
        string? fullName,
        string? email,
        string? phone,
        string? labName,
        string? subject,
        string? message)
    {
        var name = Clean(fullName);
        if (name is null)
            throw new DomainRuleException("Please enter your name.", "contact_name_required");
        if (name.Length > MaxNameLength)
            throw new DomainRuleException($"Name must be at most {MaxNameLength} characters.", "contact_name_too_long");

        var cleanEmail = Clean(email);
        var cleanPhone = Clean(phone);
        if (cleanEmail is null && cleanPhone is null)
            throw new DomainRuleException("Please enter an email or a phone number so we can reply.", "contact_channel_required");
        if (cleanEmail is not null && (cleanEmail.Length > MaxEmailLength || !EmailPattern().IsMatch(cleanEmail)))
            throw new DomainRuleException("Please enter a valid email address.", "contact_email_invalid");
        if (cleanPhone is not null && (cleanPhone.Length > MaxPhoneLength || !PhonePattern().IsMatch(cleanPhone)))
            throw new DomainRuleException("Please enter a valid phone number.", "contact_phone_invalid");

        var body = Clean(message);
        if (body is null || body.Length < MinMessageLength || body.Length > MaxMessageLength)
            throw new DomainRuleException(
                $"Message must be between {MinMessageLength} and {MaxMessageLength} characters.", "contact_message_length");

        return new ContactMessage
        {
            FullName = name,
            Email = cleanEmail,
            Phone = cleanPhone,
            LabName = Truncate(Clean(labName), MaxLabNameLength),
            Subject = Truncate(Clean(subject), MaxSubjectLength),
            Message = body,
        };
    }

    public void MarkRead(DateTimeOffset atUtc)
    {
        if (IsRead) return;
        IsRead = true;
        ReadAtUtc = atUtc;
    }

    private static string? Clean(string? value) =>
        string.IsNullOrWhiteSpace(value) ? null : value.Trim();

    private static string? Truncate(string? value, int max) =>
        value is null || value.Length <= max ? value : value[..max];

    // One "@", a dot in the domain, no spaces.
    // Matches: "ahmed@lab.eg". Rejects: "a@b", "not-an-email".
    [GeneratedRegex(@"^[^@\s]+@[^@\s]+\.[^@\s]+$")]
    private static partial Regex EmailPattern();

    // 7 to 15 digits, optional leading "+", spaces or dashes allowed between digits.
    // Matches: "01024549574", "+20 102 454 9574". Rejects: "12345", "phone-number".
    [GeneratedRegex(@"^\+?[0-9][0-9 \-]{5,18}[0-9]$")]
    private static partial Regex PhonePattern();
}
