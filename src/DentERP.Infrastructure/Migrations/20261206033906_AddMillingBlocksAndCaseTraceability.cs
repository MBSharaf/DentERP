using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace DentERP.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class AddMillingBlocksAndCaseTraceability : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<int>(
                name: "NextBlockNumber",
                table: "Laboratories",
                type: "int",
                nullable: false,
                defaultValue: 1);

            migrationBuilder.CreateTable(
                name: "MillingBlocks",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    TenantId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    Code = table.Column<string>(type: "nvarchar(40)", maxLength: 40, nullable: false),
                    SequenceNumber = table.Column<int>(type: "int", nullable: false),
                    BlockName = table.Column<string>(type: "nvarchar(120)", maxLength: 120, nullable: false),
                    Translucency = table.Column<int>(type: "int", nullable: false),
                    ScaleFactor = table.Column<decimal>(type: "decimal(18,5)", precision: 18, scale: 5, nullable: false),
                    VitaShade = table.Column<string>(type: "nvarchar(8)", maxLength: 8, nullable: false),
                    SupplierId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    SupplierNameSnapshot = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                    LotNumber = table.Column<string>(type: "nvarchar(80)", maxLength: 80, nullable: true),
                    Notes = table.Column<string>(type: "nvarchar(1000)", maxLength: 1000, nullable: true),
                    Status = table.Column<int>(type: "int", nullable: false),
                    CreatedByUserId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    CreatedByName = table.Column<string>(type: "nvarchar(160)", maxLength: 160, nullable: false),
                    CreatedAtUtc = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    RowVersion = table.Column<byte[]>(type: "rowversion", rowVersion: true, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_MillingBlocks", x => x.Id);
                    table.ForeignKey(
                        name: "FK_MillingBlocks_Suppliers_SupplierId",
                        column: x => x.SupplierId,
                        principalTable: "Suppliers",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "CaseBlockUsages",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    TenantId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    CaseId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    BlockId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    TeethFdi = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: true),
                    Notes = table.Column<string>(type: "nvarchar(1000)", maxLength: 1000, nullable: true),
                    LinkedByUserId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    LinkedByName = table.Column<string>(type: "nvarchar(160)", maxLength: 160, nullable: false),
                    CreatedAtUtc = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    RowVersion = table.Column<byte[]>(type: "rowversion", rowVersion: true, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_CaseBlockUsages", x => x.Id);
                    table.ForeignKey(
                        name: "FK_CaseBlockUsages_DentalCases_CaseId",
                        column: x => x.CaseId,
                        principalTable: "DentalCases",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_CaseBlockUsages_MillingBlocks_BlockId",
                        column: x => x.BlockId,
                        principalTable: "MillingBlocks",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "IX_CaseBlockUsages_BlockId_CaseId",
                table: "CaseBlockUsages",
                columns: new[] { "BlockId", "CaseId" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_CaseBlockUsages_CaseId",
                table: "CaseBlockUsages",
                column: "CaseId");

            migrationBuilder.CreateIndex(
                name: "IX_CaseBlockUsages_TenantId_CaseId",
                table: "CaseBlockUsages",
                columns: new[] { "TenantId", "CaseId" });

            migrationBuilder.CreateIndex(
                name: "IX_MillingBlocks_SupplierId",
                table: "MillingBlocks",
                column: "SupplierId");

            migrationBuilder.CreateIndex(
                name: "IX_MillingBlocks_TenantId_Code",
                table: "MillingBlocks",
                columns: new[] { "TenantId", "Code" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_MillingBlocks_TenantId_Status_CreatedAtUtc",
                table: "MillingBlocks",
                columns: new[] { "TenantId", "Status", "CreatedAtUtc" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "CaseBlockUsages");

            migrationBuilder.DropTable(
                name: "MillingBlocks");

            migrationBuilder.DropColumn(
                name: "NextBlockNumber",
                table: "Laboratories");
        }
    }
}
