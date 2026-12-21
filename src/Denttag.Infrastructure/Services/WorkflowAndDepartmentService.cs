using System.Text.Json;
using Denttag.Application.Abstractions;
using Denttag.Application.Cases;
using Denttag.Application.Platform;
using Denttag.Application.Workflows;
using Denttag.Domain.Entities;
using Denttag.Domain.Enums;
using Denttag.Domain.Exceptions;
using Denttag.Domain.Rules;
using Denttag.Infrastructure.Persistence;
using Denttag.Infrastructure.Persistence.Seeders;
using Microsoft.EntityFrameworkCore;

namespace Denttag.Infrastructure.Services;

public sealed class DepartmentService(
    AppDbContext db,
    ITenantContext tenantContext,
    ILabCacheService cache) : IDepartmentService
{
    private static readonly JsonSerializerOptions JsonOpts = new(JsonSerializerDefaults.Web);
    private static readonly string[] DeptCacheSegments = [LabCacheKeys.DepartmentsActive, LabCacheKeys.DepartmentsAll];

    public Task<IReadOnlyList<DepartmentDto>> ListAsync(bool includeInactive = true, CancellationToken ct = default)
    {
        var tenantId = tenantContext.GetRequiredTenantId();
        var segment = includeInactive ? LabCacheKeys.DepartmentsAll : LabCacheKeys.DepartmentsActive;
        return cache.GetOrCreateAsync<IReadOnlyList<DepartmentDto>>(
            tenantId,
            segment,
            TimeSpan.FromMinutes(2),
            async innerCt =>
            {
                var q = db.LabDepartments.AsNoTracking().Include(d => d.Members).AsQueryable();
                if (!includeInactive) q = q.Where(d => d.IsActive);

                var depts = await q.OrderBy(d => d.SortOrder).ThenBy(d => d.NameAr).ToListAsync(innerCt);

                var activeCounts = await db.DentalCases.AsNoTracking()
                    .Where(c => c.CurrentDepartmentId != null
                                && c.Status != CaseStatus.Delivered
                                && c.Status != CaseStatus.Completed
                                && c.Status != CaseStatus.Cancelled)
                    .GroupBy(c => c.CurrentDepartmentId!.Value)
                    .Select(g => new { DeptId = g.Key, Count = g.Count() })
                    .ToDictionaryAsync(x => x.DeptId, x => x.Count, innerCt);

                return depts.Select(d => Map(d, activeCounts.GetValueOrDefault(d.Id))).ToList();
            },
            ct);
    }

    public async Task<DepartmentDto> GetByIdAsync(Guid id, CancellationToken ct = default)
    {
        var dept = await db.LabDepartments.AsNoTracking().Include(d => d.Members).FirstOrDefaultAsync(d => d.Id == id, ct)
                   ?? throw new NotFoundException(nameof(LabDepartment), id);
        var activeCount = await db.DentalCases.AsNoTracking()
            .CountAsync(c => c.CurrentDepartmentId == id && c.Status != CaseStatus.Delivered && c.Status != CaseStatus.Completed && c.Status != CaseStatus.Cancelled, ct);
        return Map(dept, activeCount);
    }

    public async Task<DepartmentDto> CreateAsync(UpsertDepartmentRequest request, CancellationToken ct = default)
    {
        var tenantId = tenantContext.GetRequiredTenantId();
        if (string.IsNullOrWhiteSpace(request.NameAr))
            throw new DomainRuleException("اسم القسم مطلوب.", "department_name_required");

        var nextOrder = request.SortOrder > 0
            ? request.SortOrder
            : (await db.LabDepartments.AsNoTracking().MaxAsync(d => (int?)d.SortOrder, ct) ?? 0) + 1;

        var managerName = await ResolveUserNameAsync(tenantId, request.ManagerUserId, ct);
        var code = NormalizeCode(request.Code, request.NameEn ?? request.NameAr, nextOrder);

        var entity = new LabDepartment
        {
            TenantId = tenantId,
            Code = code,
            NameAr = request.NameAr.Trim(),
            NameEn = string.IsNullOrWhiteSpace(request.NameEn) ? request.NameAr.Trim() : request.NameEn.Trim(),
            NameFr = string.IsNullOrWhiteSpace(request.NameFr) ? null : request.NameFr.Trim(),
            Description = request.Description?.Trim(),
            ColorHex = string.IsNullOrWhiteSpace(request.ColorHex) ? "#76ABAE" : request.ColorHex.Trim(),
            IconName = string.IsNullOrWhiteSpace(request.IconName) ? "Cube" : request.IconName.Trim(),
            ManagerUserId = request.ManagerUserId,
            ManagerNameSnapshot = managerName,
            DefaultPermissionsJson = JsonSerializer.Serialize(request.DefaultPermissions ?? new DepartmentPermissionsDto(), JsonOpts),
            IsActive = request.IsActive,
            SortOrder = nextOrder,
        };

        db.LabDepartments.Add(entity);
        await db.SaveChangesAsync(ct);
        await cache.RemoveManyAsync(tenantId, DeptCacheSegments, ct);
        return await GetByIdAsync(entity.Id, ct);
    }

    public async Task<DepartmentDto> UpdateAsync(Guid id, UpsertDepartmentRequest request, CancellationToken ct = default)
    {
        var tenantId = tenantContext.GetRequiredTenantId();
        if (string.IsNullOrWhiteSpace(request.NameAr))
            throw new DomainRuleException("اسم القسم مطلوب.", "department_name_required");

        var entity = await db.LabDepartments.FirstOrDefaultAsync(d => d.Id == id, ct)
                     ?? throw new NotFoundException(nameof(LabDepartment), id);

        entity.NameAr = request.NameAr.Trim();
        entity.NameEn = string.IsNullOrWhiteSpace(request.NameEn) ? entity.NameAr : request.NameEn.Trim();
        entity.NameFr = string.IsNullOrWhiteSpace(request.NameFr) ? null : request.NameFr.Trim();
        entity.Description = request.Description?.Trim();
        if (!string.IsNullOrWhiteSpace(request.Code))
            entity.Code = request.Code.Trim().ToUpperInvariant();
        if (!string.IsNullOrWhiteSpace(request.ColorHex))
            entity.ColorHex = request.ColorHex.Trim();
        if (!string.IsNullOrWhiteSpace(request.IconName))
            entity.IconName = request.IconName.Trim();
        entity.ManagerUserId = request.ManagerUserId;
        entity.ManagerNameSnapshot = await ResolveUserNameAsync(tenantId, request.ManagerUserId, ct);
        if (request.DefaultPermissions is not null)
            entity.DefaultPermissionsJson = JsonSerializer.Serialize(request.DefaultPermissions, JsonOpts);
        entity.IsActive = request.IsActive;
        if (request.SortOrder > 0) entity.SortOrder = request.SortOrder;

        await db.SaveChangesAsync(ct);
        await cache.RemoveManyAsync(tenantId, DeptCacheSegments, ct);
        return await GetByIdAsync(id, ct);
    }

    public async Task DeleteAsync(Guid id, CancellationToken ct = default)
    {
        var entity = await db.LabDepartments.FirstOrDefaultAsync(d => d.Id == id, ct)
                     ?? throw new NotFoundException(nameof(LabDepartment), id);

        entity.IsDeleted = true;
        entity.IsActive = false;
        entity.DeletedAtUtc = DateTimeOffset.UtcNow;
        await db.SaveChangesAsync(ct);
        await cache.RemoveManyAsync(entity.TenantId, DeptCacheSegments, ct);
    }

    public async Task ReorderAsync(ReorderItemsRequest request, CancellationToken ct = default)
    {
        if (request.OrderedIds is null || request.OrderedIds.Count == 0) return;
        var depts = await db.LabDepartments.ToListAsync(ct);
        var map = depts.ToDictionary(d => d.Id);
        var order = 1;
        foreach (var id in request.OrderedIds)
        {
            if (map.TryGetValue(id, out var d))
                d.SortOrder = order++;
        }
        await db.SaveChangesAsync(ct);
        await cache.RemoveManyAsync(tenantContext.GetRequiredTenantId(), DeptCacheSegments, ct);
    }

    public async Task<DepartmentDto> SetMembersAsync(Guid departmentId, SetDepartmentMembersRequest request, CancellationToken ct = default)
    {
        var tenantId = tenantContext.GetRequiredTenantId();
        var dept = await db.LabDepartments.Include(d => d.Members).FirstOrDefaultAsync(d => d.Id == departmentId, ct)
                   ?? throw new NotFoundException(nameof(LabDepartment), departmentId);

        var requestedIds = (request.Members ?? []).Select(m => m.UserId).Distinct().ToList();
        var users = await db.Users.AsNoTracking()
            .Where(u => u.TenantId == tenantId && requestedIds.Contains(u.Id))
            .ToDictionaryAsync(u => u.Id, ct);

        db.DepartmentMembers.RemoveRange(dept.Members);
        var newMembers = new List<DepartmentMember>();
        foreach (var input in (request.Members ?? []).GroupBy(m => m.UserId).Select(g => g.First()))
        {
            if (!users.TryGetValue(input.UserId, out var user)) continue;
            newMembers.Add(new DepartmentMember
            {
                TenantId = tenantId,
                DepartmentId = departmentId,
                UserId = user.Id,
                UserFullNameSnapshot = user.FullName,
                RoleInDepartment = string.IsNullOrWhiteSpace(input.RoleInDepartment) ? "Technician" : input.RoleInDepartment.Trim(),
                PermissionsJson = input.Permissions is null ? null : JsonSerializer.Serialize(input.Permissions, JsonOpts),
                IsActive = input.IsActive,
            });
        }
        db.DepartmentMembers.AddRange(newMembers);
        await db.SaveChangesAsync(ct);
        await cache.RemoveManyAsync(tenantId, DeptCacheSegments, ct);
        return await GetByIdAsync(departmentId, ct);
    }

    public async Task<DepartmentDashboardDto> GetDashboardAsync(
        Guid departmentId,
        DepartmentDashboardFilter filter,
        CancellationToken ct = default)
    {
        var deptDto = await GetByIdAsync(departmentId, ct);
        var now = DateTimeOffset.UtcNow;

        // Cases that have at least one stage belonging to this department (column-only projection — zero blobs!)
        var q = db.DentalCases.AsNoTracking()
            .Where(c => c.Status != CaseStatus.Cancelled && c.Stages.Any(s => s.DepartmentId == departmentId));

        if (!string.IsNullOrWhiteSpace(filter.Q))
        {
            var term = filter.Q.Trim();
            q = q.Where(c =>
                c.CaseNumber.Contains(term) ||
                c.PatientName.Contains(term) ||
                (c.Doctor != null && (c.Doctor.FullNameAr.Contains(term) || c.Doctor.FullNameEn.Contains(term))));
        }

        if (filter.DoctorId.HasValue) q = q.Where(c => c.DoctorId == filter.DoctorId.Value);
        if (filter.ServiceId.HasValue) q = q.Where(c => c.Items.Any(i => i.LabServiceId == filter.ServiceId.Value));
        if (filter.FromDate.HasValue) q = q.Where(c => c.CreatedAtUtc >= filter.FromDate.Value);
        if (filter.ToDate.HasValue) q = q.Where(c => c.CreatedAtUtc <= filter.ToDate.Value);
        if (filter.TechnicianId.HasValue)
            q = q.Where(c => c.Stages.Any(s => s.DepartmentId == departmentId && s.AssignedTechnicianId == filter.TechnicianId.Value));

        var cases = await q
            .OrderBy(c => c.DueDateUtc)
            .Take(200)
            .Select(c => new
            {
                c.Id,
                c.CaseNumber,
                c.DoctorId,
                DoctorNameAr = c.Doctor != null ? c.Doctor.FullNameAr : string.Empty,
                DoctorNameEn = c.Doctor != null ? c.Doctor.FullNameEn : string.Empty,
                c.PatientName,
                c.Status,
                c.DueDateUtc,
                c.IsUrgent,
                c.IsOnHold,
                Items = c.Items.Select(i => new
                {
                    i.ServiceNameSnapshotAr,
                    i.ServiceNameSnapshotEn,
                    i.ToothNumbersCsv,
                    i.UnitCount,
                    i.Shade,
                }).ToList(),
                Stages = c.Stages.Select(s => new
                {
                    s.Id,
                    s.SortOrder,
                    s.DepartmentId,
                    s.Stage,
                    s.StageCode,
                    s.StageNameAr,
                    s.StageNameEn,
                    s.Status,
                    s.AssignedTechnicianId,
                    s.AssignedTechnicianName,
                    s.IsOnHold,
                    s.IsPaused,
                    s.RequiresManagerApproval,
                    s.ApprovedByManagerId,
                    s.RequiresDoctorApproval,
                    s.ProblemReported,
                    s.ProblemDescription,
                }).ToList(),
            })
            .AsSplitQuery()
            .ToListAsync(ct);

        var cards = new List<DepartmentCaseCardDto>();
        int pending = 0, inProgress = 0, overdue = 0, urgent = 0, waitingApproval = 0, completed = 0;

        foreach (var c in cases)
        {
            var ordered = c.Stages.OrderBy(s => s.SortOrder).ToList();
            var deptStages = ordered.Where(s => s.DepartmentId == departmentId).ToList();
            if (deptStages.Count == 0) continue;

            // Active stage in this department, or the last completed stage in this department
            var focusStage = deptStages.FirstOrDefault(s =>
                                 s.Status is StageStatus.InProgress or StageStatus.WaitingApproval or StageStatus.RevisionRequired or StageStatus.Paused or StageStatus.OnHold or StageStatus.NotStarted)
                             ?? deptStages[^1];

            var allDeptDone = deptStages.All(s => s.Status is StageStatus.Completed or StageStatus.Skipped);
            var isWaiting = !allDeptDone && (
                focusStage.Status == StageStatus.WaitingApproval ||
                (focusStage.RequiresManagerApproval && !focusStage.ApprovedByManagerId.HasValue && focusStage.Status == StageStatus.InProgress) ||
                focusStage.RequiresDoctorApproval);
            var isOverdue = !allDeptDone && c.DueDateUtc < now && c.Status is not (CaseStatus.Delivered or CaseStatus.Completed);
            var isPending = !allDeptDone && focusStage.Status == StageStatus.NotStarted;
            var isInProg = !allDeptDone && focusStage.Status is StageStatus.InProgress or StageStatus.Paused or StageStatus.RevisionRequired;

            if (allDeptDone) completed++;
            else if (isWaiting) waitingApproval++;
            else if (isInProg) inProgress++;
            else if (isPending) pending++;

            if (isOverdue) overdue++;
            if (!allDeptDone && c.IsUrgent) urgent++;

            if (string.Equals(filter.Priority, "urgent", StringComparison.OrdinalIgnoreCase) && !c.IsUrgent) continue;
            if (string.Equals(filter.Priority, "overdue", StringComparison.OrdinalIgnoreCase) && !isOverdue) continue;
            if (string.Equals(filter.Priority, "normal", StringComparison.OrdinalIgnoreCase) && (c.IsUrgent || isOverdue)) continue;

            var bucket = filter.Bucket?.ToLowerInvariant();
            if (bucket == "pending" && !isPending) continue;
            if (bucket == "in_progress" && !isInProg) continue;
            if (bucket == "overdue" && !isOverdue) continue;
            if (bucket == "urgent" && (allDeptDone || !c.IsUrgent)) continue;
            if (bucket == "waiting_approval" && !isWaiting) continue;
            if (bucket == "completed" && !allDeptDone) continue;

            var primary = c.Items.FirstOrDefault();
            var doneTotal = ordered.Count(s => s.Status is StageStatus.Completed or StageStatus.Skipped);
            var progress = ordered.Count == 0 ? 0 : (int)Math.Round(doneTotal * 100.0 / ordered.Count);

            cards.Add(new DepartmentCaseCardDto(
                c.Id,
                c.CaseNumber,
                c.DoctorId,
                c.DoctorNameAr,
                c.DoctorNameEn,
                c.PatientName,
                primary?.ServiceNameSnapshotAr ?? string.Empty,
                primary?.ServiceNameSnapshotEn ?? string.Empty,
                string.Join(" | ", c.Items.Select(i => i.ToothNumbersCsv).Where(x => !string.IsNullOrEmpty(x))),
                c.Items.Sum(i => i.UnitCount),
                primary?.Shade ?? "A2",
                focusStage.Id,
                string.IsNullOrWhiteSpace(focusStage.StageCode) ? focusStage.Stage.ToString().ToLowerInvariant() : focusStage.StageCode,
                string.IsNullOrWhiteSpace(focusStage.StageNameAr) ? focusStage.Stage.ToString() : focusStage.StageNameAr,
                string.IsNullOrWhiteSpace(focusStage.StageNameEn) ? focusStage.Stage.ToString() : focusStage.StageNameEn,
                focusStage.Status,
                c.Status,
                focusStage.AssignedTechnicianId,
                focusStage.AssignedTechnicianName,
                c.DueDateUtc,
                c.IsUrgent,
                isOverdue,
                focusStage.IsOnHold || c.IsOnHold,
                focusStage.IsPaused,
                focusStage.RequiresManagerApproval,
                focusStage.ApprovedByManagerId.HasValue,
                focusStage.RequiresDoctorApproval,
                focusStage.ProblemReported,
                focusStage.ProblemDescription,
                progress));
        }

        return new DepartmentDashboardDto(deptDto, pending, inProgress, overdue, urgent, waitingApproval, completed, cards);
    }

    private async Task<string?> ResolveUserNameAsync(Guid tenantId, Guid? userId, CancellationToken ct)
    {
        if (!userId.HasValue || userId.Value == Guid.Empty) return null;
        return await db.Users.AsNoTracking()
            .Where(u => u.TenantId == tenantId && u.Id == userId.Value)
            .Select(u => u.FullName)
            .FirstOrDefaultAsync(ct);
    }

    private static string NormalizeCode(string? raw, string fallback, int seq)
    {
        var source = string.IsNullOrWhiteSpace(raw) ? fallback : raw;
        var clean = new string(source.Trim().ToUpperInvariant().Where(c => char.IsLetterOrDigit(c) || c == '-' || c == '_').ToArray());
        return string.IsNullOrWhiteSpace(clean) ? $"DEPT-{seq:D2}" : clean[..Math.Min(clean.Length, 32)];
    }

    private static DepartmentDto Map(LabDepartment d, int activeCasesCount)
    {
        var defaultPerms = ParsePerms(d.DefaultPermissionsJson) ?? new DepartmentPermissionsDto();
        var members = d.Members.Select(m => new DepartmentMemberDto(
            m.Id, m.UserId, m.UserFullNameSnapshot, m.RoleInDepartment,
            ParsePerms(m.PermissionsJson) ?? defaultPerms, m.IsActive)).ToList();

        return new DepartmentDto(
            d.Id, d.Code, d.NameAr, d.NameEn, d.NameFr, d.Description,
            d.ColorHex, d.IconName, d.ManagerUserId, d.ManagerNameSnapshot,
            defaultPerms, d.IsActive, d.SortOrder, activeCasesCount, members);
    }

    private static DepartmentPermissionsDto? ParsePerms(string? json)
    {
        if (string.IsNullOrWhiteSpace(json)) return null;
        try { return JsonSerializer.Deserialize<DepartmentPermissionsDto>(json, JsonOpts); }
        catch { return null; }
    }
}

