using Denttag.Domain.Entities;
using Denttag.Infrastructure.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Denttag.Infrastructure.Persistence.Configurations;

// Platform, subscription, identity and lab-level tables, moved out of AppDbContext.OnModelCreating unchanged.

internal sealed class LaboratoryConfiguration : IEntityTypeConfiguration<Laboratory>
{
    public void Configure(EntityTypeBuilder<Laboratory> b)
    {
        b.Property(x => x.BooksLockedByName).HasMaxLength(200);
        b.Property(x => x.CountryCode).HasMaxLength(2).IsRequired().HasDefaultValue("EG");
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
    }
}

internal sealed class SubscriptionGraceRequestConfiguration : IEntityTypeConfiguration<SubscriptionGraceRequest>
{
    public void Configure(EntityTypeBuilder<SubscriptionGraceRequest> b)
    {
        b.HasKey(x => x.Id);
        b.HasIndex(x => new { x.TenantId, x.BillingCycleNumber });
        b.HasIndex(x => x.Status);
        b.Property(x => x.LabNameAr).HasMaxLength(200).IsRequired();
        b.Property(x => x.RequestedByName).HasMaxLength(160).IsRequired();
        b.Property(x => x.Reason).HasMaxLength(600).IsRequired();
        b.Property(x => x.AdminNotes).HasMaxLength(500);
        b.Property(x => x.ReviewedByName).HasMaxLength(160);
    }
}

internal sealed class SubscriptionPaymentConfiguration : IEntityTypeConfiguration<SubscriptionPayment>
{
    public void Configure(EntityTypeBuilder<SubscriptionPayment> b)
    {
        b.HasKey(x => x.Id);
        b.HasIndex(x => new { x.TenantId, x.PaidAtUtc });
        b.Property(x => x.PlanCode).HasMaxLength(32).IsRequired();
        b.Property(x => x.PlanNameAr).HasMaxLength(120).IsRequired();
        b.Property(x => x.AmountEgp).HasPrecision(18, 2);
        b.Property(x => x.PaymentMethod).HasMaxLength(60);
        b.Property(x => x.ReferenceNumber).HasMaxLength(160);
        b.Property(x => x.PaidByName).HasMaxLength(160);
    }
}

internal sealed class SubscriptionCheckoutConfiguration : IEntityTypeConfiguration<SubscriptionCheckout>
{
    public void Configure(EntityTypeBuilder<SubscriptionCheckout> b)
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
    }
}

internal sealed class PromoCodeConfiguration : IEntityTypeConfiguration<PromoCode>
{
    public void Configure(EntityTypeBuilder<PromoCode> b)
    {
        b.HasKey(x => x.Id);
        b.HasIndex(x => x.Code).IsUnique();
        b.Property(x => x.Code).HasMaxLength(40).IsRequired();
        b.Property(x => x.Description).HasMaxLength(260);
        b.Property(x => x.DiscountValue).HasPrecision(18, 2);
        b.Property(x => x.ApplicablePlanCode).HasMaxLength(32);
        b.Property(x => x.CreatedByName).HasMaxLength(160);
    }
}

internal sealed class PlatformAnnouncementConfiguration : IEntityTypeConfiguration<PlatformAnnouncement>
{
    public void Configure(EntityTypeBuilder<PlatformAnnouncement> b)
    {
        b.HasKey(x => x.Id);
        b.HasIndex(x => new { x.IsActive, x.TargetTenantId });
        b.Property(x => x.Title).HasMaxLength(200).IsRequired();
        b.Property(x => x.Message).HasMaxLength(1000).IsRequired();
        b.Property(x => x.Severity).HasMaxLength(20);
        b.Property(x => x.TargetLabNameAr).HasMaxLength(200);
        b.Property(x => x.CreatedByName).HasMaxLength(160);
    }
}

internal sealed class SupportTicketConfiguration : IEntityTypeConfiguration<SupportTicket>
{
    public void Configure(EntityTypeBuilder<SupportTicket> b)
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
    }
}

