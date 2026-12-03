using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace DentERP.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class AddSubscriptionPackagesAndGraceRequests : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<int>(
                name: "BillingCycleNumber",
                table: "Laboratories",
                type: "int",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddColumn<int>(
                name: "GraceDaysGranted",
                table: "Laboratories",
                type: "int",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddColumn<bool>(
                name: "GraceUsedInCurrentCycle",
                table: "Laboratories",
                type: "bit",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<bool>(
                name: "IsInGracePeriod",
                table: "Laboratories",
                type: "bit",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<DateTimeOffset>(
                name: "QueuedPlanStartsAtUtc",
                table: "Laboratories",
                type: "datetimeoffset",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "SubscriptionPlanCode",
                table: "Laboratories",
                type: "nvarchar(32)",
                maxLength: 32,
                nullable: false,
                defaultValue: "");

            migrationBuilder.CreateTable(
                name: "SubscriptionGraceRequests",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    TenantId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    LabNameAr = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                    RequestedByUserId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    RequestedByName = table.Column<string>(type: "nvarchar(160)", maxLength: 160, nullable: false),
                    BillingCycleNumber = table.Column<int>(type: "int", nullable: false),
                    RequestedDays = table.Column<int>(type: "int", nullable: false),
                    Reason = table.Column<string>(type: "nvarchar(600)", maxLength: 600, nullable: false),
                    Status = table.Column<int>(type: "int", nullable: false),
                    ApprovedDays = table.Column<int>(type: "int", nullable: true),
                    AdminNotes = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true),
                    ReviewedByName = table.Column<string>(type: "nvarchar(160)", maxLength: 160, nullable: true),
                    ReviewedAtUtc = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: true),
                    CreatedAtUtc = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_SubscriptionGraceRequests", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "SubscriptionPayments",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    TenantId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    PlanCode = table.Column<string>(type: "nvarchar(32)", maxLength: 32, nullable: false),
                    PlanNameAr = table.Column<string>(type: "nvarchar(120)", maxLength: 120, nullable: false),
                    DurationDays = table.Column<int>(type: "int", nullable: false),
                    AmountEgp = table.Column<decimal>(type: "decimal(18,2)", precision: 18, scale: 2, nullable: false),
                    PaymentMethod = table.Column<string>(type: "nvarchar(60)", maxLength: 60, nullable: false),
                    ReferenceNumber = table.Column<string>(type: "nvarchar(160)", maxLength: 160, nullable: false),
                    WasEarlyRenewal = table.Column<bool>(type: "bit", nullable: false),
                    PeriodStartsAtUtc = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    PeriodEndsAtUtc = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    PaidByName = table.Column<string>(type: "nvarchar(160)", maxLength: 160, nullable: false),
                    PaidAtUtc = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_SubscriptionPayments", x => x.Id);
                });

            migrationBuilder.CreateIndex(
                name: "IX_SubscriptionGraceRequests_Status",
                table: "SubscriptionGraceRequests",
                column: "Status");

            migrationBuilder.CreateIndex(
                name: "IX_SubscriptionGraceRequests_TenantId_BillingCycleNumber",
                table: "SubscriptionGraceRequests",
                columns: new[] { "TenantId", "BillingCycleNumber" });

            migrationBuilder.CreateIndex(
                name: "IX_SubscriptionPayments_TenantId_PaidAtUtc",
                table: "SubscriptionPayments",
                columns: new[] { "TenantId", "PaidAtUtc" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "SubscriptionGraceRequests");

            migrationBuilder.DropTable(
                name: "SubscriptionPayments");

            migrationBuilder.DropColumn(
                name: "BillingCycleNumber",
                table: "Laboratories");

            migrationBuilder.DropColumn(
                name: "GraceDaysGranted",
                table: "Laboratories");

            migrationBuilder.DropColumn(
                name: "GraceUsedInCurrentCycle",
                table: "Laboratories");

            migrationBuilder.DropColumn(
                name: "IsInGracePeriod",
                table: "Laboratories");

            migrationBuilder.DropColumn(
                name: "QueuedPlanStartsAtUtc",
                table: "Laboratories");

            migrationBuilder.DropColumn(
                name: "SubscriptionPlanCode",
                table: "Laboratories");
        }
    }
}
