using Denttag.Domain.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Denttag.Infrastructure.Persistence.Configurations;

public sealed class AdvancedFeaturesConfigurations :
    IEntityTypeConfiguration<DoctorPortalLink>,
    IEntityTypeConfiguration<DoctorPortalSettings>,
    IEntityTypeConfiguration<CaseMessage>,
    IEntityTypeConfiguration<DesignComment>,
    IEntityTypeConfiguration<OutsourcingRequest>,
    IEntityTypeConfiguration<OutsourcingItem>,
    IEntityTypeConfiguration<OutsourcingFile>,
    IEntityTypeConfiguration<OutsourcingReceipt>,
    IEntityTypeConfiguration<OutsourcingQualityInspection>,
    IEntityTypeConfiguration<OutsourcingStatusHistory>,
    IEntityTypeConfiguration<OutsourcingPayment>,
    IEntityTypeConfiguration<RemakeReasonOption>,
    IEntityTypeConfiguration<UserNotificationPreference>,
    IEntityTypeConfiguration<SmartReminderRule>
{
    public void Configure(EntityTypeBuilder<DoctorPortalLink> b)
    {
        b.HasIndex(x => x.TokenHash).IsUnique();
        b.HasIndex(x => new { x.TenantId, x.DoctorId, x.IsRevoked });
        b.Property(x => x.TokenHash).HasMaxLength(128).IsRequired();
        b.Property(x => x.ProtectedToken).HasMaxLength(1024).IsRequired();
        b.Property(x => x.CreatedByName).HasMaxLength(160).IsRequired();
        b.HasOne(x => x.Doctor).WithMany().HasForeignKey(x => x.DoctorId).OnDelete(DeleteBehavior.Cascade);
    }

    public void Configure(EntityTypeBuilder<DoctorPortalSettings> b)
    {
        b.HasIndex(x => new { x.TenantId, x.DoctorId }).IsUnique();
    }

    public void Configure(EntityTypeBuilder<CaseMessage> b)
    {
        b.HasIndex(x => new { x.TenantId, x.CaseId, x.IsInternalLabNote, x.CreatedAtUtc });
        b.Property(x => x.SenderName).HasMaxLength(160).IsRequired();
        b.Property(x => x.Body).HasMaxLength(3000).IsRequired();
        b.Property(x => x.AttachmentStorageKey).HasMaxLength(320);
        b.Property(x => x.AttachmentFileName).HasMaxLength(260);
        b.Property(x => x.AttachmentContentType).HasMaxLength(120);
        b.HasOne(x => x.Case).WithMany().HasForeignKey(x => x.CaseId).OnDelete(DeleteBehavior.Cascade);
    }

    public void Configure(EntityTypeBuilder<DesignComment> b)
    {
        b.HasIndex(x => new { x.TenantId, x.CaseDesignId, x.CreatedAtUtc });
        b.Property(x => x.AuthorName).HasMaxLength(160).IsRequired();
        b.Property(x => x.Comment).HasMaxLength(2000).IsRequired();
        b.Property(x => x.ReferenceStorageKey).HasMaxLength(320);
        b.Property(x => x.ReferenceFileName).HasMaxLength(260);
        b.Property(x => x.ReferenceContentType).HasMaxLength(120);
        b.HasOne(x => x.CaseDesign).WithMany(d => d.Comments).HasForeignKey(x => x.CaseDesignId).OnDelete(DeleteBehavior.Cascade);
    }

    public void Configure(EntityTypeBuilder<OutsourcingRequest> b)
    {
        b.HasIndex(x => new { x.TenantId, x.RequestNumber }).IsUnique();
        b.HasIndex(x => new { x.TenantId, x.CaseId });
        b.HasIndex(x => new { x.TenantId, x.SupplierId, x.Status });
        b.HasIndex(x => new { x.TenantId, x.Status, x.ExpectedDeliveryDateUtc });
        b.HasIndex(x => new { x.TenantId, x.CreatedAtUtc });
        b.HasIndex(x => x.ShareTokenHash)
            .IsUnique()
            .HasFilter("[ShareTokenHash] IS NOT NULL AND [ShareTokenHash] <> ''");
        b.Property(x => x.RequestNumber).HasMaxLength(40).IsRequired();
        b.Property(x => x.CaseNumberSnapshot).HasMaxLength(40).IsRequired();
        b.Property(x => x.SupplierNameSnapshot).HasMaxLength(160).IsRequired();
        b.Property(x => x.TechnicalInstructions).HasMaxLength(2500);
        b.Property(x => x.Notes).HasMaxLength(1500);
        b.Property(x => x.SupplierInvoiceNumber).HasMaxLength(80);
        b.Property(x => x.ShareTokenHash).HasMaxLength(128);
        b.Property(x => x.ProtectedShareToken).HasMaxLength(1024);
        b.Property(x => x.CreatedByName).HasMaxLength(160);
        b.HasOne(x => x.Case).WithMany().HasForeignKey(x => x.CaseId).OnDelete(DeleteBehavior.Restrict);
        b.HasOne(x => x.Supplier).WithMany().HasForeignKey(x => x.SupplierId).OnDelete(DeleteBehavior.Restrict);
    }

    public void Configure(EntityTypeBuilder<OutsourcingItem> b)
    {
        b.HasIndex(x => new { x.TenantId, x.OutsourcingRequestId });
        b.Property(x => x.ToothNumbersCsv).HasMaxLength(200);
        b.Property(x => x.ServiceName).HasMaxLength(180);
        b.Property(x => x.Material).HasMaxLength(120);
        b.Property(x => x.Shade).HasMaxLength(24);
        b.HasOne(x => x.OutsourcingRequest).WithMany(r => r.Items).HasForeignKey(x => x.OutsourcingRequestId).OnDelete(DeleteBehavior.Cascade);
    }

    public void Configure(EntityTypeBuilder<OutsourcingFile> b)
    {
        b.HasIndex(x => new { x.TenantId, x.OutsourcingRequestId });
        b.Property(x => x.FileKind).HasMaxLength(32).IsRequired();
        b.Property(x => x.FileName).HasMaxLength(260).IsRequired();
        b.Property(x => x.StorageKey).HasMaxLength(320).IsRequired();
        b.Property(x => x.ContentType).HasMaxLength(120);
        b.Property(x => x.UploadedByName).HasMaxLength(160);
        b.HasOne(x => x.OutsourcingRequest).WithMany(r => r.Files).HasForeignKey(x => x.OutsourcingRequestId).OnDelete(DeleteBehavior.Cascade);
    }

    public void Configure(EntityTypeBuilder<OutsourcingReceipt> b)
    {
        b.HasIndex(x => new { x.TenantId, x.OutsourcingRequestId });
        b.Property(x => x.ReceivedByName).HasMaxLength(160);
        b.Property(x => x.Notes).HasMaxLength(1000);
        b.Property(x => x.PhotoStorageKey).HasMaxLength(320);
        b.Property(x => x.PhotoFileName).HasMaxLength(260);
        b.Property(x => x.PhotoContentType).HasMaxLength(120);
        b.HasOne(x => x.OutsourcingRequest).WithMany(r => r.Receipts).HasForeignKey(x => x.OutsourcingRequestId).OnDelete(DeleteBehavior.Cascade);
    }

    public void Configure(EntityTypeBuilder<OutsourcingQualityInspection> b)
    {
        b.HasIndex(x => new { x.TenantId, x.OutsourcingRequestId });
        b.Property(x => x.InspectorName).HasMaxLength(160);
        b.Property(x => x.Notes).HasMaxLength(1500);
        b.Property(x => x.PhotoStorageKey).HasMaxLength(320);
        b.Property(x => x.PhotoFileName).HasMaxLength(260);
        b.Property(x => x.PhotoContentType).HasMaxLength(120);
        b.HasOne(x => x.OutsourcingRequest).WithMany(r => r.Inspections).HasForeignKey(x => x.OutsourcingRequestId).OnDelete(DeleteBehavior.Cascade);
    }

    public void Configure(EntityTypeBuilder<OutsourcingStatusHistory> b)
    {
        b.HasIndex(x => new { x.TenantId, x.OutsourcingRequestId, x.CreatedAtUtc });
        b.Property(x => x.ActorName).HasMaxLength(160);
        b.Property(x => x.Notes).HasMaxLength(600);
        b.HasOne(x => x.OutsourcingRequest).WithMany(r => r.History).HasForeignKey(x => x.OutsourcingRequestId).OnDelete(DeleteBehavior.Cascade);
    }

    public void Configure(EntityTypeBuilder<OutsourcingPayment> b)
    {
        b.HasIndex(x => new { x.TenantId, x.OutsourcingRequestId });
        b.HasIndex(x => new { x.TenantId, x.ReceiptNumber }).IsUnique();
        b.Property(x => x.ReceiptNumber).HasMaxLength(40).IsRequired();
        b.Property(x => x.ReferenceNumber).HasMaxLength(120);
        b.Property(x => x.Notes).HasMaxLength(600);
        b.Property(x => x.PaidByName).HasMaxLength(160);
        b.HasOne(x => x.OutsourcingRequest).WithMany(r => r.Payments).HasForeignKey(x => x.OutsourcingRequestId).OnDelete(DeleteBehavior.Cascade);
    }

    public void Configure(EntityTypeBuilder<RemakeReasonOption> b)
    {
        b.HasIndex(x => new { x.TenantId, x.Code }).IsUnique();
        b.Property(x => x.Code).HasMaxLength(48).IsRequired();
        b.Property(x => x.NameAr).HasMaxLength(160).IsRequired();
        b.Property(x => x.NameEn).HasMaxLength(160).IsRequired();
        b.Property(x => x.NameFr).HasMaxLength(160).IsRequired();
    }

    public void Configure(EntityTypeBuilder<UserNotificationPreference> b)
    {
        b.HasIndex(x => new { x.TenantId, x.UserId }).IsUnique();
    }

    public void Configure(EntityTypeBuilder<SmartReminderRule> b)
    {
        b.HasIndex(x => x.TenantId).IsUnique();
    }
}
