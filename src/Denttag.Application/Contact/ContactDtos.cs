using Denttag.Application.Common;

namespace Denttag.Application.Contact;

/// <summary>
/// Public "Contact us" form. <paramref name="Website"/> is a honeypot: real visitors never see it,
/// so a filled value marks a bot and the message is dropped silently.
/// </summary>
public sealed record SubmitContactMessageRequest(
    string? FullName,
    string? Email,
    string? Phone,
    string? LabName,
    string? Subject,
    string? Message,
    string? Website);

public sealed record ContactMessageDto(
    Guid Id,
    string FullName,
    string? Email,
    string? Phone,
    string? LabName,
    string? Subject,
    string Message,
    bool IsRead,
    DateTimeOffset? ReadAtUtc,
    DateTimeOffset CreatedAtUtc);

public interface IContactMessageService
{
    Task SubmitAsync(SubmitContactMessageRequest request, CancellationToken ct = default);

    Task<PagedResult<ContactMessageDto>> ListAsync(PagedQuery query, bool unreadOnly, CancellationToken ct = default);

    Task MarkReadAsync(Guid id, CancellationToken ct = default);
}
