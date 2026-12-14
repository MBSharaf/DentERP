using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Denttag.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class ManualWalletPayments : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "PaymentMethod",
                table: "SubscriptionCheckouts",
                type: "nvarchar(20)",
                maxLength: 20,
                nullable: false,
                defaultValue: "");

            migrationBuilder.AddColumn<DateTimeOffset>(
                name: "ReviewedAtUtc",
                table: "SubscriptionCheckouts",
                type: "datetimeoffset",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "ReviewedByName",
                table: "SubscriptionCheckouts",
                type: "nvarchar(160)",
                maxLength: 160,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "SenderPhone",
                table: "SubscriptionCheckouts",
                type: "nvarchar(30)",
                maxLength: 30,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "TransferReference",
                table: "SubscriptionCheckouts",
                type: "nvarchar(60)",
                maxLength: 60,
                nullable: false,
                defaultValue: "");

            // Keep the history of the retired Paymob checkouts, and close any attempt that never completed
            // so it does not sit in the new review queue.
            migrationBuilder.Sql(
                "UPDATE SubscriptionCheckouts SET PaymentMethod = 'Paymob', TransferReference = COALESCE(PaymobTransactionId, '');" +
                " UPDATE SubscriptionCheckouts SET Status = 2, FailureReason = N'Online checkout retired' WHERE Status = 0;");

            migrationBuilder.DropIndex(
                name: "IX_SubscriptionCheckouts_PaymobOrderId",
                table: "SubscriptionCheckouts");

            migrationBuilder.DropColumn(
                name: "PaymobIntentionId",
                table: "SubscriptionCheckouts");

            migrationBuilder.DropColumn(
                name: "PaymobOrderId",
                table: "SubscriptionCheckouts");

            migrationBuilder.DropColumn(
                name: "PaymobTransactionId",
                table: "SubscriptionCheckouts");

            migrationBuilder.CreateIndex(
                name: "IX_SubscriptionCheckouts_Status_CreatedAtUtc",
                table: "SubscriptionCheckouts",
                columns: new[] { "Status", "CreatedAtUtc" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_SubscriptionCheckouts_Status_CreatedAtUtc",
                table: "SubscriptionCheckouts");

            migrationBuilder.DropColumn(
                name: "PaymentMethod",
                table: "SubscriptionCheckouts");

            migrationBuilder.DropColumn(
                name: "ReviewedAtUtc",
                table: "SubscriptionCheckouts");

            migrationBuilder.DropColumn(
                name: "ReviewedByName",
                table: "SubscriptionCheckouts");

            migrationBuilder.DropColumn(
                name: "SenderPhone",
                table: "SubscriptionCheckouts");

            migrationBuilder.DropColumn(
                name: "TransferReference",
                table: "SubscriptionCheckouts");

            migrationBuilder.AddColumn<string>(
                name: "PaymobIntentionId",
                table: "SubscriptionCheckouts",
                type: "nvarchar(120)",
                maxLength: 120,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "PaymobOrderId",
                table: "SubscriptionCheckouts",
                type: "nvarchar(60)",
                maxLength: 60,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "PaymobTransactionId",
                table: "SubscriptionCheckouts",
                type: "nvarchar(60)",
                maxLength: 60,
                nullable: true);

            migrationBuilder.CreateIndex(
                name: "IX_SubscriptionCheckouts_PaymobOrderId",
                table: "SubscriptionCheckouts",
                column: "PaymobOrderId");
        }
    }
}
