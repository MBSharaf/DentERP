using Denttag.Domain.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Denttag.Infrastructure.Persistence.Configurations;

public sealed class LabServiceConfig : IEntityTypeConfiguration<LabService>
{
    public void Configure(EntityTypeBuilder<LabService> b)
    {
        b.HasIndex(x => new { x.TenantId, x.SortOrder });
        b.Property(x => x.Code).HasMaxLength(48);
        b.Property(x => x.Category).HasMaxLength(80);
        b.Property(x => x.NameAr).HasMaxLength(160).IsRequired();
        b.Property(x => x.NameEn).HasMaxLength(160).IsRequired();
        b.Property(x => x.NameFr).HasMaxLength(160);
        b.Property(x => x.Description).HasMaxLength(500);
        b.Property(x => x.Material).HasMaxLength(100);
        b.Property(x => x.DefaultStagesCsv).HasMaxLength(160);
        b.Property(x => x.RequiredDepartmentsCsv).HasMaxLength(300);
        b.HasOne(x => x.WorkflowTemplate).WithMany().HasForeignKey(x => x.WorkflowTemplateId).OnDelete(DeleteBehavior.SetNull);
    }
}

public sealed class DoctorConfig : IEntityTypeConfiguration<Doctor>
{
    public void Configure(EntityTypeBuilder<Doctor> b)
    {
        b.HasIndex(x => new { x.TenantId, x.Code }).IsUnique();
        b.HasIndex(x => new { x.TenantId, x.FullNameAr });
        b.HasIndex(x => new { x.TenantId, x.FullNameEn });
        b.HasIndex(x => new { x.TenantId, x.Phone });
        b.Property(x => x.Code).HasMaxLength(32).IsRequired();
        b.Property(x => x.FullNameAr).HasMaxLength(160).IsRequired();
        b.Property(x => x.FullNameEn).HasMaxLength(160).IsRequired();
        b.Property(x => x.Phone).HasMaxLength(40).IsRequired();
        b.Property(x => x.DefaultDiscountPercent).HasPrecision(5, 2);
    }
}

public sealed class DoctorClinicConfig : IEntityTypeConfiguration<DoctorClinic>
{
    public void Configure(EntityTypeBuilder<DoctorClinic> b)
    {
        b.HasIndex(x => new { x.TenantId, x.DoctorId });
        b.Property(x => x.Name).HasMaxLength(160).IsRequired();
        b.Property(x => x.Address).HasMaxLength(300);
        b.HasOne(x => x.Doctor).WithMany(d => d.Clinics).HasForeignKey(x => x.DoctorId).OnDelete(DeleteBehavior.Cascade);
    }
}

public sealed class DoctorServicePriceConfig : IEntityTypeConfiguration<DoctorServicePrice>
{
    public void Configure(EntityTypeBuilder<DoctorServicePrice> b)
    {
        b.HasIndex(x => new { x.TenantId, x.DoctorId, x.LabServiceId }).IsUnique();
        b.HasOne(x => x.Doctor).WithMany(d => d.CustomPrices).HasForeignKey(x => x.DoctorId).OnDelete(DeleteBehavior.Cascade);
        b.HasOne(x => x.LabService).WithMany().HasForeignKey(x => x.LabServiceId).OnDelete(DeleteBehavior.Restrict);
    }
}

