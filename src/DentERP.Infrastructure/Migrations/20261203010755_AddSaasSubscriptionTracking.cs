using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace DentERP.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class AddSaasSubscriptionTracking : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "LastRenewalReference",
                table: "Laboratories",
                type: "nvarchar(200)",
                maxLength: 200,
                nullable: true);

            migrationBuilder.AddColumn<decimal>(
                name: "MonthlySubscriptionPrice",
                table: "Laboratories",
                type: "decimal(18,2)",
                precision: 18,
                scale: 2,
                nullable: false,
                defaultValue: 0m);

            migrationBuilder.AddColumn<DateTimeOffset>(
                name: "TrialStartedAtUtc",
                table: "Laboratories",
                type: "datetimeoffset",
                nullable: false,
                defaultValue: new DateTimeOffset(new DateTime(1, 1, 1, 0, 0, 0, 0, DateTimeKind.Unspecified), new TimeSpan(0, 0, 0, 0, 0)));
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "LastRenewalReference",
                table: "Laboratories");

            migrationBuilder.DropColumn(
                name: "MonthlySubscriptionPrice",
                table: "Laboratories");

            migrationBuilder.DropColumn(
                name: "TrialStartedAtUtc",
                table: "Laboratories");
        }
    }
}
