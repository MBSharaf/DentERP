using Microsoft.EntityFrameworkCore;

namespace DentERP.Infrastructure.Persistence;

public sealed class AppDbContext(DbContextOptions<AppDbContext> options) : DbContext(options)
{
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
    }
}
