using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace DentERP.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class AddLabApproval : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "ApprovalNotes",
                table: "Laboratories",
                type: "nvarchar(1000)",
                maxLength: 1000,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "ApprovalRejectionReason",
                table: "Laboratories",
                type: "nvarchar(1000)",
                maxLength: 1000,
                nullable: true);

            migrationBuilder.AddColumn<DateTimeOffset>(
                name: "ApprovalReviewedAtUtc",
                table: "Laboratories",
                type: "datetimeoffset",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "ApprovalReviewedByName",
                table: "Laboratories",
                type: "nvarchar(200)",
                maxLength: 200,
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "ApprovalStatus",
                table: "Laboratories",
                type: "int",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.CreateIndex(
                name: "IX_Laboratories_ApprovalStatus_CreatedAtUtc",
                table: "Laboratories",
                columns: new[] { "ApprovalStatus", "CreatedAtUtc" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_Laboratories_ApprovalStatus_CreatedAtUtc",
                table: "Laboratories");

            migrationBuilder.DropColumn(
                name: "ApprovalNotes",
                table: "Laboratories");

            migrationBuilder.DropColumn(
                name: "ApprovalRejectionReason",
                table: "Laboratories");

            migrationBuilder.DropColumn(
                name: "ApprovalReviewedAtUtc",
                table: "Laboratories");

            migrationBuilder.DropColumn(
                name: "ApprovalReviewedByName",
                table: "Laboratories");

            migrationBuilder.DropColumn(
                name: "ApprovalStatus",
                table: "Laboratories");
        }
    }
}
