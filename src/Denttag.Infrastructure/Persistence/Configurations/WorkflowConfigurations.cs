using Denttag.Domain.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Denttag.Infrastructure.Persistence.Configurations;

public sealed class WorkflowConfigurations :
    IEntityTypeConfiguration<LabDepartment>,
    IEntityTypeConfiguration<DepartmentMember>,
    IEntityTypeConfiguration<WorkflowTemplate>,
    IEntityTypeConfiguration<WorkflowTemplateStage>,
    IEntityTypeConfiguration<CaseStageActionLog>
{
    public void Configure(EntityTypeBuilder<LabDepartment> b)
    {
        b.HasIndex(x => new { x.TenantId, x.SortOrder });
        b.HasIndex(x => new { x.TenantId, x.Code });
        b.Property(x => x.Code).HasMaxLength(48).IsRequired();
        b.Property(x => x.NameAr).HasMaxLength(160).IsRequired();
        b.Property(x => x.NameEn).HasMaxLength(160).IsRequired();
        b.Property(x => x.NameFr).HasMaxLength(160);
        b.Property(x => x.Description).HasMaxLength(500);
        b.Property(x => x.ColorHex).HasMaxLength(24);
        b.Property(x => x.IconName).HasMaxLength(48);
        b.Property(x => x.ManagerNameSnapshot).HasMaxLength(160);
    }

    public void Configure(EntityTypeBuilder<DepartmentMember> b)
    {
        b.HasIndex(x => new { x.TenantId, x.DepartmentId, x.UserId }).IsUnique();
        b.HasIndex(x => new { x.TenantId, x.UserId });
        b.Property(x => x.UserFullNameSnapshot).HasMaxLength(160).IsRequired();
        b.Property(x => x.RoleInDepartment).HasMaxLength(48).IsRequired();
        b.HasOne(x => x.Department).WithMany(d => d.Members).HasForeignKey(x => x.DepartmentId).OnDelete(DeleteBehavior.Cascade);
    }

    public void Configure(EntityTypeBuilder<WorkflowTemplate> b)
    {
        b.HasIndex(x => new { x.TenantId, x.Code });
        b.Property(x => x.Code).HasMaxLength(48).IsRequired();
        b.Property(x => x.NameAr).HasMaxLength(180).IsRequired();
        b.Property(x => x.NameEn).HasMaxLength(180).IsRequired();
        b.Property(x => x.NameFr).HasMaxLength(180);
        b.Property(x => x.Description).HasMaxLength(600);
    }

    public void Configure(EntityTypeBuilder<WorkflowTemplateStage> b)
    {
        b.HasIndex(x => new { x.TenantId, x.WorkflowTemplateId, x.SortOrder }).IsUnique();
        b.Property(x => x.Code).HasMaxLength(64).IsRequired();
        b.Property(x => x.NameAr).HasMaxLength(160).IsRequired();
        b.Property(x => x.NameEn).HasMaxLength(160).IsRequired();
        b.Property(x => x.NameFr).HasMaxLength(160);
        b.Property(x => x.DepartmentNameSnapshot).HasMaxLength(160);
        b.Property(x => x.DefaultAssigneeName).HasMaxLength(160);
        b.Property(x => x.DefaultAssigneeRole).HasMaxLength(48);
        b.HasOne(x => x.WorkflowTemplate).WithMany(w => w.Stages).HasForeignKey(x => x.WorkflowTemplateId).OnDelete(DeleteBehavior.Cascade);
        b.HasOne(x => x.Department).WithMany().HasForeignKey(x => x.DepartmentId).OnDelete(DeleteBehavior.SetNull);
    }

    public void Configure(EntityTypeBuilder<CaseStageActionLog> b)
    {
        b.HasIndex(x => new { x.TenantId, x.CaseId, x.CreatedAtUtc });
        b.HasIndex(x => new { x.TenantId, x.CaseStageId, x.CreatedAtUtc });
        b.Property(x => x.FromStageCode).HasMaxLength(64);
        b.Property(x => x.FromStageName).HasMaxLength(160);
        b.Property(x => x.ToStageCode).HasMaxLength(64);
        b.Property(x => x.ToStageName).HasMaxLength(160);
        b.Property(x => x.Reason).HasMaxLength(500);
        b.Property(x => x.Notes).HasMaxLength(1000);
        b.Property(x => x.ActorName).HasMaxLength(160).IsRequired();
        b.HasOne(x => x.Case).WithMany(c => c.StageActionLogs).HasForeignKey(x => x.CaseId).OnDelete(DeleteBehavior.Cascade);
        b.HasOne(x => x.CaseStage).WithMany(s => s.ActionLogs).HasForeignKey(x => x.CaseStageId).OnDelete(DeleteBehavior.Restrict);
    }
}
