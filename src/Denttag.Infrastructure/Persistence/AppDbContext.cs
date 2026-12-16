using System.Reflection;
using Denttag.Application.Abstractions;
using Denttag.Domain.Common;
using Denttag.Domain.Entities;
using Denttag.Infrastructure.Identity;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Identity.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore;

namespace Denttag.Infrastructure.Persistence;

public sealed class AppDbContext(
    DbContextOptions<AppDbContext> options,
    ITenantContext? tenantContext = null)
    : IdentityDbContext<AppUser, IdentityRole<Guid>, Guid>(options)
{
    public Guid? CurrentTenantId => tenantContext?.TenantId;
    public bool IsPlatformAdmin => tenantContext?.IsPlatformAdmin ?? false;

    public DbSet<Laboratory> Laboratories => Set<Laboratory>();
    public DbSet<RefreshToken> RefreshTokens => Set<RefreshToken>();
    public DbSet<LabOwnership> LabOwnerships => Set<LabOwnership>();
    public DbSet<AuditLog> AuditLogs => Set<AuditLog>();
    public DbSet<LabService> LabServices => Set<LabService>();
    public DbSet<Doctor> Doctors => Set<Doctor>();
    public DbSet<DoctorClinic> DoctorClinics => Set<DoctorClinic>();
    public DbSet<DoctorServicePrice> DoctorServicePrices => Set<DoctorServicePrice>();
    public DbSet<DentalCase> DentalCases => Set<DentalCase>();
    public DbSet<CaseItem> CaseItems => Set<CaseItem>();
    public DbSet<CaseStage> CaseStages => Set<CaseStage>();
    public DbSet<LabProductionStage> LabProductionStages => Set<LabProductionStage>();
    public DbSet<CaseHistory> CaseHistories => Set<CaseHistory>();
    public DbSet<CaseAttachment> CaseAttachments => Set<CaseAttachment>();
    public DbSet<CaseTryInLog> CaseTryInLogs => Set<CaseTryInLog>();
    public DbSet<Invoice> Invoices => Set<Invoice>();
    public DbSet<InvoiceLine> InvoiceLines => Set<InvoiceLine>();
    public DbSet<Payment> Payments => Set<Payment>();
    public DbSet<PaymentAllocation> PaymentAllocations => Set<PaymentAllocation>();
    public DbSet<LedgerAccount> LedgerAccounts => Set<LedgerAccount>();
    public DbSet<JournalEntry> JournalEntries => Set<JournalEntry>();
    public DbSet<JournalLine> JournalLines => Set<JournalLine>();
    public DbSet<Expense> Expenses => Set<Expense>();
    public DbSet<CashClose> CashCloses => Set<CashClose>();
    public DbSet<CostCenter> CostCenters => Set<CostCenter>();
    public DbSet<FixedAsset> FixedAssets => Set<FixedAsset>();
    public DbSet<Supplier> Suppliers => Set<Supplier>();
    public DbSet<InventoryItem> InventoryItems => Set<InventoryItem>();
    public DbSet<MaterialPurchase> MaterialPurchases => Set<MaterialPurchase>();
    public DbSet<MaterialPurchaseLine> MaterialPurchaseLines => Set<MaterialPurchaseLine>();
    public DbSet<SupplierPayment> SupplierPayments => Set<SupplierPayment>();
    public DbSet<StockMovement> StockMovements => Set<StockMovement>();
    public DbSet<SubscriptionGraceRequest> SubscriptionGraceRequests => Set<SubscriptionGraceRequest>();
    public DbSet<SubscriptionPayment> SubscriptionPayments => Set<SubscriptionPayment>();
    public DbSet<SubscriptionCheckout> SubscriptionCheckouts => Set<SubscriptionCheckout>();
    public DbSet<PromoCode> PromoCodes => Set<PromoCode>();
    public DbSet<PlatformAnnouncement> PlatformAnnouncements => Set<PlatformAnnouncement>();
    public DbSet<SupportTicket> SupportTickets => Set<SupportTicket>();
    public DbSet<SupportTicketReply> SupportTicketReplies => Set<SupportTicketReply>();
    public DbSet<AppNotification> AppNotifications => Set<AppNotification>();
    public DbSet<TechnicianCompensationProfile> TechnicianCompensationProfiles => Set<TechnicianCompensationProfile>();
    public DbSet<TechnicianPayrollSettlement> TechnicianPayrollSettlements => Set<TechnicianPayrollSettlement>();
    public DbSet<PasswordResetRequest> PasswordResetRequests => Set<PasswordResetRequest>();
    public DbSet<SystemErrorLog> SystemErrorLogs => Set<SystemErrorLog>();
    public DbSet<MillingBlock> MillingBlocks => Set<MillingBlock>();
    public DbSet<CaseBlockUsage> CaseBlockUsages => Set<CaseBlockUsage>();
    public DbSet<CaseDesign> CaseDesigns => Set<CaseDesign>();
    public DbSet<ContactMessage> ContactMessages => Set<ContactMessage>();
    public DbSet<LabDepartment> LabDepartments => Set<LabDepartment>();
    public DbSet<DepartmentMember> DepartmentMembers => Set<DepartmentMember>();
    public DbSet<WorkflowTemplate> WorkflowTemplates => Set<WorkflowTemplate>();
    public DbSet<WorkflowTemplateStage> WorkflowTemplateStages => Set<WorkflowTemplateStage>();
    public DbSet<CaseStageActionLog> CaseStageActionLogs => Set<CaseStageActionLog>();
    public DbSet<DoctorPortalLink> DoctorPortalLinks => Set<DoctorPortalLink>();
    public DbSet<DoctorPortalSettings> DoctorPortalSettings => Set<DoctorPortalSettings>();
    public DbSet<CaseMessage> CaseMessages => Set<CaseMessage>();
    public DbSet<DesignComment> DesignComments => Set<DesignComment>();
    public DbSet<OutsourcingRequest> OutsourcingRequests => Set<OutsourcingRequest>();
    public DbSet<OutsourcingItem> OutsourcingItems => Set<OutsourcingItem>();
    public DbSet<OutsourcingFile> OutsourcingFiles => Set<OutsourcingFile>();
    public DbSet<OutsourcingReceipt> OutsourcingReceipts => Set<OutsourcingReceipt>();
    public DbSet<OutsourcingQualityInspection> OutsourcingQualityInspections => Set<OutsourcingQualityInspection>();
    public DbSet<OutsourcingStatusHistory> OutsourcingStatusHistories => Set<OutsourcingStatusHistory>();
    public DbSet<OutsourcingPayment> OutsourcingPayments => Set<OutsourcingPayment>();
    public DbSet<RemakeReasonOption> RemakeReasonOptions => Set<RemakeReasonOption>();
    public DbSet<UserNotificationPreference> UserNotificationPreferences => Set<UserNotificationPreference>();
    public DbSet<SmartReminderRule> SmartReminderRules => Set<SmartReminderRule>();

    protected override void ConfigureConventions(ModelConfigurationBuilder configurationBuilder)
    {
        // Enforce ERP-wide decimal(18,5) precision for all monetary and quantity columns.
        configurationBuilder.Properties<decimal>()
            .HavePrecision(18, 5);
    }

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        base.OnModelCreating(modelBuilder);

        modelBuilder.Entity<Laboratory>(b =>
        {
            b.Property(x => x.BooksLockedByName).HasMaxLength(200);
            b.HasKey(x => x.Id);
            b.HasIndex(x => x.Slug).IsUnique();
            b.Property(x => x.Slug).HasMaxLength(100).IsRequired();
            b.Property(x => x.NameAr).HasMaxLength(200).IsRequired();
            b.Property(x => x.NameEn).HasMaxLength(200).IsRequired();
            b.Property(x => x.Governorate).HasMaxLength(80);
            b.Property(x => x.City).HasMaxLength(80);
            b.Property(x => x.Address).HasMaxLength(300);
            b.Property(x => x.PhonePrimary).HasMaxLength(40);
            b.Property(x => x.NormalizedPhonePrimary).HasMaxLength(32);
            b.HasIndex(x => x.NormalizedPhonePrimary)
                .IsUnique()
                .HasFilter("[NormalizedPhonePrimary] IS NOT NULL AND [NormalizedPhonePrimary] <> ''");
            b.HasIndex(x => new { x.SubscriptionStatus, x.SubscriptionEndsAtUtc });
            b.HasIndex(x => new { x.ApprovalStatus, x.CreatedAtUtc });
            b.Property(x => x.ApprovalReviewedByName).HasMaxLength(200);
            b.Property(x => x.ApprovalNotes).HasMaxLength(1000);
            b.Property(x => x.ApprovalRejectionReason).HasMaxLength(1000);
            b.Property(x => x.TermsVersion).HasMaxLength(32);
            b.Property(x => x.CurrencyCode).HasMaxLength(8);
            b.Property(x => x.InvoicePrefix).HasMaxLength(16);
            b.Property(x => x.CasePrefix).HasMaxLength(16);
            b.Property(x => x.SubscriptionPlanCode).HasMaxLength(32);
            b.Property(x => x.MonthlySubscriptionPrice).HasPrecision(18, 2);
            b.Property(x => x.LastRenewalReference).HasMaxLength(200);
            b.Property(x => x.RowVersion).IsRowVersion();
        });

        modelBuilder.Entity<SubscriptionGraceRequest>(b =>
        {
            b.HasKey(x => x.Id);
            b.HasIndex(x => new { x.TenantId, x.BillingCycleNumber });
            b.HasIndex(x => x.Status);
            b.Property(x => x.LabNameAr).HasMaxLength(200).IsRequired();
            b.Property(x => x.RequestedByName).HasMaxLength(160).IsRequired();
            b.Property(x => x.Reason).HasMaxLength(600).IsRequired();
            b.Property(x => x.AdminNotes).HasMaxLength(500);
            b.Property(x => x.ReviewedByName).HasMaxLength(160);
        });

        modelBuilder.Entity<SubscriptionPayment>(b =>
        {
            b.HasKey(x => x.Id);
            b.HasIndex(x => new { x.TenantId, x.PaidAtUtc });
            b.Property(x => x.PlanCode).HasMaxLength(32).IsRequired();
            b.Property(x => x.PlanNameAr).HasMaxLength(120).IsRequired();
            b.Property(x => x.AmountEgp).HasPrecision(18, 2);
            b.Property(x => x.PaymentMethod).HasMaxLength(60);
            b.Property(x => x.ReferenceNumber).HasMaxLength(160);
            b.Property(x => x.PaidByName).HasMaxLength(160);
        });

        modelBuilder.Entity<SubscriptionCheckout>(b =>
        {
            b.HasKey(x => x.Id);
            b.HasIndex(x => new { x.TenantId, x.CreatedAtUtc });
            b.HasIndex(x => new { x.Status, x.CreatedAtUtc });
            b.Property(x => x.PlanCode).HasMaxLength(32).IsRequired();
            b.Property(x => x.PlanNameAr).HasMaxLength(120).IsRequired();
            b.Property(x => x.OriginalPriceEgp).HasPrecision(18, 5);
            b.Property(x => x.DiscountEgp).HasPrecision(18, 5);
            b.Property(x => x.AmountEgp).HasPrecision(18, 5);
            b.Property(x => x.PromoCode).HasMaxLength(40);
            b.Property(x => x.PaymentMethod).HasMaxLength(20).IsRequired();
            b.Property(x => x.TransferReference).HasMaxLength(SubscriptionCheckout.ReferenceMaxLength).IsRequired();
            b.Property(x => x.SenderPhone).HasMaxLength(SubscriptionCheckout.PhoneMaxLength);
            b.Property(x => x.ReviewedByName).HasMaxLength(160);
            b.Property(x => x.FailureReason).HasMaxLength(400);
            b.Property(x => x.CreatedByName).HasMaxLength(160);
            // Two staff members approving at the same moment must not both activate the plan.
            b.Property(x => x.Status).IsConcurrencyToken();
        });

        modelBuilder.Entity<PromoCode>(b =>
        {
            b.HasKey(x => x.Id);
            b.HasIndex(x => x.Code).IsUnique();
            b.Property(x => x.Code).HasMaxLength(40).IsRequired();
            b.Property(x => x.Description).HasMaxLength(260);
            b.Property(x => x.DiscountValue).HasPrecision(18, 2);
            b.Property(x => x.ApplicablePlanCode).HasMaxLength(32);
            b.Property(x => x.CreatedByName).HasMaxLength(160);
        });

        modelBuilder.Entity<PlatformAnnouncement>(b =>
        {
            b.HasKey(x => x.Id);
            b.HasIndex(x => new { x.IsActive, x.TargetTenantId });
            b.Property(x => x.Title).HasMaxLength(200).IsRequired();
            b.Property(x => x.Message).HasMaxLength(1000).IsRequired();
            b.Property(x => x.Severity).HasMaxLength(20);
            b.Property(x => x.TargetLabNameAr).HasMaxLength(200);
            b.Property(x => x.CreatedByName).HasMaxLength(160);
        });

        modelBuilder.Entity<SupportTicket>(b =>
        {
            b.HasKey(x => x.Id);
            b.HasIndex(x => x.TicketNumber).IsUnique();
            b.HasIndex(x => new { x.TenantId, x.CreatedAtUtc });
            b.HasIndex(x => new { x.Status, x.Priority });
            b.Property(x => x.TicketNumber).HasMaxLength(32).IsRequired();
            b.Property(x => x.LabNameAr).HasMaxLength(200).IsRequired();
            b.Property(x => x.CreatedByName).HasMaxLength(160);
            b.Property(x => x.CreatedByPhone).HasMaxLength(40);
            b.Property(x => x.Category).HasMaxLength(40);
            b.Property(x => x.Subject).HasMaxLength(220).IsRequired();
            b.Property(x => x.Description).HasMaxLength(2500).IsRequired();
            b.Property(x => x.AttachmentStorageKey).HasMaxLength(320);
            b.Property(x => x.AttachmentFileName).HasMaxLength(260);
            b.Property(x => x.AttachmentContentType).HasMaxLength(120);
            b.Property(x => x.AssignedToName).HasMaxLength(160);
            b.HasMany(x => x.Replies).WithOne(r => r.Ticket).HasForeignKey(r => r.TicketId).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<SupportTicketReply>(b =>
        {
            b.HasKey(x => x.Id);
            b.HasIndex(x => new { x.TicketId, x.CreatedAtUtc });
            b.Property(x => x.AuthorName).HasMaxLength(160);
            b.Property(x => x.AuthorRole).HasMaxLength(40);
            b.Property(x => x.Message).HasMaxLength(2500).IsRequired();
        });

        // Public "Contact us" messages: platform-level, no tenant filter.
        modelBuilder.Entity<ContactMessage>(b =>
        {
            b.HasKey(x => x.Id);
            b.HasIndex(x => new { x.IsRead, x.CreatedAtUtc });
            b.Property(x => x.FullName).HasMaxLength(ContactMessage.MaxNameLength).IsRequired();
            b.Property(x => x.Email).HasMaxLength(ContactMessage.MaxEmailLength);
            b.Property(x => x.Phone).HasMaxLength(ContactMessage.MaxPhoneLength);
            b.Property(x => x.LabName).HasMaxLength(ContactMessage.MaxLabNameLength);
            b.Property(x => x.Subject).HasMaxLength(ContactMessage.MaxSubjectLength);
            b.Property(x => x.Message).HasMaxLength(ContactMessage.MaxMessageLength).IsRequired();
        });

        modelBuilder.Entity<AppNotification>(b =>
        {
            b.HasKey(x => x.Id);
            b.HasIndex(x => new { x.TenantId, x.TargetUserId, x.IsRead, x.CreatedAtUtc });
            b.HasIndex(x => new { x.TenantId, x.TargetRole, x.IsRead, x.CreatedAtUtc });
            b.HasIndex(x => new { x.TenantId, x.Category, x.CreatedAtUtc });
            b.Property(x => x.TargetRole).HasMaxLength(40);
            b.Property(x => x.Category).HasMaxLength(32);
            b.Property(x => x.Severity).HasMaxLength(20);
            b.Property(x => x.TitleAr).HasMaxLength(200).IsRequired();
            b.Property(x => x.BodyAr).HasMaxLength(600);
            b.Property(x => x.TitleEn).HasMaxLength(200);
            b.Property(x => x.BodyEn).HasMaxLength(600);
            b.Property(x => x.TitleFr).HasMaxLength(200);
            b.Property(x => x.BodyFr).HasMaxLength(600);
            b.Property(x => x.EventType).HasMaxLength(64);
            b.Property(x => x.DedupeKey).HasMaxLength(160);
            b.Property(x => x.RequiresPermission).HasMaxLength(64);
            b.HasIndex(x => new { x.TenantId, x.DedupeKey });
            b.Property(x => x.ActionRoute).HasMaxLength(80);
            b.Property(x => x.EntityId).HasMaxLength(80);
        });

        modelBuilder.Entity<TechnicianCompensationProfile>(b =>
        {
            b.HasKey(x => x.Id);
            b.HasIndex(x => new { x.TenantId, x.TechnicianUserId }).IsUnique();
            b.Property(x => x.Notes).HasMaxLength(400);
        });

        modelBuilder.Entity<TechnicianPayrollSettlement>(b =>
        {
            b.HasKey(x => x.Id);
            b.HasIndex(x => new { x.TenantId, x.TechnicianUserId, x.PeriodStartUtc, x.PeriodEndUtc });
            b.Property(x => x.TechnicianNameSnapshot).HasMaxLength(160).IsRequired();
            b.Property(x => x.PostedByName).HasMaxLength(160).IsRequired();
            b.Property(x => x.Notes).HasMaxLength(500);
        });

        modelBuilder.Entity<PasswordResetRequest>(b =>
        {
            b.HasKey(x => x.Id);
            b.HasIndex(x => new { x.Email, x.Status, x.ExpiresAtUtc });
            b.HasIndex(x => new { x.TenantId, x.Status, x.CreatedAtUtc });
            b.Property(x => x.UserFullName).HasMaxLength(160);
            b.Property(x => x.UserRole).HasMaxLength(40);
            b.Property(x => x.Email).HasMaxLength(200).IsRequired();
            b.Property(x => x.RequestedPhone).HasMaxLength(40);
            b.Property(x => x.CodeHash).HasMaxLength(128);
            b.Property(x => x.IssuedByName).HasMaxLength(160);
            b.Property(x => x.RequestedIp).HasMaxLength(64);
        });

        modelBuilder.Entity<SystemErrorLog>(b =>
        {
            b.HasKey(x => x.Id);
            b.HasIndex(x => x.CreatedAtUtc);
            b.HasIndex(x => x.CorrelationId);
            b.Property(x => x.CorrelationId).HasMaxLength(64);
            b.Property(x => x.Path).HasMaxLength(320);
            b.Property(x => x.Method).HasMaxLength(16);
            b.Property(x => x.UserEmail).HasMaxLength(200);
            b.Property(x => x.ExceptionType).HasMaxLength(200);
            b.Property(x => x.Message).HasMaxLength(1000);
            b.Property(x => x.StackTrace).HasMaxLength(4000);
            b.Property(x => x.IpAddress).HasMaxLength(64);
        });

        modelBuilder.Entity<AppUser>(b =>
        {
            b.HasIndex(x => x.TenantId);
            b.HasIndex(x => new { x.Role, x.PhoneNumber });
            b.HasIndex(x => new { x.TenantId, x.DoctorId });
            b.Property(x => x.FullName).HasMaxLength(160).IsRequired();
            b.Property(x => x.Role).HasMaxLength(40).IsRequired();
            b.Property(x => x.PreferredLang).HasMaxLength(8);
            b.Property(x => x.PreferredTheme).HasMaxLength(16);
            b.Property(x => x.SpecialtyLabel).HasMaxLength(120);
            b.Property(x => x.AllowedStagesCsv).HasMaxLength(200);
            b.Property(x => x.AllowedCategoriesCsv).HasMaxLength(300);
        });

        modelBuilder.Entity<RefreshToken>(b =>
        {
            b.HasKey(x => x.Id);
            b.HasIndex(x => x.TokenHash).IsUnique();
            b.HasIndex(x => x.UserId);
            b.Property(x => x.TokenHash).HasMaxLength(128).IsRequired();
            b.Property(x => x.DeviceInfo).HasMaxLength(200);
        });

        modelBuilder.Entity<LabOwnership>(b =>
        {
            b.HasKey(x => x.Id);
            b.HasIndex(x => new { x.UserId, x.TenantId }).IsUnique();
            b.HasIndex(x => x.TenantId);
        });

        modelBuilder.Entity<LabProductionStage>(b =>
        {
            b.HasKey(x => x.Id);
            b.HasIndex(x => new { x.TenantId, x.Code }).IsUnique();
            b.HasIndex(x => new { x.TenantId, x.SortOrder });
            b.Property(x => x.Code).HasMaxLength(64).IsRequired();
            b.Property(x => x.NameAr).HasMaxLength(120).IsRequired();
            b.Property(x => x.NameEn).HasMaxLength(120).IsRequired();
            b.Property(x => x.NameFr).HasMaxLength(120);
            b.Property(x => x.ColorHex).HasMaxLength(16).IsRequired();
        });

        modelBuilder.Entity<CaseTryInLog>(b =>
        {
            b.HasKey(x => x.Id);
            b.HasIndex(x => new { x.TenantId, x.CaseId, x.AttemptNumber });
            b.HasIndex(x => new { x.TenantId, x.SentAtUtc });
            b.Property(x => x.SentByName).HasMaxLength(160);
            b.Property(x => x.ReturnedByName).HasMaxLength(160);
            b.Property(x => x.DoctorFeedback).HasMaxLength(1000);
            b.Property(x => x.Notes).HasMaxLength(1000);
            b.HasOne(x => x.Case).WithMany(c => c.TryInLogs).HasForeignKey(x => x.CaseId).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<AuditLog>(b =>
        {
            b.HasKey(x => x.Id);
            b.HasIndex(x => new { x.TenantId, x.CreatedAtUtc });
            b.Property(x => x.ActorName).HasMaxLength(160);
            b.Property(x => x.ActorRole).HasMaxLength(40);
            b.Property(x => x.Action).HasMaxLength(40);
            b.Property(x => x.EntityType).HasMaxLength(100);
            b.Property(x => x.EntityId).HasMaxLength(100);
            b.Property(x => x.IpAddress).HasMaxLength(64);
        });

        modelBuilder.ApplyConfigurationsFromAssembly(typeof(AppDbContext).Assembly);

        // Apply strict multi-tenant & soft-delete global query filters automatically
        var filterMethod = typeof(AppDbContext).GetMethod(
            nameof(ApplyGlobalFilters),
            BindingFlags.Instance | BindingFlags.NonPublic)!;

        foreach (var entityType in modelBuilder.Model.GetEntityTypes())
        {
            var clr = entityType.ClrType;
            if (typeof(BaseEntity).IsAssignableFrom(clr))
            {
                modelBuilder.Entity(clr).Property(nameof(BaseEntity.RowVersion)).IsRowVersion();
            }

            if (typeof(ITenantEntity).IsAssignableFrom(clr) || typeof(ISoftDeletable).IsAssignableFrom(clr))
            {
                filterMethod.MakeGenericMethod(clr).Invoke(this, [modelBuilder]);
            }
        }
    }

    private void ApplyGlobalFilters<TEntity>(ModelBuilder modelBuilder) where TEntity : class
    {
        var isTenant = typeof(ITenantEntity).IsAssignableFrom(typeof(TEntity));
        var isSoft = typeof(ISoftDeletable).IsAssignableFrom(typeof(TEntity));

        if (isTenant && isSoft)
        {
            modelBuilder.Entity<TEntity>().HasQueryFilter(e =>
                (IsPlatformAdmin || (CurrentTenantId != null && ((ITenantEntity)e).TenantId == CurrentTenantId))
                && !((ISoftDeletable)e).IsDeleted);
        }
        else if (isTenant)
        {
            modelBuilder.Entity<TEntity>().HasQueryFilter(e =>
                IsPlatformAdmin || (CurrentTenantId != null && ((ITenantEntity)e).TenantId == CurrentTenantId));
        }
        else if (isSoft)
        {
            modelBuilder.Entity<TEntity>().HasQueryFilter(e => !((ISoftDeletable)e).IsDeleted);
        }
    }
}
