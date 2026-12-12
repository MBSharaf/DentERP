using System.Security.Cryptography;
using System.Text.Json;
using Denttag.Application.Abstractions;
using Denttag.Application.Accounting;
using Denttag.Application.Outsourcing;
using Denttag.Application.Platform;
using Denttag.Application.Staff;
using Denttag.Domain.Entities;
using Denttag.Domain.Enums;
using Denttag.Domain.Exceptions;
using Denttag.Infrastructure.Identity;
using Denttag.Infrastructure.Persistence;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.EntityFrameworkCore;

namespace Denttag.Infrastructure.Services;

public sealed class OutsourcingService(
    AppDbContext db,
    ITenantContext tenantContext,
    ICurrentUser currentUser,
    ITenantSequenceGenerator sequences,
    IAccountingEngine accounting,
    IFileStorageService storage,
    IDataProtectionProvider dataProtection,
    INotificationService notifications,
    IUserAccessResolver accessResolver) : IOutsourcingService
{
    /// <summary>Files a supplier link may see; everything else (receipt/QC photos, internal docs) stays in the lab.</summary>
    private static readonly HashSet<string> SupplierVisibleFileKinds = new(StringComparer.Ordinal) { "DesignFile", "ReferenceImage" };

    private static readonly JsonSerializerOptions JsonOpts = new(JsonSerializerDefaults.Web);
    private readonly IDataProtector _protector = dataProtection.CreateProtector("Denttag.SupplierShareLinks.v1");

    public async Task<IReadOnlyList<OutsourcingRequestDto>> ListAsync(
        Guid? caseId = null,
        Guid? supplierId = null,
        OutsourcingStatus? status = null,
        CancellationToken ct = default)
    {
        var paged = await ListPagedAsync(1, 200, caseId, supplierId, status, ct);
        return paged.Items;
    }

    public async Task<Denttag.Application.Common.PagedResult<OutsourcingRequestDto>> ListPagedAsync(
        int page,
        int pageSize,
        Guid? caseId = null,
        Guid? supplierId = null,
        OutsourcingStatus? status = null,
        CancellationToken ct = default)
    {
        var normPage = page < 1 ? 1 : page;
        var normSize = pageSize is < 1 or > 200 ? 25 : pageSize;

        var baseQ = db.OutsourcingRequests.AsNoTracking().AsQueryable();
        if (caseId.HasValue) baseQ = baseQ.Where(r => r.CaseId == caseId.Value);
        if (supplierId.HasValue) baseQ = baseQ.Where(r => r.SupplierId == supplierId.Value);
        if (status.HasValue) baseQ = baseQ.Where(r => r.Status == status.Value);

        var total = await baseQ.CountAsync(ct);
        if (total == 0)
            return Denttag.Application.Common.PagedResult<OutsourcingRequestDto>.Create([], normPage, normSize, 0);

        var list = await baseQ
            .Include(r => r.Supplier)
            .Include(r => r.Items)
            .Include(r => r.Files)
            .Include(r => r.Receipts)
            .Include(r => r.Inspections)
            .Include(r => r.History)
            .Include(r => r.Payments)
            .AsSplitQuery()
            .OrderByDescending(r => r.CreatedAtUtc)
            .Skip((normPage - 1) * normSize)
            .Take(normSize)
            .ToListAsync(ct);

        var access = await ResolveAccessAsync(ct);
        var items = list.Select(r => Redact(Map(r), access)).ToList();
        return Denttag.Application.Common.PagedResult<OutsourcingRequestDto>.Create(items, normPage, normSize, total);
    }

    public async Task<OutsourcingRequestDto> GetByIdAsync(Guid id, CancellationToken ct = default)
    {
        var entity = await LoadFullTrackedOrUntrackedAsync(id, tracked: false, ct);
        return Redact(Map(entity), await ResolveAccessAsync(ct));
    }

    private readonly record struct CallerAccess(bool Finance, bool ShareLinks);

    /// <summary>Costs and payments are finance data; live supplier tokens belong to whoever manages assignments.</summary>
    private async Task<CallerAccess> ResolveAccessAsync(CancellationToken ct)
    {
        if (currentUser.Role is AppRoles.LabOwner or AppRoles.LabManager) return new CallerAccess(true, true);
        var perms = currentUser.UserId is Guid uid ? (await accessResolver.GetAsync(uid, ct))?.Permissions : null;
        return new CallerAccess(
            currentUser.Role == AppRoles.Accountant || perms?.CanViewFinance == true,
            perms?.CanAssignTechnicians == true);
    }

    private static OutsourcingRequestDto Redact(OutsourcingRequestDto d, CallerAccess access)
    {
        if (!access.ShareLinks) d = d with { ShareToken = null };
        if (access.Finance) return d;
        return d with
        {
            EstimatedCost = 0m,
            AgreedCost = 0m,
            ActualCost = 0m,
            SupplierInvoiceNumber = null,
            PaidAmount = 0m,
            RemainingAmount = 0m,
            Items = d.Items.Select(i => i with { UnitEstimatedCost = 0m, UnitActualCost = 0m }).ToList(),
            Receipts = d.Receipts.Select(r => r with { ActualCost = 0m }).ToList(),
            Payments = [],
        };
    }

    public async Task<OutsourcingRequestDto> CreateAsync(CreateOutsourcingRequest request, CancellationToken ct = default)
    {
        var tenantId = tenantContext.GetRequiredTenantId();
        if (request.Items is null || request.Items.Count == 0)
            throw new DomainRuleException("يجب اختيار بند أو سن واحد على الأقل للتصنيع الخارجي.", "outsourcing_items_required");

        var dentalCase = await db.DentalCases.AsNoTracking()
                             .Include(c => c.Items)
                             .Include(c => c.Attachments)
                             .FirstOrDefaultAsync(c => c.Id == request.CaseId, ct)
                         ?? throw new NotFoundException(nameof(DentalCase), request.CaseId);

        var supplier = await db.Suppliers.AsNoTracking().FirstOrDefaultAsync(s => s.Id == request.SupplierId, ct)
                       ?? throw new NotFoundException(nameof(Supplier), request.SupplierId);

        var seq = await sequences.NextOutsourcingAsync(tenantId, ct);
        var now = DateTimeOffset.UtcNow;
        var reqNumber = $"OUT-{now.Year}-{seq:D5}";

        var items = request.Items.Select(i => new OutsourcingItem
        {
            TenantId = tenantId,
            CaseItemId = i.CaseItemId,
            ToothNumbersCsv = i.ToothNumbersCsv?.Trim() ?? string.Empty,
            ServiceName = string.IsNullOrWhiteSpace(i.ServiceName) ? "Restoration" : i.ServiceName.Trim(),
            Material = i.Material?.Trim() ?? string.Empty,
            Shade = string.IsNullOrWhiteSpace(i.Shade) ? "A2" : i.Shade.Trim().ToUpperInvariant(),
            QuantitySent = Math.Max(1, i.QuantitySent),
            UnitEstimatedCost = decimal.Round(Math.Max(0m, i.UnitEstimatedCost), 5, MidpointRounding.AwayFromZero),
        }).ToList();

        var estCost = request.EstimatedCost > 0m
            ? decimal.Round(request.EstimatedCost, 5, MidpointRounding.AwayFromZero)
            : decimal.Round(items.Sum(i => i.QuantitySent * i.UnitEstimatedCost), 5, MidpointRounding.AwayFromZero);
        var agreedCost = decimal.Round(Math.Max(0m, request.AgreedCost), 5, MidpointRounding.AwayFromZero);

        var files = new List<OutsourcingFile>();
        if (request.CaseAttachmentIds is { Count: > 0 })
        {
            var atts = dentalCase.Attachments.Where(a => request.CaseAttachmentIds.Contains(a.Id)).ToList();
            foreach (var a in atts)
            {
                files.Add(new OutsourcingFile
                {
                    TenantId = tenantId,
                    FileKind = "ReferenceImage",
                    FileName = a.OriginalFileName,
                    StorageKey = a.StorageKey,
                    ContentType = a.ContentType,
                    SizeBytes = a.SizeBytes,
                    SourceAttachmentId = a.Id,
                    UploadedByName = currentUser.FullName,
                });
            }
        }

        if (request.CaseDesignIds is { Count: > 0 })
        {
            var designs = await db.CaseDesigns.AsNoTracking()
                .Where(d => d.CaseId == dentalCase.Id && request.CaseDesignIds.Contains(d.Id))
                .ToListAsync(ct);
            foreach (var d in designs)
            {
                files.Add(new OutsourcingFile
                {
                    TenantId = tenantId,
                    FileKind = "DesignFile",
                    FileName = d.FileName,
                    StorageKey = d.StorageKey,
                    ContentType = d.ContentType,
                    SizeBytes = d.SizeBytes,
                    SourceDesignId = d.Id,
                    UploadedByName = currentUser.FullName,
                });
            }
        }

        string? tokenHash = null;
        string? protectedToken = null;
        DateTimeOffset? shareExpires = null;
        if (request.GenerateShareLink)
        {
            var raw = GenerateRandomToken();
            tokenHash = JwtTokenService.HashToken(raw);
            protectedToken = _protector.Protect(raw);
            shareExpires = request.ShareExpiryDays is > 0 ? now.AddDays(Math.Clamp(request.ShareExpiryDays.Value, 1, 365)) : now.AddDays(14);
        }

        var entity = new OutsourcingRequest
        {
            TenantId = tenantId,
            RequestNumber = reqNumber,
            CaseId = dentalCase.Id,
            CaseNumberSnapshot = dentalCase.CaseNumber,
            SupplierId = supplier.Id,
            SupplierNameSnapshot = supplier.Name,
            TechnicalInstructions = request.TechnicalInstructions?.Trim() ?? string.Empty,
            Notes = request.Notes?.Trim(),
            ExpectedDeliveryDateUtc = request.ExpectedDeliveryDateUtc == default ? now.AddDays(3) : request.ExpectedDeliveryDateUtc,
            EstimatedCost = estCost,
            AgreedCost = agreedCost,
            ActualCost = 0m,
            PaidAmount = 0m,
            RemainingAmount = agreedCost > 0m ? agreedCost : estCost,
            PaymentStatus = PurchasePaymentStatus.Unpaid,
            Status = OutsourcingStatus.Draft,
            ResumeStageId = request.ResumeStageId,
            ShareTokenHash = tokenHash,
            ProtectedShareToken = protectedToken,
            ShareExpiresAtUtc = shareExpires,
            ShareRevoked = false,
            CreatedByUserId = currentUser.UserId ?? Guid.Empty,
            CreatedByName = currentUser.FullName,
            Items = items,
            Files = files,
            History =
            [
                new OutsourcingStatusHistory
                {
                    TenantId = tenantId,
                    FromStatus = OutsourcingStatus.Draft,
                    ToStatus = OutsourcingStatus.Draft,
                    ActorName = currentUser.FullName,
                    Notes = $"Created outsourcing request {reqNumber} for supplier {supplier.Name}",
                },
            ],
        };

        db.OutsourcingRequests.Add(entity);
        db.CaseHistories.Add(new CaseHistory
        {
            TenantId = tenantId,
            CaseId = dentalCase.Id,
            ActorUserId = currentUser.UserId ?? Guid.Empty,
            ActorName = currentUser.FullName,
            Action = "OutsourcingCreated",
            Details = $"Created {reqNumber} → Supplier: {supplier.Name} ({items.Sum(i => i.QuantitySent)} units)",
        });

        await db.SaveChangesAsync(ct);

        await notifications.NotifyEventAsync(
            tenantId, null, "LabLeadership", "Suppliers", "Info", "OutsourcingCreated",
            $"تم إنشاء طلب تصنيع خارجي {reqNumber}",
            $"الحالة {dentalCase.CaseNumber} → المورد: {supplier.Name} ({items.Sum(i => i.QuantitySent)} وحدة).",
            $"Outsourcing request {reqNumber} created",
            $"Case {dentalCase.CaseNumber} → Supplier {supplier.Name}.",
            $"Demande sous-traitance {reqNumber} créée",
            $"Dossier {dentalCase.CaseNumber} → Fournisseur {supplier.Name}.",
            "outsourcing", entity.Id.ToString(), ct: ct);

        return await GetByIdAsync(entity.Id, ct);
    }

    public async Task<OutsourcingRequestDto> UpdateStatusAsync(Guid id, UpdateOutsourcingStatusRequest request, CancellationToken ct = default)
    {
        var entity = await LoadFullTrackedOrUntrackedAsync(id, tracked: true, ct);
        var prev = entity.Status;

        if (request.AgreedCost.HasValue && request.AgreedCost.Value >= 0m)
        {
            if (entity.AccountingPosted && decimal.Round(request.AgreedCost.Value, 5, MidpointRounding.AwayFromZero) != entity.AgreedCost)
                throw new DomainRuleException("تم ترحيل تكلفة هذا الطلب للحسابات، ولا يمكن تعديل السعر المتفق عليه بعد الترحيل.", "cost_already_posted");
            entity.AgreedCost = decimal.Round(request.AgreedCost.Value, 5, MidpointRounding.AwayFromZero);
            if (entity.ActualCost == 0m)
                entity.RemainingAmount = Math.Max(0m, entity.AgreedCost - entity.PaidAmount);
        }
        if (!string.IsNullOrWhiteSpace(request.SupplierInvoiceNumber))
            entity.SupplierInvoiceNumber = request.SupplierInvoiceNumber.Trim();

        entity.Status = request.Status;
        db.OutsourcingStatusHistories.Add(new OutsourcingStatusHistory
        {
            TenantId = entity.TenantId,
            OutsourcingRequestId = entity.Id,
            FromStatus = prev,
            ToStatus = request.Status,
            ActorName = currentUser.FullName,
            Notes = request.Notes?.Trim(),
        });

        await db.SaveChangesAsync(ct);

        if (request.Status == OutsourcingStatus.SentToSupplier)
        {
            await notifications.NotifyEventAsync(
                entity.TenantId, null, "LabLeadership", "Suppliers", "Info", "OutsourcingSent",
                $"تم إرسال طلب التصنيع الخارجي {entity.RequestNumber} للمورد",
                $"المورد: {entity.SupplierNameSnapshot} · الحالة: {entity.CaseNumberSnapshot}.",
                $"Outsourcing {entity.RequestNumber} sent to supplier",
                $"Supplier: {entity.SupplierNameSnapshot} · Case {entity.CaseNumberSnapshot}.",
                null, null, "outsourcing", entity.Id.ToString(), ct: ct);
        }

        return await GetByIdAsync(id, ct);
    }

    public async Task<OutsourcingRequestDto> UploadFileAsync(
        Guid id, string fileKind, string fileName, Stream content, long length, CancellationToken ct = default)
    {
        var entity = await LoadFullTrackedOrUntrackedAsync(id, tracked: true, ct);
        var buffer = new MemoryStream();
        await content.CopyToAsync(buffer, ct);
        var (ext, ctType) = FileSignatureValidator.Validate(
            fileName, buffer.GetBuffer().AsSpan(0, (int)Math.Min(buffer.Length, 32)), buffer.Length);
        buffer.Position = 0;
        var stored = await storage.SaveAsync(entity.TenantId, ext, buffer, ct);

        db.OutsourcingFiles.Add(new OutsourcingFile
        {
            TenantId = entity.TenantId,
            OutsourcingRequestId = entity.Id,
            FileKind = string.IsNullOrWhiteSpace(fileKind) ? "DesignFile" : fileKind.Trim(),
            FileName = Path.GetFileName(fileName),
            StorageKey = stored.StorageKey,
            ContentType = ctType,
            SizeBytes = stored.SizeBytes,
            UploadedByName = currentUser.FullName,
        });
        await db.SaveChangesAsync(ct);
        return await GetByIdAsync(id, ct);
    }

    public async Task<(Stream Content, string ContentType, string FileName)> DownloadFileAsync(Guid id, Guid fileId, CancellationToken ct = default)
    {
        var file = await db.OutsourcingFiles.AsNoTracking()
                       .FirstOrDefaultAsync(f => f.Id == fileId && f.OutsourcingRequestId == id, ct)
                   ?? throw new NotFoundException(nameof(OutsourcingFile), fileId);
        return (await storage.OpenReadAsync(file.StorageKey, ct), file.ContentType, file.FileName);
    }

    public async Task<OutsourcingRequestDto> RecordReceiptAsync(
        Guid id,
        ReceiveOutsourcingRequest request,
        Stream? photoStream,
        string? photoName,
        long? photoLen,
        CancellationToken ct = default)
    {
        var entity = await LoadFullTrackedOrUntrackedAsync(id, tracked: true, ct);
        if (request.Items is null || request.Items.Count == 0)
            throw new DomainRuleException("حدد الكميات المستلمة لكل بند.", "receipt_items_required");

        // Production staff record what arrived; only finance may put a cost (and so a ledger amount) on it.
        if (!(await ResolveAccessAsync(ct)).Finance)
            request = request with { ActualCost = 0m, SupplierInvoiceNumber = null };
        if (request.ActualCost < 0m)
            throw new DomainRuleException("التكلفة الفعلية لا يمكن أن تكون سالبة.", "invalid_amount");
        if (request.ActualCost > 0m && entity.AccountingPosted)
            throw new DomainRuleException("تم ترحيل تكلفة هذا الطلب للحسابات بالفعل، ولا يمكن إضافة تكلفة جديدة.", "cost_already_posted");

        var itemMap = entity.Items.ToDictionary(i => i.Id);
        var totalJustReceived = 0;
        foreach (var line in request.Items)
        {
            if (line.QuantityReceived <= 0) continue;
            if (!itemMap.TryGetValue(line.OutsourcingItemId, out var item))
                throw new NotFoundException(nameof(OutsourcingItem), line.OutsourcingItemId);
            if (item.QuantityReceived + line.QuantityReceived > item.QuantitySent)
                throw new DomainRuleException(
                    $"الكمية المستلمة للبند '{item.ServiceName}' تتجاوز الكمية المرسلة ({item.QuantitySent}).",
                    "received_exceeds_sent");
            item.QuantityReceived += line.QuantityReceived;
            totalJustReceived += line.QuantityReceived;
        }

        if (totalJustReceived <= 0)
            throw new DomainRuleException("يجب إدخال كمية مستلمة أكبر من صفر.", "zero_receipt_quantity");

        string? photoKey = null, safePhotoName = null, photoCt = null;
        if (photoStream is not null && !string.IsNullOrWhiteSpace(photoName) && (photoLen ?? 0) > 0)
        {
            var buf = new MemoryStream();
            await photoStream.CopyToAsync(buf, ct);
            var (ext, ctType) = FileSignatureValidator.Validate(photoName, buf.GetBuffer().AsSpan(0, (int)Math.Min(buf.Length, 32)), buf.Length);
            buf.Position = 0;
            var stored = await storage.SaveAsync(entity.TenantId, ext, buf, ct);
            photoKey = stored.StorageKey;
            safePhotoName = Path.GetFileName(photoName);
            photoCt = ctType;
        }

        var prevStatus = entity.Status;
        var allReceived = entity.Items.All(i => i.QuantityReceived >= i.QuantitySent);
        entity.Status = allReceived ? OutsourcingStatus.Received : OutsourcingStatus.PartiallyReceived;

        if (request.ActualCost > 0m)
        {
            entity.ActualCost = decimal.Round(entity.ActualCost + request.ActualCost, 5, MidpointRounding.AwayFromZero);
        }
        if (!string.IsNullOrWhiteSpace(request.SupplierInvoiceNumber))
            entity.SupplierInvoiceNumber = request.SupplierInvoiceNumber.Trim();

        var effectiveTotalCost = entity.ActualCost > 0m ? entity.ActualCost : (entity.AgreedCost > 0m ? entity.AgreedCost : entity.EstimatedCost);
        entity.RemainingAmount = decimal.Round(Math.Max(0m, effectiveTotalCost - entity.PaidAmount), 5, MidpointRounding.AwayFromZero);
        entity.PaymentStatus = entity.RemainingAmount <= 0m && effectiveTotalCost > 0m
            ? PurchasePaymentStatus.Paid
            : entity.PaidAmount > 0m ? PurchasePaymentStatus.PartiallyPaid : PurchasePaymentStatus.Unpaid;

        db.OutsourcingReceipts.Add(new OutsourcingReceipt
        {
            TenantId = entity.TenantId,
            OutsourcingRequestId = entity.Id,
            ReceivedAtUtc = DateTimeOffset.UtcNow,
            ReceivedByUserId = currentUser.UserId ?? Guid.Empty,
            ReceivedByName = currentUser.FullName,
            TotalQuantityReceived = totalJustReceived,
            ActualCost = decimal.Round(Math.Max(0m, request.ActualCost), 5, MidpointRounding.AwayFromZero),
            Notes = request.Notes?.Trim(),
            ItemsJson = JsonSerializer.Serialize(request.Items, JsonOpts),
            PhotoStorageKey = photoKey,
            PhotoFileName = safePhotoName,
            PhotoContentType = photoCt,
        });

        db.OutsourcingStatusHistories.Add(new OutsourcingStatusHistory
        {
            TenantId = entity.TenantId,
            OutsourcingRequestId = entity.Id,
            FromStatus = prevStatus,
            ToStatus = entity.Status,
            ActorName = currentUser.FullName,
            Notes = $"Received {totalJustReceived} unit(s)" + (string.IsNullOrWhiteSpace(request.Notes) ? "" : $": {request.Notes.Trim()}"),
        });

        // Post balanced accrual journal entry ONCE (idempotent — NEVER duplicates expense/AP!)
        if (allReceived && !entity.AccountingPosted && effectiveTotalCost > 0m)
        {
            var je = await accounting.PostJournalAsync(new PostJournalRequest(
                SourceType: "ExternalManufacturing",
                SourceId: entity.Id,
                Description: $"External Manufacturing {entity.RequestNumber} ({entity.CaseNumberSnapshot}) — {entity.SupplierNameSnapshot}",
                EntryDateUtc: DateTimeOffset.UtcNow,
                Lines:
                [
                    new PostJournalLineInput(SystemAccountCodes.MaterialsExpense, effectiveTotalCost, 0m),
                    new PostJournalLineInput(SystemAccountCodes.AccountsPayable, 0m, effectiveTotalCost),
                ]), ct);
            entity.AccountingPosted = true;
            entity.JournalEntryId = je.Id;
        }

        await db.SaveChangesAsync(ct);

        await notifications.NotifyEventAsync(
            entity.TenantId, null, "LabLeadership", "Suppliers", "Success",
            allReceived ? "OutsourcingReceived" : "OutsourcingPartiallyReceived",
            allReceived ? $"تم استلام طلب التصنيع الخارجي بالكامل — {entity.RequestNumber}" : $"استلام جزئي لطلب التصنيع الخارجي — {entity.RequestNumber}",
            $"تم استلام {totalJustReceived} وحدة من المورد {entity.SupplierNameSnapshot} (حالة {entity.CaseNumberSnapshot}).",
            allReceived ? $"Outsourcing {entity.RequestNumber} fully received" : $"Partial receipt on {entity.RequestNumber}",
            $"Received {totalJustReceived} unit(s) from {entity.SupplierNameSnapshot}.",
            null, null, "outsourcing", entity.Id.ToString(), ct: ct);

        return await GetByIdAsync(id, ct);
    }

    public async Task<OutsourcingRequestDto> RecordInspectionAsync(
        Guid id,
        InspectOutsourcingRequest request,
        Stream? photoStream,
        string? photoName,
        long? photoLen,
        CancellationToken ct = default)
    {
        var entity = await LoadFullTrackedOrUntrackedAsync(id, tracked: true, ct);
        string? photoKey = null, safePhotoName = null, photoCt = null;
        if (photoStream is not null && !string.IsNullOrWhiteSpace(photoName) && (photoLen ?? 0) > 0)
        {
            var buf = new MemoryStream();
            await photoStream.CopyToAsync(buf, ct);
            var (ext, ctType) = FileSignatureValidator.Validate(photoName, buf.GetBuffer().AsSpan(0, (int)Math.Min(buf.Length, 32)), buf.Length);
            buf.Position = 0;
            var stored = await storage.SaveAsync(entity.TenantId, ext, buf, ct);
            photoKey = stored.StorageKey;
            safePhotoName = Path.GetFileName(photoName);
            photoCt = ctType;
        }

        var prev = entity.Status;
        var allReceived = entity.Items.All(i => i.QuantityReceived >= i.QuantitySent);

        if (request.Result == OutsourcingQcResult.Approved)
        {
            foreach (var item in entity.Items) item.QuantityApproved = item.QuantityReceived;
            entity.Status = allReceived ? OutsourcingStatus.Completed : OutsourcingStatus.QualityApproved;

            // Return item cleanly into the lab's internal workflow!
            var dentalCase = await db.DentalCases.Include(c => c.Stages).FirstOrDefaultAsync(c => c.Id == entity.CaseId, ct);
            if (dentalCase is not null)
            {
                var resumeStage = entity.ResumeStageId.HasValue
                    ? dentalCase.Stages.FirstOrDefault(s => s.Id == entity.ResumeStageId.Value)
                    : dentalCase.Stages.OrderBy(s => s.SortOrder).FirstOrDefault(s => s.Status == StageStatus.NotStarted);
                if (resumeStage is not null && resumeStage.Status == StageStatus.NotStarted)
                {
                    resumeStage.Status = StageStatus.InProgress;
                    resumeStage.StartedAtUtc ??= DateTimeOffset.UtcNow;
                }
                WorkflowExecutionService.SyncCurrentCasePosition(dentalCase);
                db.CaseHistories.Add(new CaseHistory
                {
                    TenantId = entity.TenantId,
                    CaseId = entity.CaseId,
                    ActorUserId = currentUser.UserId ?? Guid.Empty,
                    ActorName = currentUser.FullName,
                    Action = "OutsourcingQcApproved",
                    Details = $"QC Approved {entity.RequestNumber} — returned to internal workflow",
                });
            }
        }
        else if (request.Result == OutsourcingQcResult.ReworkRequested || request.RejectionAction == OutsourcingRejectionAction.ReturnToSupplier)
        {
            foreach (var item in entity.Items)
            {
                item.QuantityRejected = item.QuantityReceived - item.QuantityApproved;
                item.QuantityReceived = item.QuantityApproved; // rejected units are back with the supplier
            }
            entity.Status = OutsourcingStatus.ReturnedForRework;
        }
        else
        {
            foreach (var item in entity.Items) item.QuantityRejected = item.QuantityReceived - item.QuantityApproved;
            entity.Status = OutsourcingStatus.QualityRejected;
        }

        db.OutsourcingQualityInspections.Add(new OutsourcingQualityInspection
        {
            TenantId = entity.TenantId,
            OutsourcingRequestId = entity.Id,
            Result = request.Result,
            RejectionAction = request.RejectionAction,
            InspectorUserId = currentUser.UserId ?? Guid.Empty,
            InspectorName = currentUser.FullName,
            Notes = request.Notes?.Trim(),
            PhotoStorageKey = photoKey,
            PhotoFileName = safePhotoName,
            PhotoContentType = photoCt,
            InspectedAtUtc = DateTimeOffset.UtcNow,
        });

        db.OutsourcingStatusHistories.Add(new OutsourcingStatusHistory
        {
            TenantId = entity.TenantId,
            OutsourcingRequestId = entity.Id,
            FromStatus = prev,
            ToStatus = entity.Status,
            ActorName = currentUser.FullName,
            Notes = $"QC {request.Result} ({request.RejectionAction})" + (string.IsNullOrWhiteSpace(request.Notes) ? "" : $": {request.Notes.Trim()}"),
        });

        await db.SaveChangesAsync(ct);

        if (request.Result != OutsourcingQcResult.Approved)
        {
            await notifications.NotifyEventAsync(
                entity.TenantId, null, "LabLeadership", "Suppliers", "Urgent", "OutsourcingQcRejected",
                $"❌ رفض فحص جودة طلب تصنيع خارجي — {entity.RequestNumber}",
                $"المورد: {entity.SupplierNameSnapshot} · الإجراء: {request.RejectionAction} · {request.Notes}",
                $"Outsourcing QC rejected — {entity.RequestNumber}",
                $"Supplier {entity.SupplierNameSnapshot} · Action: {request.RejectionAction}.",
                null, null, "outsourcing", entity.Id.ToString(), ct: ct);
        }

        return await GetByIdAsync(id, ct);
    }

    public async Task<OutsourcingRequestDto> RecordPaymentAsync(Guid id, PayOutsourcingRequest request, CancellationToken ct = default)
    {
        var entity = await LoadFullTrackedOrUntrackedAsync(id, tracked: true, ct);
        if (request.Amount <= 0m)
            throw new DomainRuleException("قيمة الدفعة يجب أن تكون أكبر من صفر.", "invalid_amount");

        var amount = decimal.Round(request.Amount, 5, MidpointRounding.AwayFromZero);
        var effectiveTotal = entity.ActualCost > 0m ? entity.ActualCost : (entity.AgreedCost > 0m ? entity.AgreedCost : entity.EstimatedCost);
        if (effectiveTotal <= 0m)
            throw new DomainRuleException("حدد التكلفة المتفق عليها أو الفعلية أولاً قبل تسجيل دفعة.", "cost_not_set");

        var remaining = decimal.Round(Math.Max(0m, effectiveTotal - entity.PaidAmount), 5, MidpointRounding.AwayFromZero);
        if (amount > remaining)
            throw new DomainRuleException($"المبلغ المدفوع ({amount:0.##}) يتجاوز المتبقي للمورد ({remaining:0.##}).", "overpayment");

        // No accrual here: it is posted once, at full receipt, with the final cost. A payment made
        // before that simply debits Accounts Payable ahead of the credit (a supplier advance).
        var seq = await sequences.NextReceiptAsync(entity.TenantId, ct);
        var receiptNum = $"OPAY-{DateTimeOffset.UtcNow.Year}-{seq:D5}";
        var cashOrBank = request.Method == PaymentMethod.Cash ? SystemAccountCodes.Cash : SystemAccountCodes.BankAndWallets;

        var payJe = await accounting.PostJournalAsync(new PostJournalRequest(
            SourceType: "OutsourcingPayment",
            SourceId: entity.Id,
            Description: $"Supplier payment {receiptNum} for {entity.RequestNumber} ({entity.SupplierNameSnapshot})",
            EntryDateUtc: DateTimeOffset.UtcNow,
            Lines:
            [
                new PostJournalLineInput(SystemAccountCodes.AccountsPayable, amount, 0m),
                new PostJournalLineInput(cashOrBank, 0m, amount),
            ]), ct);

        db.OutsourcingPayments.Add(new OutsourcingPayment
        {
            TenantId = entity.TenantId,
            OutsourcingRequestId = entity.Id,
            SupplierId = entity.SupplierId,
            ReceiptNumber = receiptNum,
            Amount = amount,
            Method = request.Method,
            ReferenceNumber = request.ReferenceNumber?.Trim(),
            Notes = request.Notes?.Trim(),
            PaidByUserId = currentUser.UserId ?? Guid.Empty,
            PaidByName = currentUser.FullName,
            PaymentDateUtc = DateTimeOffset.UtcNow,
            JournalEntryId = payJe.Id,
        });

        entity.PaidAmount = decimal.Round(entity.PaidAmount + amount, 5, MidpointRounding.AwayFromZero);
        entity.RemainingAmount = decimal.Round(Math.Max(0m, effectiveTotal - entity.PaidAmount), 5, MidpointRounding.AwayFromZero);
        entity.PaymentStatus = entity.RemainingAmount <= 0m ? PurchasePaymentStatus.Paid : PurchasePaymentStatus.PartiallyPaid;

        await db.SaveChangesAsync(ct);

        await notifications.NotifyEventAsync(
            entity.TenantId, null, AppRoles.LabOwner, "Financial", "Success", "SupplierPaymentRecorded",
            $"تم سداد دفعة تصنيع خارجي ({receiptNum})",
            $"المورد: {entity.SupplierNameSnapshot} · المبلغ: {amount:0.##} ج.م · المتبقي: {entity.RemainingAmount:0.##} ج.م.",
            $"Outsourcing payment recorded ({receiptNum})",
            $"Supplier {entity.SupplierNameSnapshot}: {amount:0.##} EGP.",
            null, null, "outsourcing", entity.Id.ToString(), requiresPermission: "CanViewFinance", ct: ct);

        return await GetByIdAsync(id, ct);
    }

    public async Task<OutsourcingRequestDto> RegenerateShareLinkAsync(Guid id, GenerateSupplierShareLinkRequest request, CancellationToken ct = default)
    {
        var entity = await LoadFullTrackedOrUntrackedAsync(id, tracked: true, ct);
        var raw = GenerateRandomToken();
        entity.ShareTokenHash = JwtTokenService.HashToken(raw);
        entity.ProtectedShareToken = _protector.Protect(raw);
        entity.ShareRevoked = false;
        entity.ShareExpiresAtUtc = request.ExpiresInDays is > 0
            ? DateTimeOffset.UtcNow.AddDays(Math.Clamp(request.ExpiresInDays.Value, 1, 365))
            : DateTimeOffset.UtcNow.AddDays(14);
        await db.SaveChangesAsync(ct);
        return await GetByIdAsync(id, ct);
    }

    public async Task RevokeShareLinkAsync(Guid id, CancellationToken ct = default)
    {
        var entity = await LoadFullTrackedOrUntrackedAsync(id, tracked: true, ct);
        entity.ShareRevoked = true;
        await db.SaveChangesAsync(ct);
    }

    // ---- Public Supplier Share Link (Strictly isolated, ZERO patient/doctor/lab financial data) ----

    public async Task<PublicSupplierOrderDto> GetPublicOrderAsync(string token, CancellationToken ct = default)
    {
        var entity = await ResolvePublicOrderAsync(token, tracked: false, ct);
        var lab = await db.Laboratories.AsNoTracking().FirstAsync(l => l.Id == entity.TenantId, ct);
        return MapPublic(entity, lab);
    }

    public async Task<(Stream Content, string ContentType, string FileName)> DownloadPublicFileAsync(string token, Guid fileId, CancellationToken ct = default)
    {
        var entity = await ResolvePublicOrderAsync(token, tracked: false, ct);
        var file = entity.Files.FirstOrDefault(f => f.Id == fileId && SupplierVisibleFileKinds.Contains(f.FileKind))
                   ?? throw new NotFoundException(nameof(OutsourcingFile), fileId);
        return (await storage.OpenReadAsync(file.StorageKey, ct), file.ContentType, file.FileName);
    }

    public async Task<PublicSupplierOrderDto> AcknowledgePublicOrderAsync(string token, string? note, CancellationToken ct = default)
    {
        var entity = await ResolvePublicOrderAsync(token, tracked: true, ct);
        if (entity.Status is OutsourcingStatus.Draft or OutsourcingStatus.Prepared or OutsourcingStatus.SentToSupplier)
        {
            var prev = entity.Status;
            entity.Status = OutsourcingStatus.SupplierAcknowledged;
            db.OutsourcingStatusHistories.Add(new OutsourcingStatusHistory
            {
                TenantId = entity.TenantId,
                OutsourcingRequestId = entity.Id,
                FromStatus = prev,
                ToStatus = OutsourcingStatus.SupplierAcknowledged,
                ActorName = entity.SupplierNameSnapshot,
                Notes = string.IsNullOrWhiteSpace(note) ? "Supplier acknowledged order via share link" : note.Trim(),
            });
            await db.SaveChangesAsync(ct);

            await notifications.NotifyEventAsync(
                entity.TenantId, null, "LabLeadership", "Suppliers", "Success", "SupplierAcknowledged",
                $"✅ تأكيد المورد على طلب التصنيع {entity.RequestNumber}",
                $"المورد {entity.SupplierNameSnapshot} أكد استلام ملفات الطلب للحالة {entity.CaseNumberSnapshot}.",
                $"Supplier acknowledged {entity.RequestNumber}",
                $"{entity.SupplierNameSnapshot} confirmed receipt of {entity.RequestNumber}.",
                null, null, "outsourcing", entity.Id.ToString(), ct: ct);
        }

        var lab = await db.Laboratories.AsNoTracking().FirstAsync(l => l.Id == entity.TenantId, ct);
        return MapPublic(entity, lab);
    }

    private async Task<OutsourcingRequest> ResolvePublicOrderAsync(string rawToken, bool tracked, CancellationToken ct)
    {
        var trimmed = (rawToken ?? string.Empty).Trim();
        if (trimmed.Length < 16)
            throw new NotFoundException("OutsourcingShareLink", "invalid");

        var hash = JwtTokenService.HashToken(trimmed);
        var q = db.OutsourcingRequests.IgnoreQueryFilters()
            .Include(r => r.Items)
            .Include(r => r.Files)
            .Include(r => r.History)
            .AsSplitQuery();
        if (!tracked) q = q.AsNoTracking();

        var entity = await q.FirstOrDefaultAsync(r => r.ShareTokenHash == hash && !r.IsDeleted, ct);
        if (entity is null || !entity.IsShareLinkUsableAt(DateTimeOffset.UtcNow))
            throw new NotFoundException("OutsourcingShareLink", "expired_or_revoked");
        return entity;
    }

    private async Task<OutsourcingRequest> LoadFullTrackedOrUntrackedAsync(Guid id, bool tracked, CancellationToken ct)
    {
        var q = db.OutsourcingRequests
            .Include(r => r.Supplier)
            .Include(r => r.Items)
            .Include(r => r.Files)
            .Include(r => r.Receipts)
            .Include(r => r.Inspections)
            .Include(r => r.History)
            .Include(r => r.Payments)
            .AsSplitQuery();
        if (!tracked) q = q.AsNoTracking();

        return await q.FirstOrDefaultAsync(r => r.Id == id, ct)
               ?? throw new NotFoundException(nameof(OutsourcingRequest), id);
    }

    private OutsourcingRequestDto Map(OutsourcingRequest r)
    {
        string? rawShareToken = null;
        if (r.IsShareLinkUsableAt(DateTimeOffset.UtcNow) && !string.IsNullOrWhiteSpace(r.ProtectedShareToken))
        {
            try { rawShareToken = _protector.Unprotect(r.ProtectedShareToken); }
            catch { rawShareToken = null; }
        }

        var isOverdue = r.ExpectedDeliveryDateUtc < DateTimeOffset.UtcNow
                        && r.Status is not (OutsourcingStatus.Completed or OutsourcingStatus.QualityApproved or OutsourcingStatus.Cancelled);

        return new OutsourcingRequestDto(
            r.Id, r.RequestNumber, r.CaseId, r.CaseNumberSnapshot, r.SupplierId, r.SupplierNameSnapshot, r.Supplier?.Phone,
            r.TechnicalInstructions, r.Notes, r.ExpectedDeliveryDateUtc, isOverdue,
            r.EstimatedCost, r.AgreedCost, r.ActualCost, r.SupplierInvoiceNumber,
            r.PaidAmount, r.RemainingAmount, r.PaymentStatus, r.Status, r.AccountingPosted,
            rawShareToken, r.ShareExpiresAtUtc, r.ShareRevoked, r.CreatedByName, r.CreatedAtUtc,
            r.Items.Select(i => new OutsourcingItemDto(
                i.Id, i.CaseItemId, i.ToothNumbersCsv, i.ServiceName, i.Material, i.Shade,
                i.QuantitySent, i.QuantityReceived, Math.Max(0, i.QuantitySent - i.QuantityReceived),
                i.QuantityApproved, i.QuantityRejected, i.UnitEstimatedCost, i.UnitActualCost)).ToList(),
            r.Files.OrderByDescending(f => f.CreatedAtUtc).Select(f => new OutsourcingFileDto(
                f.Id, f.FileKind, f.FileName, f.ContentType, f.SizeBytes, f.UploadedByName, f.CreatedAtUtc)).ToList(),
            r.Receipts.OrderByDescending(rc => rc.ReceivedAtUtc).Select(rc => new OutsourcingReceiptDto(
                rc.Id, rc.ReceivedAtUtc, rc.ReceivedByName, rc.TotalQuantityReceived, rc.ActualCost,
                rc.Notes, rc.ItemsJson, rc.PhotoStorageKey != null, rc.PhotoFileName)).ToList(),
            r.Inspections.OrderByDescending(ins => ins.InspectedAtUtc).Select(ins => new OutsourcingInspectionDto(
                ins.Id, ins.Result, ins.RejectionAction, ins.InspectorName, ins.Notes,
                ins.PhotoStorageKey != null, ins.PhotoFileName, ins.InspectedAtUtc)).ToList(),
            r.History.OrderByDescending(h => h.CreatedAtUtc).Select(h => new OutsourcingHistoryDto(
                h.Id, h.FromStatus, h.ToStatus, h.ActorName, h.Notes, h.CreatedAtUtc)).ToList(),
            r.Payments.OrderByDescending(p => p.PaymentDateUtc).Select(p => new OutsourcingPaymentDto(
                p.Id, p.ReceiptNumber, p.Amount, p.Method, p.ReferenceNumber, p.Notes, p.PaidByName, p.PaymentDateUtc)).ToList());
    }

    private static PublicSupplierOrderDto MapPublic(OutsourcingRequest r, Laboratory lab) => new(
        r.RequestNumber,
        lab.NameAr,
        lab.NameEn,
        lab.PhonePrimary,
        lab.WhatsApp,
        r.SupplierNameSnapshot,
        r.Status,
        r.TechnicalInstructions,
        r.ExpectedDeliveryDateUtc,
        r.Items.Select(i => new PublicSupplierOrderItemDto(i.ToothNumbersCsv, i.ServiceName, i.Material, i.Shade, i.QuantitySent, i.QuantityReceived)).ToList(),
        r.Files.Where(f => SupplierVisibleFileKinds.Contains(f.FileKind))
            .OrderByDescending(f => f.CreatedAtUtc)
            .Select(f => new OutsourcingFileDto(f.Id, f.FileKind, f.FileName, f.ContentType, f.SizeBytes, f.UploadedByName, f.CreatedAtUtc)).ToList());

    private static string GenerateRandomToken()
    {
        var bytes = RandomNumberGenerator.GetBytes(32);
        return Convert.ToBase64String(bytes).Replace('+', '-').Replace('/', '_').TrimEnd('=');
    }
}
