using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Denttag.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class AddCaseTryInLifecycle : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<bool>(
                name: "HasTryIn",
                table: "DentalCases",
                type: "bit",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<int>(
                name: "TryInCount",
                table: "DentalCases",
                type: "int",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddColumn<string>(
                name: "TryInNotes",
                table: "DentalCases",
                type: "nvarchar(max)",
                nullable: true);

            migrationBuilder.AddColumn<DateTimeOffset>(
                name: "TryInReturnedAtUtc",
                table: "DentalCases",
                type: "datetimeoffset",
                nullable: true);

            migrationBuilder.AddColumn<DateTimeOffset>(
                name: "TryInSentAtUtc",
                table: "DentalCases",
                type: "datetimeoffset",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "TryInStatus",
                table: "DentalCases",
                type: "int",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.CreateTable(
                name: "CaseTryInLogs",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    TenantId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    CaseId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    AttemptNumber = table.Column<int>(type: "int", nullable: false),
                    SentAtUtc = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    ReturnedAtUtc = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: true),
                    ApprovedAfterTryIn = table.Column<bool>(type: "bit", nullable: false),
                    SentByName = table.Column<string>(type: "nvarchar(160)", maxLength: 160, nullable: false),
                    ReturnedByName = table.Column<string>(type: "nvarchar(160)", maxLength: 160, nullable: true),
                    DoctorFeedback = table.Column<string>(type: "nvarchar(1000)", maxLength: 1000, nullable: true),
                    Notes = table.Column<string>(type: "nvarchar(1000)", maxLength: 1000, nullable: true),
                    CreatedAtUtc = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    RowVersion = table.Column<byte[]>(type: "rowversion", rowVersion: true, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_CaseTryInLogs", x => x.Id);
                    table.ForeignKey(
                        name: "FK_CaseTryInLogs_DentalCases_CaseId",
                        column: x => x.CaseId,
                        principalTable: "DentalCases",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_CaseTryInLogs_CaseId",
                table: "CaseTryInLogs",
                column: "CaseId");

            migrationBuilder.CreateIndex(
                name: "IX_CaseTryInLogs_TenantId_CaseId_AttemptNumber",
                table: "CaseTryInLogs",
                columns: new[] { "TenantId", "CaseId", "AttemptNumber" });

            migrationBuilder.CreateIndex(
                name: "IX_CaseTryInLogs_TenantId_SentAtUtc",
                table: "CaseTryInLogs",
                columns: new[] { "TenantId", "SentAtUtc" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "CaseTryInLogs");

            migrationBuilder.DropColumn(
                name: "HasTryIn",
                table: "DentalCases");

            migrationBuilder.DropColumn(
                name: "TryInCount",
                table: "DentalCases");

            migrationBuilder.DropColumn(
                name: "TryInNotes",
                table: "DentalCases");

            migrationBuilder.DropColumn(
                name: "TryInReturnedAtUtc",
                table: "DentalCases");

            migrationBuilder.DropColumn(
                name: "TryInSentAtUtc",
                table: "DentalCases");

            migrationBuilder.DropColumn(
                name: "TryInStatus",
                table: "DentalCases");
        }
    }
}