public sealed class WorkflowTemplateService(
    AppDbContext db,
    ITenantContext tenantContext,
    ILabCacheService cache) : IWorkflowTemplateService
{
    private static readonly JsonSerializerOptions JsonOpts = new(JsonSerializerDefaults.Web);
    private static readonly string[] WorkflowCacheSegments = [LabCacheKeys.WorkflowsActive, LabCacheKeys.WorkflowsAll];

    public Task<IReadOnlyList<WorkflowTemplateDto>> ListAsync(bool includeInactive = true, CancellationToken ct = default)
    {
        var tenantId = tenantContext.GetRequiredTenantId();
        var segment = includeInactive ? LabCacheKeys.WorkflowsAll : LabCacheKeys.WorkflowsActive;
        return cache.GetOrCreateAsync<IReadOnlyList<WorkflowTemplateDto>>(
            tenantId,
            segment,
            TimeSpan.FromMinutes(5),
            async innerCt =>
            {
                var q = db.WorkflowTemplates.AsNoTracking().Include(w => w.Stages).AsQueryable();
                if (!includeInactive) q = q.Where(w => w.IsActive);

                var list = await q.OrderByDescending(w => w.IsDefault).ThenBy(w => w.NameAr).ToListAsync(innerCt);
                var linkedCounts = await db.LabServices.AsNoTracking()
                    .Where(s => s.WorkflowTemplateId != null && s.IsActive)
                    .GroupBy(s => s.WorkflowTemplateId!.Value)
                    .Select(g => new { WfId = g.Key, Count = g.Count() })
                    .ToDictionaryAsync(x => x.WfId, x => x.Count, innerCt);

                return list.Select(w => Map(w, linkedCounts.GetValueOrDefault(w.Id))).ToList();
            },
            ct);
    }

    public async Task<WorkflowTemplateDto> GetByIdAsync(Guid id, CancellationToken ct = default)
    {
        var wf = await db.WorkflowTemplates.AsNoTracking().Include(w => w.Stages).FirstOrDefaultAsync(w => w.Id == id, ct)
                 ?? throw new NotFoundException(nameof(WorkflowTemplate), id);
        var linked = await db.LabServices.AsNoTracking().CountAsync(s => s.WorkflowTemplateId == id && s.IsActive, ct);
        return Map(wf, linked);
    }

    public async Task<WorkflowTemplateDto> CreateAsync(UpsertWorkflowTemplateRequest request, CancellationToken ct = default)
    {
        var tenantId = tenantContext.GetRequiredTenantId();
        ValidateRequest(request);

        if (request.IsDefault)
        {
            await db.WorkflowTemplates.Where(w => w.IsDefault).ExecuteUpdateAsync(s => s.SetProperty(w => w.IsDefault, false), ct);
        }

        var stages = await BuildStagesAsync(tenantId, request.Stages, ct);
        var count = await db.WorkflowTemplates.IgnoreQueryFilters().CountAsync(w => w.TenantId == tenantId, ct);
        var code = string.IsNullOrWhiteSpace(request.Code) ? $"WF-{count + 1:D3}" : request.Code.Trim().ToUpperInvariant();

        var entity = new WorkflowTemplate
        {
            TenantId = tenantId,
            Code = code,
            NameAr = request.NameAr.Trim(),
            NameEn = string.IsNullOrWhiteSpace(request.NameEn) ? request.NameAr.Trim() : request.NameEn.Trim(),
            NameFr = string.IsNullOrWhiteSpace(request.NameFr) ? null : request.NameFr.Trim(),
            Description = request.Description?.Trim(),
            IsDefault = request.IsDefault,
            IsActive = request.IsActive,
            Version = 1,
            Stages = stages,
        };

        db.WorkflowTemplates.Add(entity);
        await db.SaveChangesAsync(ct);
        await cache.RemoveManyAsync(tenantId, WorkflowCacheSegments, ct);
        return await GetByIdAsync(entity.Id, ct);
    }

    public async Task<WorkflowTemplateDto> UpdateAsync(Guid id, UpsertWorkflowTemplateRequest request, CancellationToken ct = default)
    {
        var tenantId = tenantContext.GetRequiredTenantId();
        ValidateRequest(request);

        var entity = await db.WorkflowTemplates.Include(w => w.Stages).FirstOrDefaultAsync(w => w.Id == id, ct)
                     ?? throw new NotFoundException(nameof(WorkflowTemplate), id);

        if (request.IsDefault && !entity.IsDefault)
        {
            await db.WorkflowTemplates.Where(w => w.Id != id && w.IsDefault)
                .ExecuteUpdateAsync(s => s.SetProperty(w => w.IsDefault, false), ct);
        }

        entity.NameAr = request.NameAr.Trim();
        entity.NameEn = string.IsNullOrWhiteSpace(request.NameEn) ? entity.NameAr : request.NameEn.Trim();
        entity.NameFr = string.IsNullOrWhiteSpace(request.NameFr) ? null : request.NameFr.Trim();
        entity.Description = request.Description?.Trim();
        if (!string.IsNullOrWhiteSpace(request.Code))
            entity.Code = request.Code.Trim().ToUpperInvariant();
        entity.IsDefault = request.IsDefault;
        entity.IsActive = request.IsActive;
        entity.Version += 1;

        // Replace template stages (existing cases hold their own immutable WorkflowSnapshotJson & CaseStages!)
        db.WorkflowTemplateStages.RemoveRange(entity.Stages);
        await db.SaveChangesAsync(ct);

        var newStages = await BuildStagesAsync(tenantId, request.Stages, ct);
        foreach (var s in newStages)
        {
            s.WorkflowTemplateId = entity.Id;
            db.WorkflowTemplateStages.Add(s);
        }

        await db.SaveChangesAsync(ct);
        await cache.RemoveManyAsync(tenantId, WorkflowCacheSegments, ct);
        return await GetByIdAsync(entity.Id, ct);
    }

    public async Task DeleteAsync(Guid id, CancellationToken ct = default)
    {
        var entity = await db.WorkflowTemplates.FirstOrDefaultAsync(w => w.Id == id, ct)
                     ?? throw new NotFoundException(nameof(WorkflowTemplate), id);

        entity.IsDeleted = true;
        entity.IsActive = false;
        entity.IsDefault = false;
        entity.DeletedAtUtc = DateTimeOffset.UtcNow;
        await db.SaveChangesAsync(ct);
        await cache.RemoveManyAsync(entity.TenantId, WorkflowCacheSegments, ct);
    }

    public async Task<IReadOnlyList<WorkflowTemplateDto>> SeedStarterTemplatesAsync(CancellationToken ct = default)
    {
        var tenantId = tenantContext.GetRequiredTenantId();
        var seeder = new DefaultWorkflowSeeder(db);
        await seeder.SeedAsync(tenantId, ct);
        await cache.RemoveManyAsync(tenantId, [LabCacheKeys.WorkflowsActive, LabCacheKeys.WorkflowsAll, LabCacheKeys.DepartmentsActive, LabCacheKeys.DepartmentsAll], ct);
        return await ListAsync(true, ct);
    }

    private static void ValidateRequest(UpsertWorkflowTemplateRequest request)
    {
        if (string.IsNullOrWhiteSpace(request.NameAr))
            throw new DomainRuleException("اسم مسار الإنتاج مطلوب.", "workflow_name_required");
        if (request.Stages is null || request.Stages.Count == 0)
            throw new DomainRuleException("يجب إضافة مرحلة واحدة على الأقل داخل مسار الإنتاج.", "workflow_stages_required");
    }

    private async Task<List<WorkflowTemplateStage>> BuildStagesAsync(
        Guid tenantId,
        IReadOnlyList<WorkflowTemplateStageInput> inputs,
        CancellationToken ct)
    {
        var deptIds = inputs.Where(s => s.DepartmentId.HasValue).Select(s => s.DepartmentId!.Value).Distinct().ToList();
        var depts = deptIds.Count == 0
            ? new Dictionary<Guid, string>()
            : await db.LabDepartments.AsNoTracking()
                .Where(d => deptIds.Contains(d.Id))
                .ToDictionaryAsync(d => d.Id, d => d.NameAr, ct);

        var assigneeIds = inputs.Where(s => s.DefaultAssigneeUserId.HasValue).Select(s => s.DefaultAssigneeUserId!.Value).Distinct().ToList();
        var users = assigneeIds.Count == 0
            ? new Dictionary<Guid, string>()
            : await db.Users.AsNoTracking()
                .Where(u => u.TenantId == tenantId && assigneeIds.Contains(u.Id))
                .ToDictionaryAsync(u => u.Id, u => u.FullName, ct);

        var ordered = inputs.OrderBy(s => s.SortOrder).ToList();
        var usedCodes = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        var result = new List<WorkflowTemplateStage>();

        for (var i = 0; i < ordered.Count; i++)
        {
            var s = ordered[i];
            if (string.IsNullOrWhiteSpace(s.NameAr))
                throw new DomainRuleException($"اسم المرحلة رقم {i + 1} مطلوب.", "stage_name_required");

            var baseCode = string.IsNullOrWhiteSpace(s.Code)
                ? Slugify(s.NameEn ?? s.NameAr, i + 1)
                : Slugify(s.Code, i + 1);
            var code = baseCode;
            var suffix = 2;
            while (!usedCodes.Add(code))
                code = $"{baseCode}-{suffix++}";

            result.Add(new WorkflowTemplateStage
            {
                TenantId = tenantId,
                Code = code,
                NameAr = s.NameAr.Trim(),
                NameEn = string.IsNullOrWhiteSpace(s.NameEn) ? s.NameAr.Trim() : s.NameEn.Trim(),
                NameFr = string.IsNullOrWhiteSpace(s.NameFr) ? null : s.NameFr.Trim(),
                SortOrder = i + 1,
                DepartmentId = s.DepartmentId.HasValue && depts.ContainsKey(s.DepartmentId.Value) ? s.DepartmentId : null,
                DepartmentNameSnapshot = s.DepartmentId.HasValue && depts.TryGetValue(s.DepartmentId.Value, out var dn) ? dn : null,
                MappedLegacyStage = s.MappedLegacyStage,
                DefaultAssigneeUserId = s.DefaultAssigneeUserId.HasValue && users.ContainsKey(s.DefaultAssigneeUserId.Value) ? s.DefaultAssigneeUserId : null,
                DefaultAssigneeName = s.DefaultAssigneeUserId.HasValue && users.TryGetValue(s.DefaultAssigneeUserId.Value, out var un) ? un : null,
                DefaultAssigneeRole = string.IsNullOrWhiteSpace(s.DefaultAssigneeRole) ? null : s.DefaultAssigneeRole.Trim(),
                EstimatedHours = Math.Max(0.5m, s.EstimatedHours),
                IsMandatory = s.IsMandatory,
                RequiresManagerApproval = s.RequiresManagerApproval,
                RequiresDoctorApproval = s.RequiresDoctorApproval,
                AllowReturnToPrevious = s.AllowReturnToPrevious,
                AllowedNextStageCodesJson = JsonSerializer.Serialize(
                    (s.AllowedNextStageCodes ?? []).Where(x => !string.IsNullOrWhiteSpace(x)).Select(x => x.Trim().ToLowerInvariant()).Distinct().ToList(),
                    JsonOpts),
            });
        }

        return result;
    }

    private static string Slugify(string raw, int index)
    {
        var chars = raw.Trim().ToLowerInvariant()
            .Select(c => char.IsLetterOrDigit(c) ? c : '-')
            .ToArray();
        var s = new string(chars).Trim('-');
        while (s.Contains("--")) s = s.Replace("--", "-");
        return string.IsNullOrWhiteSpace(s) ? $"stage-{index}" : s[..Math.Min(s.Length, 48)];
    }

    private static WorkflowTemplateDto Map(WorkflowTemplate w, int linkedServices) => new(
        w.Id,
        w.Code,
        w.NameAr,
        w.NameEn,
        w.NameFr,
        w.Description,
        w.IsDefault,
        w.IsActive,
        w.Version,
        linkedServices,
        w.Stages.OrderBy(s => s.SortOrder).Select(s => new WorkflowTemplateStageDto(
            s.Id, s.Code, s.NameAr, s.NameEn, s.NameFr, s.SortOrder,
            s.DepartmentId, s.DepartmentNameSnapshot, s.MappedLegacyStage,
            s.DefaultAssigneeUserId, s.DefaultAssigneeName, s.DefaultAssigneeRole,
            s.EstimatedHours, s.IsMandatory, s.RequiresManagerApproval, s.RequiresDoctorApproval,
            s.AllowReturnToPrevious, WorkflowTransitionGuard.ParseAllowedNextCodes(s.AllowedNextStageCodesJson))).ToList());
}