public sealed class DentalCaseConfig : IEntityTypeConfiguration<DentalCase>
{
    public void Configure(EntityTypeBuilder<DentalCase> b)
    {
        b.HasIndex(x => new { x.TenantId, x.CaseNumber }).IsUnique();
        b.HasIndex(x => new { x.TenantId, x.IsDeleted, x.CreatedAtUtc });
        b.HasIndex(x => new { x.TenantId, x.PatientName });
        b.HasIndex(x => new { x.TenantId, x.DoctorId, x.CreatedAtUtc });
        b.HasIndex(x => new { x.TenantId, x.IsDeleted, x.Status, x.DueDateUtc });
        b.HasIndex(x => new { x.TenantId, x.ParentCaseId });
        b.HasIndex(x => new { x.TenantId, x.InvoiceId });
        b.HasIndex(x => new { x.TenantId, x.CurrentDepartmentId, x.Status });
        b.HasIndex(x => new { x.TenantId, x.Status, x.CreatedAtUtc });
        b.Property(x => x.CaseNumber).HasMaxLength(32).IsRequired();
        b.Property(x => x.PatientName).HasMaxLength(160).IsRequired();
        b.Property(x => x.PickupAddress).HasMaxLength(300);
        b.Property(x => x.RemakeReason).HasMaxLength(400);
        b.Property(x => x.OriginalResponsibleTechnicianName).HasMaxLength(160);
        b.Property(x => x.WorkflowTemplateNameSnapshot).HasMaxLength(180);
        b.Property(x => x.CurrentDepartmentName).HasMaxLength(160);
        b.Property(x => x.CurrentStageCode).HasMaxLength(64);
        b.Property(x => x.CurrentStageNameAr).HasMaxLength(160);
        b.Property(x => x.CurrentStageNameEn).HasMaxLength(160);
        b.Property(x => x.HoldReason).HasMaxLength(500);
        b.HasOne(x => x.Doctor).WithMany().HasForeignKey(x => x.DoctorId).OnDelete(DeleteBehavior.Restrict);
        b.HasOne(x => x.Clinic).WithMany().HasForeignKey(x => x.ClinicId).OnDelete(DeleteBehavior.SetNull);
        b.HasOne(x => x.Invoice).WithMany().HasForeignKey(x => x.InvoiceId).OnDelete(DeleteBehavior.SetNull);
    }
}

public sealed class CaseItemConfig : IEntityTypeConfiguration<CaseItem>
{
    public void Configure(EntityTypeBuilder<CaseItem> b)
    {
        b.HasIndex(x => new { x.TenantId, x.CaseId });
        b.Property(x => x.ServiceNameSnapshotAr).HasMaxLength(160);
        b.Property(x => x.ServiceNameSnapshotEn).HasMaxLength(160);
        b.Property(x => x.CategorySnapshot).HasMaxLength(100);
        b.Property(x => x.MaterialSnapshot).HasMaxLength(100);
        b.Property(x => x.ToothNumbersCsv).HasMaxLength(200);
        b.Property(x => x.Shade).HasMaxLength(24);
        b.HasOne(x => x.Case).WithMany(c => c.Items).HasForeignKey(x => x.CaseId).OnDelete(DeleteBehavior.Cascade);
        b.HasOne(x => x.LabService).WithMany().HasForeignKey(x => x.LabServiceId).OnDelete(DeleteBehavior.Restrict);
    }
}

public sealed class CaseStageConfig : IEntityTypeConfiguration<CaseStage>
{
    public void Configure(EntityTypeBuilder<CaseStage> b)
    {
        b.HasIndex(x => new { x.TenantId, x.CaseId, x.SortOrder }).IsUnique();
        b.HasIndex(x => new { x.TenantId, x.DepartmentId, x.Status });
        b.HasIndex(x => new { x.TenantId, x.AssignedTechnicianId, x.Status, x.CompletedAtUtc });
        b.Property(x => x.StageCode).HasMaxLength(64);
        b.Property(x => x.StageNameAr).HasMaxLength(160);
        b.Property(x => x.StageNameEn).HasMaxLength(160);
        b.Property(x => x.StageNameFr).HasMaxLength(160);
        b.Property(x => x.DepartmentName).HasMaxLength(160);
        b.Property(x => x.HoldReason).HasMaxLength(500);
        b.Property(x => x.ApprovedByManagerName).HasMaxLength(160);
        b.Property(x => x.ProblemDescription).HasMaxLength(1000);
        b.Property(x => x.AssignedTechnicianName).HasMaxLength(160);
        b.Property(x => x.CompletedByUserName).HasMaxLength(160);
        b.HasOne(x => x.Case).WithMany(c => c.Stages).HasForeignKey(x => x.CaseId).OnDelete(DeleteBehavior.Cascade);
    }
}

public sealed class CaseHistoryConfig : IEntityTypeConfiguration<CaseHistory>
{
    public void Configure(EntityTypeBuilder<CaseHistory> b)
    {
        b.HasKey(x => x.Id);
        b.HasIndex(x => new { x.TenantId, x.CaseId, x.CreatedAtUtc });
        b.Property(x => x.ActorName).HasMaxLength(160);
        b.Property(x => x.Action).HasMaxLength(64);
    }
}

