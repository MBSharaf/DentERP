using Denttag.Application.Common;
using Denttag.Application.Contact;
using Denttag.Domain.Entities;
using Denttag.Domain.Exceptions;
using Denttag.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;

namespace Denttag.Infrastructure.Services;

public sealed class ContactMessageService(AppDbContext db, ILogger<ContactMessageService> logger) : IContactMessageService
{
    public async Task SubmitAsync(SubmitContactMessageRequest request, CancellationToken ct = default)
    {
        if (!string.IsNullOrWhiteSpace(request.Website))
        {
            // Honeypot hit: answer like a success so the bot learns nothing, but keep nothing.
            logger.LogInformation("Contact form honeypot triggered; message dropped.");
            return;
        }

        var message = ContactMessage.Create(
            request.FullName, request.Email, request.Phone, request.LabName, request.Subject, request.Message);
        db.ContactMessages.Add(message);
        await db.SaveChangesAsync(ct);
    }

    public async Task<PagedResult<ContactMessageDto>> ListAsync(PagedQuery query, bool unreadOnly, CancellationToken ct = default)
    {
        var q = db.ContactMessages.AsNoTracking();
        if (unreadOnly)
            q = q.Where(m => !m.IsRead);

        var total = await q.CountAsync(ct);
        var items = await q
            .OrderByDescending(m => m.CreatedAtUtc)
            .Skip(query.Skip)
            .Take(query.NormalizedPageSize)
            .Select(m => new ContactMessageDto(
                m.Id, m.FullName, m.Email, m.Phone, m.LabName, m.Subject, m.Message, m.IsRead, m.ReadAtUtc, m.CreatedAtUtc))
            .ToListAsync(ct);

        return PagedResult<ContactMessageDto>.Create(items, query.NormalizedPage, query.NormalizedPageSize, total);
    }

    public async Task MarkReadAsync(Guid id, CancellationToken ct = default)
    {
        var message = await db.ContactMessages.FirstOrDefaultAsync(m => m.Id == id, ct)
                      ?? throw new NotFoundException(nameof(ContactMessage), id);
        message.MarkRead(DateTimeOffset.UtcNow);
        await db.SaveChangesAsync(ct);
    }
}
