using System.Text.Json;
using Denttag.Application.Abstractions;
using Denttag.Application.Cases;
using Denttag.Application.Common;
using Denttag.Application.Doctors;
using Denttag.Application.Platform;
using Denttag.Domain.Entities;
using Denttag.Domain.Enums;
using Denttag.Domain.Exceptions;
using Denttag.Domain.Rules;
using Denttag.Infrastructure.Identity;
using Denttag.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace Denttag.Infrastructure.Services;

// Try-ins: sending a case to the clinic and taking it back.
public sealed partial class CaseService
{
    public async Task<TryInDashboardDto> ListTryInsAsync(TryInFilterQuery query, CancellationToken ct = default)
    {
        var baseQ = db.DentalCases.AsNoTracking()
            .Where(c => (c.HasTryIn || c.IsMockup || c.TryInLogs.Any()) && c.Status != CaseStatus.Cancelled);

        var userScope = await ResolveCurrentUserScopeAsync(ct);
        if (userScope is not null && userScope.RestrictToOwnCases)
            baseQ = baseQ.Where(c => c.Stages.Any(s => s.AssignedTechnicianId == userScope.UserId));

        var totalAll = await baseQ.CountAsync(ct);
        var outCount = await baseQ.CountAsync(c => c.TryInStatus == TryInStatus.SentForTryIn, ct);
        var returnedCount = await baseQ.CountAsync(c => c.TryInStatus == TryInStatus.ReturnedFromTryIn, ct);
        var approvedCount = await baseQ.CountAsync(c => c.TryInStatus == TryInStatus.ApprovedAfterTryIn, ct);

        var q = baseQ;
        if (query.Status.HasValue)
            q = q.Where(c => c.TryInStatus == query.Status.Value);
        if (query.FromDate.HasValue)
            q = q.Where(c => (c.TryInSentAtUtc ?? c.CreatedAtUtc) >= query.FromDate.Value);
        if (query.ToDate.HasValue)
            q = q.Where(c => (c.TryInSentAtUtc ?? c.CreatedAtUtc) <= query.ToDate.Value);
        if (!string.IsNullOrWhiteSpace(query.Q))
        {
            var term = query.Q.Trim();
            q = q.Where(c =>
                c.CaseNumber.Contains(term) ||
                c.PatientName.Contains(term) ||
                (c.Doctor != null && (c.Doctor.Code.Contains(term) || c.Doctor.FullNameAr.Contains(term) || c.Doctor.FullNameEn.Contains(term) || c.Doctor.Phone.Contains(term))) ||
                (c.Clinic != null && c.Clinic.Name.Contains(term)));
        }

        var filteredTotal = await q.CountAsync(ct);
        var cases = filteredTotal == 0
            ? []
            : await q
                .Include(c => c.Doctor).ThenInclude(d => d!.Clinics)
                .Include(c => c.Clinic)
                .Include(c => c.Items)
                .Include(c => c.TryInLogs)
                .OrderByDescending(c => c.TryInSentAtUtc ?? c.CreatedAtUtc)
                .Skip(query.Skip)
                .Take(query.NormalizedPageSize)
                .AsSplitQuery()
                .ToListAsync(ct);

        var rows = cases.Select(c =>
        {
            var primary = c.Items.FirstOrDefault();
            var clinic = c.Clinic ?? c.Doctor?.Clinics?.FirstOrDefault(cl => cl.IsDefault) ?? c.Doctor?.Clinics?.FirstOrDefault();
            var clinicAddr = string.Join("، ", new[] { clinic?.Address, clinic?.City, clinic?.Governorate }.Where(s => !string.IsNullOrWhiteSpace(s)).Distinct());
            if (string.IsNullOrWhiteSpace(clinicAddr)) clinicAddr = c.PickupAddress;
            return new CaseTryInRowDto(
                c.Id,
                c.CaseNumber,
                c.DoctorId,
                c.Doctor?.Code ?? string.Empty,
                c.Doctor?.FullNameAr ?? string.Empty,
                c.Doctor?.FullNameEn ?? string.Empty,
                c.Doctor?.Phone ?? string.Empty,
                clinic?.Name,
                string.IsNullOrWhiteSpace(clinicAddr) ? null : clinicAddr,
                c.PatientName,
                primary?.ServiceNameSnapshotAr ?? string.Empty,
                primary?.ServiceNameSnapshotEn ?? string.Empty,
                string.Join(" | ", c.Items.Select(i => i.ToothNumbersCsv).Where(s => !string.IsNullOrWhiteSpace(s))),
                c.Items.Sum(i => i.UnitCount),
                primary?.Shade ?? "A2",
                c.Status,
                c.TryInStatus,
                c.TryInSentAtUtc,
                c.TryInReturnedAtUtc,
                c.TryInCount,
                c.TryInNotes,
                c.DueDateUtc,
                c.TryInLogs.OrderByDescending(l => l.AttemptNumber).Select(l => new CaseTryInLogDto(
                    l.Id, l.AttemptNumber, l.SentAtUtc, l.ReturnedAtUtc, l.ApprovedAfterTryIn,
                    l.SentByName, l.ReturnedByName, l.DoctorFeedback, l.Notes)).ToList());
        }).ToList();

        return new TryInDashboardDto(
            totalAll,
            outCount,
            returnedCount,
            approvedCount,
            PagedResult<CaseTryInRowDto>.Create(rows, query.NormalizedPage, query.NormalizedPageSize, filteredTotal));
    }

