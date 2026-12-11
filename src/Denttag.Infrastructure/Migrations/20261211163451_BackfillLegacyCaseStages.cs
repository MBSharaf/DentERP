using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Denttag.Infrastructure.Migrations
{
    /// <summary>
    /// Stages created before dynamic workflows got the new columns' defaults: no code, no names,
    /// not mandatory, no return to a previous stage. That let cases already in production skip
    /// stages and blocked "return to previous". Give them the rules new legacy stages get
    /// (see CaseService: code = enum name in lower case, mandatory, return allowed).
    /// Only rows with an empty code are touched: every workflow stage has one.
    /// </summary>
    public partial class BackfillLegacyCaseStages : Migration
    {
        /// <summary>Idempotent; public so the integration test runs the exact statement.</summary>
        public const string Sql = """
            UPDATE CaseStages
            SET StageCode = CASE Stage
                    WHEN 1 THEN 'design'
                    WHEN 2 THEN 'milling'
                    WHEN 3 THEN 'layering'
                    WHEN 4 THEN 'glazing'
                    WHEN 5 THEN 'qc'
                    ELSE LOWER(CAST(Stage AS nvarchar(20)))
                END,
                StageNameAr = CASE WHEN StageNameAr <> '' THEN StageNameAr ELSE CASE Stage
                    WHEN 1 THEN N'التصميم CAD'
                    WHEN 2 THEN N'التفريز CAM'
                    WHEN 3 THEN N'الطبقات / البورسلين'
                    WHEN 4 THEN N'الجليز'
                    WHEN 5 THEN N'الجودة QC'
                    ELSE CAST(Stage AS nvarchar(20))
                END END,
                StageNameEn = CASE WHEN StageNameEn <> '' THEN StageNameEn ELSE CASE Stage
                    WHEN 1 THEN N'CAD Design'
                    WHEN 2 THEN N'CAM Milling'
                    WHEN 3 THEN N'Layering / Porcelain'
                    WHEN 4 THEN N'Glazing'
                    WHEN 5 THEN N'Quality QC'
                    ELSE CAST(Stage AS nvarchar(20))
                END END,
                StageNameFr = COALESCE(NULLIF(StageNameFr, ''), CASE Stage
                    WHEN 1 THEN N'Conception CAO'
                    WHEN 2 THEN N'Usinage FAO'
                    WHEN 3 THEN N'Stratification / Céramique'
                    WHEN 4 THEN N'Glaçage'
                    WHEN 5 THEN N'Contrôle Qualité'
                    ELSE CAST(Stage AS nvarchar(20))
                END),
                IsMandatory = 1,
                AllowReturnToPrevious = 1
            WHERE StageCode = '';
            """;

        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql(Sql);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            // Data backfill only: the previous values were column defaults, not information worth restoring.
        }
    }
}
