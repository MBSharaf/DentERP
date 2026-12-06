using Microsoft.AspNetCore.DataProtection;
using System.Text;
using DentERP.Application.Abstractions;
using DentERP.Application.Accounting;
using DentERP.Application.Auth;
using DentERP.Application.Cases;
using DentERP.Application.Dashboard;
using DentERP.Application.Doctors;
using DentERP.Application.Inventory;
using DentERP.Application.Invoices;
using DentERP.Application.LabProfile;
using DentERP.Application.Milling;
using DentERP.Application.Portal;
using DentERP.Application.Platform;
using DentERP.Application.Services;
using DentERP.Application.Staff;
using DentERP.Application.Tenants;
using DentERP.Infrastructure.Accounting;
using DentERP.Infrastructure.Documents;
using DentERP.Infrastructure.Identity;
using DentERP.Infrastructure.Persistence;
using DentERP.Infrastructure.Persistence.Interceptors;
using DentERP.Infrastructure.Persistence.Seeders;
using DentERP.Infrastructure.Services;
using DentERP.Infrastructure.Storage;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.IdentityModel.Tokens;

namespace DentERP.Infrastructure;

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
        // Persist the key ring to a durable volume in production (DataProtection:KeysPath), otherwise
        // every container restart would invalidate anything protected with the previous keys.
        var dataProtection = services.AddDataProtection().SetApplicationName("DentERP");
        var keysPath = configuration["DataProtection:KeysPath"];
        if (!string.IsNullOrWhiteSpace(keysPath))
            dataProtection.PersistKeysToFileSystem(new DirectoryInfo(keysPath));

        services.AddScoped<ITenantContext, HttpTenantContext>();
        services.AddScoped<ICurrentUser, HttpCurrentUser>();
        services.AddScoped<TenantAndAuditSaveChangesInterceptor>();

        services.AddDbContext<AppDbContext>((sp, options) =>
        {
            var interceptor = sp.GetRequiredService<TenantAndAuditSaveChangesInterceptor>();
            options.UseSqlServer(connectionString, sql =>
            {
                sql.MigrationsAssembly(typeof(AppDbContext).Assembly.FullName);
                sql.EnableRetryOnFailure(maxRetryCount: 3);
            })
            .AddInterceptors(interceptor);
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
        services.AddScoped<ITenantDataSeeder, DefaultChartOfAccountsSeeder>();

        services.AddScoped<JwtTokenService>();
        services.AddScoped<IAuthService, AuthService>();
        services.AddScoped<ITenantOnboardingService, TenantOnboardingService>();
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
        services.AddScoped<IDashboardService, DashboardService>();
        services.AddScoped<IInventoryService, InventoryService>();
        services.AddScoped<IPlatformControlService, PlatformControlService>();
        services.AddScoped<INotificationService, NotificationService>();
        services.AddScoped<ITenantSequenceGenerator, TenantSequenceGenerator>();
        services.AddScoped<ITechnicianCommissionService, TechnicianCommissionService>();

        return services;
    }
}
