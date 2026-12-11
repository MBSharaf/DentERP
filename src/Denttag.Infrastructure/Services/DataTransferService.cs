using System.Globalization;
using System.IO.Compression;
using System.Text;
using System.Text.Encodings.Web;
using System.Text.Json;
using System.Text.RegularExpressions;
using ClosedXML.Excel;
using Denttag.Application.Abstractions;
using Denttag.Application.DataTransfer;
using Denttag.Application.Staff;
using Denttag.Domain.Entities;
using Denttag.Domain.Enums;
using Denttag.Domain.Exceptions;
using Denttag.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace Denttag.Infrastructure.Services;

public sealed partial class DataTransferService(
    AppDbContext db,
    ITenantContext tenantContext,
    ICurrentUser currentUser,
    IUserAccessResolver accessResolver,
    IFileStorageService fileStorage) : IDataTransferService
{
    private static readonly JsonSerializerOptions JsonOpts = new()
    {
        WriteIndented = true,
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        Encoder = JavaScriptEncoder.UnsafeRelaxedJsonEscaping,
    };

    private static readonly byte[] Utf8Bom = [0xEF, 0xBB, 0xBF];

    // ═════════════════════════════════════════════════════════════════════════
    // 1. DOCTOR CSV IMPORT (UTF-8, Preview, Mapping, Validation, Duplicates)
    // ═════════════════════════════════════════════════════════════════════════

    public CsvPreviewResponse PreviewDoctorCsv(Stream csvStream)
    {
        var (headers, rows) = ParseCsv(csvStream);
        if (headers.Count == 0)
            throw new DomainRuleException("CSV file is empty or contains no headers.", "empty_csv");

        var sample = rows.Take(10)
            .Select(r =>
            {
                var dict = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
                for (var i = 0; i < headers.Count; i++)
                    dict[headers[i]] = i < r.Count ? r[i] : string.Empty;
                return dict;
            })
            .ToList();

        var suggested = SuggestDoctorMapping(headers);
        return new CsvPreviewResponse(headers, rows.Count, sample, suggested);
    }

    public async Task<DoctorImportValidationSummary> ValidateDoctorCsvAsync(
        Stream csvStream,
        DoctorImportMapping mapping,
        CancellationToken ct = default)
    {
        var tenantId = tenantContext.GetRequiredTenantId();
        var (headers, rows) = ParseCsv(csvStream);
        if (headers.Count == 0)
            throw new DomainRuleException("CSV file has no headers.", "empty_csv");

        var existingDoctors = await db.Doctors.AsNoTracking()
            .Where(d => d.TenantId == tenantId && !d.IsDeleted)
            .Select(d => new ExistingDoctorLookup(d.Id, d.FullNameAr, d.FullNameEn, d.Phone, d.Email))
            .ToListAsync(ct);

        var validations = ValidateRows(headers, rows, mapping, existingDoctors);
        return new DoctorImportValidationSummary(
            TotalRows: validations.Count,
            ValidNewCount: validations.Count(v => v.Status == "Valid"),
            DuplicateCount: validations.Count(v => v.Status == "Duplicate"),
            ErrorCount: validations.Count(v => v.Status == "Error"),
            Rows: validations);
    }

    public async Task<DoctorImportResultDto> ExecuteDoctorCsvImportAsync(
        Stream csvStream,
        DoctorImportMapping mapping,
        DuplicateHandlingMode duplicateMode,
        CancellationToken ct = default)
    {
        var tenantId = tenantContext.GetRequiredTenantId();
        var (headers, rows) = ParseCsv(csvStream);
        if (headers.Count == 0)
            throw new DomainRuleException("CSV file has no headers.", "empty_csv");

        var existingDoctors = await db.Doctors
            .Include(d => d.Clinics)
            .Where(d => d.TenantId == tenantId && !d.IsDeleted)
            .ToListAsync(ct);

        // Codes stay unique per tenant even for soft-deleted doctors (the unique index has no filter).
        var usedCodes = (await db.Doctors.IgnoreQueryFilters().AsNoTracking()
                .Where(d => d.TenantId == tenantId)
                .Select(d => d.Code)
                .ToListAsync(ct))
            .ToHashSet(StringComparer.OrdinalIgnoreCase);

        var lookup = existingDoctors
            .Select(d => new ExistingDoctorLookup(d.Id, d.FullNameAr, d.FullNameEn, d.Phone, d.Email))
            .ToList();

        var validations = ValidateRows(headers, rows, mapping, lookup);
        var byId = existingDoctors.ToDictionary(d => d.Id);

        var nextCodeNum = existingDoctors.Count + 1;
        int imported = 0, updated = 0, skipped = 0, failed = 0;
        var errorItems = new List<DoctorImportErrorItem>();

        for (var i = 0; i < rows.Count; i++)
        {
            var row = rows[i];
            var v = validations[i];

            var name = GetCol(headers, row, mapping.DoctorName);
            var phone = GetCol(headers, row, mapping.Phone);
            var email = NullIfEmpty(GetCol(headers, row, mapping.Email));
            var clinicName = NullIfEmpty(GetCol(headers, row, mapping.ClinicName));
            var branch = NullIfEmpty(GetCol(headers, row, mapping.Branch));
            var address = NullIfEmpty(GetCol(headers, row, mapping.Address));
            var specialization = NullIfEmpty(GetCol(headers, row, mapping.Specialization));
            var defaultPricingRaw = NullIfEmpty(GetCol(headers, row, mapping.DefaultPricing));
            var notes = NullIfEmpty(GetCol(headers, row, mapping.Notes));
            var statusRaw = NullIfEmpty(GetCol(headers, row, mapping.Status));

            if (v.Status == "Error")
            {
                failed++;
                errorItems.Add(new DoctorImportErrorItem(v.RowNumber, name, phone, string.Join(" | ", v.Errors)));
                continue;
            }

            var discountPct = ParseDiscountOrPricing(defaultPricingRaw);
            var isArchived = ParseArchivedStatus(statusRaw);

            if (v.Status == "Duplicate")
            {
                if (duplicateMode == DuplicateHandlingMode.Skip)
                {
                    skipped++;
                    continue;
                }

                if (duplicateMode == DuplicateHandlingMode.UpdateExisting)
                {
                    if (v.ExistingDoctorId.HasValue && byId.TryGetValue(v.ExistingDoctorId.Value, out var existing))
                    {
                        if (!string.IsNullOrWhiteSpace(name))
                        {
                            existing.FullNameAr = name;
                            existing.FullNameEn = name;
                        }
                        if (!string.IsNullOrWhiteSpace(phone)) existing.Phone = phone;
                        if (email is not null) existing.Email = email;
                        if (specialization is not null) existing.Specialization = specialization;
                        if (discountPct.HasValue) existing.DefaultDiscountPercent = discountPct.Value;
                        if (notes is not null) existing.Notes = notes;
                        if (isArchived.HasValue) existing.IsArchived = isArchived.Value;

                        if (clinicName is not null || address is not null || branch is not null)
                        {
                            var defaultClinic = existing.Clinics.FirstOrDefault(c => c.IsDefault) ?? existing.Clinics.FirstOrDefault();
                            if (defaultClinic is not null)
                            {
                                if (clinicName is not null) defaultClinic.Name = clinicName;
                                if (branch is not null) defaultClinic.City = branch;
                                if (address is not null) defaultClinic.Address = address;
                            }
                            else
                            {
                                existing.Clinics.Add(new DoctorClinic
                                {
                                    TenantId = tenantId,
                                    Name = clinicName ?? branch ?? name,
                                    City = branch ?? string.Empty,
                                    Address = address ?? string.Empty,
                                    IsDefault = true,
                                });
                            }
                        }

                        updated++;
                    }
                    else
                    {
                        // Duplicate within the same CSV file -> skip to avoid silent merge
                        skipped++;
                    }
                    continue;
                }
            }

            // Valid OR Duplicate with ImportAsNew
            var code = $"DR-{nextCodeNum:D4}";
            while (!usedCodes.Add(code))
            {
                nextCodeNum++;
                code = $"DR-{nextCodeNum:D4}";
            }
            nextCodeNum++;

            var doctor = new Doctor
            {
                TenantId = tenantId,
                Code = code,
                FullNameAr = name,
                FullNameEn = name,
                Phone = phone,
                WhatsApp = phone,
                Email = email,
                Specialization = specialization,
                DefaultDiscountPercent = discountPct ?? 0m,
                Notes = notes,
                IsArchived = isArchived ?? false,
            };

            if (clinicName is not null || address is not null || branch is not null)
            {
                doctor.Clinics.Add(new DoctorClinic
                {
                    TenantId = tenantId,
                    Name = clinicName ?? branch ?? name,
                    City = branch ?? string.Empty,
                    Address = address ?? string.Empty,
                    IsDefault = true,
                });
            }

            db.Doctors.Add(doctor);
            existingDoctors.Add(doctor);
            byId[doctor.Id] = doctor;
            imported++;
        }

        db.AuditLogs.Add(new AuditLog
        {
            TenantId = tenantId,
            ActorUserId = currentUser.UserId,
            ActorName = currentUser.FullName,
            ActorRole = currentUser.Role,
            Action = "ImportDoctorsCsv",
            EntityType = "Doctor",
            EntityId = tenantId.ToString(),
            DetailsJson = JsonSerializer.Serialize(new { rows = rows.Count, imported, updated, skipped, failed, mode = duplicateMode.ToString() }, JsonOpts),
            IpAddress = currentUser.IpAddress,
        });

        await db.SaveChangesAsync(ct);

        var errCsvBytes = BuildCsvBytes(
            ["RowNumber", "DoctorName", "Phone", "Error"],
            errorItems.Select(e => new object?[] { e.RowNumber, e.DoctorName, e.Phone, e.Error }));

        return new DoctorImportResultDto(
            TotalProcessed: rows.Count,
            ImportedCount: imported,
            UpdatedCount: updated,
            SkippedCount: skipped,
            FailedCount: failed,
            Errors: errorItems,
            ErrorCsvBase64: Convert.ToBase64String(errCsvBytes));
    }

    // ═════════════════════════════════════════════════════════════════════════
    // 2. DATA EXPORT CENTER (12 Entities, CSV / Excel / JSON + Filters + RBAC)
    // ═════════════════════════════════════════════════════════════════════════

    public async Task<ExportedFileResult> ExportEntityAsync(DataExportRequest request, CancellationToken ct = default)
    {
        var tenantId = tenantContext.GetRequiredTenantId();
        var perms = await ResolveCallerPermissionsAsync(ct);
        var role = currentUser.Role;
        var isLeadership = role is AppRoles.LabOwner or AppRoles.LabManager;
        var canFinance = isLeadership || role == AppRoles.Accountant || perms.CanViewFinance;
        var canInventory = isLeadership || role is AppRoles.Supervisor or AppRoles.Accountant || perms.CanManageInventory;
        // Same rule as the case screens: technicians and couriers never see money.
        var canPrices = (isLeadership || role == AppRoles.Accountant || perms.CanViewPrices)
                        && role is not (AppRoles.Technician or AppRoles.Courier);
        // Same scope as the case list: a user limited to assigned cases cannot export the whole lab.
        var seesAllCases = isLeadership || role == AppRoles.Supervisor
                           || (perms.CanViewAllCases && !perms.OnlyAssignedCases && role != AppRoles.Technician);

        var entityKey = (request.Entity ?? string.Empty).Trim();
        if (!seesAllCases && entityKey.ToLowerInvariant() is "cases" or "remakes" or "productionhistory" or "doctors")
            throw new ForbiddenAccessException("هذا التصدير متاح فقط لمن يرى كل حالات المعمل.", "export_scope_forbidden");
        var format = (request.Format ?? "csv").Trim().ToLowerInvariant();
        if (format is not ("csv" or "xlsx" or "json"))
            throw new DomainRuleException("Unsupported export format. Allowed: csv, xlsx, json.", "invalid_format");

        var (headers, rows, rawObjects, safeName) = entityKey.ToLowerInvariant() switch
        {
            "doctors" => await ExportDoctorsAsync(tenantId, request, ct),
            "cases" => await ExportCasesAsync(tenantId, request, canPrices, ct),
            "employees" => await ExportEmployeesAsync(tenantId, isLeadership, ct),
            "suppliers" => await ExportSuppliersAsync(tenantId, canInventory, ct),
            "inventory" => await ExportInventoryAsync(tenantId, canInventory, request, ct),
            "invoices" => await ExportInvoicesAsync(tenantId, canFinance, request, ct),
            "payments" => await ExportPaymentsAsync(tenantId, canFinance, request, ct),
            "remakes" => await ExportRemakesAsync(tenantId, request, canPrices, ct),
            "productionhistory" => await ExportProductionHistoryAsync(tenantId, request, ct),
            "departments" => await ExportDepartmentsAsync(tenantId, ct),
            "services" => await ExportServicesAsync(tenantId, canPrices, ct),
            "workflows" => await ExportWorkflowsAsync(tenantId, ct),
            _ => throw new DomainRuleException($"Unsupported export entity '{entityKey}'.", "invalid_entity"),
        };

        var stamp = DateTimeOffset.UtcNow.ToString("yyyyMMdd-HHmm", CultureInfo.InvariantCulture);

        if (format == "json")
        {
            var json = JsonSerializer.SerializeToUtf8Bytes(rawObjects, JsonOpts);
            return new ExportedFileResult(json, "application/json; charset=utf-8", $"denttag-{safeName}-{stamp}.json");
        }

        if (format == "xlsx")
        {
            var bytes = BuildExcelBytes(safeName, headers, rows);
            return new ExportedFileResult(
                bytes,
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                $"denttag-{safeName}-{stamp}.xlsx");
        }

        var csvBytes = BuildCsvBytes(headers, rows);
        return new ExportedFileResult(csvBytes, "text/csv; charset=utf-8", $"denttag-{safeName}-{stamp}.csv");
    }

    // ═════════════════════════════════════════════════════════════════════════
    // 3. FULL TENANT DATA EXPORT ZIP (LabOwner Only, Zero Secrets, Strict Isolation)
    // ═════════════════════════════════════════════════════════════════════════

    public async Task<ExportedFileResult> ExportFullTenantZipAsync(CancellationToken ct = default)
    {
        if (currentUser.Role != AppRoles.LabOwner && currentUser.Role != AppRoles.PlatformAdmin)
            throw new UnauthorizedAccessException("Only the laboratory owner can download a full tenant data export.");

        var tenantId = tenantContext.GetRequiredTenantId();
        var lab = await db.Laboratories.AsNoTracking()
            .FirstOrDefaultAsync(l => l.Id == tenantId, ct)
            ?? throw new NotFoundException(nameof(Laboratory), tenantId);

        // Explicitly project safe fields only (ZERO passwords, ZERO hashes, ZERO API/portal tokens!)
        var labSafe = new
        {
            lab.Id,
            lab.Slug,
            lab.NameAr,
            lab.NameEn,
            lab.TaglineAr,
            lab.TaglineEn,
            lab.Governorate,
            lab.City,
            lab.Address,
            lab.PhonePrimary,
            lab.PhoneSecondary,
            lab.WhatsApp,
            lab.Email,
            lab.Website,
            lab.CommercialRegister,
            lab.CurrencyCode,
            lab.InvoicePrefix,
            lab.CasePrefix,
            lab.SubscriptionPlanCode,
            lab.SubscriptionStatus,
            lab.CreatedAtUtc,
        };

        var doctors = await db.Doctors.AsNoTracking()
            .Where(d => d.TenantId == tenantId)
            .Include(d => d.Clinics)
            .Include(d => d.CustomPrices)
            .OrderBy(d => d.Code)
            .ToListAsync(ct);

        var cases = await db.DentalCases.AsNoTracking()
            .Where(c => c.TenantId == tenantId)
            .Include(c => c.Items)
            .Include(c => c.Stages)
            .Include(c => c.Attachments)
            .Include(c => c.History)
            .OrderByDescending(c => c.CreatedAtUtc)
            .ToListAsync(ct);

        var stageActionLogs = await db.CaseStageActionLogs.AsNoTracking()
            .Where(l => l.TenantId == tenantId)
            .OrderByDescending(l => l.CreatedAtUtc)
            .ToListAsync(ct);

        var designs = await db.CaseDesigns.AsNoTracking()
            .Where(d => d.TenantId == tenantId)
            .Include(d => d.Comments)
            .OrderByDescending(d => d.CreatedAtUtc)
            .ToListAsync(ct);

        var messages = await db.CaseMessages.AsNoTracking()
            .Where(m => m.TenantId == tenantId)
            .OrderBy(m => m.CreatedAtUtc)
            .ToListAsync(ct);

        var departments = await db.LabDepartments.AsNoTracking()
            .Where(d => d.TenantId == tenantId)
            .Include(d => d.Members)
            .OrderBy(d => d.SortOrder)
            .ToListAsync(ct);

        var services = await db.LabServices.AsNoTracking()
            .Where(s => s.TenantId == tenantId)
            .OrderBy(s => s.SortOrder)
            .ToListAsync(ct);

        var workflows = await db.WorkflowTemplates.AsNoTracking()
            .Where(w => w.TenantId == tenantId)
            .Include(w => w.Stages)
            .OrderBy(w => w.NameEn)
            .ToListAsync(ct);

        var employees = await db.Users.AsNoTracking()
            .Where(u => u.TenantId == tenantId && u.Role != AppRoles.Doctor)
            .OrderBy(u => u.FullName)
            .Select(u => new
            {
                u.Id,
                u.FullName,
                u.Email,
                u.PhoneNumber,
                u.Role,
                u.SpecialtyLabel,
                u.CanViewPrices,
                u.IsActive,
                u.PreferredLang,
                u.CreatedAtUtc,
            })
            .ToListAsync(ct);

        var suppliers = await db.Suppliers.AsNoTracking()
            .Where(s => s.TenantId == tenantId)
            .OrderBy(s => s.Name)
            .ToListAsync(ct);

        var inventory = await db.InventoryItems.AsNoTracking()
            .Where(i => i.TenantId == tenantId)
            .OrderBy(i => i.Name)
            .ToListAsync(ct);

        var purchases = await db.MaterialPurchases.AsNoTracking()
            .Where(p => p.TenantId == tenantId)
            .Include(p => p.Lines)
            .OrderByDescending(p => p.PurchaseDateUtc)
            .ToListAsync(ct);

        var outsourcing = await db.OutsourcingRequests.AsNoTracking()
            .Where(o => o.TenantId == tenantId)
            .Include(o => o.Items)
            .Include(o => o.Files)
            .Include(o => o.Receipts)
            .Include(o => o.Inspections)
            .Include(o => o.History)
            .Include(o => o.Payments)
            .OrderByDescending(o => o.CreatedAtUtc)
            .ToListAsync(ct);

        var invoices = await db.Invoices.AsNoTracking()
            .Where(i => i.TenantId == tenantId)
            .Include(i => i.Lines)
            .OrderByDescending(i => i.IssueDateUtc)
            .ToListAsync(ct);

        var payments = await db.Payments.AsNoTracking()
            .Where(p => p.TenantId == tenantId)
            .Include(p => p.Allocations)
            .OrderByDescending(p => p.PaymentDateUtc)
            .ToListAsync(ct);

        var expenses = await db.Expenses.AsNoTracking()
            .Where(e => e.TenantId == tenantId)
            .OrderByDescending(e => e.ExpenseDateUtc)
            .ToListAsync(ct);

        var remakeReasons = await db.RemakeReasonOptions.AsNoTracking()
            .Where(r => r.TenantId == tenantId)
            .OrderBy(r => r.SortOrder)
            .ToListAsync(ct);

        using var ms = new MemoryStream();
        var attachmentsExported = 0;

        using (var zip = new ZipArchive(ms, ZipArchiveMode.Create, leaveOpen: true))
        {
            WriteJsonEntry(zip, "data/laboratory.json", labSafe);

            var doctorFlat = doctors.Select(d => new
            {
                d.Id, d.Code, d.FullNameAr, d.FullNameEn, d.Phone, d.WhatsApp, d.Email,
                d.Specialization, d.SyndicateNumber, d.OpeningBalance, d.CreditLimit,
                d.DefaultDiscountPercent, d.Notes, d.IsArchived, d.IsDeleted, d.CreatedAtUtc,
                Clinics = d.Clinics.Select(c => new { c.Id, c.Name, c.Governorate, c.City, c.Address, c.Phone, c.IsDefault }),
                CustomPrices = d.CustomPrices.Select(p => new { p.LabServiceId, p.CustomPrice, p.UpdatedAtUtc }),
            }).ToList();
            WriteJsonEntry(zip, "data/doctors.json", doctorFlat);
            WriteBytesEntry(zip, "data/doctors.csv", BuildCsvBytes(
                ["Id", "Code", "FullNameAr", "FullNameEn", "Phone", "Email", "Specialization", "OpeningBalance", "IsArchived"],
                doctors.Select(d => new object?[] { d.Id, d.Code, d.FullNameAr, d.FullNameEn, d.Phone, d.Email, d.Specialization, d.OpeningBalance, d.IsArchived })));

            var casesSafe = cases.Select(c => new
            {
                c.Id, c.CaseNumber, c.DoctorId, c.ClinicId, c.PatientName,
                Status = c.Status.ToString(), c.IsUrgent,
                c.CreatedAtUtc, c.DueDateUtc, c.DeliveredAtUtc, c.WorkflowTemplateId,
                c.CurrentDepartmentId, c.CurrentDepartmentName, c.CurrentStageNameAr, c.CurrentStageNameEn,
                IsRemake = c.ParentCaseId.HasValue || c.Status == CaseStatus.Remake,
                c.ParentCaseId, RemakeScope = c.RemakeScope.ToString(), c.RemakeReason,
                RemakeFaultParty = c.RemakeFaultParty.ToString(), RemakePaymentType = c.RemakePaymentType.ToString(),
                c.RemakeCost, c.Subtotal, c.DiscountAmount, c.TotalAmount, c.Notes,
                Items = c.Items.Select(i => new { i.Id, i.LabServiceId, i.ServiceNameSnapshotAr, i.ServiceNameSnapshotEn, i.MaterialSnapshot, i.ToothNumbersCsv, i.UnitCount, i.Shade, i.UnitPrice, i.LineTotal, i.OriginalCaseItemId }),
                Stages = c.Stages.OrderBy(s => s.SortOrder).Select(s => new { s.Id, s.SortOrder, s.StageNameAr, s.StageNameEn, s.DepartmentId, Status = s.Status.ToString(), s.AssignedTechnicianId, s.StartedAtUtc, s.CompletedAtUtc, s.Notes }),
                History = c.History.OrderBy(h => h.CreatedAtUtc).Select(h => new { h.Id, h.Action, h.Details, h.ActorName, h.CreatedAtUtc }),
            }).ToList();
            WriteJsonEntry(zip, "data/cases.json", casesSafe);
            WriteBytesEntry(zip, "data/cases.csv", BuildCsvBytes(
                ["Id", "CaseNumber", "DoctorId", "PatientName", "Status", "IsUrgent", "DueDateUtc", "CurrentStage", "IsRemake", "TotalAmount", "CreatedAtUtc"],
                cases.Select(c => new object?[] { c.Id, c.CaseNumber, c.DoctorId, c.PatientName, c.Status.ToString(), c.IsUrgent, c.DueDateUtc.ToString("O"), c.CurrentStageNameEn ?? c.CurrentStageNameAr, c.ParentCaseId.HasValue || c.Status == CaseStatus.Remake, c.TotalAmount, c.CreatedAtUtc.ToString("O") })));

            WriteJsonEntry(zip, "data/production_action_logs.json", stageActionLogs.Select(l => new
            {
                l.Id, l.CaseId, l.CaseStageId, Action = l.ActionType.ToString(),
                l.FromStageName, l.ToStageName, l.ActorUserId, l.ActorName, l.Reason, l.CreatedAtUtc,
            }));

            WriteJsonEntry(zip, "data/designs.json", designs.Select(d => new
            {
                d.Id, d.CaseId, d.Version, d.FileName, d.ContentType, d.SizeBytes,
                d.UploadedByName, d.CreatedAtUtc, d.IsSentToDoctor, d.SentToDoctorAtUtc,
                Status = d.Status.ToString(), d.RejectionReason, d.ReviewedByName, d.ReviewedAtUtc,
                d.RevisionOfDesignId, d.Message,
                Comments = d.Comments.Select(cm => new { cm.Id, cm.AuthorName, AuthorType = cm.AuthorType.ToString(), cm.Comment, cm.CreatedAtUtc }),
            }));

            WriteJsonEntry(zip, "data/case_messages.json", messages.Select(m => new
            {
                m.Id, m.CaseId, SenderType = m.SenderType.ToString(), m.SenderName,
                m.IsInternalLabNote, m.Body, m.AttachmentFileName, m.CreatedAtUtc,
            }));

            WriteJsonEntry(zip, "data/departments.json", departments.Select(d => new
            {
                d.Id, d.Code, d.NameAr, d.NameEn, d.NameFr, d.Description, d.ColorHex, d.IconName,
                d.ManagerUserId, d.SortOrder, d.IsActive,
                Members = d.Members.Select(m => new { m.UserId, m.UserFullNameSnapshot, m.RoleInDepartment, m.IsActive }),
            }));

            WriteJsonEntry(zip, "data/services.json", services.Select(s => new
            {
                s.Id, s.Code, s.Category, s.NameAr, s.NameEn, s.NameFr, s.Material,
                s.DefaultPrice, s.EstimatedDays, s.WorkflowTemplateId, s.RequiresDoctorApproval, s.IsActive,
            }));

            WriteJsonEntry(zip, "data/workflows.json", workflows.Select(w => new
            {
                w.Id, w.Code, w.NameAr, w.NameEn, w.NameFr, w.IsDefault, w.IsActive,
                Stages = w.Stages.OrderBy(st => st.SortOrder).Select(st => new
                {
                    st.Id, st.SortOrder, st.NameAr, st.NameEn, st.NameFr, st.DepartmentId,
                    st.EstimatedHours, st.IsMandatory, st.RequiresManagerApproval, st.RequiresDoctorApproval, st.AllowReturnToPrevious,
                }),
            }));

            WriteJsonEntry(zip, "data/employees.json", employees);
            WriteBytesEntry(zip, "data/employees.csv", BuildCsvBytes(
                ["Id", "FullName", "Email", "PhoneNumber", "Role", "SpecialtyLabel", "IsActive", "CreatedAtUtc"],
                employees.Select(e => new object?[] { e.Id, e.FullName, e.Email, e.PhoneNumber, e.Role, e.SpecialtyLabel, e.IsActive, e.CreatedAtUtc.ToString("O") })));

            WriteJsonEntry(zip, "data/suppliers.json", suppliers.Select(s => new
            {
                s.Id, s.Name, s.Phone, s.Address, s.Notes, s.OpeningBalance, s.IsActive, s.CreatedAtUtc,
            }));

            WriteJsonEntry(zip, "data/inventory_items.json", inventory.Select(i => new
            {
                i.Id, i.Name, i.Category, i.Sku, i.Unit, i.SupplierId, i.SupplierNameSnapshot,
                i.UnitCost, i.QuantityOnHand, i.ReorderLevel, i.ShadeOrSpec, i.BatchNumber, i.ExpiryDateUtc, i.IsActive,
            }));

            WriteJsonEntry(zip, "data/material_purchases.json", purchases.Select(p => new
            {
                p.Id, p.PurchaseNumber, p.SupplierId, p.SupplierNameSnapshot, p.PurchaseDateUtc,
                p.TotalAmount, p.PaidAmount, p.BalanceDue, PaymentStatus = p.PaymentStatus.ToString(),
                Lines = p.Lines.Select(l => new { l.InventoryItemId, l.ProductNameSnapshot, l.Quantity, l.UnitPrice, l.LineTotal }),
            }));

            // Explicitly exclude ShareTokenHash and ProtectedShareToken!
            WriteJsonEntry(zip, "data/outsourcing_requests.json", outsourcing.Select(o => new
            {
                o.Id, o.RequestNumber, o.CaseId, o.CaseNumberSnapshot, o.SupplierId, o.SupplierNameSnapshot,
                Status = o.Status.ToString(), o.TechnicalInstructions, o.Notes,
                o.ExpectedDeliveryDateUtc, o.EstimatedCost, o.AgreedCost, o.ActualCost, o.PaidAmount,
                o.SupplierInvoiceNumber, o.CreatedAtUtc,
                Items = o.Items.Select(i => new { i.CaseItemId, i.ServiceName, i.ToothNumbersCsv, i.Material, i.Shade, i.QuantitySent, i.QuantityReceived }),
                Receipts = o.Receipts.Select(r => new { r.Id, r.TotalQuantityReceived, r.ActualCost, r.ReceivedByName, r.ReceivedAtUtc, r.Notes }),
                Inspections = o.Inspections.Select(q => new { q.Id, Result = q.Result.ToString(), RejectionAction = q.RejectionAction.ToString(), q.InspectorName, q.InspectedAtUtc, q.Notes }),
                History = o.History.Select(h => new { h.FromStatus, h.ToStatus, h.ActorName, h.Notes, h.CreatedAtUtc }),
                Payments = o.Payments.Select(p => new { p.ReceiptNumber, p.Amount, Method = p.Method.ToString(), p.PaymentDateUtc, p.ReferenceNumber }),
            }));

            WriteJsonEntry(zip, "data/invoices.json", invoices.Select(i => new
            {
                i.Id, i.InvoiceNumber, DocumentType = i.DocumentType.ToString(), i.DoctorId,
                Status = i.Status.ToString(), i.IssueDateUtc, i.DueDateUtc, i.Subtotal, i.DiscountAmount,
                i.TotalAmount, i.PaidAmount, i.BalanceDue,
                Lines = i.Lines.Select(l => new { l.CaseId, l.DescriptionAr, l.DescriptionEn, l.Quantity, l.UnitPrice, l.LineTotal }),
            }));

            WriteJsonEntry(zip, "data/payments.json", payments.Select(p => new
            {
                p.Id, p.ReceiptNumber, p.DoctorId, p.PaymentDateUtc, Method = p.Method.ToString(),
                p.Amount, p.UnallocatedAmount, p.ReferenceNumber, p.Notes,
                Allocations = p.Allocations.Select(a => new { a.InvoiceId, a.AllocatedAmount }),
            }));

            WriteJsonEntry(zip, "data/expenses.json", expenses.Select(e => new
            {
                e.Id, Category = e.Category.ToString(), e.VendorName, e.Description, e.Amount, Method = e.PaymentMethod.ToString(), e.ExpenseDateUtc,
            }));

            WriteJsonEntry(zip, "data/remake_reasons.json", remakeReasons.Select(r => new
            {
                r.Id, r.Code, r.NameAr, r.NameEn, r.NameFr, r.IsActive,
            }));

            // Copy actual stored attachments (branding, case attachments, design files, outsourcing files)
            var fileEntries = new List<(string ZipPath, string StorageKey)>();
            if (!string.IsNullOrWhiteSpace(lab.LogoStorageKey))
                fileEntries.Add(($"attachments/branding/logo{Path.GetExtension(lab.LogoStorageKey)}", lab.LogoStorageKey));
            if (!string.IsNullOrWhiteSpace(lab.StampStorageKey))
                fileEntries.Add(($"attachments/branding/stamp{Path.GetExtension(lab.StampStorageKey)}", lab.StampStorageKey));

            foreach (var c in cases)
            {
                foreach (var a in c.Attachments)
                {
                    var safeFile = SanitizeZipFileName($"{c.CaseNumber}_{a.Id:N}_{a.OriginalFileName}");
                    fileEntries.Add(($"attachments/cases/{safeFile}", a.StorageKey));
                }
            }

            foreach (var d in designs)
            {
                var safeFile = SanitizeZipFileName($"design_v{d.Version}_{d.Id:N}_{d.FileName}");
                fileEntries.Add(($"attachments/designs/{safeFile}", d.StorageKey));
            }

            foreach (var o in outsourcing)
            {
                foreach (var f in o.Files)
                {
                    var safeFile = SanitizeZipFileName($"{o.RequestNumber}_{f.Id:N}_{f.FileName}");
                    fileEntries.Add(($"attachments/outsourcing/{safeFile}", f.StorageKey));
                }
            }

            foreach (var (zipPath, storageKey) in fileEntries)
            {
                try
                {
                    if (!await fileStorage.ExistsAsync(storageKey, ct)) continue;
                    await using var fs = await fileStorage.OpenReadAsync(storageKey, ct);
                    var entry = zip.CreateEntry(zipPath, CompressionLevel.Optimal);
                    await using var es = entry.Open();
                    await fs.CopyToAsync(es, ct);
                    attachmentsExported++;
                }
                catch
                {
                    // Skip unreadable/missing physical file without failing the entire backup
                }
            }

            var manifest = new
            {
                SchemaVersion = "2.0",
                ExportedAtUtc = DateTimeOffset.UtcNow,
                ExportedBy = currentUser.FullName,
                TenantId = lab.Id,
                TenantSlug = lab.Slug,
                LaboratoryNameAr = lab.NameAr,
                LaboratoryNameEn = lab.NameEn,
                SecurityNote = "Strict single-tenant export. Passwords, PIN hashes, portal tokens, supplier share tokens, and API secrets are strictly excluded.",
                Counts = new
                {
                    Doctors = doctors.Count,
                    Cases = cases.Count,
                    Designs = designs.Count,
                    CaseMessages = messages.Count,
                    Departments = departments.Count,
                    Services = services.Count,
                    Workflows = workflows.Count,
                    Employees = employees.Count,
                    Suppliers = suppliers.Count,
                    InventoryItems = inventory.Count,
                    MaterialPurchases = purchases.Count,
                    OutsourcingRequests = outsourcing.Count,
                    Invoices = invoices.Count,
                    Payments = payments.Count,
                    Expenses = expenses.Count,
                    AttachmentsIncluded = attachmentsExported,
                },
            };
            WriteJsonEntry(zip, "manifest.json", manifest);
        }

        db.AuditLogs.Add(new AuditLog
        {
            TenantId = tenantId,
            ActorUserId = currentUser.UserId,
            ActorName = currentUser.FullName,
            ActorRole = currentUser.Role,
            Action = "ExportFullTenantZip",
            EntityType = "Laboratory",
            EntityId = tenantId.ToString(),
            DetailsJson = JsonSerializer.Serialize(new { cases = cases.Count, doctors = doctors.Count, attachments = attachmentsExported }, JsonOpts),
            IpAddress = currentUser.IpAddress,
        });
        await db.SaveChangesAsync(ct);

        var stamp = DateTimeOffset.UtcNow.ToString("yyyyMMdd-HHmm", CultureInfo.InvariantCulture);
        return new ExportedFileResult(ms.ToArray(), "application/zip", $"denttag-full-backup-{lab.Slug}-{stamp}.zip");
    }

    // ═════════════════════════════════════════════════════════════════════════
    // ENTITY EXPORT IMPLEMENTATIONS (12 ENTITIES)
    // ═════════════════════════════════════════════════════════════════════════

    private async Task<(string[] Headers, List<object?[]> Rows, object Raw, string SafeName)> ExportDoctorsAsync(
        Guid tenantId, DataExportRequest req, CancellationToken ct)
    {
        var q = db.Doctors.AsNoTracking().Include(d => d.Clinics).Where(d => d.TenantId == tenantId && !d.IsDeleted);
        if (req.FromDate.HasValue) q = q.Where(d => d.CreatedAtUtc >= req.FromDate.Value);
        if (req.ToDate.HasValue) q = q.Where(d => d.CreatedAtUtc <= req.ToDate.Value);
        if (string.Equals(req.Status, "Active", StringComparison.OrdinalIgnoreCase)) q = q.Where(d => !d.IsArchived);
        else if (string.Equals(req.Status, "Archived", StringComparison.OrdinalIgnoreCase)) q = q.Where(d => d.IsArchived);

        var list = await q.OrderBy(d => d.Code).ToListAsync(ct);
        var headers = new[] { "Code", "FullNameAr", "FullNameEn", "Phone", "Email", "ClinicName", "Address", "Specialization", "DefaultDiscountPercent", "Status", "CreatedAtUtc" };
        var rows = list.Select(d =>
        {
            var cl = d.Clinics.FirstOrDefault(c => c.IsDefault) ?? d.Clinics.FirstOrDefault();
            return new object?[] { d.Code, d.FullNameAr, d.FullNameEn, d.Phone, d.Email, cl?.Name, cl?.Address, d.Specialization, d.DefaultDiscountPercent, d.IsArchived ? "Archived" : "Active", d.CreatedAtUtc.ToString("yyyy-MM-dd") };
        }).ToList();

        var raw = list.Select(d => new { d.Id, d.Code, d.FullNameAr, d.FullNameEn, d.Phone, d.Email, d.Specialization, d.DefaultDiscountPercent, d.IsArchived, d.CreatedAtUtc }).ToList();
        return (headers, rows, raw, "doctors");
    }

    private async Task<(string[] Headers, List<object?[]> Rows, object Raw, string SafeName)> ExportCasesAsync(
        Guid tenantId, DataExportRequest req, bool canPrices, CancellationToken ct)
    {
        var q = db.DentalCases.AsNoTracking().Include(c => c.Doctor).Include(c => c.Items)
            .Where(c => c.TenantId == tenantId && !c.IsDeleted);
        if (req.FromDate.HasValue) q = q.Where(c => c.CreatedAtUtc >= req.FromDate.Value);
        if (req.ToDate.HasValue) q = q.Where(c => c.CreatedAtUtc <= req.ToDate.Value);
        if (!string.IsNullOrWhiteSpace(req.Status) && Enum.TryParse<CaseStatus>(req.Status, true, out var st))
            q = q.Where(c => c.Status == st);

        var list = await q.OrderByDescending(c => c.CreatedAtUtc).ToListAsync(ct);
        var headers = canPrices
            ? new[] { "CaseNumber", "Doctor", "PatientName", "Services", "Teeth", "Status", "CurrentStage", "IsUrgent", "DueDate", "TotalAmount", "IsRemake", "CreatedAt" }
            : new[] { "CaseNumber", "Doctor", "PatientName", "Services", "Teeth", "Status", "CurrentStage", "IsUrgent", "DueDate", "IsRemake", "CreatedAt" };

        var rows = list.Select(c =>
        {
            var svcs = string.Join(" + ", c.Items.Select(i => i.ServiceNameSnapshotEn).Distinct());
            var teeth = string.Join(", ", c.Items.Select(i => i.ToothNumbersCsv).Where(t => !string.IsNullOrWhiteSpace(t)));
            var isRemake = c.ParentCaseId.HasValue || c.Status == CaseStatus.Remake;
            return canPrices
                ? new object?[] { c.CaseNumber, c.Doctor?.FullNameAr, c.PatientName, svcs, teeth, c.Status.ToString(), c.CurrentStageNameEn ?? c.CurrentStageNameAr, c.IsUrgent, c.DueDateUtc.ToString("yyyy-MM-dd"), c.TotalAmount, isRemake, c.CreatedAtUtc.ToString("yyyy-MM-dd") }
                : new object?[] { c.CaseNumber, c.Doctor?.FullNameAr, c.PatientName, svcs, teeth, c.Status.ToString(), c.CurrentStageNameEn ?? c.CurrentStageNameAr, c.IsUrgent, c.DueDateUtc.ToString("yyyy-MM-dd"), isRemake, c.CreatedAtUtc.ToString("yyyy-MM-dd") };
        }).ToList();

        var raw = list.Select(c => new { c.Id, c.CaseNumber, Doctor = c.Doctor?.FullNameAr, c.PatientName, Status = c.Status.ToString(), c.CurrentStageNameEn, c.IsUrgent, c.DueDateUtc, TotalAmount = canPrices ? c.TotalAmount : (decimal?)null, IsRemake = c.ParentCaseId.HasValue || c.Status == CaseStatus.Remake, c.CreatedAtUtc }).ToList();
        return (headers, rows, raw, "cases");
    }

    private async Task<(string[] Headers, List<object?[]> Rows, object Raw, string SafeName)> ExportEmployeesAsync(
        Guid tenantId, bool isLeadership, CancellationToken ct)
    {
        if (!isLeadership)
            throw new UnauthorizedAccessException("Only laboratory leadership can export employees.");

        var list = await db.Users.AsNoTracking()
            .Where(u => u.TenantId == tenantId && u.Role != AppRoles.Doctor)
            .OrderBy(u => u.FullName)
            .Select(u => new { u.Id, u.FullName, u.Email, u.PhoneNumber, u.Role, u.SpecialtyLabel, u.IsActive, u.CreatedAtUtc })
            .ToListAsync(ct);

        var headers = new[] { "FullName", "Email", "Phone", "Role", "Specialty", "Active", "CreatedAt" };
        var rows = list.Select(u => new object?[] { u.FullName, u.Email, u.PhoneNumber, u.Role, u.SpecialtyLabel, u.IsActive, u.CreatedAtUtc.ToString("yyyy-MM-dd") }).ToList();
        return (headers, rows, list, "employees");
    }

    private async Task<(string[] Headers, List<object?[]> Rows, object Raw, string SafeName)> ExportSuppliersAsync(
        Guid tenantId, bool canInventory, CancellationToken ct)
    {
        if (!canInventory)
            throw new UnauthorizedAccessException("Inventory or finance permission is required to export suppliers.");

        var list = await db.Suppliers.AsNoTracking().Where(s => s.TenantId == tenantId).OrderBy(s => s.Name).ToListAsync(ct);
        var headers = new[] { "Name", "Phone", "Address", "OpeningBalance", "Active", "Notes" };
        var rows = list.Select(s => new object?[] { s.Name, s.Phone, s.Address, s.OpeningBalance, s.IsActive, s.Notes }).ToList();
        var raw = list.Select(s => new { s.Id, s.Name, s.Phone, s.Address, s.OpeningBalance, s.IsActive, s.Notes }).ToList();
        return (headers, rows, raw, "suppliers");
    }

    private async Task<(string[] Headers, List<object?[]> Rows, object Raw, string SafeName)> ExportInventoryAsync(
        Guid tenantId, bool canInventory, DataExportRequest req, CancellationToken ct)
    {
        if (!canInventory)
            throw new UnauthorizedAccessException("Inventory permission is required to export inventory.");

        var q = db.InventoryItems.AsNoTracking().Where(i => i.TenantId == tenantId);
        if (string.Equals(req.Status, "LowStock", StringComparison.OrdinalIgnoreCase))
            q = q.Where(i => i.QuantityOnHand <= i.ReorderLevel);

        var list = await q.OrderBy(i => i.Category).ThenBy(i => i.Name).ToListAsync(ct);
        var headers = new[] { "Name", "Category", "SKU", "Supplier", "Unit", "QuantityOnHand", "ReorderLevel", "UnitCost", "StockValue", "Active" };
        var rows = list.Select(i => new object?[] { i.Name, i.Category, i.Sku, i.SupplierNameSnapshot, i.Unit, i.QuantityOnHand, i.ReorderLevel, i.UnitCost, decimal.Round(i.QuantityOnHand * i.UnitCost, 2), i.IsActive }).ToList();
        var raw = list.Select(i => new { i.Id, i.Name, i.Category, i.Sku, i.SupplierNameSnapshot, i.Unit, i.QuantityOnHand, i.ReorderLevel, i.UnitCost, i.IsActive }).ToList();
        return (headers, rows, raw, "inventory");
    }

    private async Task<(string[] Headers, List<object?[]> Rows, object Raw, string SafeName)> ExportInvoicesAsync(
        Guid tenantId, bool canFinance, DataExportRequest req, CancellationToken ct)
    {
        if (!canFinance)
            throw new UnauthorizedAccessException("Finance permission is required to export invoices.");

        var q = db.Invoices.AsNoTracking().Include(i => i.Doctor).Where(i => i.TenantId == tenantId);
        if (req.FromDate.HasValue) q = q.Where(i => i.IssueDateUtc >= req.FromDate.Value);
        if (req.ToDate.HasValue) q = q.Where(i => i.IssueDateUtc <= req.ToDate.Value);
        if (!string.IsNullOrWhiteSpace(req.Status) && Enum.TryParse<InvoiceStatus>(req.Status, true, out var st))
            q = q.Where(i => i.Status == st);

        var list = await q.OrderByDescending(i => i.IssueDateUtc).ToListAsync(ct);
        var headers = new[] { "InvoiceNumber", "Type", "Doctor", "Status", "IssueDate", "Subtotal", "Discount", "Total", "Paid", "BalanceDue" };
        var rows = list.Select(i => new object?[] { i.InvoiceNumber, i.DocumentType.ToString(), i.Doctor?.FullNameAr, i.Status.ToString(), i.IssueDateUtc.ToString("yyyy-MM-dd"), i.Subtotal, i.DiscountAmount, i.TotalAmount, i.PaidAmount, i.BalanceDue }).ToList();
        var raw = list.Select(i => new { i.Id, i.InvoiceNumber, DocumentType = i.DocumentType.ToString(), Doctor = i.Doctor?.FullNameAr, Status = i.Status.ToString(), i.IssueDateUtc, i.TotalAmount, i.PaidAmount, i.BalanceDue }).ToList();
        return (headers, rows, raw, "invoices");
    }

    private async Task<(string[] Headers, List<object?[]> Rows, object Raw, string SafeName)> ExportPaymentsAsync(
        Guid tenantId, bool canFinance, DataExportRequest req, CancellationToken ct)
    {
        if (!canFinance)
            throw new UnauthorizedAccessException("Finance permission is required to export payments.");

        var q = db.Payments.AsNoTracking().Include(p => p.Doctor).Where(p => p.TenantId == tenantId);
        if (req.FromDate.HasValue) q = q.Where(p => p.PaymentDateUtc >= req.FromDate.Value);
        if (req.ToDate.HasValue) q = q.Where(p => p.PaymentDateUtc <= req.ToDate.Value);

        var list = await q.OrderByDescending(p => p.PaymentDateUtc).ToListAsync(ct);
        var headers = new[] { "ReceiptNumber", "Doctor", "PaymentDate", "Method", "Amount", "Unallocated", "Reference", "Notes" };
        var rows = list.Select(p => new object?[] { p.ReceiptNumber, p.Doctor?.FullNameAr, p.PaymentDateUtc.ToString("yyyy-MM-dd"), p.Method.ToString(), p.Amount, p.UnallocatedAmount, p.ReferenceNumber, p.Notes }).ToList();
        var raw = list.Select(p => new { p.Id, p.ReceiptNumber, Doctor = p.Doctor?.FullNameAr, p.PaymentDateUtc, Method = p.Method.ToString(), p.Amount, p.ReferenceNumber, p.Notes }).ToList();
        return (headers, rows, raw, "payments");
    }

    private async Task<(string[] Headers, List<object?[]> Rows, object Raw, string SafeName)> ExportRemakesAsync(
        Guid tenantId, DataExportRequest req, bool canPrices, CancellationToken ct)
    {
        var q = db.DentalCases.AsNoTracking().Include(c => c.Doctor).Include(c => c.Items)
            .Where(c => c.TenantId == tenantId && !c.IsDeleted && (c.ParentCaseId != null || c.Status == CaseStatus.Remake));
        if (req.FromDate.HasValue) q = q.Where(c => c.CreatedAtUtc >= req.FromDate.Value);
        if (req.ToDate.HasValue) q = q.Where(c => c.CreatedAtUtc <= req.ToDate.Value);

        var list = await q.OrderByDescending(c => c.CreatedAtUtc).ToListAsync(ct);
        var headers = new[] { "RemakeNumber", "Doctor", "Scope", "Reason", "ResponsibleParty", "PaymentType", "Status", "Cost", "CreatedAt", "CompletedAt" };
        var rows = list.Select(c => new object?[] { c.CaseNumber, c.Doctor?.FullNameAr, c.RemakeScope.ToString(), c.RemakeReason, c.RemakeFaultParty.ToString(), c.RemakePaymentType.ToString(), c.Status.ToString(), canPrices ? c.RemakeCost : 0m, c.CreatedAtUtc.ToString("yyyy-MM-dd"), c.DeliveredAtUtc?.ToString("yyyy-MM-dd") }).ToList();
        var raw = list.Select(c => new { c.Id, c.CaseNumber, Doctor = c.Doctor?.FullNameAr, Scope = c.RemakeScope.ToString(), c.RemakeReason, Fault = c.RemakeFaultParty.ToString(), PaymentType = c.RemakePaymentType.ToString(), Cost = canPrices ? c.RemakeCost : (decimal?)null, Status = c.Status.ToString(), c.CreatedAtUtc }).ToList();
        return (headers, rows, raw, "remakes");
    }

    private async Task<(string[] Headers, List<object?[]> Rows, object Raw, string SafeName)> ExportProductionHistoryAsync(
        Guid tenantId, DataExportRequest req, CancellationToken ct)
    {
        var q = db.CaseStageActionLogs.AsNoTracking().Where(l => l.TenantId == tenantId);
        if (req.FromDate.HasValue) q = q.Where(l => l.CreatedAtUtc >= req.FromDate.Value);
        if (req.ToDate.HasValue) q = q.Where(l => l.CreatedAtUtc <= req.ToDate.Value);

        var list = await q.OrderByDescending(l => l.CreatedAtUtc).Take(5000).ToListAsync(ct);
        var caseIds = list.Select(l => l.CaseId).Distinct().ToList();
        var caseNums = await db.DentalCases.AsNoTracking().Where(c => caseIds.Contains(c.Id)).ToDictionaryAsync(c => c.Id, c => c.CaseNumber, ct);

        var headers = new[] { "Timestamp", "CaseNumber", "Action", "FromStage", "ToStage", "Actor", "Reason" };
        var rows = list.Select(l => new object?[] { l.CreatedAtUtc.ToString("yyyy-MM-dd HH:mm"), caseNums.GetValueOrDefault(l.CaseId, l.CaseId.ToString()), l.ActionType.ToString(), l.FromStageName, l.ToStageName, l.ActorName, l.Reason }).ToList();
        var raw = list.Select(l => new { l.Id, CaseNumber = caseNums.GetValueOrDefault(l.CaseId), Action = l.ActionType.ToString(), l.FromStageName, l.ToStageName, l.ActorName, l.Reason, l.CreatedAtUtc }).ToList();
        return (headers, rows, raw, "production-history");
    }

    private async Task<(string[] Headers, List<object?[]> Rows, object Raw, string SafeName)> ExportDepartmentsAsync(
        Guid tenantId, CancellationToken ct)
    {
        var list = await db.LabDepartments.AsNoTracking().Include(d => d.Members)
            .Where(d => d.TenantId == tenantId).OrderBy(d => d.SortOrder).ToListAsync(ct);
        var headers = new[] { "Code", "NameAr", "NameEn", "NameFr", "Color", "MembersCount", "SortOrder", "Active" };
        var rows = list.Select(d => new object?[] { d.Code, d.NameAr, d.NameEn, d.NameFr, d.ColorHex, d.Members.Count, d.SortOrder, d.IsActive }).ToList();
        var raw = list.Select(d => new { d.Id, d.Code, d.NameAr, d.NameEn, d.NameFr, d.ColorHex, MembersCount = d.Members.Count, d.SortOrder, d.IsActive }).ToList();
        return (headers, rows, raw, "departments");
    }

    private async Task<(string[] Headers, List<object?[]> Rows, object Raw, string SafeName)> ExportServicesAsync(
        Guid tenantId, bool canPrices, CancellationToken ct)
    {
        var list = await db.LabServices.AsNoTracking().Where(s => s.TenantId == tenantId).OrderBy(s => s.SortOrder).ToListAsync(ct);
        var headers = new[] { "Code", "Category", "NameAr", "NameEn", "NameFr", "Material", "DefaultPrice", "EstimatedDays", "RequiresDoctorApproval", "Active" };
        var rows = list.Select(s => new object?[] { s.Code, s.Category, s.NameAr, s.NameEn, s.NameFr, s.Material, canPrices ? s.DefaultPrice : 0m, s.EstimatedDays, s.RequiresDoctorApproval, s.IsActive }).ToList();
        var raw = list.Select(s => new { s.Id, s.Code, s.Category, s.NameAr, s.NameEn, s.NameFr, s.Material, DefaultPrice = canPrices ? s.DefaultPrice : (decimal?)null, s.EstimatedDays, s.RequiresDoctorApproval, s.IsActive }).ToList();
        return (headers, rows, raw, "services");
    }

    private async Task<(string[] Headers, List<object?[]> Rows, object Raw, string SafeName)> ExportWorkflowsAsync(
        Guid tenantId, CancellationToken ct)
    {
        var list = await db.WorkflowTemplates.AsNoTracking().Include(w => w.Stages)
            .Where(w => w.TenantId == tenantId).OrderBy(w => w.NameEn).ToListAsync(ct);
        var headers = new[] { "Code", "NameAr", "NameEn", "NameFr", "IsDefault", "Active", "StagesCount", "StagesSequence" };
        var rows = list.Select(w => new object?[]
        {
            w.Code, w.NameAr, w.NameEn, w.NameFr, w.IsDefault, w.IsActive, w.Stages.Count,
            string.Join(" -> ", w.Stages.OrderBy(s => s.SortOrder).Select(s => s.NameEn)),
        }).ToList();
        var raw = list.Select(w => new
        {
            w.Id, w.Code, w.NameAr, w.NameEn, w.NameFr, w.IsDefault, w.IsActive,
            Stages = w.Stages.OrderBy(s => s.SortOrder).Select(s => new { s.SortOrder, s.NameAr, s.NameEn, s.NameFr, s.EstimatedHours, s.IsMandatory, s.RequiresDoctorApproval }),
        }).ToList();
        return (headers, rows, raw, "workflows");
    }

    // ═════════════════════════════════════════════════════════════════════════
    // HELPERS (RFC-4180 UTF-8 CSV, ClosedXML Excel, ZIP, Validation)
    // ═════════════════════════════════════════════════════════════════════════

    private sealed record ExistingDoctorLookup(Guid Id, string NameAr, string NameEn, string Phone, string? Email);

    private static List<DoctorImportRowValidation> ValidateRows(
        IReadOnlyList<string> headers,
        IReadOnlyList<List<string>> rows,
        DoctorImportMapping mapping,
        IReadOnlyList<ExistingDoctorLookup> existing)
    {
        var byPhone = new Dictionary<string, Guid>(StringComparer.OrdinalIgnoreCase);
        var byEmail = new Dictionary<string, Guid>(StringComparer.OrdinalIgnoreCase);
        var byName = new Dictionary<string, Guid>(StringComparer.OrdinalIgnoreCase);

        foreach (var d in existing)
        {
            var np = NormalizeDigits(d.Phone);
            if (np.Length >= 7 && !byPhone.ContainsKey(np)) byPhone[np] = d.Id;
            if (!string.IsNullOrWhiteSpace(d.Email) && !byEmail.ContainsKey(d.Email.Trim())) byEmail[d.Email.Trim()] = d.Id;
            if (!string.IsNullOrWhiteSpace(d.NameAr) && !byName.ContainsKey(d.NameAr.Trim())) byName[d.NameAr.Trim()] = d.Id;
            if (!string.IsNullOrWhiteSpace(d.NameEn) && !byName.ContainsKey(d.NameEn.Trim())) byName[d.NameEn.Trim()] = d.Id;
        }

        var seenFilePhones = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        var seenFileEmails = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        var result = new List<DoctorImportRowValidation>(rows.Count);

        for (var i = 0; i < rows.Count; i++)
        {
            var r = rows[i];
            var rowNum = i + 2; // 1-based header = row 1
            var name = GetCol(headers, r, mapping.DoctorName);
            var phone = GetCol(headers, r, mapping.Phone);
            var email = NullIfEmpty(GetCol(headers, r, mapping.Email));
            var clinic = NullIfEmpty(GetCol(headers, r, mapping.ClinicName));
            var defaultPricing = NullIfEmpty(GetCol(headers, r, mapping.DefaultPricing));

            var errors = new List<string>();
            if (string.IsNullOrWhiteSpace(name) || name.Length < 2)
                errors.Add("Doctor name is required (min 2 chars).");
            var digits = NormalizeDigits(phone);
            if (digits.Length < 7)
                errors.Add("Valid phone number is required (min 7 digits).");
            if (email is not null && !EmailRegex().IsMatch(email))
                errors.Add("Invalid email format.");
            if (defaultPricing is not null && ParseDiscountOrPricing(defaultPricing) is null)
                errors.Add("Invalid numeric value for Default Pricing / Discount.");

            if (errors.Count > 0)
            {
                result.Add(new DoctorImportRowValidation(rowNum, name, phone, email, clinic, "Error", null, null, errors));
                continue;
            }

            Guid? dupId = null;
            string? dupReason = null;

            if (byPhone.TryGetValue(digits, out var phoneMatch))
            {
                dupId = phoneMatch;
                dupReason = "Phone already exists";
            }
            else if (email is not null && byEmail.TryGetValue(email, out var emailMatch))
            {
                dupId = emailMatch;
                dupReason = "Email already exists";
            }
            else if (byName.TryGetValue(name, out var nameMatch))
            {
                dupId = nameMatch;
                dupReason = "Doctor name already exists";
            }
            else if (!seenFilePhones.Add(digits))
            {
                dupReason = "Duplicate phone in uploaded CSV";
            }
            else if (email is not null && !seenFileEmails.Add(email))
            {
                dupReason = "Duplicate email in uploaded CSV";
            }

            if (dupReason is not null)
            {
                result.Add(new DoctorImportRowValidation(rowNum, name, phone, email, clinic, "Duplicate", dupReason, dupId, []));
            }
            else
            {
                result.Add(new DoctorImportRowValidation(rowNum, name, phone, email, clinic, "Valid", null, null, []));
            }
        }

        return result;
    }

    private static (List<string> Headers, List<List<string>> Rows) ParseCsv(Stream stream)
    {
        if (stream.CanSeek) stream.Position = 0;
        using var reader = new StreamReader(stream, Encoding.UTF8, detectEncodingFromByteOrderMarks: true, leaveOpen: true);
        var content = reader.ReadToEnd();
        if (content.Length > 0 && content[0] == '\uFEFF') content = content[1..];

        var records = new List<List<string>>();
        var currentRow = new List<string>();
        var sb = new StringBuilder();
        var inQuotes = false;

        for (var i = 0; i < content.Length; i++)
        {
            var ch = content[i];
            if (inQuotes)
            {
                if (ch == '"')
                {
                    if (i + 1 < content.Length && content[i + 1] == '"')
                    {
                        sb.Append('"');
                        i++;
                    }
                    else
                    {
                        inQuotes = false;
                    }
                }
                else
                {
                    sb.Append(ch);
                }
            }
            else
            {
                if (ch == '"')
                {
                    inQuotes = true;
                }
                else if (ch == ',' || ch == ';')
                {
                    currentRow.Add(sb.ToString().Trim());
                    sb.Clear();
                }
                else if (ch == '\r')
                {
                    if (i + 1 < content.Length && content[i + 1] == '\n') i++;
                    currentRow.Add(sb.ToString().Trim());
                    sb.Clear();
                    if (currentRow.Any(c => !string.IsNullOrWhiteSpace(c))) records.Add(currentRow);
                    currentRow = [];
                }
                else if (ch == '\n')
                {
                    currentRow.Add(sb.ToString().Trim());
                    sb.Clear();
                    if (currentRow.Any(c => !string.IsNullOrWhiteSpace(c))) records.Add(currentRow);
                    currentRow = [];
                }
                else
                {
                    sb.Append(ch);
                }
            }
        }

        if (sb.Length > 0 || currentRow.Count > 0)
        {
            currentRow.Add(sb.ToString().Trim());
            if (currentRow.Any(c => !string.IsNullOrWhiteSpace(c))) records.Add(currentRow);
        }

        if (records.Count == 0) return ([], []);
        var headers = records[0];
        var dataRows = records.Skip(1).ToList();
        return (headers, dataRows);
    }

    private static Dictionary<string, string> SuggestDoctorMapping(IReadOnlyList<string> headers)
    {
        var map = new Dictionary<string, string>();
        void TryMatch(string targetField, params string[] keywords)
        {
            foreach (var h in headers)
            {
                var norm = h.Trim().ToLowerInvariant();
                if (keywords.Any(k => norm == k || norm.Contains(k)))
                {
                    map[targetField] = h;
                    return;
                }
            }
        }

        TryMatch("doctorName", "doctor name", "doctor", "name", "اسم الطبيب", "الطبيب", "الاسم", "nom du dentiste", "dentiste", "nom");
        TryMatch("phone", "phone", "mobile", "tel", "هاتف", "تليفون", "موبايل", "جوال", "téléphone", "telephone");
        TryMatch("email", "email", "e-mail", "بريد", "إيميل", "ايميل", "courriel");
        TryMatch("clinicName", "clinic name", "clinic", "عيادة", "العيادة", "clinique", "cabinet");
        TryMatch("branch", "branch", "city", "فرع", "الفرع", "المدينة", "ville", "succursale");
        TryMatch("address", "address", "عنوان", "العنوان", "adresse");
        TryMatch("specialization", "specialization", "specialty", "تخصص", "التخصص", "spécialité", "specialite");
        TryMatch("defaultPricing", "default pricing", "pricing", "discount", "تسعير", "خصم", "tarif");
        TryMatch("notes", "notes", "note", "ملاحظات", "remarques");
        TryMatch("status", "status", "حالة", "الحالة", "statut");
        return map;
    }

    private static string GetCol(IReadOnlyList<string> headers, IReadOnlyList<string> row, string? colName)
    {
        if (string.IsNullOrWhiteSpace(colName)) return string.Empty;
        for (var i = 0; i < headers.Count; i++)
        {
            if (headers[i].Equals(colName, StringComparison.OrdinalIgnoreCase))
                return i < row.Count ? row[i].Trim() : string.Empty;
        }
        return string.Empty;
    }

    private static string? NullIfEmpty(string? s) => string.IsNullOrWhiteSpace(s) ? null : s.Trim();

    private static string NormalizeDigits(string? s)
    {
        if (string.IsNullOrWhiteSpace(s)) return string.Empty;
        var sb = new StringBuilder(s.Length);
        foreach (var ch in s)
        {
            if (ch is >= '0' and <= '9') sb.Append(ch);
            else if (ch is >= '٠' and <= '٩') sb.Append((char)('0' + (ch - '٠')));
        }
        return sb.ToString();
    }

    private static decimal? ParseDiscountOrPricing(string? raw)
    {
        if (string.IsNullOrWhiteSpace(raw)) return null;
        var cleaned = raw.Replace("%", "").Trim();
        if (decimal.TryParse(cleaned, NumberStyles.Any, CultureInfo.InvariantCulture, out var val))
            return Math.Clamp(val, 0m, 100m);
        return null;
    }

    private static bool? ParseArchivedStatus(string? raw)
    {
        if (string.IsNullOrWhiteSpace(raw)) return null;
        var v = raw.Trim().ToLowerInvariant();
        if (v is "inactive" or "archived" or "disabled" or "مؤرشف" or "غير نشط" or "معطل" or "inactif" or "archivé")
            return true;
        if (v is "active" or "enabled" or "نشط" or "مفعل" or "actif")
            return false;
        return null;
    }

    private async Task<UserPermissionsDto> ResolveCallerPermissionsAsync(CancellationToken ct)
    {
        if (!currentUser.UserId.HasValue) return new UserPermissionsDto();
        var snap = await accessResolver.GetAsync(currentUser.UserId.Value, ct);
        return snap?.Permissions ?? new UserPermissionsDto();
    }

    private static byte[] BuildCsvBytes(string[] headers, IEnumerable<object?[]> rows)
    {
        var sb = new StringBuilder();
        sb.AppendLine(string.Join(",", headers.Select(EscapeCsvCell)));
        foreach (var row in rows)
            sb.AppendLine(string.Join(",", row.Select(v => EscapeCsvCell(FormatCell(v)))));

        var body = Encoding.UTF8.GetBytes(sb.ToString());
        var result = new byte[Utf8Bom.Length + body.Length];
        Buffer.BlockCopy(Utf8Bom, 0, result, 0, Utf8Bom.Length);
        Buffer.BlockCopy(body, 0, result, Utf8Bom.Length, body.Length);
        return result;
    }

    private static string FormatCell(object? value) => value switch
    {
        null => string.Empty,
        decimal d => d.ToString("0.##", CultureInfo.InvariantCulture),
        DateTimeOffset dto => dto.ToString("yyyy-MM-dd HH:mm", CultureInfo.InvariantCulture),
        bool b => b ? "Yes" : "No",
        _ => value.ToString() ?? string.Empty,
    };

    /// <summary>Characters a spreadsheet treats as the start of a formula (tab and CR included: Excel strips them first).</summary>
    private static bool IsFormulaLead(char c) => c is '=' or '+' or '-' or '@' or '\t' or '\r';

    private static string EscapeCsvCell(string s)
    {
        // Guard against spreadsheet formula injection
        if (s.Length > 0 && IsFormulaLead(s[0]))
        {
            if (!decimal.TryParse(s, NumberStyles.Any, CultureInfo.InvariantCulture, out _))
                s = "'" + s;
        }
        if (s.Contains(',') || s.Contains('"') || s.Contains('\n') || s.Contains('\r'))
            return "\"" + s.Replace("\"", "\"\"") + "\"";
        return s;
    }

    private static byte[] BuildExcelBytes(string sheetTitle, string[] headers, List<object?[]> rows)
    {
        using var wb = new XLWorkbook();
        var safeSheet = sheetTitle.Length > 28 ? sheetTitle[..28] : sheetTitle;
        var ws = wb.Worksheets.Add(safeSheet);

        for (var c = 0; c < headers.Length; c++)
        {
            var cell = ws.Cell(1, c + 1);
            cell.Value = headers[c];
            cell.Style.Font.Bold = true;
            cell.Style.Fill.BackgroundColor = XLColor.FromHtml("#0D9488");
            cell.Style.Font.FontColor = XLColor.White;
        }

        for (var r = 0; r < rows.Count; r++)
        {
            var row = rows[r];
            for (var c = 0; c < row.Length; c++)
            {
                var v = row[c];
                var cell = ws.Cell(r + 2, c + 1);
                if (v is decimal d) cell.Value = d;
                else if (v is int i) cell.Value = i;
                else if (v is bool b) cell.Value = b ? "Yes" : "No";
                else cell.Value = EscapeFormulaForExcel(FormatCell(v));
            }
        }

        ws.Columns().AdjustToContents(10, 48);
        using var ms = new MemoryStream();
        wb.SaveAs(ms);
        return ms.ToArray();
    }

    private static string EscapeFormulaForExcel(string s)
    {
        if (s.Length > 0 && IsFormulaLead(s[0]))
        {
            if (!decimal.TryParse(s, NumberStyles.Any, CultureInfo.InvariantCulture, out _))
                return "'" + s;
        }
        return s;
    }

    private static void WriteJsonEntry(ZipArchive zip, string path, object value)
    {
        var bytes = JsonSerializer.SerializeToUtf8Bytes(value, JsonOpts);
        WriteBytesEntry(zip, path, bytes);
    }

    private static void WriteBytesEntry(ZipArchive zip, string path, byte[] bytes)
    {
        var entry = zip.CreateEntry(path, CompressionLevel.Optimal);
        using var es = entry.Open();
        es.Write(bytes, 0, bytes.Length);
    }

    private static string SanitizeZipFileName(string name)
    {
        var invalid = Path.GetInvalidFileNameChars();
        var sb = new StringBuilder(name.Length);
        foreach (var ch in name)
            sb.Append(invalid.Contains(ch) ? '_' : ch);
        var res = sb.ToString().Trim();
        return res.Length > 120 ? res[..120] : res;
    }

    [GeneratedRegex(@"^[^@\s]+@[^@\s]+\.[^@\s]+$", RegexOptions.Compiled)]
    private static partial Regex EmailRegex();
}