public sealed class CaseAttachmentConfig : IEntityTypeConfiguration<CaseAttachment>
{
    public void Configure(EntityTypeBuilder<CaseAttachment> b)
    {
        b.HasIndex(x => new { x.TenantId, x.CaseId });
        b.HasIndex(x => x.StorageKey).IsUnique();
        b.Property(x => x.OriginalFileName).HasMaxLength(260);
        b.Property(x => x.StorageKey).HasMaxLength(320).IsRequired();
        b.Property(x => x.ContentType).HasMaxLength(120);
        b.Property(x => x.Extension).HasMaxLength(16);
        b.Property(x => x.Sha256Hex).HasMaxLength(64);
        b.HasOne(x => x.Case).WithMany(c => c.Attachments).HasForeignKey(x => x.CaseId).OnDelete(DeleteBehavior.Cascade);
    }
}

public sealed class InvoiceConfig : IEntityTypeConfiguration<Invoice>
{
    public void Configure(EntityTypeBuilder<Invoice> b)
    {
        b.HasIndex(x => new { x.TenantId, x.InvoiceNumber }).IsUnique();
        b.HasIndex(x => new { x.TenantId, x.DoctorId, x.IssueDateUtc });
        b.HasIndex(x => new { x.TenantId, x.Status, x.IssueDateUtc });
        b.HasIndex(x => new { x.TenantId, x.Status, x.BalanceDue });
        b.Property(x => x.InvoiceNumber).HasMaxLength(40).IsRequired();
        b.HasOne(x => x.Doctor).WithMany().HasForeignKey(x => x.DoctorId).OnDelete(DeleteBehavior.Restrict);
    }
}

public sealed class InvoiceLineConfig : IEntityTypeConfiguration<InvoiceLine>
{
    public void Configure(EntityTypeBuilder<InvoiceLine> b)
    {
        b.HasIndex(x => new { x.TenantId, x.InvoiceId });
        b.Property(x => x.CaseNumberSnapshot).HasMaxLength(32);
        b.Property(x => x.PatientNameSnapshot).HasMaxLength(160);
        b.Property(x => x.DescriptionAr).HasMaxLength(260);
        b.Property(x => x.DescriptionEn).HasMaxLength(260);
        b.Property(x => x.ToothNumbersSnapshot).HasMaxLength(200);
        b.Property(x => x.ShadeSnapshot).HasMaxLength(24);
        b.HasOne(x => x.Invoice).WithMany(i => i.Lines).HasForeignKey(x => x.InvoiceId).OnDelete(DeleteBehavior.Cascade);
    }
}

