using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Denttag.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class AddPerformanceIndexes : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateIndex(
                name: "IX_Payments_TenantId_IsReversed_PaymentDateUtc",
                table: "Payments",
                columns: new[] { "TenantId", "IsReversed", "PaymentDateUtc" });

            migrationBuilder.CreateIndex(
                name: "IX_OutsourcingRequests_TenantId_CreatedAtUtc",
                table: "OutsourcingRequests",
                columns: new[] { "TenantId", "CreatedAtUtc" });

            migrationBuilder.CreateIndex(
                name: "IX_OutsourcingRequests_TenantId_Status_ExpectedDeliveryDateUtc",
                table: "OutsourcingRequests",
                columns: new[] { "TenantId", "Status", "ExpectedDeliveryDateUtc" });

            migrationBuilder.CreateIndex(
                name: "IX_MaterialPurchases_TenantId_BalanceDue",
                table: "MaterialPurchases",
                columns: new[] { "TenantId", "BalanceDue" });

            migrationBuilder.CreateIndex(
                name: "IX_MaterialPurchases_TenantId_PurchaseDateUtc",
                table: "MaterialPurchases",
                columns: new[] { "TenantId", "PurchaseDateUtc" });

            migrationBuilder.CreateIndex(
                name: "IX_Invoices_TenantId_Status_BalanceDue",
                table: "Invoices",
                columns: new[] { "TenantId", "Status", "BalanceDue" });

            migrationBuilder.CreateIndex(
                name: "IX_Invoices_TenantId_Status_IssueDateUtc",
                table: "Invoices",
                columns: new[] { "TenantId", "Status", "IssueDateUtc" });

            migrationBuilder.CreateIndex(
                name: "IX_InventoryItems_TenantId_IsActive_QuantityOnHand",
                table: "InventoryItems",
                columns: new[] { "TenantId", "IsActive", "QuantityOnHand" });

            migrationBuilder.CreateIndex(
                name: "IX_DentalCases_TenantId_Status_CreatedAtUtc",
                table: "DentalCases",
                columns: new[] { "TenantId", "Status", "CreatedAtUtc" });

            migrationBuilder.CreateIndex(
                name: "IX_CaseDesigns_TenantId_CaseId_Direction_IsSentToDoctor_Status",
                table: "CaseDesigns",
                columns: new[] { "TenantId", "CaseId", "Direction", "IsSentToDoctor", "Status" });

            migrationBuilder.CreateIndex(
                name: "IX_CaseDesigns_TenantId_Direction_Status_SentToDoctorAtUtc",
                table: "CaseDesigns",
                columns: new[] { "TenantId", "Direction", "Status", "SentToDoctorAtUtc" });

            migrationBuilder.CreateIndex(
                name: "IX_AppNotifications_TenantId_Category_CreatedAtUtc",
                table: "AppNotifications",
                columns: new[] { "TenantId", "Category", "CreatedAtUtc" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_Payments_TenantId_IsReversed_PaymentDateUtc",
                table: "Payments");

            migrationBuilder.DropIndex(
                name: "IX_OutsourcingRequests_TenantId_CreatedAtUtc",
                table: "OutsourcingRequests");

            migrationBuilder.DropIndex(
                name: "IX_OutsourcingRequests_TenantId_Status_ExpectedDeliveryDateUtc",
                table: "OutsourcingRequests");

            migrationBuilder.DropIndex(
                name: "IX_MaterialPurchases_TenantId_BalanceDue",
                table: "MaterialPurchases");

            migrationBuilder.DropIndex(
                name: "IX_MaterialPurchases_TenantId_PurchaseDateUtc",
                table: "MaterialPurchases");

            migrationBuilder.DropIndex(
                name: "IX_Invoices_TenantId_Status_BalanceDue",
                table: "Invoices");

            migrationBuilder.DropIndex(
                name: "IX_Invoices_TenantId_Status_IssueDateUtc",
                table: "Invoices");

            migrationBuilder.DropIndex(
                name: "IX_InventoryItems_TenantId_IsActive_QuantityOnHand",
                table: "InventoryItems");

            migrationBuilder.DropIndex(
                name: "IX_DentalCases_TenantId_Status_CreatedAtUtc",
                table: "DentalCases");

            migrationBuilder.DropIndex(
                name: "IX_CaseDesigns_TenantId_CaseId_Direction_IsSentToDoctor_Status",
                table: "CaseDesigns");

            migrationBuilder.DropIndex(
                name: "IX_CaseDesigns_TenantId_Direction_Status_SentToDoctorAtUtc",
                table: "CaseDesigns");

            migrationBuilder.DropIndex(
                name: "IX_AppNotifications_TenantId_Category_CreatedAtUtc",
                table: "AppNotifications");
        }
    }
}
