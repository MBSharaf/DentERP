using Denttag.Application.Abstractions;
using Denttag.Application.Common;
using Denttag.Application.Milling;
using Denttag.Domain.Entities;
using Denttag.Domain.Exceptions;
using Denttag.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace Denttag.Infrastructure.Services;

public sealed class MillingService(
    AppDbContext db,
    ITenantContext tenantContext,
    ICurrentUser currentUser,
    ITenantSequenceGenerator sequences) : IMillingService
{
    public async Task<PagedResult<MillingBlockDto>> ListBlocksAsync(MillingBlockQuery query, CancellationToken ct = default)
    {
        var q = db.MillingBlocks.AsNoTracking();
        if (query.Status is { } status)
            q = q.Where(b => b.Status == status);
        if (!string.IsNullOrWhiteSpace(query.Search))
        {
            var term = query.Search.Trim();
            q = q.Where(b => b.Code.Contains(term) || b.BlockName.Contains(term) ||
                             b.VitaShade == term || (b.LotNumber != null && b.LotNumber.Contains(term)));
        }

        var total = await q.CountAsync(ct);
        var rawItems = await ProjectBlocks(q.OrderByDescending(b => b.CreatedAtUtc).Skip(query.Skip).Take(query.NormalizedPageSize))
            .ToListAsync(ct);
        var enriched = await PopulateBlockUnitsAsync(rawItems, ct);
        return PagedResult<MillingBlockDto>.Create(enriched, query.NormalizedPage, query.NormalizedPageSize, total);
    }

    public async Task<MillingBlockDto> GetBlockAsync(Guid blockId, CancellationToken ct = default)
    {
        var block = await ProjectBlocks(db.MillingBlocks.AsNoTracking().Where(b => b.Id == blockId)).FirstOrDefaultAsync(ct)
                    ?? throw new NotFoundException("MillingBlock", blockId);
        return (await PopulateBlockUnitsAsync([block], ct))[0];
    }

    public async Task<MillingBlockDto> CreateBlockAsync(CreateMillingBlockRequest request, CancellationToken ct = default)
    {
        var tenantId = tenantContext.GetRequiredTenantId();
        if (string.IsNullOrWhiteSpace(request.BlockName))
            throw new DomainRuleException("اسم البلوك مطلوب.", "block_name_required");
        if (!Enum.IsDefined(request.Translucency))
            throw new DomainRuleException("درجة الشفافية غير صحيحة.", "invalid_translucency");

        var shade = MillingBlock.NormalizeShade(request.VitaShade);
        var scale = MillingBlock.ValidateScaleFactor(request.ScaleFactor);

        Supplier? supplier = null;
        if (request.SupplierId is { } supplierId)
            supplier = await db.Suppliers.AsNoTracking().FirstOrDefaultAsync(s => s.Id == supplierId, ct)
                       ?? throw new NotFoundException("Supplier", supplierId);

        var now = DateTimeOffset.UtcNow;
        var sequence = await sequences.NextBlockAsync(tenantId, ct);
        var block = new MillingBlock
        {
            TenantId = tenantId,
            CreatedAtUtc = now,
            SequenceNumber = sequence,
            Code = MillingBlock.BuildCode(now, shade, request.BlockName, sequence),
            BlockName = request.BlockName.Trim(),
            Translucency = request.Translucency,
            ScaleFactor = scale,
            VitaShade = shade,
            SupplierId = supplier?.Id,
            SupplierNameSnapshot = supplier?.Name ?? string.Empty,
            LotNumber = string.IsNullOrWhiteSpace(request.LotNumber) ? null : request.LotNumber.Trim(),
            Notes = string.IsNullOrWhiteSpace(request.Notes) ? null : request.Notes.Trim(),
            CreatedByUserId = currentUser.UserId,
            CreatedByName = currentUser.FullName,
        };

        db.MillingBlocks.Add(block);
        await db.SaveChangesAsync(ct);
        return await GetBlockAsync(block.Id, ct);
    }

    public async Task<MillingBlockDto> UpdateStatusAsync(Guid blockId, UpdateMillingBlockStatusRequest request, CancellationToken ct = default)
    {
        if (!Enum.IsDefined(request.Status))
            throw new DomainRuleException("حالة البلوك غير صحيحة.", "invalid_block_status");

        var block = await db.MillingBlocks.FirstOrDefaultAsync(b => b.Id == blockId, ct)
                    ?? throw new NotFoundException("MillingBlock", blockId);
        block.Status = request.Status;
        await db.SaveChangesAsync(ct);
        return await GetBlockAsync(blockId, ct);
    }

    public async Task<CaseBlockUsageDto> LinkCaseAsync(Guid blockId, LinkCaseToBlockRequest request, CancellationToken ct = default)
    {
        var tenantId = tenantContext.GetRequiredTenantId();
        var block = await db.MillingBlocks.FirstOrDefaultAsync(b => b.Id == blockId, ct)
                    ?? throw new NotFoundException("MillingBlock", blockId);
        if (block.Status == MillingBlockStatus.Finished)
            throw new DomainRuleException("البلوك ده مخلّص. افتح بلوك جديد.", "block_finished");

        if (!await db.DentalCases.AnyAsync(c => c.Id == request.CaseId, ct))
            throw new NotFoundException("DentalCase", request.CaseId);

        if (await db.CaseBlockUsages.AnyAsync(u => u.BlockId == blockId && u.CaseId == request.CaseId, ct))
            throw new ConflictException("الحالة دي مربوطة بالبلوك ده بالفعل.", "case_already_linked");

        var usage = new CaseBlockUsage
        {
            TenantId = tenantId,
            BlockId = blockId,
            CaseId = request.CaseId,
            TeethFdi = string.IsNullOrWhiteSpace(request.TeethFdi) ? null : request.TeethFdi.Trim(),
            Notes = string.IsNullOrWhiteSpace(request.Notes) ? null : request.Notes.Trim(),
            LinkedByUserId = currentUser.UserId,
            LinkedByName = currentUser.FullName,
        };
        db.CaseBlockUsages.Add(usage);
        if (block.Status == MillingBlockStatus.InStock)
            block.Status = MillingBlockStatus.InUse;

        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateException)
        {
            // A concurrent request linked the same pair first (unique BlockId + CaseId).
            throw new ConflictException("الحالة دي مربوطة بالبلوك ده بالفعل.", "case_already_linked");
        }

        var raw = await ProjectUsages(db.CaseBlockUsages.AsNoTracking().Where(u => u.Id == usage.Id)).FirstAsync(ct);
        return EnrichUsage(raw);
    }

    public async Task UnlinkAsync(Guid usageId, CancellationToken ct = default)
    {
        var usage = await db.CaseBlockUsages.FirstOrDefaultAsync(u => u.Id == usageId, ct)
                    ?? throw new NotFoundException("CaseBlockUsage", usageId);
        db.CaseBlockUsages.Remove(usage);
        await db.SaveChangesAsync(ct);
    }

    public async Task<PagedResult<CaseBlockUsageDto>> ListBlockCasesAsync(Guid blockId, PagedQuery query, CancellationToken ct = default)
    {
        if (!await db.MillingBlocks.AnyAsync(b => b.Id == blockId, ct))
            throw new NotFoundException("MillingBlock", blockId);

        var q = db.CaseBlockUsages.AsNoTracking().Where(u => u.BlockId == blockId);
        var total = await q.CountAsync(ct);
        var items = (await ProjectUsages(q.OrderByDescending(u => u.CreatedAtUtc).Skip(query.Skip).Take(query.NormalizedPageSize))
            .ToListAsync(ct)).Select(EnrichUsage).ToList();
        return PagedResult<CaseBlockUsageDto>.Create(items, query.NormalizedPage, query.NormalizedPageSize, total);
    }

    public async Task<IReadOnlyList<CaseBlockUsageDto>> ListCaseBlocksAsync(Guid caseId, CancellationToken ct = default)
    {
        if (!await db.DentalCases.AnyAsync(c => c.Id == caseId, ct))
            throw new NotFoundException("DentalCase", caseId);

        return (await ProjectUsages(db.CaseBlockUsages.AsNoTracking().Where(u => u.CaseId == caseId)
                .OrderBy(u => u.CreatedAtUtc))
            .ToListAsync(ct)).Select(EnrichUsage).ToList();
    }

    private async Task<List<MillingBlockDto>> PopulateBlockUnitsAsync(List<MillingBlockDto> blocks, CancellationToken ct)
    {
        if (blocks.Count == 0) return blocks;
        var ids = blocks.Select(b => b.Id).ToList();
        var usageRows = await db.CaseBlockUsages.AsNoTracking()
            .Where(u => ids.Contains(u.BlockId))
            .Select(u => new
            {
                u.BlockId,
                u.TeethFdi,
                CaseUnits = u.Case != null ? u.Case.Items.Sum(i => i.UnitCount) : 0,
            })
            .ToListAsync(ct);

        var unitsByBlock = usageRows
            .GroupBy(u => u.BlockId)
            .ToDictionary(
                g => g.Key,
                g => g.Sum(u => ResolveUsageUnits(u.TeethFdi, u.CaseUnits)));

        return blocks
            .Select(b => b with { TotalUnitsMilled = unitsByBlock.TryGetValue(b.Id, out var total) ? total : 0 })
            .ToList();
    }

    private static int ResolveUsageUnits(string? teethFdi, int caseUnits)
    {
        if (!string.IsNullOrWhiteSpace(teethFdi))
        {
            var count = teethFdi
                .Split([',', ';', ' ', '·', '/', '|'], StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
                .Count(tok => int.TryParse(tok.TrimStart('#'), out _));
            if (count > 0) return count;
        }
        return Math.Max(0, caseUnits);
    }

    private static CaseBlockUsageDto EnrichUsage(CaseBlockUsageDto dto) =>
        dto with { UnitsCount = ResolveUsageUnits(dto.TeethFdi, dto.UnitsCount) };

    private IQueryable<MillingBlockDto> ProjectBlocks(IQueryable<MillingBlock> q) =>
        q.Select(b => new MillingBlockDto(
            b.Id,
            b.Code,
            b.BlockName,
            b.Translucency,
            b.ScaleFactor,
            b.VitaShade,
            b.SupplierId,
            b.SupplierNameSnapshot,
            b.LotNumber,
            b.Notes,
            b.Status,
            b.CreatedByName,
            b.CreatedAtUtc,
            db.CaseBlockUsages.Count(u => u.BlockId == b.Id)));

    private static IQueryable<CaseBlockUsageDto> ProjectUsages(IQueryable<CaseBlockUsage> q) =>
        q.Select(u => new CaseBlockUsageDto(
            u.Id,
            u.CaseId,
            u.Case!.CaseNumber,
            u.Case.PatientName,
            u.Case.Doctor != null ? u.Case.Doctor.FullNameAr : string.Empty,
            u.BlockId,
            u.Block!.Code,
            u.Block.BlockName,
            u.Block.Translucency,
            u.Block.VitaShade,
            u.Block.ScaleFactor,
            u.Block.SupplierNameSnapshot,
            u.Block.LotNumber,
            u.TeethFdi,
            u.Notes,
            u.LinkedByName,
            u.CreatedAtUtc,
            u.Case.Items.Sum(i => i.UnitCount),
            u.Case.Items.Select(i => i.ServiceNameSnapshotAr).FirstOrDefault() ?? string.Empty,
            u.Case.Items.Select(i => i.ServiceNameSnapshotEn).FirstOrDefault() ?? string.Empty));
}
