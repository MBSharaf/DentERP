using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Denttag.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class RemoveTaxAndVat : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            // Tax was removed from the product. Drop the VAT Payable account (2100) from
            // existing labs' charts, but only where no journal line ever used it.
            migrationBuilder.Sql(@"
DELETE a FROM LedgerAccounts a
WHERE a.Code = '2100'
  AND NOT EXISTS (SELECT 1 FROM JournalLines l WHERE l.LedgerAccountId = a.Id);");

            migrationBuilder.DropColumn(
                name: "DefaultVatRate",
                table: "Laboratories");

            migrationBuilder.DropColumn(
                name: "TaxRegistrationNumber",
                table: "Laboratories");

            migrationBuilder.DropColumn(
                name: "VatAmount",
                table: "Invoices");

            migrationBuilder.DropColumn(
                name: "VatRate",
                table: "Invoices");

            migrationBuilder.DropColumn(
                name: "VatAmount",
                table: "InvoiceLines");

            migrationBuilder.DropColumn(
                name: "VatRate",
                table: "InvoiceLines");

            migrationBuilder.DropColumn(
                name: "TaxRegistrationNumber",
                table: "Doctors");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<decimal>(
                name: "DefaultVatRate",
                table: "Laboratories",
                type: "decimal(5,2)",
                precision: 5,
                scale: 2,
                nullable: false,
                defaultValue: 0m);

            migrationBuilder.AddColumn<string>(
                name: "TaxRegistrationNumber",
                table: "Laboratories",
                type: "nvarchar(max)",
                nullable: true);

            migrationBuilder.AddColumn<decimal>(
                name: "VatAmount",
                table: "Invoices",
                type: "decimal(18,5)",
                precision: 18,
                scale: 5,
                nullable: false,
                defaultValue: 0m);

            migrationBuilder.AddColumn<decimal>(
                name: "VatRate",
                table: "Invoices",
                type: "decimal(5,2)",
                precision: 5,
                scale: 2,
                nullable: false,
                defaultValue: 0m);

            migrationBuilder.AddColumn<decimal>(
                name: "VatAmount",
                table: "InvoiceLines",
                type: "decimal(18,5)",
                precision: 18,
                scale: 5,
                nullable: false,
                defaultValue: 0m);

            migrationBuilder.AddColumn<decimal>(
                name: "VatRate",
                table: "InvoiceLines",
                type: "decimal(5,2)",
                precision: 5,
                scale: 2,
                nullable: false,
                defaultValue: 0m);

            migrationBuilder.AddColumn<string>(
                name: "TaxRegistrationNumber",
                table: "Doctors",
                type: "nvarchar(max)",
                nullable: true);
        }
    }
}