internal sealed class SupportTicketReplyConfiguration : IEntityTypeConfiguration<SupportTicketReply>
{
    public void Configure(EntityTypeBuilder<SupportTicketReply> b)
    {
        b.HasKey(x => x.Id);
        b.HasIndex(x => new { x.TicketId, x.CreatedAtUtc });
        b.Property(x => x.AuthorName).HasMaxLength(160);
        b.Property(x => x.AuthorRole).HasMaxLength(40);
        b.Property(x => x.Message).HasMaxLength(2500).IsRequired();
    }
}

// Public "Contact us" messages: platform-level, no tenant filter.
internal sealed class ContactMessageConfiguration : IEntityTypeConfiguration<ContactMessage>
{
    public void Configure(EntityTypeBuilder<ContactMessage> b)
    {
        b.HasKey(x => x.Id);
        b.HasIndex(x => new { x.IsRead, x.CreatedAtUtc });
        b.Property(x => x.FullName).HasMaxLength(ContactMessage.MaxNameLength).IsRequired();
        b.Property(x => x.Email).HasMaxLength(ContactMessage.MaxEmailLength);
        b.Property(x => x.Phone).HasMaxLength(ContactMessage.MaxPhoneLength);
        b.Property(x => x.LabName).HasMaxLength(ContactMessage.MaxLabNameLength);
        b.Property(x => x.Subject).HasMaxLength(ContactMessage.MaxSubjectLength);
        b.Property(x => x.Message).HasMaxLength(ContactMessage.MaxMessageLength).IsRequired();
    }
}

internal sealed class AppNotificationConfiguration : IEntityTypeConfiguration<AppNotification>
{
    public void Configure(EntityTypeBuilder<AppNotification> b)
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
    }
}

internal sealed class TechnicianCompensationProfileConfiguration : IEntityTypeConfiguration<TechnicianCompensationProfile>
{
    public void Configure(EntityTypeBuilder<TechnicianCompensationProfile> b)
    {
        b.HasKey(x => x.Id);
        b.HasIndex(x => new { x.TenantId, x.TechnicianUserId }).IsUnique();
        b.Property(x => x.Notes).HasMaxLength(400);
    }
}

internal sealed class TechnicianPayrollSettlementConfiguration : IEntityTypeConfiguration<TechnicianPayrollSettlement>
{
    public void Configure(EntityTypeBuilder<TechnicianPayrollSettlement> b)
    {
        b.HasKey(x => x.Id);
        b.HasIndex(x => new { x.TenantId, x.TechnicianUserId, x.PeriodStartUtc, x.PeriodEndUtc });
        b.Property(x => x.TechnicianNameSnapshot).HasMaxLength(160).IsRequired();
        b.Property(x => x.PostedByName).HasMaxLength(160).IsRequired();
        b.Property(x => x.Notes).HasMaxLength(500);
    }
}

internal sealed class PasswordResetRequestConfiguration : IEntityTypeConfiguration<PasswordResetRequest>
{
    public void Configure(EntityTypeBuilder<PasswordResetRequest> b)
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
    }
}

internal sealed class SystemErrorLogConfiguration : IEntityTypeConfiguration<SystemErrorLog>
{
    public void Configure(EntityTypeBuilder<SystemErrorLog> b)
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
    }
}

internal sealed class AppUserConfiguration : IEntityTypeConfiguration<AppUser>
{
    public void Configure(EntityTypeBuilder<AppUser> b)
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
    }
}

internal sealed class RefreshTokenConfiguration : IEntityTypeConfiguration<RefreshToken>
{
    public void Configure(EntityTypeBuilder<RefreshToken> b)
    {
        b.HasKey(x => x.Id);
        b.HasIndex(x => x.TokenHash).IsUnique();
        b.HasIndex(x => x.UserId);
        b.Property(x => x.TokenHash).HasMaxLength(128).IsRequired();
        b.Property(x => x.DeviceInfo).HasMaxLength(200);
    }
}

internal sealed class LabOwnershipConfiguration : IEntityTypeConfiguration<LabOwnership>
{
    public void Configure(EntityTypeBuilder<LabOwnership> b)
    {
        b.HasKey(x => x.Id);
        b.HasIndex(x => new { x.UserId, x.TenantId }).IsUnique();
        b.HasIndex(x => x.TenantId);
    }
}

