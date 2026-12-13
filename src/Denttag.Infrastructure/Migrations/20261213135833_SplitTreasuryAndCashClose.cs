using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Denttag.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class SplitTreasuryAndCashClose : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            // Cash and the mixed bank/wallets account become 1101 and 1102; bank (1103) and the other new
            // accounts are added by the chart-of-accounts seeder the next time the lab posts or opens treasury.
            migrationBuilder.Sql(@"UPDATE LedgerAccounts SET Code = N'1101', NameAr = N'الخزنة (كاش)', NameEn = N'Cash drawer' WHERE Code = N'1100';");
            migrationBuilder.Sql(@"UPDATE LedgerAccounts SET Code = N'1102', NameAr = N'إنستا باي والمحافظ', NameEn = N'InstaPay & wallets' WHERE Code = N'1110';");

            migrationBuilder.CreateTable(
                name: "CashCloses",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    TenantId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    BusinessDate = table.Column<DateOnly>(type: "date", nullable: false),
                    OpeningBalance = table.Column<decimal>(type: "decimal(18,5)", precision: 18, scale: 5, nullable: false),
                    CashIn = table.Column<decimal>(type: "decimal(18,5)", precision: 18, scale: 5, nullable: false),
                    CashOut = table.Column<decimal>(type: "decimal(18,5)", precision: 18, scale: 5, nullable: false),
                    ExpectedBalance = table.Column<decimal>(type: "decimal(18,5)", precision: 18, scale: 5, nullable: false),
                    CountedBalance = table.Column<decimal>(type: "decimal(18,5)", precision: 18, scale: 5, nullable: false),
                    Difference = table.Column<decimal>(type: "decimal(18,5)", precision: 18, scale: 5, nullable: false),
                    Notes = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true),
                    ClosedByUserId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    ClosedByName = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                    AdjustmentJournalEntryId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    CreatedAtUtc = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    RowVersion = table.Column<byte[]>(type: "rowversion", rowVersion: true, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_CashCloses", x => x.Id);
                });

            migrationBuilder.CreateIndex(
                name: "IX_CashCloses_TenantId_BusinessDate",
                table: "CashCloses",
                columns: new[] { "TenantId", "BusinessDate" },
                unique: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql(@"UPDATE LedgerAccounts SET Code = N'1100', NameAr = N'الخزينة النقدية', NameEn = N'Cash Treasury' WHERE Code = N'1101';");
            migrationBuilder.Sql(@"UPDATE LedgerAccounts SET Code = N'1110', NameAr = N'البنك / إنستا باي / المحافظ', NameEn = N'Bank / InstaPay / Wallets' WHERE Code = N'1102';");

            migrationBuilder.DropTable(
                name: "CashCloses");
        }
    }
}