    public async Task<CaseDetailDto> SendForTryInAsync(Guid caseId, SendCaseForTryInRequest request, CancellationToken ct = default)
    {
        var entity = await db.DentalCases.Include(c => c.TryInLogs).FirstOrDefaultAsync(c => c.Id == caseId, ct)
                     ?? throw new NotFoundException(nameof(DentalCase), caseId);

        await EnsureCaseInScopeAsync(caseId, ct);
        var sentAt = request.SentAtUtc ?? DateTimeOffset.UtcNow;
        var nextAttempt = entity.TryInLogs.Count == 0 ? 1 : entity.TryInLogs.Max(l => l.AttemptNumber) + 1;

        entity.HasTryIn = true;
        entity.TryInStatus = TryInStatus.SentForTryIn;
        entity.TryInSentAtUtc = sentAt;
        entity.TryInReturnedAtUtc = null;
        entity.TryInCount = nextAttempt;
        entity.TryInNotes = string.IsNullOrWhiteSpace(request.Notes) ? entity.TryInNotes : request.Notes.Trim();

        db.CaseTryInLogs.Add(new CaseTryInLog
        {
            TenantId = entity.TenantId,
            CaseId = entity.Id,
            AttemptNumber = nextAttempt,
            SentAtUtc = sentAt,
            SentByName = currentUser.FullName,
            Notes = request.Notes?.Trim(),
        });

        db.CaseHistories.Add(new CaseHistory
        {
            TenantId = entity.TenantId,
            CaseId = entity.Id,
            ActorUserId = currentUser.UserId ?? Guid.Empty,
            ActorName = currentUser.FullName,
            Action = "TryInSent",
            Details = $"خرجت الحالة بروفة (Try-In #{nextAttempt}) بتاريخ {sentAt:yyyy-MM-dd}" + (string.IsNullOrWhiteSpace(request.Notes) ? "" : $" — {request.Notes.Trim()}"),
        });

        await db.SaveChangesAsync(ct);
        await cache.InvalidateDashboardAsync(entity.TenantId, ct);
        return await GetByIdAsync(caseId, ct);
    }

    public async Task<CaseDetailDto> ReturnFromTryInAsync(Guid caseId, ReturnCaseFromTryInRequest request, CancellationToken ct = default)
    {
        var entity = await db.DentalCases.Include(c => c.TryInLogs).FirstOrDefaultAsync(c => c.Id == caseId, ct)
                     ?? throw new NotFoundException(nameof(DentalCase), caseId);

        await EnsureCaseInScopeAsync(caseId, ct);
        var returnedAt = request.ReturnedAtUtc ?? DateTimeOffset.UtcNow;
        entity.HasTryIn = true;
        entity.TryInReturnedAtUtc = returnedAt;
        entity.TryInStatus = request.ApprovedAfterTryIn ? TryInStatus.ApprovedAfterTryIn : TryInStatus.ReturnedFromTryIn;
        if (!string.IsNullOrWhiteSpace(request.Notes))
            entity.TryInNotes = request.Notes.Trim();

        var latestLog = entity.TryInLogs.OrderByDescending(l => l.AttemptNumber).FirstOrDefault();
        if (latestLog is not null && latestLog.ReturnedAtUtc is null)
        {
            latestLog.ReturnedAtUtc = returnedAt;
            latestLog.ApprovedAfterTryIn = request.ApprovedAfterTryIn;
            latestLog.ReturnedByName = currentUser.FullName;
            latestLog.DoctorFeedback = request.DoctorFeedback?.Trim();
            if (!string.IsNullOrWhiteSpace(request.Notes))
                latestLog.Notes = string.IsNullOrWhiteSpace(latestLog.Notes) ? request.Notes.Trim() : $"{latestLog.Notes} | {request.Notes.Trim()}";
        }
        else
        {
            var nextAttempt = entity.TryInLogs.Count == 0 ? 1 : entity.TryInLogs.Max(l => l.AttemptNumber) + 1;
            entity.TryInCount = Math.Max(entity.TryInCount, nextAttempt);
            entity.TryInSentAtUtc ??= returnedAt;
            db.CaseTryInLogs.Add(new CaseTryInLog
            {
                TenantId = entity.TenantId,
                CaseId = entity.Id,
                AttemptNumber = nextAttempt,
                SentAtUtc = entity.TryInSentAtUtc.Value,
                ReturnedAtUtc = returnedAt,
                ApprovedAfterTryIn = request.ApprovedAfterTryIn,
                SentByName = currentUser.FullName,
                ReturnedByName = currentUser.FullName,
                DoctorFeedback = request.DoctorFeedback?.Trim(),
                Notes = request.Notes?.Trim(),
            });
        }

        db.CaseHistories.Add(new CaseHistory
        {
            TenantId = entity.TenantId,
            CaseId = entity.Id,
            ActorUserId = currentUser.UserId ?? Guid.Empty,
            ActorName = currentUser.FullName,
            Action = request.ApprovedAfterTryIn ? "TryInApproved" : "TryInReturned",
            Details = (request.ApprovedAfterTryIn ? "تمت الموافقة بعد البروفة ورجعت للتقفيل النهائي" : "رجعت الحالة للمعمل من البروفة")
                + $" بتاريخ {returnedAt:yyyy-MM-dd}"
                + (string.IsNullOrWhiteSpace(request.DoctorFeedback) ? "" : $" — {request.DoctorFeedback.Trim()}"),
        });

        await db.SaveChangesAsync(ct);
        await cache.InvalidateDashboardAsync(entity.TenantId, ct);
        return await GetByIdAsync(caseId, ct);
    }
}
