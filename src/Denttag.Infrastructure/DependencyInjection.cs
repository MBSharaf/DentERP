using Denttag.Infrastructure.Pricing;
using Denttag.Application.Pricing;
using Denttag.Application.System;
using Microsoft.AspNetCore.DataProtection;
using System.Text;
using Denttag.Application.Abstractions;
using Denttag.Application.Accounting;
using Denttag.Application.Auth;
using Denttag.Application.Cases;
using Denttag.Application.Contact;
using Denttag.Application.Dashboard;
using Denttag.Application.DataTransfer;
using Denttag.Application.Doctors;
using Denttag.Application.Inventory;
using Denttag.Application.Invoices;
using Denttag.Application.Jobs;
using Denttag.Application.LabProfile;
using Denttag.Application.Milling;
using Denttag.Application.Outsourcing;
using Denttag.Application.Payments;
using Denttag.Application.Portal;
using Denttag.Application.Platform;
using Denttag.Application.Remakes;
using Denttag.Application.Services;
using Denttag.Application.Staff;
using Denttag.Application.Tenants;
using Denttag.Application.Workflows;
using Denttag.Infrastructure.Email;
using Denttag.Infrastructure.Accounting;
using Denttag.Infrastructure.Caching;
using Denttag.Infrastructure.Documents;
using Denttag.Infrastructure.Identity;
using Denttag.Infrastructure.Jobs;
using Denttag.Infrastructure.Payments;
using Denttag.Infrastructure.Persistence;
using Denttag.Infrastructure.Persistence.Interceptors;
using Denttag.Infrastructure.Persistence.Seeders;
using Denttag.Infrastructure.Services;
using Denttag.Infrastructure.Storage;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.IdentityModel.Tokens;

namespace Denttag.Infrastructure;