public sealed class WorkflowExecutionService(
    AppDbContext db,
    ICurrentUser currentUser,
    ICaseService caseService,
    INotificationService notifications) : IWorkflowExecutionService
{
    public async Task<CaseDetailDto> ExecuteStageActionAsync(
        Guid caseId,
        Guid stageId,
        StageActionRequest request,
        CancellationToken ct = default)
    {
        var entity = await db.DentalCases
                         .Include(c => c.Stages)
                         .FirstOrDefaultAsync(c => c.Id == caseId, ct)
                     ?? throw new NotFoundException(nameof(DentalCase), caseId);
        if (entity.Status is CaseStatus.Cancelled or CaseStatus.Delivered or CaseStatus.Completed)
            throw new DomainRuleException("لا يمكن تنفيذ إجراء إنتاج على حالة مكتملة أو مسلّمة أو ملغاة.", "case_closed");

        var ordered = entity.Stages.OrderBy(s => s.SortOrder).ToList();
        var stage = ordered.FirstOrDefault(s => s.Id == stageId)
                    ?? throw new NotFoundException(nameof(CaseStage), stageId);
        var isManagerOrLead = currentUser.Role is AppRoles.PlatformAdmin or AppRoles.LabOwner or AppRoles.LabManager or AppRoles.Supervisor;
        await EnsureCanActOnStageAsync(stage, isManagerOrLead, ct);

        var hasApprovedDesign = await db.CaseDesigns.AsNoTracking()
            .AnyAsync(d => d.CaseId == caseId && d.Direction == DesignDirection.LabToDoctor && d.Status == DesignReviewStatus.Approved, ct);
        var action = new StageActionScope(entity, ordered, stage, isManagerOrLead, hasApprovedDesign, DateTimeOffset.UtcNow, stage.Status);
        await ApplyStageActionAsync(action, request, ct);

        if (!string.IsNullOrWhiteSpace(request.Notes) && request.ActionType != StageActionType.AddNote)
            stage.Notes = request.Notes.Trim();

        SyncCurrentCasePosition(entity);
        RecordStageAction(action, request);
        await db.SaveChangesAsync(ct);

        if (request.ActionType == StageActionType.CompleteStage)
        {
            await notifications.NotifyRoleAsync(
                entity.TenantId, "LabLeadership", "Production", "Success",
                $"اكتمال مرحلة {action.FromStageName} — {entity.CaseNumber}",
                $"أنهى {currentUser.FullName} مرحلة {action.FromStageName} لحالة المريض {entity.PatientName}.",
                "cases", entity.Id.ToString(), ct);
        }

        return await caseService.GetByIdAsync(caseId, ct);
    }

    /// <summary>Everything one stage action works on, plus where the case ends up for the action log.</summary>
    private sealed class StageActionScope(
        DentalCase entity, List<CaseStage> ordered, CaseStage stage, bool isManagerOrLead,
        bool hasApprovedDesign, DateTimeOffset now, StageStatus fromStatus)
    {
        public DentalCase Case { get; } = entity;
        public List<CaseStage> Ordered { get; } = ordered;
        public CaseStage Stage { get; } = stage;
        public bool IsManagerOrLead { get; } = isManagerOrLead;
        public bool HasApprovedDesign { get; } = hasApprovedDesign;
        public DateTimeOffset Now { get; } = now;
        public StageStatus FromStatus { get; } = fromStatus;
        public string? FromStageCode { get; } = stage.StageCode;
        public string FromStageName { get; } = StageLabel(stage);
        public string? ToStageCode { get; set; } = stage.StageCode;
        public string? ToStageName { get; set; } = StageLabel(stage);
    }

    private const string ReadyForDeliveryCode = "ready-for-delivery";
    private const string ReadyForDeliveryNameAr = "جاهزة للتسليم";

    private static string StageLabel(CaseStage stage) =>
        string.IsNullOrWhiteSpace(stage.StageNameAr) ? stage.Stage.ToString() : stage.StageNameAr;

    /// <summary>Everyone below manager or supervisor may act only on stages assigned to them or their department.</summary>
    private async Task EnsureCanActOnStageAsync(CaseStage stage, bool isManagerOrLead, CancellationToken ct)
    {
        if (isManagerOrLead || !stage.AssignedTechnicianId.HasValue || stage.AssignedTechnicianId == currentUser.UserId) return;
        var isDeptMember = stage.DepartmentId.HasValue && await db.DepartmentMembers.AsNoTracking()
            .AnyAsync(m => m.DepartmentId == stage.DepartmentId.Value && m.UserId == currentUser.UserId && m.IsActive, ct);
        if (!isDeptMember)
            throw new ForbiddenAccessException("يمكنك تنفيذ الإجراءات على المراحل المخصصة لك أو لقسمك فقط.", "stage_not_assigned");
    }

    private Task ApplyStageActionAsync(StageActionScope action, StageActionRequest request, CancellationToken ct)
    {
        switch (request.ActionType)
        {
            case StageActionType.StartWork: StartWork(action); break;
            case StageActionType.PauseWork: PauseWork(action); break;
            case StageActionType.ResumeWork: ResumeWork(action); break;
            case StageActionType.ManagerApprove: return ManagerApproveAsync(action, ct);
            case StageActionType.CompleteStage: CompleteStage(action); break;
            case StageActionType.TransferToNextStage: return TransferToNextStageAsync(action, request, ct);
            case StageActionType.ReturnToPreviousStage: ReturnToPreviousStage(action, request); break;
            case StageActionType.PutOnHold: return PutOnHoldAsync(action, request, ct);
            case StageActionType.ReleaseHold: ReleaseHold(action); break;
            case StageActionType.AddNote: AddNote(action, request); break;
            case StageActionType.ReportProblem: return ReportProblemAsync(action, request, ct);
        }
        return Task.CompletedTask;
    }

    private void StartWork(StageActionScope action)
    {
        var stage = action.Stage;
        if (stage.IsOnHold)
            throw new DomainRuleException("المرحلة معلّقة (On Hold). قم بفك التعليق أولاً.", "stage_on_hold");
        stage.Status = stage.RequiresDoctorApproval && !action.HasApprovedDesign ? StageStatus.WaitingApproval : StageStatus.InProgress;
        stage.IsPaused = false;
        stage.PausedAtUtc = null;
        stage.StartedAtUtc ??= action.Now;
        AssignToCurrentUserIfUnassigned(stage);
        if (action.Case.Status == CaseStatus.Received) action.Case.Status = CaseStatus.InProduction;
    }

    private static void PauseWork(StageActionScope action)
    {
        action.Stage.IsPaused = true;
        action.Stage.PausedAtUtc = action.Now;
        action.Stage.Status = StageStatus.Paused;
    }

    private static void ResumeWork(StageActionScope action)
    {
        action.Stage.IsPaused = false;
        action.Stage.PausedAtUtc = null;
        action.Stage.Status = StageStatus.InProgress;
        action.Stage.StartedAtUtc ??= action.Now;
    }

    private async Task ManagerApproveAsync(StageActionScope action, CancellationToken ct)
    {
        var stage = action.Stage;
        var isDeptManager = stage.DepartmentId.HasValue && await db.LabDepartments.AsNoTracking()
            .AnyAsync(d => d.Id == stage.DepartmentId.Value && d.ManagerUserId == currentUser.UserId, ct);
        if (!action.IsManagerOrLead && !isDeptManager)
            throw new ForbiddenAccessException("موافقة المرحلة تتطلب صلاحية مدير المعمل أو مدير القسم.", "manager_approval_forbidden");
        stage.ApprovedByManagerId = currentUser.UserId;
        stage.ApprovedByManagerName = currentUser.FullName;
        stage.ApprovedAtUtc = action.Now;
        if (stage.Status == StageStatus.WaitingApproval) stage.Status = StageStatus.InProgress;
    }

    private void CompleteStage(StageActionScope action)
    {
        var stage = action.Stage;
        WorkflowTransitionGuard.EnsureCanComplete(stage, action.HasApprovedDesign);
        WorkflowTransitionGuard.EnsureEarlierMandatoryStagesDone(action.Ordered, stage);
        MarkCompleted(stage, action.Now);
        stage.IsPaused = false;
        stage.IsOnHold = false;
        AssignToCurrentUserIfUnassigned(stage);
    }

    private async Task TransferToNextStageAsync(StageActionScope action, StageActionRequest request, CancellationToken ct)
    {
        var target = request.TargetStageId is { } targetId
            ? action.Ordered.FirstOrDefault(s => s.Id == targetId) ?? throw new NotFoundException(nameof(CaseStage), targetId)
            : action.Ordered.FirstOrDefault(s => s.SortOrder > action.Stage.SortOrder && s.Status != StageStatus.Completed);

        if (target is null)
            FinishLastStage(action);
        else
            await MoveForwardAsync(action, target, request.AssignTechnicianId, ct);
    }

    /// <summary>No stage after this one: complete it and mark the case ready for delivery.</summary>
    private void FinishLastStage(StageActionScope action)
    {
        var stage = action.Stage;
        WorkflowTransitionGuard.EnsureCanComplete(stage, action.HasApprovedDesign);
        WorkflowTransitionGuard.EnsureEarlierMandatoryStagesDone(action.Ordered, stage);
        var openStage = action.Ordered.FirstOrDefault(s =>
            s.Id != stage.Id && s.IsMandatory && s.Status is not (StageStatus.Completed or StageStatus.Skipped));
        if (openStage is not null)
            throw new DomainRuleException($"لا يمكن تجهيز الحالة للتسليم قبل إكمال المرحلة الإلزامية '{openStage.StageNameAr}'.", "mandatory_stage_cannot_be_skipped");

        MarkCompleted(stage, action.Now);
        action.Case.Status = CaseStatus.ReadyForDelivery;
        action.ToStageCode = ReadyForDeliveryCode;
        action.ToStageName = ReadyForDeliveryNameAr;
    }

    private async Task MoveForwardAsync(StageActionScope action, CaseStage target, Guid? assignTechnicianId, CancellationToken ct)
    {
        var stage = action.Stage;
        WorkflowTransitionGuard.EnsureCanTransferForward(action.Ordered, stage, target, action.HasApprovedDesign);
        MarkCompleted(stage, action.Now);
        stage.IsPaused = false;

        // Optional stages jumped over are marked skipped.
        foreach (var mid in action.Ordered.Where(s => s.SortOrder > stage.SortOrder && s.SortOrder < target.SortOrder && !s.IsMandatory && s.Status != StageStatus.Completed))
            mid.Status = StageStatus.Skipped;

        target.Status = target.RequiresDoctorApproval && !action.HasApprovedDesign ? StageStatus.WaitingApproval : StageStatus.InProgress;
        target.StartedAtUtc ??= action.Now;
        await AssignTechnicianAsync(target, action.Case.TenantId, assignTechnicianId, ct);

        action.ToStageCode = target.StageCode;
        action.ToStageName = StageLabel(target);
        action.Case.Status = action.Case.ParentCaseId.HasValue && action.Case.Status == CaseStatus.Remake ? CaseStatus.Remake : CaseStatus.InProduction;

        if (target.DepartmentId != stage.DepartmentId && target.DepartmentId.HasValue)
            await NotifyDepartmentManagerAsync(action, target.DepartmentId.Value, ct);
    }

    private async Task AssignTechnicianAsync(CaseStage target, Guid tenantId, Guid? technicianId, CancellationToken ct)
    {
        if (technicianId is not { } id) return;
        var tech = await db.Users.AsNoTracking().FirstOrDefaultAsync(u => u.Id == id && u.TenantId == tenantId, ct);
        if (tech is null) return;
        target.AssignedTechnicianId = tech.Id;
        target.AssignedTechnicianName = tech.FullName;
    }

    private async Task NotifyDepartmentManagerAsync(StageActionScope action, Guid departmentId, CancellationToken ct)
    {
        var targetDept = await db.LabDepartments.AsNoTracking().FirstOrDefaultAsync(d => d.Id == departmentId, ct);
        if (targetDept?.ManagerUserId is not { } managerId) return;
        var entity = action.Case;
        await notifications.NotifyUserAsync(
            entity.TenantId, managerId, "Production", entity.IsUrgent ? "Urgent" : "Info",
            $"وصول حالة لقسم {targetDept.NameAr}: {entity.CaseNumber}",
            $"انتقلت الحالة من «{action.FromStageName}» إلى «{action.ToStageName}» بواسطة {currentUser.FullName}.",
            "departments", entity.Id.ToString(), ct);
    }

    private static void ReturnToPreviousStage(StageActionScope action, StageActionRequest request)
    {
        if (string.IsNullOrWhiteSpace(request.Reason))
            throw new DomainRuleException("يجب كتابة سبب إرجاع الحالة لمرحلة سابقة.", "return_reason_required");

        var prev = request.TargetStageId is { } targetId
            ? action.Ordered.FirstOrDefault(s => s.Id == targetId) ?? throw new NotFoundException(nameof(CaseStage), targetId)
            : action.Ordered.LastOrDefault(s => s.SortOrder < action.Stage.SortOrder);
        if (prev is null)
            throw new DomainRuleException("لا توجد مرحلة سابقة للإرجاع إليها.", "no_previous_stage");

        WorkflowTransitionGuard.EnsureCanReturnToPrevious(action.Stage, prev);
        foreach (var after in action.Ordered.Where(s => s.SortOrder > prev.SortOrder))
        {
            after.Status = StageStatus.NotStarted;
            after.CompletedAtUtc = null;
            after.IsPaused = false;
        }

        prev.Status = StageStatus.RevisionRequired;
        prev.CompletedAtUtc = null;
        action.ToStageCode = prev.StageCode;
        action.ToStageName = StageLabel(prev);
        action.Case.Status = CaseStatus.InProduction;
    }

    private async Task PutOnHoldAsync(StageActionScope action, StageActionRequest request, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(request.Reason))
            throw new DomainRuleException("يجب كتابة سبب تعليق الحالة (On Hold).", "hold_reason_required");
        var reason = request.Reason.Trim();
        action.Stage.IsOnHold = true;
        action.Stage.HoldReason = reason;
        action.Stage.Status = StageStatus.OnHold;
        action.Case.IsOnHold = true;
        action.Case.HoldReason = reason;
        action.Case.Status = CaseStatus.OnHold;
        await notifications.NotifyRoleAsync(
            action.Case.TenantId, "LabLeadership", "Production", "Warning",
            $"تم إيقاف/تعليق الحالة {action.Case.CaseNumber}",
            $"المرحلة: {action.FromStageName} · السبب: {reason} — بواسطة {currentUser.FullName}.",
            "cases", action.Case.Id.ToString(), ct);
    }

    private static void ReleaseHold(StageActionScope action)
    {
        action.Stage.IsOnHold = false;
        action.Stage.HoldReason = null;
        action.Stage.Status = StageStatus.InProgress;
        action.Case.IsOnHold = false;
        action.Case.HoldReason = null;
        action.Case.Status = CaseStatus.InProduction;
    }

    private void AddNote(StageActionScope action, StageActionRequest request)
    {
        if (string.IsNullOrWhiteSpace(request.Notes))
            throw new DomainRuleException("الملاحظة مطلوبة.", "note_required");
        var stage = action.Stage;
        stage.Notes = string.IsNullOrWhiteSpace(stage.Notes)
            ? request.Notes.Trim()
            : $"{stage.Notes}\n[{currentUser.FullName}]: {request.Notes.Trim()}";
    }

    private async Task ReportProblemAsync(StageActionScope action, StageActionRequest request, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(request.Reason) && string.IsNullOrWhiteSpace(request.Notes))
            throw new DomainRuleException("يجب وصف المشكلة المبلّغ عنها.", "problem_required");
        action.Stage.ProblemReported = true;
        action.Stage.ProblemDescription = (request.Reason ?? request.Notes)!.Trim();
        await notifications.NotifyRoleAsync(
            action.Case.TenantId, "LabLeadership", "Production", "Urgent",
            $"بلاغ مشكلة في مرحلة {action.FromStageName} — {action.Case.CaseNumber}",
            $"{action.Stage.ProblemDescription} — أبلغ عنها {currentUser.FullName}.",
            "cases", action.Case.Id.ToString(), ct);
    }

    private void MarkCompleted(CaseStage stage, DateTimeOffset now)
    {
        stage.Status = StageStatus.Completed;
        stage.CompletedAtUtc = now;
        stage.CompletedByUserId = currentUser.UserId;
        stage.CompletedByUserName = currentUser.FullName;
    }

    private void AssignToCurrentUserIfUnassigned(CaseStage stage)
    {
        if (stage.AssignedTechnicianId is not null || !currentUser.UserId.HasValue) return;
        stage.AssignedTechnicianId = currentUser.UserId;
        stage.AssignedTechnicianName = currentUser.FullName;
    }

    private void RecordStageAction(StageActionScope action, StageActionRequest request)
    {
        var entity = action.Case;
        db.CaseStageActionLogs.Add(new CaseStageActionLog
        {
            TenantId = entity.TenantId,
            CaseId = entity.Id,
            CaseStageId = action.Stage.Id,
            ActionType = request.ActionType,
            FromStageCode = action.FromStageCode,
            FromStageName = action.FromStageName,
            ToStageCode = action.ToStageCode,
            ToStageName = action.ToStageName,
            FromStatus = action.FromStatus,
            ToStatus = action.Stage.Status,
            Reason = request.Reason?.Trim(),
            Notes = request.Notes?.Trim(),
            ActorUserId = currentUser.UserId ?? Guid.Empty,
            ActorName = currentUser.FullName,
        });
        db.CaseHistories.Add(new CaseHistory
        {
            TenantId = entity.TenantId,
            CaseId = entity.Id,
            ActorUserId = currentUser.UserId ?? Guid.Empty,
            ActorName = currentUser.FullName,
            Action = $"StageAction:{request.ActionType}",
            Details = $"{action.FromStageName} → {action.ToStageName}" + (string.IsNullOrWhiteSpace(request.Reason) ? "" : $" ({request.Reason.Trim()})"),
        });
    }

    public async Task<IReadOnlyList<CaseStageActionLogDto>> ListStageLogsAsync(Guid caseId, CancellationToken ct = default)
    {
        if (!await db.DentalCases.AsNoTracking().AnyAsync(c => c.Id == caseId, ct))
            throw new NotFoundException(nameof(DentalCase), caseId);

        return await db.CaseStageActionLogs.AsNoTracking()
            .Where(l => l.CaseId == caseId)
            .OrderByDescending(l => l.CreatedAtUtc)
            .Select(l => new CaseStageActionLogDto(
                l.Id, l.CaseId, l.CaseStageId, l.ActionType,
                l.FromStageCode, l.FromStageName, l.ToStageCode, l.ToStageName,
                l.FromStatus, l.ToStatus, l.Reason, l.Notes, l.ActorName, l.CreatedAtUtc))
            .ToListAsync(ct);
    }

    public static void SyncCurrentCasePosition(DentalCase entity)
    {
        var ordered = entity.Stages.OrderBy(s => s.SortOrder).ToList();
        var active = ordered.FirstOrDefault(s =>
                         s.Status is StageStatus.InProgress or StageStatus.WaitingApproval or StageStatus.RevisionRequired or StageStatus.Paused or StageStatus.OnHold or StageStatus.NotStarted)
                     ?? ordered.LastOrDefault();

        entity.CurrentDepartmentId = active?.DepartmentId;
        entity.CurrentDepartmentName = active?.DepartmentName;
        entity.CurrentStageCode = active?.StageCode;
        entity.CurrentStageNameAr = active?.StageNameAr;
        entity.CurrentStageNameEn = active?.StageNameEn;

        var allDone = ordered.Count > 0 && ordered.All(s => s.Status is StageStatus.Completed or StageStatus.Skipped);
        if (allDone && entity.Status is CaseStatus.Received or CaseStatus.InProduction or CaseStatus.Remake)
            entity.Status = CaseStatus.ReadyForDelivery;
        else if (!entity.IsOnHold && ordered.Any(s => s.Status is StageStatus.InProgress or StageStatus.Completed or StageStatus.RevisionRequired) && entity.Status == CaseStatus.Received)
            entity.Status = CaseStatus.InProduction;
    }
}
