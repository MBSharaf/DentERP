using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Denttag.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class AddCommissionsPasswordResetErrorsAndScaleIndexes : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_DentalCases_TenantId_Status_DueDateUtc",
                table: "DentalCases");

            migrationBuilder.DropIndex(
                name: "IX_CaseStages_TenantId_AssignedTechnicianId",
                table: "CaseStages");

            migrationBuilder.AddColumn<bool>(
                name: "IsEmailVerified",
                table: "Laboratories",
                type: "bit",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<bool>(
                name: "IsPhoneVerified",
                table: "Laboratories",
                type: "bit",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<string>(
                name: "NormalizedPhonePrimary",
                table: "Laboratories",
                type: "nvarchar(32)",
                maxLength: 32,
                nullable: true);

            migrationBuilder.AddColumn<DateTimeOffset>(
                name: "TermsAcceptedAtUtc",
                table: "Laboratories",
                type: "datetimeoffset",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "TermsVersion",
                table: "Laboratories",
                type: "nvarchar(32)",
                maxLength: 32,
                nullable: true);

            migrationBuilder.CreateTable(
                name: "PasswordResetRequests",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    UserId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    TenantId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    UserFullName = table.Column<string>(type: "nvarchar(160)", maxLength: 160, nullable: false),
                    UserRole = table.Column<string>(type: "nvarchar(40)", maxLength: 40, nullable: false),
                    Email = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                    RequestedPhone = table.Column<string>(type: "nvarchar(40)", maxLength: 40, nullable: false),
                    CodeHash = table.Column<string>(type: "nvarchar(128)", maxLength: 128, nullable: true),
                    Status = table.Column<int>(type: "int", nullable: false),
                    FailedAttempts = table.Column<int>(type: "int", nullable: false),
                    IssuedByUserId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    IssuedByName = table.Column<string>(type: "nvarchar(160)", maxLength: 160, nullable: true),
                    IssuedAtUtc = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: true),
                    ExpiresAtUtc = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    CompletedAtUtc = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: true),
                    RequestedIp = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: true),
                    CreatedAtUtc = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_PasswordResetRequests", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "SystemErrorLogs",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    CorrelationId = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: false),
                    Path = table.Column<string>(type: "nvarchar(320)", maxLength: 320, nullable: false),
                    Method = table.Column<string>(type: "nvarchar(16)", maxLength: 16, nullable: false),
                    StatusCode = table.Column<int>(type: "int", nullable: false),
                    TenantId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    UserId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    UserEmail = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: true),
                    ExceptionType = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                    Message = table.Column<string>(type: "nvarchar(1000)", maxLength: 1000, nullable: false),
                    StackTrace = table.Column<string>(type: "nvarchar(4000)", maxLength: 4000, nullable: true),
                    IpAddress = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: true),
                    CreatedAtUtc = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_SystemErrorLogs", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "TechnicianCompensationProfiles",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    TenantId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    TechnicianUserId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    PayModel = table.Column<int>(type: "int", nullable: false),
                    BaseMonthlySalary = table.Column<decimal>(type: "decimal(18,5)", precision: 18, scale: 5, nullable: false),
                    DefaultRatePerUnit = table.Column<decimal>(type: "decimal(18,5)", precision: 18, scale: 5, nullable: false),
                    ServiceRatesJson = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    RemakePenaltyModel = table.Column<int>(type: "int", nullable: false),
                    RemakePenaltyValue = table.Column<decimal>(type: "decimal(18,5)", precision: 18, scale: 5, nullable: false),
                    Notes = table.Column<string>(type: "nvarchar(400)", maxLength: 400, nullable: true),
                    CreatedAtUtc = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    RowVersion = table.Column<byte[]>(type: "rowversion", rowVersion: true, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_TechnicianCompensationProfiles", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "TechnicianPayrollSettlements",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    TenantId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    TechnicianUserId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    TechnicianNameSnapshot = table.Column<string>(type: "nvarchar(160)", maxLength: 160, nullable: false),
                    PeriodStartUtc = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    PeriodEndUtc = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    TotalCases = table.Column<int>(type: "int", nullable: false),
                    TotalUnits = table.Column<int>(type: "int", nullable: false),
                    RemakesCaused = table.Column<int>(type: "int", nullable: false),
                    QualityRatePercent = table.Column<decimal>(type: "decimal(18,5)", precision: 18, scale: 5, nullable: false),
                    BaseSalaryAmount = table.Column<decimal>(type: "decimal(18,5)", precision: 18, scale: 5, nullable: false),
                    GrossCommissionAmount = table.Column<decimal>(type: "decimal(18,5)", precision: 18, scale: 5, nullable: false),
                    RemakeDeductionAmount = table.Column<decimal>(type: "decimal(18,5)", precision: 18, scale: 5, nullable: false),
                    NetPayoutAmount = table.Column<decimal>(type: "decimal(18,5)", precision: 18, scale: 5, nullable: false),
                    ExpenseId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    PostedByUserId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    PostedByName = table.Column<string>(type: "nvarchar(160)", maxLength: 160, nullable: false),
                    PostedAtUtc = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    Notes = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true),
                    CreatedAtUtc = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    RowVersion = table.Column<byte[]>(type: "rowversion", rowVersion: true, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_TechnicianPayrollSettlements", x => x.Id);
                });

            migrationBuilder.CreateIndex(
                name: "IX_Laboratories_NormalizedPhonePrimary",
                table: "Laboratories",
                column: "NormalizedPhonePrimary",
                unique: true,
                filter: "[NormalizedPhonePrimary] IS NOT NULL AND [NormalizedPhonePrimary] <> ''");

            migrationBuilder.CreateIndex(
                name: "IX_Laboratories_SubscriptionStatus_SubscriptionEndsAtUtc",
                table: "Laboratories",
                columns: new[] { "SubscriptionStatus", "SubscriptionEndsAtUtc" });

            migrationBuilder.CreateIndex(
                name: "IX_DentalCases_TenantId_IsDeleted_CreatedAtUtc",
                table: "DentalCases",
                columns: new[] { "TenantId", "IsDeleted", "CreatedAtUtc" });

            migrationBuilder.CreateIndex(
                name: "IX_DentalCases_TenantId_IsDeleted_Status_DueDateUtc",
                table: "DentalCases",
                columns: new[] { "TenantId", "IsDeleted", "Status", "DueDateUtc" });

            migrationBuilder.CreateIndex(
                name: "IX_DentalCases_TenantId_ParentCaseId",
                table: "DentalCases",
                columns: new[] { "TenantId", "ParentCaseId" });

            migrationBuilder.CreateIndex(
                name: "IX_CaseStages_TenantId_AssignedTechnicianId_Status_CompletedAtUtc",
                table: "CaseStages",
                columns: new[] { "TenantId", "AssignedTechnicianId", "Status", "CompletedAtUtc" });

            migrationBuilder.CreateIndex(
                name: "IX_PasswordResetRequests_Email_Status_ExpiresAtUtc",
                table: "PasswordResetRequests",
                columns: new[] { "Email", "Status", "ExpiresAtUtc" });

            migrationBuilder.CreateIndex(
                name: "IX_PasswordResetRequests_TenantId_Status_CreatedAtUtc",
                table: "PasswordResetRequests",
                columns: new[] { "TenantId", "Status", "CreatedAtUtc" });

            migrationBuilder.CreateIndex(
                name: "IX_SystemErrorLogs_CorrelationId",
                table: "SystemErrorLogs",
                column: "CorrelationId");

            migrationBuilder.CreateIndex(
                name: "IX_SystemErrorLogs_CreatedAtUtc",
                table: "SystemErrorLogs",
                column: "CreatedAtUtc");

            migrationBuilder.CreateIndex(
                name: "IX_TechnicianCompensationProfiles_TenantId_TechnicianUserId",
                table: "TechnicianCompensationProfiles",
                columns: new[] { "TenantId", "TechnicianUserId" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_TechnicianPayrollSettlements_TenantId_TechnicianUserId_PeriodStartUtc_PeriodEndUtc",
                table: "TechnicianPayrollSettlements",
                columns: new[] { "TenantId", "TechnicianUserId", "PeriodStartUtc", "PeriodEndUtc" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "PasswordResetRequests");

            migrationBuilder.DropTable(
                name: "SystemErrorLogs");

            migrationBuilder.DropTable(
                name: "TechnicianCompensationProfiles");

            migrationBuilder.DropTable(
                name: "TechnicianPayrollSettlements");

            migrationBuilder.DropIndex(
                name: "IX_Laboratories_NormalizedPhonePrimary",
                table: "Laboratories");

            migrationBuilder.DropIndex(
                name: "IX_Laboratories_SubscriptionStatus_SubscriptionEndsAtUtc",
                table: "Laboratories");

            migrationBuilder.DropIndex(
                name: "IX_DentalCases_TenantId_IsDeleted_CreatedAtUtc",
                table: "DentalCases");

            migrationBuilder.DropIndex(
                name: "IX_DentalCases_TenantId_IsDeleted_Status_DueDateUtc",
                table: "DentalCases");

            migrationBuilder.DropIndex(
                name: "IX_DentalCases_TenantId_ParentCaseId",
                table: "DentalCases");

            migrationBuilder.DropIndex(
                name: "IX_CaseStages_TenantId_AssignedTechnicianId_Status_CompletedAtUtc",
                table: "CaseStages");

            migrationBuilder.DropColumn(
                name: "IsEmailVerified",
                table: "Laboratories");

            migrationBuilder.DropColumn(
                name: "IsPhoneVerified",
                table: "Laboratories");

            migrationBuilder.DropColumn(
                name: "NormalizedPhonePrimary",
                table: "Laboratories");

            migrationBuilder.DropColumn(
                name: "TermsAcceptedAtUtc",
                table: "Laboratories");

            migrationBuilder.DropColumn(
                name: "TermsVersion",
                table: "Laboratories");

            migrationBuilder.CreateIndex(
                name: "IX_DentalCases_TenantId_Status_DueDateUtc",
                table: "DentalCases",
                columns: new[] { "TenantId", "Status", "DueDateUtc" });

            migrationBuilder.CreateIndex(
                name: "IX_CaseStages_TenantId_AssignedTechnicianId",
                table: "CaseStages",
                columns: new[] { "TenantId", "AssignedTechnicianId" });
        }
    }
}
