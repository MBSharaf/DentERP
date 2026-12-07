using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Denttag.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class ReplaceManualPaymentsWithPaymob : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "PlatformPaymentConfigs");

            migrationBuilder.DropTable(
                name: "SubscriptionPaymentReceipts");

            migrationBuilder.CreateTable(
                name: "SubscriptionCheckouts",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    TenantId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    PlanCode = table.Column<string>(type: "nvarchar(32)", maxLength: 32, nullable: false),
                    PlanNameAr = table.Column<string>(type: "nvarchar(120)", maxLength: 120, nullable: false),
                    DurationDays = table.Column<int>(type: "int", nullable: false),
                    OriginalPriceEgp = table.Column<decimal>(type: "decimal(18,5)", precision: 18, scale: 5, nullable: false),
                    PromoCode = table.Column<string>(type: "nvarchar(40)", maxLength: 40, nullable: true),
                    DiscountEgp = table.Column<decimal>(type: "decimal(18,5)", precision: 18, scale: 5, nullable: false),
                    AmountEgp = table.Column<decimal>(type: "decimal(18,5)", precision: 18, scale: 5, nullable: false),
                    Status = table.Column<int>(type: "int", nullable: false),
                    PaymobIntentionId = table.Column<string>(type: "nvarchar(120)", maxLength: 120, nullable: true),
                    PaymobOrderId = table.Column<string>(type: "nvarchar(60)", maxLength: 60, nullable: true),
                    PaymobTransactionId = table.Column<string>(type: "nvarchar(60)", maxLength: 60, nullable: true),
                    FailureReason = table.Column<string>(type: "nvarchar(400)", maxLength: 400, nullable: true),
                    CreatedByUserId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    CreatedByName = table.Column<string>(type: "nvarchar(160)", maxLength: 160, nullable: false),
                    CreatedAtUtc = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    PaidAtUtc = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_SubscriptionCheckouts", x => x.Id);
                });

            migrationBuilder.CreateIndex(
                name: "IX_SubscriptionCheckouts_PaymobOrderId",
                table: "SubscriptionCheckouts",
                column: "PaymobOrderId");

            migrationBuilder.CreateIndex(
                name: "IX_SubscriptionCheckouts_TenantId_CreatedAtUtc",
                table: "SubscriptionCheckouts",
                columns: new[] { "TenantId", "CreatedAtUtc" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "SubscriptionCheckouts");

            migrationBuilder.CreateTable(
                name: "PlatformPaymentConfigs",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    BankAccountNumber = table.Column<string>(type: "nvarchar(80)", maxLength: 80, nullable: false),
                    BankIban = table.Column<string>(type: "nvarchar(80)", maxLength: 80, nullable: false),
                    BankName = table.Column<string>(type: "nvarchar(160)", maxLength: 160, nullable: false),
                    CompanyNameAr = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                    ConfirmationSlaAr = table.Column<string>(type: "nvarchar(400)", maxLength: 400, nullable: false),
                    InstaPayAccountName = table.Column<string>(type: "nvarchar(160)", maxLength: 160, nullable: false),
                    InstaPayHandle = table.Column<string>(type: "nvarchar(120)", maxLength: 120, nullable: false),
                    SupportWhatsApp = table.Column<string>(type: "nvarchar(40)", maxLength: 40, nullable: false),
                    UpdatedAtUtc = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    VodafoneCashNumber = table.Column<string>(type: "nvarchar(40)", maxLength: 40, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_PlatformPaymentConfigs", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "SubscriptionPaymentReceipts",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    CreatedAtUtc = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    DiscountAmountEgp = table.Column<decimal>(type: "decimal(18,2)", precision: 18, scale: 2, nullable: false),
                    DurationDays = table.Column<int>(type: "int", nullable: false),
                    FinalAmountEgp = table.Column<decimal>(type: "decimal(18,2)", precision: 18, scale: 2, nullable: false),
                    LabNameAr = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                    Notes = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true),
                    OriginalPriceEgp = table.Column<decimal>(type: "decimal(18,2)", precision: 18, scale: 2, nullable: false),
                    PaymentMethod = table.Column<string>(type: "nvarchar(60)", maxLength: 60, nullable: false),
                    PlanCode = table.Column<string>(type: "nvarchar(32)", maxLength: 32, nullable: false),
                    PlanNameAr = table.Column<string>(type: "nvarchar(120)", maxLength: 120, nullable: false),
                    PromoCode = table.Column<string>(type: "nvarchar(40)", maxLength: 40, nullable: true),
                    ReceiptContentType = table.Column<string>(type: "nvarchar(120)", maxLength: 120, nullable: true),
                    ReceiptFileName = table.Column<string>(type: "nvarchar(260)", maxLength: 260, nullable: true),
                    ReceiptStorageKey = table.Column<string>(type: "nvarchar(320)", maxLength: 320, nullable: true),
                    ReviewNotes = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true),
                    ReviewedAtUtc = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: true),
                    ReviewedByName = table.Column<string>(type: "nvarchar(160)", maxLength: 160, nullable: true),
                    Status = table.Column<int>(type: "int", nullable: false),
                    SubmittedByName = table.Column<string>(type: "nvarchar(160)", maxLength: 160, nullable: false),
                    SubmittedByUserId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    TenantId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    TransferReference = table.Column<string>(type: "nvarchar(160)", maxLength: 160, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_SubscriptionPaymentReceipts", x => x.Id);
                });

            migrationBuilder.CreateIndex(
                name: "IX_SubscriptionPaymentReceipts_Status_CreatedAtUtc",
                table: "SubscriptionPaymentReceipts",
                columns: new[] { "Status", "CreatedAtUtc" });

            migrationBuilder.CreateIndex(
                name: "IX_SubscriptionPaymentReceipts_TenantId",
                table: "SubscriptionPaymentReceipts",
                column: "TenantId");
        }
    }
}