public sealed class AccountingConfigs :
    IEntityTypeConfiguration<Payment>,
    IEntityTypeConfiguration<PaymentAllocation>,
    IEntityTypeConfiguration<LedgerAccount>,
    IEntityTypeConfiguration<JournalEntry>,
    IEntityTypeConfiguration<JournalLine>,
    IEntityTypeConfiguration<Expense>
{
    public void Configure(EntityTypeBuilder<Payment> b)
    {
        b.HasIndex(x => new { x.TenantId, x.ReceiptNumber }).IsUnique();
        b.HasIndex(x => new { x.TenantId, x.DoctorId, x.PaymentDateUtc });
        b.HasIndex(x => new { x.TenantId, x.IsReversed, x.PaymentDateUtc });
        b.Property(x => x.ReceiptNumber).HasMaxLength(40).IsRequired();
        b.Property(x => x.ReferenceNumber).HasMaxLength(120);
        b.Property(x => x.ChequeBankName).HasMaxLength(120);
        b.HasIndex(x => new { x.TenantId, x.ChequeStatus, x.ChequeDueDate });
        b.HasOne(x => x.Doctor).WithMany().HasForeignKey(x => x.DoctorId).OnDelete(DeleteBehavior.Restrict);
    }

    public void Configure(EntityTypeBuilder<PaymentAllocation> b)
    {
        b.HasIndex(x => new { x.TenantId, x.PaymentId });
        b.HasIndex(x => new { x.TenantId, x.InvoiceId });
        b.HasOne(x => x.Payment).WithMany(p => p.Allocations).HasForeignKey(x => x.PaymentId).OnDelete(DeleteBehavior.Cascade);
        b.HasOne(x => x.Invoice).WithMany(i => i.PaymentAllocations).HasForeignKey(x => x.InvoiceId).OnDelete(DeleteBehavior.Restrict);
    }

    public void Configure(EntityTypeBuilder<LedgerAccount> b)
    {
        b.HasIndex(x => new { x.TenantId, x.Code }).IsUnique();
        b.Property(x => x.Code).HasMaxLength(24).IsRequired();
        b.Property(x => x.NameAr).HasMaxLength(160).IsRequired();
        b.Property(x => x.NameEn).HasMaxLength(160).IsRequired();
    }

    public void Configure(EntityTypeBuilder<JournalEntry> b)
    {
        b.HasIndex(x => new { x.TenantId, x.EntryNumber }).IsUnique();
        b.HasIndex(x => new { x.TenantId, x.EntryDateUtc });
        b.Property(x => x.EntryNumber).HasMaxLength(40).IsRequired();
        b.Property(x => x.SourceType).HasMaxLength(40);
        b.Property(x => x.Description).HasMaxLength(320);
    }

    public void Configure(EntityTypeBuilder<JournalLine> b)
    {
        b.HasIndex(x => new { x.TenantId, x.JournalEntryId });
        b.HasIndex(x => new { x.TenantId, x.LedgerAccountId });
        b.HasOne(x => x.JournalEntry).WithMany(j => j.Lines).HasForeignKey(x => x.JournalEntryId).OnDelete(DeleteBehavior.Cascade);
        b.HasOne(x => x.LedgerAccount).WithMany().HasForeignKey(x => x.LedgerAccountId).OnDelete(DeleteBehavior.Restrict);
        b.HasOne(x => x.CostCenter).WithMany().HasForeignKey(x => x.CostCenterId).OnDelete(DeleteBehavior.Restrict);
        b.HasIndex(x => new { x.TenantId, x.CostCenterId });
        b.Property(x => x.Memo).HasMaxLength(200);
    }

    public void Configure(EntityTypeBuilder<Expense> b)
    {
        b.HasIndex(x => new { x.TenantId, x.ExpenseDateUtc });
        b.Property(x => x.VendorName).HasMaxLength(160);
        b.Property(x => x.Description).HasMaxLength(320);
        b.Property(x => x.ReversalReason).HasMaxLength(300);
        b.Property(x => x.ReversedByName).HasMaxLength(200);
        b.HasOne(x => x.LedgerAccount).WithMany().HasForeignKey(x => x.LedgerAccountId).OnDelete(DeleteBehavior.Restrict);
    }
}

