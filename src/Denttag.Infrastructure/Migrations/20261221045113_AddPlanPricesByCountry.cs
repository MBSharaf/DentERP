using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

#pragma warning disable CA1814 // Prefer jagged arrays over multidimensional

namespace Denttag.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class AddPlanPricesByCountry : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "CountryCode",
                table: "Laboratories",
                type: "nvarchar(2)",
                maxLength: 2,
                nullable: false,
                defaultValue: "EG");

            migrationBuilder.CreateTable(
                name: "PlanPrices",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    PlanCode = table.Column<string>(type: "nvarchar(32)", maxLength: 32, nullable: false),
                    CountryCode = table.Column<string>(type: "nvarchar(8)", maxLength: 8, nullable: false),
                    Currency = table.Column<string>(type: "nvarchar(3)", maxLength: 3, nullable: false),
                    Amount = table.Column<decimal>(type: "decimal(18,5)", precision: 18, scale: 5, nullable: false),
                    IsActive = table.Column<bool>(type: "bit", nullable: false),
                    CreatedAtUtc = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    RowVersion = table.Column<byte[]>(type: "rowversion", rowVersion: true, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_PlanPrices", x => x.Id);
                });

            migrationBuilder.InsertData(
                table: "PlanPrices",
                columns: new[] { "Id", "Amount", "CountryCode", "CreatedAtUtc", "Currency", "IsActive", "PlanCode" },
                values: new object[,]
                {
                    { new Guid("6d1f0d9e-6a51-4c51-9a5e-1b0c3a2f0a01"), 4700m, "DEFAULT", new DateTimeOffset(new DateTime(2026, 12, 21, 0, 0, 0, 0, DateTimeKind.Unspecified), new TimeSpan(0, 0, 0, 0, 0)), "EGP", true, "QUARTERLY" },
                    { new Guid("6d1f0d9e-6a51-4c51-9a5e-1b0c3a2f0a02"), 9000m, "DEFAULT", new DateTimeOffset(new DateTime(2026, 12, 21, 0, 0, 0, 0, DateTimeKind.Unspecified), new TimeSpan(0, 0, 0, 0, 0)), "EGP", true, "SEMIANNUAL" },
                    { new Guid("6d1f0d9e-6a51-4c51-9a5e-1b0c3a2f0a03"), 18750m, "DEFAULT", new DateTimeOffset(new DateTime(2026, 12, 21, 0, 0, 0, 0, DateTimeKind.Unspecified), new TimeSpan(0, 0, 0, 0, 0)), "EGP", true, "ANNUAL" }
                });

            migrationBuilder.CreateIndex(
                name: "IX_PlanPrices_PlanCode_CountryCode",
                table: "PlanPrices",
                columns: new[] { "PlanCode", "CountryCode" },
                unique: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "PlanPrices");

            migrationBuilder.DropColumn(
                name: "CountryCode",
                table: "Laboratories");
        }
    }
}
