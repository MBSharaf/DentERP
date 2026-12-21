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
    public DbSet<PlanPrice> PlanPrices => Set<PlanPrice>();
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