public sealed class InventoryConfigs :
    IEntityTypeConfiguration<Supplier>,
    IEntityTypeConfiguration<InventoryItem>,
    IEntityTypeConfiguration<MaterialPurchase>,
    IEntityTypeConfiguration<MaterialPurchaseLine>,
    IEntityTypeConfiguration<SupplierPayment>,
    IEntityTypeConfiguration<StockMovement>
{
    public void Configure(EntityTypeBuilder<Supplier> b)
    {
        b.HasIndex(x => new { x.TenantId, x.Name });
        b.Property(x => x.Name).HasMaxLength(160).IsRequired();
        b.Property(x => x.Phone).HasMaxLength(40);
        b.Property(x => x.Address).HasMaxLength(300);
    }

    public void Configure(EntityTypeBuilder<InventoryItem> b)
    {
        b.HasIndex(x => new { x.TenantId, x.Name });
        b.HasIndex(x => new { x.TenantId, x.Category });
        b.HasIndex(x => new { x.TenantId, x.IsActive, x.QuantityOnHand });
        b.Property(x => x.Name).HasMaxLength(180).IsRequired();
        b.Property(x => x.Category).HasMaxLength(80);
        b.Property(x => x.Sku).HasMaxLength(64);
        b.Property(x => x.Unit).HasMaxLength(40);
        b.Property(x => x.SupplierNameSnapshot).HasMaxLength(160);
        b.Property(x => x.ShadeOrSpec).HasMaxLength(80);
        b.Property(x => x.BatchNumber).HasMaxLength(80);
        b.HasOne(x => x.Supplier).WithMany(s => s.Items).HasForeignKey(x => x.SupplierId).OnDelete(DeleteBehavior.SetNull);
    }

    public void Configure(EntityTypeBuilder<MaterialPurchase> b)
    {
        b.HasIndex(x => new { x.TenantId, x.PurchaseNumber }).IsUnique();
        b.HasIndex(x => new { x.TenantId, x.SupplierId, x.PurchaseDateUtc });
        b.HasIndex(x => new { x.TenantId, x.PurchaseDateUtc });
        b.HasIndex(x => new { x.TenantId, x.BalanceDue });
        b.Property(x => x.PurchaseNumber).HasMaxLength(40).IsRequired();
        b.Property(x => x.SupplierNameSnapshot).HasMaxLength(160);
        b.Property(x => x.SupplierInvoiceRef).HasMaxLength(80);
        b.HasOne(x => x.Supplier).WithMany(s => s.Purchases).HasForeignKey(x => x.SupplierId).OnDelete(DeleteBehavior.Restrict);
    }

    public void Configure(EntityTypeBuilder<MaterialPurchaseLine> b)
    {
        b.HasIndex(x => new { x.TenantId, x.MaterialPurchaseId });
        b.Property(x => x.ProductNameSnapshot).HasMaxLength(180);
        b.Property(x => x.UnitSnapshot).HasMaxLength(40);
        b.HasOne(x => x.MaterialPurchase).WithMany(p => p.Lines).HasForeignKey(x => x.MaterialPurchaseId).OnDelete(DeleteBehavior.Cascade);
        b.HasOne(x => x.InventoryItem).WithMany().HasForeignKey(x => x.InventoryItemId).OnDelete(DeleteBehavior.Restrict);
    }

    public void Configure(EntityTypeBuilder<SupplierPayment> b)
    {
        b.HasIndex(x => new { x.TenantId, x.ReceiptNumber }).IsUnique();
        b.HasIndex(x => new { x.TenantId, x.SupplierId, x.PaymentDateUtc });
        b.Property(x => x.ReceiptNumber).HasMaxLength(40).IsRequired();
        b.Property(x => x.ReferenceNumber).HasMaxLength(120);
        b.HasOne(x => x.Supplier).WithMany(s => s.Payments).HasForeignKey(x => x.SupplierId).OnDelete(DeleteBehavior.Restrict);
        b.HasOne(x => x.MaterialPurchase).WithMany().HasForeignKey(x => x.MaterialPurchaseId).OnDelete(DeleteBehavior.SetNull);
    }

    public void Configure(EntityTypeBuilder<StockMovement> b)
    {
        b.HasIndex(x => new { x.TenantId, x.InventoryItemId, x.CreatedAtUtc });
        b.Property(x => x.Reference).HasMaxLength(100);
        b.Property(x => x.ActorName).HasMaxLength(160);
        b.HasOne(x => x.InventoryItem).WithMany(i => i.Movements).HasForeignKey(x => x.InventoryItemId).OnDelete(DeleteBehavior.Cascade);
    }
}

public sealed class CashCloseConfig : IEntityTypeConfiguration<CashClose>
{
    public void Configure(EntityTypeBuilder<CashClose> b)
    {
        b.HasIndex(x => new { x.TenantId, x.BusinessDate }).IsUnique();
        b.Property(x => x.Notes).HasMaxLength(500);
        b.Property(x => x.ClosedByName).HasMaxLength(200).IsRequired();
    }
}

public sealed class CostCenterConfig : IEntityTypeConfiguration<CostCenter>
{
    public void Configure(EntityTypeBuilder<CostCenter> b)
    {
        b.HasIndex(x => new { x.TenantId, x.Code }).IsUnique();
        b.Property(x => x.Code).HasMaxLength(24).IsRequired();
        b.Property(x => x.Name).HasMaxLength(120).IsRequired();
    }
}

public sealed class FixedAssetConfig : IEntityTypeConfiguration<FixedAsset>
{
    public void Configure(EntityTypeBuilder<FixedAsset> b)
    {
        b.HasIndex(x => new { x.TenantId, x.IsDisposed });
        b.Property(x => x.Name).HasMaxLength(160).IsRequired();
        b.Property(x => x.Category).HasMaxLength(80);
        b.Property(x => x.Notes).HasMaxLength(400);
    }
}
