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

// Search across cases and related records.
public sealed partial class CaseService
{
    public async Task<GlobalSearchResultDto> GlobalSearchAsync(string query, CancellationToken ct = default)
    {
        var term = (query ?? string.Empty).Trim();
        if (term.Length == 0)
            return new GlobalSearchResultDto([], [], [], [], [], []);

        var userScope = await ResolveCurrentUserScopeAsync(ct);
        var role = currentUser.Role ?? string.Empty;
        var tenantId = currentUser.TenantId;

        var casesQ = db.DentalCases.AsNoTracking()
            .Include(c => c.Doctor)
            .Include(c => c.Clinic)
            .Include(c => c.Stages)
            .Include(c => c.Items)
            .Where(c =>
                c.CaseNumber.Contains(term) ||
                c.PatientName.Contains(term) ||
                c.Notes.Contains(term) ||
                (c.RemakeReason != null && c.RemakeReason.Contains(term)) ||
                (c.Clinic != null && c.Clinic.Name.Contains(term)) ||
                (c.Doctor != null && (c.Doctor.Code.Contains(term) || c.Doctor.FullNameAr.Contains(term) || c.Doctor.FullNameEn.Contains(term) || c.Doctor.Phone.Contains(term))) ||
                c.Items.Any(i => i.ServiceNameSnapshotAr.Contains(term) || i.Shade.Contains(term)));

        if (userScope is not null && userScope.RestrictToOwnCases)
            casesQ = casesQ.Where(c => c.Stages.Any(s => s.AssignedTechnicianId == userScope.UserId));

        var cases = await casesQ
            .OrderByDescending(c => c.CreatedAtUtc)
            .Take(10)
            .Select(c => new GlobalSearchHit(
                c.Id,
                $"{c.CaseNumber} — {c.PatientName}",
                c.Doctor != null ? c.Doctor.FullNameAr : string.Empty,
                "case",
                c.ParentCaseId.HasValue || c.Status == CaseStatus.Remake ? "Remake" : c.Status.ToString()))
            .ToListAsync(ct);

        var tickets = tenantId.HasValue
            ? await db.SupportTickets.AsNoTracking()
                .Where(t => t.TenantId == tenantId.Value && (t.TicketNumber.Contains(term) || t.Subject.Contains(term) || t.Description.Contains(term)))
                .OrderByDescending(t => t.UpdatedAtUtc)
                .Take(5)
                .Select(t => new GlobalSearchHit(t.Id, $"{t.TicketNumber} — {t.Subject}", t.Category, "ticket", t.Status.ToString()))
                .ToListAsync(ct)
            : [];

        if (userScope is not null && userScope.RestrictToOwnCases)
            return new GlobalSearchResultDto(cases, [], [], [], [], tickets);

        var canDoctors = role is AppRoles.LabOwner or AppRoles.LabManager or AppRoles.Supervisor or AppRoles.Receptionist or AppRoles.Accountant;
        var canInvoices = role is AppRoles.LabOwner or AppRoles.LabManager or AppRoles.Accountant;
        var canInventory = role is AppRoles.LabOwner or AppRoles.LabManager or AppRoles.Supervisor or AppRoles.Accountant;

        var doctors = canDoctors
            ? await db.Doctors.AsNoTracking()
                .Include(d => d.Clinics)
                .Where(d => d.FullNameAr.Contains(term) || d.FullNameEn.Contains(term) || d.Phone.Contains(term) || d.Code.Contains(term) || d.Clinics.Any(c => !c.IsArchived && c.Name.Contains(term)))
                .OrderBy(d => d.FullNameAr)
                .Take(6)
                .Select(d => new GlobalSearchHit(d.Id, d.FullNameAr, $"{d.Code} · {d.Phone}", "doctor", null))
                .ToListAsync(ct)
            : [];

        var invoices = canInvoices
            ? await db.Invoices.AsNoTracking()
                .Include(i => i.Doctor)
                .Where(i => i.InvoiceNumber.Contains(term) || (i.Doctor != null && (i.Doctor.Code.Contains(term) || i.Doctor.FullNameAr.Contains(term) || i.Doctor.FullNameEn.Contains(term))))
                .OrderByDescending(i => i.IssueDateUtc)
                .Take(6)
                .Select(i => new GlobalSearchHit(
                    i.Id,
                    i.InvoiceNumber,
                    i.Doctor != null ? i.Doctor.FullNameAr : string.Empty,
                    "invoice",
                    i.Status.ToString()))
                .ToListAsync(ct)
            : [];

        var materials = canInventory
            ? await db.InventoryItems.AsNoTracking()
                .Where(m => m.Name.Contains(term) || m.Category.Contains(term) || (m.Sku != null && m.Sku.Contains(term)))
                .OrderBy(m => m.Name)
                .Take(6)
                .Select(m => new GlobalSearchHit(m.Id, m.Name, $"{m.Category} · المتاح: {m.QuantityOnHand:0.##} {m.Unit}", "material", m.QuantityOnHand <= m.ReorderLevel ? "منخفض" : null))
                .ToListAsync(ct)
            : [];

        var suppliers = canInventory
            ? await db.Suppliers.AsNoTracking()
                .Where(s => s.Name.Contains(term) || (s.Phone != null && s.Phone.Contains(term)))
                .OrderBy(s => s.Name)
                .Take(5)
                .Select(s => new GlobalSearchHit(s.Id, s.Name, s.Phone ?? string.Empty, "supplier", null))
                .ToListAsync(ct)
            : [];

        return new GlobalSearchResultDto(cases, doctors, invoices, materials, suppliers, tickets);
    }
}