public static class DependencyInjection
{
    public static IServiceCollection AddInfrastructure(
        this IServiceCollection services,
        IConfiguration configuration)
    {
        var connectionString = configuration.GetConnectionString("DefaultConnection")
            ?? throw new InvalidOperationException("Connection string 'DefaultConnection' is not configured.");

        services.AddHttpContextAccessor();
        services.AddMemoryCache();

        // Distributed caching: Redis when ConnectionStrings:Redis is configured (Docker/production),
        // graceful in-memory distributed cache fallback for single-node dev & automated tests.
        var redisConnection = configuration.GetConnectionString("Redis");
        if (!string.IsNullOrWhiteSpace(redisConnection))
        {
            services.AddStackExchangeRedisCache(opts =>
            {
                opts.Configuration = redisConnection;
                opts.InstanceName = "denttag:";
            });
        }
        else
        {
            services.AddDistributedMemoryCache();
        }
        services.AddSingleton<ILabCacheService, DistributedLabCacheService>();

        // Bounded asynchronous background job queue & worker (ZIP backups, heavy exports, reminder sweeps)
        services.AddSingleton<BackgroundJobStore>();
        services.AddScoped<IBackgroundJobQueue, ChannelBackgroundJobQueue>();
        services.AddHostedService<BackgroundJobWorker>();
        // Persist the key ring to a durable volume in production (DataProtection:KeysPath), otherwise
        // every container restart would invalidate anything protected with the previous keys.
        var dataProtection = services.AddDataProtection().SetApplicationName("Denttag");
        var keysPath = configuration["DataProtection:KeysPath"];
        if (!string.IsNullOrWhiteSpace(keysPath))
            dataProtection.PersistKeysToFileSystem(new DirectoryInfo(keysPath));

        services.AddScoped<ITenantContext, HttpTenantContext>();
        services.AddScoped<ICurrentUser, HttpCurrentUser>();
        services.AddScoped<TenantAndAuditSaveChangesInterceptor>();
        services.Configure<PerformanceMonitoringOptions>(configuration.GetSection(PerformanceMonitoringOptions.SectionName));
        services.AddSingleton<SlowQueryInterceptor>();

        services.AddDbContext<AppDbContext>((sp, options) =>
        {
            var interceptor = sp.GetRequiredService<TenantAndAuditSaveChangesInterceptor>();
            var slowQueries = sp.GetRequiredService<SlowQueryInterceptor>();
            options.UseSqlServer(connectionString, sql =>
            {
                sql.MigrationsAssembly(typeof(AppDbContext).Assembly.FullName);
                sql.EnableRetryOnFailure(maxRetryCount: 3);
            })
            .AddInterceptors(interceptor, slowQueries);
        });

        services.AddIdentityCore<AppUser>(options =>
            {
                options.Password.RequireDigit = true;
                options.Password.RequireLowercase = true;
                options.Password.RequireUppercase = true;
                options.Password.RequireNonAlphanumeric = false;
                options.Password.RequiredLength = 8;
                options.User.RequireUniqueEmail = true;
                options.Lockout.MaxFailedAccessAttempts = 6;
                options.Lockout.DefaultLockoutTimeSpan = TimeSpan.FromMinutes(10);
            })
            .AddRoles<IdentityRole<Guid>>()
            .AddEntityFrameworkStores<AppDbContext>()
            .AddDefaultTokenProviders();

        var jwtSection = configuration.GetSection(JwtOptions.SectionName);
        services.Configure<JwtOptions>(jwtSection);
        var jwtOptions = jwtSection.Get<JwtOptions>() ?? new JwtOptions();

        if (!string.IsNullOrWhiteSpace(jwtOptions.SigningKey))
        {
            services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
                .AddJwtBearer(options =>
                {
                    options.TokenValidationParameters = new TokenValidationParameters
                    {
                        ValidateIssuer = true,
                        ValidateAudience = true,
                        ValidateLifetime = true,
                        ValidateIssuerSigningKey = true,
                        ValidIssuer = jwtOptions.Issuer,
                        ValidAudience = jwtOptions.Audience,
                        IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwtOptions.SigningKey)),
                        ClockSkew = TimeSpan.FromSeconds(30),
                    };
                });
        }

        services.AddSingleton<IFileStorageService, LocalFileStorageService>();
        services.AddScoped<ITenantDataSeeder, DefaultLabCatalogSeeder>();
        services.AddScoped<ITenantDataSeeder, DefaultWorkflowSeeder>();
        services.AddScoped<ITenantDataSeeder, DefaultChartOfAccountsSeeder>();

        services.AddScoped<JwtTokenService>();
        services.AddScoped<ISystemStatusService, SystemStatusService>();
        services.Configure<GeoIpOptions>(configuration.GetSection(GeoIpOptions.SectionName));
        services.AddScoped<IUserLocationContext, UserLocationContext>();
        services.AddHttpClient<IGeoIpLookup, HttpGeoIpLookup>();
        services.AddSingleton<PlanPriceCacheSignal>();
        services.AddScoped<IPlanPricingService, PlanPricingService>();
        services.AddScoped<ISystemErrorLog, SystemErrorLogWriter>();
        services.AddScoped<IRequestGuardReader, RequestGuardReader>();
        services.AddScoped<IAuthService, AuthService>();
        services.AddScoped<ITenantOnboardingService, TenantOnboardingService>();
        services.AddScoped<IOwnerLabService, OwnerLabService>();
        services.AddScoped<ILabApprovalService, LabApprovalService>();
        services.AddScoped<IStaffService, StaffService>();
        services.AddScoped<IUserAccessResolver, UserAccessResolver>();
        services.AddScoped<IMillingService, MillingService>();
        services.AddScoped<CaseDesignStore>();
        services.AddScoped<ICaseDesignService, CaseDesignService>();
        services.AddScoped<IDoctorPortalService, DoctorPortalService>();
        services.AddScoped<IAuditLogQueryService, AuditLogQueryService>();
        services.AddScoped<ILabProfileService, LabProfileService>();
        services.AddScoped<ILabServiceCatalog, LabServiceCatalog>();
        services.AddScoped<IPriceResolver, PriceResolver>();
        services.AddScoped<IDoctorService, DoctorService>();
        services.AddScoped<ICaseService, CaseService>();
        services.AddScoped<ICaseAttachmentService, CaseAttachmentService>();
        services.AddScoped<IAccountingEngine, AccountingEngine>();
        services.AddScoped<IInvoiceService, InvoiceService>();
        services.AddScoped<IDocumentExportService, DocumentExportService>();
        services.AddScoped<IPaymentService, PaymentService>();
        services.AddScoped<IExpenseService, ExpenseService>();
        services.AddScoped<IFinancialReportService, FinancialReportService>();
        services.AddScoped<ITreasuryService, TreasuryService>();
        services.AddScoped<IPeriodLockService, PeriodLockService>();
        services.AddScoped<IChartOfAccountsService, ChartOfAccountsService>();
        services.AddScoped<ICostCenterService, CostCenterService>();
        services.AddScoped<IJournalService, JournalService>();
        services.AddScoped<IFixedAssetService, FixedAssetService>();
        services.AddScoped<IFinancialStatementService, FinancialStatementService>();
        services.AddScoped<IDashboardService, DashboardService>();
        services.AddScoped<IInventoryService, InventoryService>();
        services.AddScoped<IPlatformControlService, PlatformControlService>();
        services.AddScoped<IContactMessageService, ContactMessageService>();
        services.AddScoped<INotificationService, NotificationService>();
        services.AddScoped<ITenantSequenceGenerator, TenantSequenceGenerator>();
        services.AddScoped<ITechnicianCommissionService, TechnicianCommissionService>();
        services.AddScoped<IDepartmentService, DepartmentService>();
        services.AddScoped<IWorkflowTemplateService, WorkflowTemplateService>();
        services.AddScoped<IWorkflowExecutionService, WorkflowExecutionService>();
        services.AddScoped<IOutsourcingService, OutsourcingService>();
        services.AddScoped<IRemakeService, RemakeService>();
        services.AddScoped<IDataTransferService, DataTransferService>();
        services.AddHostedService<SmartReminderHostedService>();

        services.Configure<EmailOptions>(configuration.GetSection(EmailOptions.SectionName));
        services.AddSingleton<IEmailSender, SmtpEmailSender>();
        services.AddScoped<ISubscriptionCheckoutService, SubscriptionCheckoutService>();

        return services;
    }
}