internal sealed class LabProductionStageConfiguration : IEntityTypeConfiguration<LabProductionStage>
{
    public void Configure(EntityTypeBuilder<LabProductionStage> b)
    {
        b.HasKey(x => x.Id);
        b.HasIndex(x => new { x.TenantId, x.Code }).IsUnique();
        b.HasIndex(x => new { x.TenantId, x.SortOrder });
        b.Property(x => x.Code).HasMaxLength(64).IsRequired();
        b.Property(x => x.NameAr).HasMaxLength(120).IsRequired();
        b.Property(x => x.NameEn).HasMaxLength(120).IsRequired();
        b.Property(x => x.NameFr).HasMaxLength(120);
        b.Property(x => x.ColorHex).HasMaxLength(16).IsRequired();
    }
}

internal sealed class CaseTryInLogConfiguration : IEntityTypeConfiguration<CaseTryInLog>
{
    public void Configure(EntityTypeBuilder<CaseTryInLog> b)
    {
        b.HasKey(x => x.Id);
        b.HasIndex(x => new { x.TenantId, x.CaseId, x.AttemptNumber });
        b.HasIndex(x => new { x.TenantId, x.SentAtUtc });
        b.Property(x => x.SentByName).HasMaxLength(160);
        b.Property(x => x.ReturnedByName).HasMaxLength(160);
        b.Property(x => x.DoctorFeedback).HasMaxLength(1000);
        b.Property(x => x.Notes).HasMaxLength(1000);
        b.HasOne(x => x.Case).WithMany(c => c.TryInLogs).HasForeignKey(x => x.CaseId).OnDelete(DeleteBehavior.Cascade);
    }
}

internal sealed class AuditLogConfiguration : IEntityTypeConfiguration<AuditLog>
{
    public void Configure(EntityTypeBuilder<AuditLog> b)
    {
        b.HasKey(x => x.Id);
        b.HasIndex(x => new { x.TenantId, x.CreatedAtUtc });
        b.Property(x => x.ActorName).HasMaxLength(160);
        b.Property(x => x.ActorRole).HasMaxLength(40);
        b.Property(x => x.Action).HasMaxLength(40);
        b.Property(x => x.EntityType).HasMaxLength(100);
        b.Property(x => x.EntityId).HasMaxLength(100);
        b.Property(x => x.IpAddress).HasMaxLength(64);
    }
}

internal sealed class PlanPriceConfiguration : IEntityTypeConfiguration<PlanPrice>
{
    // Fixed ids and date so the seed is the same in every migration.
    private static readonly DateTimeOffset SeededAt = new(2026, 12, 21, 0, 0, 0, TimeSpan.Zero);

    public void Configure(EntityTypeBuilder<PlanPrice> b)
    {
        b.ToTable("PlanPrices");
        b.HasKey(x => x.Id);
        b.Property(x => x.PlanCode).HasMaxLength(32).IsRequired();
        b.Property(x => x.CountryCode).HasMaxLength(8).IsRequired();
        b.Property(x => x.Currency).HasMaxLength(3).IsRequired();
        b.HasIndex(x => new { x.PlanCode, x.CountryCode }).IsUnique();

        // DEFAULT prices are today's catalog prices; prices for other countries are set by the platform admin.
        b.HasData(
            Seed("6d1f0d9e-6a51-4c51-9a5e-1b0c3a2f0a01", SubscriptionPlanCatalog.QuarterlyCode),
            Seed("6d1f0d9e-6a51-4c51-9a5e-1b0c3a2f0a02", SubscriptionPlanCatalog.SemiAnnualCode),
            Seed("6d1f0d9e-6a51-4c51-9a5e-1b0c3a2f0a03", SubscriptionPlanCatalog.AnnualCode));
    }

    private static object Seed(string id, string planCode) => new
    {
        Id = Guid.Parse(id),
        PlanCode = planCode,
        CountryCode = PlanPrice.DefaultCountry,
        Currency = PlanPrice.DefaultCurrency,
        Amount = SubscriptionPlanCatalog.FindPaidPlan(planCode)!.PriceEgp,
        IsActive = true,
        CreatedAtUtc = SeededAt,
    };
}
