using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Denttag.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class FixedAssetsChequesYearClose : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "ChequeBankName",
                table: "Payments",
                type: "nvarchar(120)",
                maxLength: 120,
                nullable: true);

            migrationBuilder.AddColumn<DateOnly>(
                name: "ChequeDueDate",
                table: "Payments",
                type: "date",
                nullable: true);

            migrationBuilder.AddColumn<DateTimeOffset>(
                name: "ChequeSettledAtUtc",
                table: "Payments",
                type: "datetimeoffset",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "ChequeStatus",
                table: "Payments",
                type: "int",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.CreateTable(
                name: "FixedAssets",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    TenantId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    Name = table.Column<string>(type: "nvarchar(160)", maxLength: 160, nullable: false),
                    Category = table.Column<string>(type: "nvarchar(80)", maxLength: 80, nullable: true),
                    PurchaseDate = table.Column<DateOnly>(type: "date", nullable: false),
                    Cost = table.Column<decimal>(type: "decimal(18,5)", precision: 18, scale: 5, nullable: false),
                    SalvageValue = table.Column<decimal>(type: "decimal(18,5)", precision: 18, scale: 5, nullable: false),
                    UsefulLifeMonths = table.Column<int>(type: "int", nullable: false),
                    Funding = table.Column<int>(type: "int", nullable: false),
                    AccumulatedDepreciation = table.Column<decimal>(type: "decimal(18,5)", precision: 18, scale: 5, nullable: false),
                    DepreciatedThrough = table.Column<DateOnly>(type: "date", nullable: false),
                    IsDisposed = table.Column<bool>(type: "bit", nullable: false),
                    DisposedOn = table.Column<DateOnly>(type: "date", nullable: true),
                    DisposalProceeds = table.Column<decimal>(type: "decimal(18,5)", precision: 18, scale: 5, nullable: true),
                    Notes = table.Column<string>(type: "nvarchar(400)", maxLength: 400, nullable: true),
                    CreatedAtUtc = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    RowVersion = table.Column<byte[]>(type: "rowversion", rowVersion: true, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_FixedAssets", x => x.Id);
                });

            migrationBuilder.CreateIndex(
                name: "IX_Payments_TenantId_ChequeStatus_ChequeDueDate",
                table: "Payments",
                columns: new[] { "TenantId", "ChequeStatus", "ChequeDueDate" });

            migrationBuilder.CreateIndex(
                name: "IX_FixedAssets_TenantId_IsDisposed",
                table: "FixedAssets",
                columns: new[] { "TenantId", "IsDisposed" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "FixedAssets");

            migrationBuilder.DropIndex(
                name: "IX_Payments_TenantId_ChequeStatus_ChequeDueDate",
                table: "Payments");

            migrationBuilder.DropColumn(
                name: "ChequeBankName",
                table: "Payments");

            migrationBuilder.DropColumn(
                name: "ChequeDueDate",
                table: "Payments");

            migrationBuilder.DropColumn(
                name: "ChequeSettledAtUtc",
                table: "Payments");

            migrationBuilder.DropColumn(
                name: "ChequeStatus",
                table: "Payments");
        }
    }
}
