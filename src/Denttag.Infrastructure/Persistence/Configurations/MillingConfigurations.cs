using Denttag.Domain.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Denttag.Infrastructure.Persistence.Configurations;

public sealed class MillingBlockConfiguration : IEntityTypeConfiguration<MillingBlock>
{
    public void Configure(EntityTypeBuilder<MillingBlock> b)
    {
        b.HasKey(x => x.Id);
        // The database guarantees a block code can never repeat inside a lab.
        b.HasIndex(x => new { x.TenantId, x.Code }).IsUnique();
        b.HasIndex(x => new { x.TenantId, x.Status, x.CreatedAtUtc });
        b.Property(x => x.Code).HasMaxLength(40).IsRequired();
        b.Property(x => x.BlockName).HasMaxLength(120).IsRequired();
        b.Property(x => x.VitaShade).HasMaxLength(8).IsRequired();
        b.Property(x => x.SupplierNameSnapshot).HasMaxLength(200);
        b.Property(x => x.LotNumber).HasMaxLength(80);
        b.Property(x => x.Notes).HasMaxLength(1000);
        b.Property(x => x.CreatedByName).HasMaxLength(160);
        b.HasOne(x => x.Supplier).WithMany().HasForeignKey(x => x.SupplierId).OnDelete(DeleteBehavior.Restrict);
    }
}

public sealed class CaseBlockUsageConfiguration : IEntityTypeConfiguration<CaseBlockUsage>
{
    public void Configure(EntityTypeBuilder<CaseBlockUsage> b)
    {
        b.HasKey(x => x.Id);
        b.HasIndex(x => new { x.BlockId, x.CaseId }).IsUnique();
        b.HasIndex(x => new { x.TenantId, x.CaseId });
        b.Property(x => x.TeethFdi).HasMaxLength(200);
        b.Property(x => x.Notes).HasMaxLength(1000);
        b.Property(x => x.LinkedByName).HasMaxLength(160);
        b.HasOne(x => x.Block).WithMany(x => x.Usages).HasForeignKey(x => x.BlockId).OnDelete(DeleteBehavior.Restrict);
        b.HasOne(x => x.Case).WithMany().HasForeignKey(x => x.CaseId).OnDelete(DeleteBehavior.Restrict);
    }
}

public sealed class CaseDesignConfiguration : IEntityTypeConfiguration<CaseDesign>
{
    public void Configure(EntityTypeBuilder<CaseDesign> b)
    {
        b.HasKey(x => x.Id);
        b.HasIndex(x => new { x.TenantId, x.CaseId, x.CreatedAtUtc });
        b.HasIndex(x => new { x.TenantId, x.Status });
        b.HasIndex(x => new { x.TenantId, x.CaseId, x.Direction, x.IsSentToDoctor, x.Status });
        b.HasIndex(x => new { x.TenantId, x.Direction, x.Status, x.SentToDoctorAtUtc });
        b.Property(x => x.FileName).HasMaxLength(255).IsRequired();
        b.Property(x => x.StorageKey).HasMaxLength(400).IsRequired();
        b.Property(x => x.Message).HasMaxLength(1000);
        b.Property(x => x.UploadedByName).HasMaxLength(160);
        b.Property(x => x.RejectionReason).HasMaxLength(1000);
        b.Property(x => x.ReviewedByName).HasMaxLength(160);
        b.HasOne(x => x.Case).WithMany().HasForeignKey(x => x.CaseId).OnDelete(DeleteBehavior.Restrict);
    }
}
