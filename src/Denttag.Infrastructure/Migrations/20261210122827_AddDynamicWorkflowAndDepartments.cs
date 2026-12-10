using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Denttag.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class AddDynamicWorkflowAndDepartments : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_CaseStages_TenantId_CaseId_Stage",
                table: "CaseStages");

            migrationBuilder.AddColumn<string>(
                name: "Code",
                table: "LabServices",
                type: "nvarchar(48)",
                maxLength: 48,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "Description",
                table: "LabServices",
                type: "nvarchar(500)",
                maxLength: 500,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "Material",
                table: "LabServices",
                type: "nvarchar(100)",
                maxLength: 100,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "NameFr",
                table: "LabServices",
                type: "nvarchar(160)",
                maxLength: 160,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "RequiredDepartmentsCsv",
                table: "LabServices",
                type: "nvarchar(300)",
                maxLength: 300,
                nullable: true);

            migrationBuilder.AddColumn<bool>(
                name: "RequiresDoctorApproval",
                table: "LabServices",
                type: "bit",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<Guid>(
                name: "WorkflowTemplateId",
                table: "LabServices",
                type: "uniqueidentifier",
                nullable: true);

            migrationBuilder.AddColumn<Guid>(
                name: "CurrentDepartmentId",
                table: "DentalCases",
                type: "uniqueidentifier",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "CurrentDepartmentName",
                table: "DentalCases",
                type: "nvarchar(160)",
                maxLength: 160,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "CurrentStageCode",
                table: "DentalCases",
                type: "nvarchar(64)",
                maxLength: 64,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "CurrentStageNameAr",
                table: "DentalCases",
                type: "nvarchar(160)",
                maxLength: 160,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "CurrentStageNameEn",
                table: "DentalCases",
                type: "nvarchar(160)",
                maxLength: 160,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "HoldReason",
                table: "DentalCases",
                type: "nvarchar(500)",
                maxLength: 500,
                nullable: true);

            migrationBuilder.AddColumn<bool>(
                name: "IsOnHold",
                table: "DentalCases",
                type: "bit",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<string>(
                name: "WorkflowSnapshotJson",
                table: "DentalCases",
                type: "nvarchar(max)",
                nullable: true);

            migrationBuilder.AddColumn<Guid>(
                name: "WorkflowTemplateId",
                table: "DentalCases",
                type: "uniqueidentifier",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "WorkflowTemplateNameSnapshot",
                table: "DentalCases",
                type: "nvarchar(180)",
                maxLength: 180,
                nullable: true);

            migrationBuilder.AddColumn<bool>(
                name: "AllowReturnToPrevious",
                table: "CaseStages",
                type: "bit",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<string>(
                name: "AllowedNextStageCodesJson",
                table: "CaseStages",
                type: "nvarchar(max)",
                nullable: false,
                defaultValue: "");

            migrationBuilder.AddColumn<DateTimeOffset>(
                name: "ApprovedAtUtc",
                table: "CaseStages",
                type: "datetimeoffset",
                nullable: true);

            migrationBuilder.AddColumn<Guid>(
                name: "ApprovedByManagerId",
                table: "CaseStages",
                type: "uniqueidentifier",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "ApprovedByManagerName",
                table: "CaseStages",
                type: "nvarchar(160)",
                maxLength: 160,
                nullable: true);

            migrationBuilder.AddColumn<Guid>(
                name: "DepartmentId",
                table: "CaseStages",
                type: "uniqueidentifier",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "DepartmentName",
                table: "CaseStages",
                type: "nvarchar(160)",
                maxLength: 160,
                nullable: true);

            migrationBuilder.AddColumn<decimal>(
                name: "EstimatedHours",
                table: "CaseStages",
                type: "decimal(18,5)",
                precision: 18,
                scale: 5,
                nullable: false,
                defaultValue: 0m);

            migrationBuilder.AddColumn<string>(
                name: "HoldReason",
                table: "CaseStages",
                type: "nvarchar(500)",
                maxLength: 500,
                nullable: true);

            migrationBuilder.AddColumn<bool>(
                name: "IsMandatory",
                table: "CaseStages",
                type: "bit",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<bool>(
                name: "IsOnHold",
                table: "CaseStages",
                type: "bit",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<bool>(
                name: "IsPaused",
                table: "CaseStages",
                type: "bit",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<DateTimeOffset>(
                name: "PausedAtUtc",
                table: "CaseStages",
                type: "datetimeoffset",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "ProblemDescription",
                table: "CaseStages",
                type: "nvarchar(1000)",
                maxLength: 1000,
                nullable: true);

            migrationBuilder.AddColumn<bool>(
                name: "ProblemReported",
                table: "CaseStages",
                type: "bit",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<bool>(
                name: "RequiresDoctorApproval",
                table: "CaseStages",
                type: "bit",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<bool>(
                name: "RequiresManagerApproval",
                table: "CaseStages",
                type: "bit",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<string>(
                name: "StageCode",
                table: "CaseStages",
                type: "nvarchar(64)",
                maxLength: 64,
                nullable: false,
                defaultValue: "");

            migrationBuilder.AddColumn<string>(
                name: "StageNameAr",
                table: "CaseStages",
                type: "nvarchar(160)",
                maxLength: 160,
                nullable: false,
                defaultValue: "");

            migrationBuilder.AddColumn<string>(
                name: "StageNameEn",
                table: "CaseStages",
                type: "nvarchar(160)",
                maxLength: 160,
                nullable: false,
                defaultValue: "");

            migrationBuilder.AddColumn<string>(
                name: "StageNameFr",
                table: "CaseStages",
                type: "nvarchar(160)",
                maxLength: 160,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "MaterialSnapshot",
                table: "CaseItems",
                type: "nvarchar(100)",
                maxLength: 100,
                nullable: true);

            migrationBuilder.CreateTable(
                name: "CaseStageActionLogs",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    TenantId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    CaseId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    CaseStageId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    ActionType = table.Column<int>(type: "int", nullable: false),
                    FromStageCode = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: true),
                    FromStageName = table.Column<string>(type: "nvarchar(160)", maxLength: 160, nullable: true),
                    ToStageCode = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: true),
                    ToStageName = table.Column<string>(type: "nvarchar(160)", maxLength: 160, nullable: true),
                    FromStatus = table.Column<int>(type: "int", nullable: false),
                    ToStatus = table.Column<int>(type: "int", nullable: false),
                    Reason = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true),
                    Notes = table.Column<string>(type: "nvarchar(1000)", maxLength: 1000, nullable: true),
                    ActorUserId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    ActorName = table.Column<string>(type: "nvarchar(160)", maxLength: 160, nullable: false),
                    CreatedAtUtc = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    RowVersion = table.Column<byte[]>(type: "rowversion", rowVersion: true, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_CaseStageActionLogs", x => x.Id);
                    table.ForeignKey(
                        name: "FK_CaseStageActionLogs_CaseStages_CaseStageId",
                        column: x => x.CaseStageId,
                        principalTable: "CaseStages",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_CaseStageActionLogs_DentalCases_CaseId",
                        column: x => x.CaseId,
                        principalTable: "DentalCases",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "LabDepartments",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    TenantId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    Code = table.Column<string>(type: "nvarchar(48)", maxLength: 48, nullable: false),
                    NameAr = table.Column<string>(type: "nvarchar(160)", maxLength: 160, nullable: false),
                    NameEn = table.Column<string>(type: "nvarchar(160)", maxLength: 160, nullable: false),
                    NameFr = table.Column<string>(type: "nvarchar(160)", maxLength: 160, nullable: true),
                    Description = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true),
                    ColorHex = table.Column<string>(type: "nvarchar(24)", maxLength: 24, nullable: false),
                    IconName = table.Column<string>(type: "nvarchar(48)", maxLength: 48, nullable: false),
                    ManagerUserId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    ManagerNameSnapshot = table.Column<string>(type: "nvarchar(160)", maxLength: 160, nullable: true),
                    DefaultPermissionsJson = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    IsActive = table.Column<bool>(type: "bit", nullable: false),
                    SortOrder = table.Column<int>(type: "int", nullable: false),
                    IsDeleted = table.Column<bool>(type: "bit", nullable: false),
                    DeletedAtUtc = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: true),
                    CreatedAtUtc = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    RowVersion = table.Column<byte[]>(type: "rowversion", rowVersion: true, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_LabDepartments", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "WorkflowTemplates",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    TenantId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    Code = table.Column<string>(type: "nvarchar(48)", maxLength: 48, nullable: false),
                    NameAr = table.Column<string>(type: "nvarchar(180)", maxLength: 180, nullable: false),
                    NameEn = table.Column<string>(type: "nvarchar(180)", maxLength: 180, nullable: false),
                    NameFr = table.Column<string>(type: "nvarchar(180)", maxLength: 180, nullable: true),
                    Description = table.Column<string>(type: "nvarchar(600)", maxLength: 600, nullable: true),
                    IsDefault = table.Column<bool>(type: "bit", nullable: false),
                    IsActive = table.Column<bool>(type: "bit", nullable: false),
                    Version = table.Column<int>(type: "int", nullable: false),
                    IsDeleted = table.Column<bool>(type: "bit", nullable: false),
                    DeletedAtUtc = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: true),
                    CreatedAtUtc = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    RowVersion = table.Column<byte[]>(type: "rowversion", rowVersion: true, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_WorkflowTemplates", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "DepartmentMembers",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    TenantId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    DepartmentId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    UserId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    UserFullNameSnapshot = table.Column<string>(type: "nvarchar(160)", maxLength: 160, nullable: false),
                    RoleInDepartment = table.Column<string>(type: "nvarchar(48)", maxLength: 48, nullable: false),
                    PermissionsJson = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    IsActive = table.Column<bool>(type: "bit", nullable: false),
                    CreatedAtUtc = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    RowVersion = table.Column<byte[]>(type: "rowversion", rowVersion: true, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_DepartmentMembers", x => x.Id);
                    table.ForeignKey(
                        name: "FK_DepartmentMembers_LabDepartments_DepartmentId",
                        column: x => x.DepartmentId,
                        principalTable: "LabDepartments",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "WorkflowTemplateStages",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    TenantId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    WorkflowTemplateId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    Code = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: false),
                    NameAr = table.Column<string>(type: "nvarchar(160)", maxLength: 160, nullable: false),
                    NameEn = table.Column<string>(type: "nvarchar(160)", maxLength: 160, nullable: false),
                    NameFr = table.Column<string>(type: "nvarchar(160)", maxLength: 160, nullable: true),
                    SortOrder = table.Column<int>(type: "int", nullable: false),
                    DepartmentId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    DepartmentNameSnapshot = table.Column<string>(type: "nvarchar(160)", maxLength: 160, nullable: true),
                    MappedLegacyStage = table.Column<int>(type: "int", nullable: false),
                    DefaultAssigneeUserId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    DefaultAssigneeName = table.Column<string>(type: "nvarchar(160)", maxLength: 160, nullable: true),
                    DefaultAssigneeRole = table.Column<string>(type: "nvarchar(48)", maxLength: 48, nullable: true),
                    EstimatedHours = table.Column<decimal>(type: "decimal(18,5)", precision: 18, scale: 5, nullable: false),
                    IsMandatory = table.Column<bool>(type: "bit", nullable: false),
                    RequiresManagerApproval = table.Column<bool>(type: "bit", nullable: false),
                    RequiresDoctorApproval = table.Column<bool>(type: "bit", nullable: false),
                    AllowReturnToPrevious = table.Column<bool>(type: "bit", nullable: false),
                    AllowedNextStageCodesJson = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    CreatedAtUtc = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    RowVersion = table.Column<byte[]>(type: "rowversion", rowVersion: true, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_WorkflowTemplateStages", x => x.Id);
                    table.ForeignKey(
                        name: "FK_WorkflowTemplateStages_LabDepartments_DepartmentId",
                        column: x => x.DepartmentId,
                        principalTable: "LabDepartments",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.SetNull);
                    table.ForeignKey(
                        name: "FK_WorkflowTemplateStages_WorkflowTemplates_WorkflowTemplateId",
                        column: x => x.WorkflowTemplateId,
                        principalTable: "WorkflowTemplates",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_LabServices_WorkflowTemplateId",
                table: "LabServices",
                column: "WorkflowTemplateId");

            migrationBuilder.CreateIndex(
                name: "IX_DentalCases_TenantId_CurrentDepartmentId_Status",
                table: "DentalCases",
                columns: new[] { "TenantId", "CurrentDepartmentId", "Status" });

            migrationBuilder.CreateIndex(
                name: "IX_CaseStages_TenantId_CaseId_SortOrder",
                table: "CaseStages",
                columns: new[] { "TenantId", "CaseId", "SortOrder" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_CaseStages_TenantId_DepartmentId_Status",
                table: "CaseStages",
                columns: new[] { "TenantId", "DepartmentId", "Status" });

            migrationBuilder.CreateIndex(
                name: "IX_CaseStageActionLogs_CaseId",
                table: "CaseStageActionLogs",
                column: "CaseId");

            migrationBuilder.CreateIndex(
                name: "IX_CaseStageActionLogs_CaseStageId",
                table: "CaseStageActionLogs",
                column: "CaseStageId");

            migrationBuilder.CreateIndex(
                name: "IX_CaseStageActionLogs_TenantId_CaseId_CreatedAtUtc",
                table: "CaseStageActionLogs",
                columns: new[] { "TenantId", "CaseId", "CreatedAtUtc" });

            migrationBuilder.CreateIndex(
                name: "IX_CaseStageActionLogs_TenantId_CaseStageId_CreatedAtUtc",
                table: "CaseStageActionLogs",
                columns: new[] { "TenantId", "CaseStageId", "CreatedAtUtc" });

            migrationBuilder.CreateIndex(
                name: "IX_DepartmentMembers_DepartmentId",
                table: "DepartmentMembers",
                column: "DepartmentId");

            migrationBuilder.CreateIndex(
                name: "IX_DepartmentMembers_TenantId_DepartmentId_UserId",
                table: "DepartmentMembers",
                columns: new[] { "TenantId", "DepartmentId", "UserId" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_DepartmentMembers_TenantId_UserId",
                table: "DepartmentMembers",
                columns: new[] { "TenantId", "UserId" });

            migrationBuilder.CreateIndex(
                name: "IX_LabDepartments_TenantId_Code",
                table: "LabDepartments",
                columns: new[] { "TenantId", "Code" });

            migrationBuilder.CreateIndex(
                name: "IX_LabDepartments_TenantId_SortOrder",
                table: "LabDepartments",
                columns: new[] { "TenantId", "SortOrder" });

            migrationBuilder.CreateIndex(
                name: "IX_WorkflowTemplates_TenantId_Code",
                table: "WorkflowTemplates",
                columns: new[] { "TenantId", "Code" });

            migrationBuilder.CreateIndex(
                name: "IX_WorkflowTemplateStages_DepartmentId",
                table: "WorkflowTemplateStages",
                column: "DepartmentId");

            migrationBuilder.CreateIndex(
                name: "IX_WorkflowTemplateStages_TenantId_WorkflowTemplateId_SortOrder",
                table: "WorkflowTemplateStages",
                columns: new[] { "TenantId", "WorkflowTemplateId", "SortOrder" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_WorkflowTemplateStages_WorkflowTemplateId",
                table: "WorkflowTemplateStages",
                column: "WorkflowTemplateId");

            migrationBuilder.AddForeignKey(
                name: "FK_LabServices_WorkflowTemplates_WorkflowTemplateId",
                table: "LabServices",
                column: "WorkflowTemplateId",
                principalTable: "WorkflowTemplates",
                principalColumn: "Id",
                onDelete: ReferentialAction.SetNull);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_LabServices_WorkflowTemplates_WorkflowTemplateId",
                table: "LabServices");

            migrationBuilder.DropTable(
                name: "CaseStageActionLogs");

            migrationBuilder.DropTable(
                name: "DepartmentMembers");

            migrationBuilder.DropTable(
                name: "WorkflowTemplateStages");

            migrationBuilder.DropTable(
                name: "LabDepartments");

            migrationBuilder.DropTable(
                name: "WorkflowTemplates");

            migrationBuilder.DropIndex(
                name: "IX_LabServices_WorkflowTemplateId",
                table: "LabServices");

            migrationBuilder.DropIndex(
                name: "IX_DentalCases_TenantId_CurrentDepartmentId_Status",
                table: "DentalCases");

            migrationBuilder.DropIndex(
                name: "IX_CaseStages_TenantId_CaseId_SortOrder",
                table: "CaseStages");

            migrationBuilder.DropIndex(
                name: "IX_CaseStages_TenantId_DepartmentId_Status",
                table: "CaseStages");

            migrationBuilder.DropColumn(
                name: "Code",
                table: "LabServices");

            migrationBuilder.DropColumn(
                name: "Description",
                table: "LabServices");

            migrationBuilder.DropColumn(
                name: "Material",
                table: "LabServices");

            migrationBuilder.DropColumn(
                name: "NameFr",
                table: "LabServices");

            migrationBuilder.DropColumn(
                name: "RequiredDepartmentsCsv",
                table: "LabServices");

            migrationBuilder.DropColumn(
                name: "RequiresDoctorApproval",
                table: "LabServices");

            migrationBuilder.DropColumn(
                name: "WorkflowTemplateId",
                table: "LabServices");

            migrationBuilder.DropColumn(
                name: "CurrentDepartmentId",
                table: "DentalCases");

            migrationBuilder.DropColumn(
                name: "CurrentDepartmentName",
                table: "DentalCases");

            migrationBuilder.DropColumn(
                name: "CurrentStageCode",
                table: "DentalCases");

            migrationBuilder.DropColumn(
                name: "CurrentStageNameAr",
                table: "DentalCases");

            migrationBuilder.DropColumn(
                name: "CurrentStageNameEn",
                table: "DentalCases");

            migrationBuilder.DropColumn(
                name: "HoldReason",
                table: "DentalCases");

            migrationBuilder.DropColumn(
                name: "IsOnHold",
                table: "DentalCases");

            migrationBuilder.DropColumn(
                name: "WorkflowSnapshotJson",
                table: "DentalCases");

            migrationBuilder.DropColumn(
                name: "WorkflowTemplateId",
                table: "DentalCases");

            migrationBuilder.DropColumn(
                name: "WorkflowTemplateNameSnapshot",
                table: "DentalCases");

            migrationBuilder.DropColumn(
                name: "AllowReturnToPrevious",
                table: "CaseStages");

            migrationBuilder.DropColumn(
                name: "AllowedNextStageCodesJson",
                table: "CaseStages");

            migrationBuilder.DropColumn(
                name: "ApprovedAtUtc",
                table: "CaseStages");

            migrationBuilder.DropColumn(
                name: "ApprovedByManagerId",
                table: "CaseStages");

            migrationBuilder.DropColumn(
                name: "ApprovedByManagerName",
                table: "CaseStages");

            migrationBuilder.DropColumn(
                name: "DepartmentId",
                table: "CaseStages");

            migrationBuilder.DropColumn(
                name: "DepartmentName",
                table: "CaseStages");

            migrationBuilder.DropColumn(
                name: "EstimatedHours",
                table: "CaseStages");

            migrationBuilder.DropColumn(
                name: "HoldReason",
                table: "CaseStages");

            migrationBuilder.DropColumn(
                name: "IsMandatory",
                table: "CaseStages");

            migrationBuilder.DropColumn(
                name: "IsOnHold",
                table: "CaseStages");

            migrationBuilder.DropColumn(
                name: "IsPaused",
                table: "CaseStages");

            migrationBuilder.DropColumn(
                name: "PausedAtUtc",
                table: "CaseStages");

            migrationBuilder.DropColumn(
                name: "ProblemDescription",
                table: "CaseStages");

            migrationBuilder.DropColumn(
                name: "ProblemReported",
                table: "CaseStages");

            migrationBuilder.DropColumn(
                name: "RequiresDoctorApproval",
                table: "CaseStages");

            migrationBuilder.DropColumn(
                name: "RequiresManagerApproval",
                table: "CaseStages");

            migrationBuilder.DropColumn(
                name: "StageCode",
                table: "CaseStages");

            migrationBuilder.DropColumn(
                name: "StageNameAr",
                table: "CaseStages");

            migrationBuilder.DropColumn(
                name: "StageNameEn",
                table: "CaseStages");

            migrationBuilder.DropColumn(
                name: "StageNameFr",
                table: "CaseStages");

            migrationBuilder.DropColumn(
                name: "MaterialSnapshot",
                table: "CaseItems");

            migrationBuilder.CreateIndex(
                name: "IX_CaseStages_TenantId_CaseId_Stage",
                table: "CaseStages",
                columns: new[] { "TenantId", "CaseId", "Stage" },
                unique: true);
        }
    }
}
