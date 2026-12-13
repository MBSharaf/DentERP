using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Denttag.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class ExpenseReversalAndPeriodLock : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<DateTimeOffset>(
                name: "BooksLockedAtUtc",
                table: "Laboratories",
                type: "datetimeoffset",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "BooksLockedByName",
                table: "Laboratories",
                type: "nvarchar(200)",
                maxLength: 200,
                nullable: true);

            migrationBuilder.AddColumn<DateOnly>(
                name: "BooksLockedThroughDate",
                table: "Laboratories",
                type: "date",
                nullable: true);

            migrationBuilder.AddColumn<bool>(
                name: "IsReversed",
                table: "Expenses",
                type: "bit",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<string>(
                name: "ReversalReason",
                table: "Expenses",
                type: "nvarchar(300)",
                maxLength: 300,
                nullable: true);

            migrationBuilder.AddColumn<DateTimeOffset>(
                name: "ReversedAtUtc",
                table: "Expenses",
                type: "datetimeoffset",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "ReversedByName",
                table: "Expenses",
                type: "nvarchar(200)",
                maxLength: 200,
                nullable: true);

            // Expenses deleted before this change already have a reversing journal entry. Show them
            // again, marked reversed, so the list matches the books.
            migrationBuilder.Sql("""
                UPDATE Expenses
                SET IsReversed = 1, ReversedAtUtc = DeletedAtUtc, IsDeleted = 0, DeletedAtUtc = NULL
                WHERE IsDeleted = 1;
                """);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql("""
                UPDATE Expenses
                SET IsDeleted = 1, DeletedAtUtc = ReversedAtUtc
                WHERE IsReversed = 1;
                """);

            migrationBuilder.DropColumn(
                name: "BooksLockedAtUtc",
                table: "Laboratories");

            migrationBuilder.DropColumn(
                name: "BooksLockedByName",
                table: "Laboratories");

            migrationBuilder.DropColumn(
                name: "BooksLockedThroughDate",
                table: "Laboratories");

            migrationBuilder.DropColumn(
                name: "IsReversed",
                table: "Expenses");

            migrationBuilder.DropColumn(
                name: "ReversalReason",
                table: "Expenses");

            migrationBuilder.DropColumn(
                name: "ReversedAtUtc",
                table: "Expenses");

            migrationBuilder.DropColumn(
                name: "ReversedByName",
                table: "Expenses");
        }
    }
}
