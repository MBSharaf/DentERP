using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Denttag.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class AddAdvancedErpFeatures : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<int>(
                name: "NextOutsourcingNumber",
                table: "Laboratories",
                type: "int",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddColumn<string>(
                name: "Specialization",
                table: "Doctors",
                type: "nvarchar(max)",
                nullable: true);

            migrationBuilder.AddColumn<decimal>(
                name: "RemakeCost",
                table: "DentalCases",
                type: "decimal(18,5)",
                precision: 18,
                scale: 5,
                nullable: false,
                defaultValue: 0m);

            migrationBuilder.AddColumn<Guid>(
                name: "RemakeDepartmentId",
                table: "DentalCases",
                type: "uniqueidentifier",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "RemakeDepartmentName",
                table: "DentalCases",
                type: "nvarchar(max)",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "RemakeParentItemsJson",
                table: "DentalCases",
                type: "nvarchar(max)",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "RemakePaymentType",
                table: "DentalCases",
                type: "int",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddColumn<Guid>(
                name: "RemakeReasonId",
                table: "DentalCases",
                type: "uniqueidentifier",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "RemakeScope",
                table: "DentalCases",
                type: "int",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddColumn<Guid>(
                name: "RemakeSupplierId",
                table: "DentalCases",
                type: "uniqueidentifier",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "RemakeSupplierName",
                table: "DentalCases",
                type: "nvarchar(max)",
                nullable: true);

            migrationBuilder.AddColumn<Guid>(
                name: "OriginalCaseItemId",
                table: "CaseItems",
                type: "uniqueidentifier",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "ContentType",
                table: "CaseDesigns",
                type: "nvarchar(max)",
                nullable: false,
                defaultValue: "");

            migrationBuilder.AddColumn<string>(
                name: "Extension",
                table: "CaseDesigns",
                type: "nvarchar(max)",
                nullable: false,
                defaultValue: "");

            migrationBuilder.AddColumn<bool>(
                name: "IsSentToDoctor",
                table: "CaseDesigns",
                type: "bit",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<string>(
                name: "ReferenceAttachmentContentType",
                table: "CaseDesigns",
                type: "nvarchar(max)",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "ReferenceAttachmentFileName",
                table: "CaseDesigns",
                type: "nvarchar(max)",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "ReferenceAttachmentStorageKey",
                table: "CaseDesigns",
                type: "nvarchar(max)",
                nullable: true);

            migrationBuilder.AddColumn<Guid>(
                name: "ReviewedByDoctorId",
                table: "CaseDesigns",
                type: "uniqueidentifier",
                nullable: true);

            migrationBuilder.AddColumn<Guid>(
                name: "RevisionOfDesignId",
                table: "CaseDesigns",
                type: "uniqueidentifier",
                nullable: true);

            migrationBuilder.AddColumn<DateTimeOffset>(
                name: "SentToDoctorAtUtc",
                table: "CaseDesigns",
                type: "datetimeoffset",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "BodyEn",
                table: "AppNotifications",
                type: "nvarchar(600)",
                maxLength: 600,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "BodyFr",
                table: "AppNotifications",
                type: "nvarchar(600)",
                maxLength: 600,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "DedupeKey",
                table: "AppNotifications",
                type: "nvarchar(160)",
                maxLength: 160,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "EventType",
                table: "AppNotifications",
                type: "nvarchar(64)",
                maxLength: 64,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "RequiresPermission",
                table: "AppNotifications",
                type: "nvarchar(64)",
                maxLength: 64,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "TitleEn",
                table: "AppNotifications",
                type: "nvarchar(200)",
                maxLength: 200,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "TitleFr",
                table: "AppNotifications",
                type: "nvarchar(200)",
                maxLength: 200,
                nullable: true);

            migrationBuilder.CreateTable(
                name: "CaseMessages",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    TenantId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    CaseId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    SenderType = table.Column<int>(type: "int", nullable: false),
                    SenderUserId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    SenderDoctorId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    SenderName = table.Column<string>(type: "nvarchar(160)", maxLength: 160, nullable: false),
                    Body = table.Column<string>(type: "nvarchar(3000)", maxLength: 3000, nullable: false),
                    IsInternalLabNote = table.Column<bool>(type: "bit", nullable: false),
                    AttachmentStorageKey = table.Column<string>(type: "nvarchar(320)", maxLength: 320, nullable: true),
                    AttachmentFileName = table.Column<string>(type: "nvarchar(260)", maxLength: 260, nullable: true),
                    AttachmentContentType = table.Column<string>(type: "nvarchar(120)", maxLength: 120, nullable: true),
                    AttachmentSizeBytes = table.Column<long>(type: "bigint", nullable: true),
                    ReadByLabAtUtc = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: true),
                    ReadByDoctorAtUtc = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: true),
                    IsDeleted = table.Column<bool>(type: "bit", nullable: false),
                    DeletedAtUtc = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: true),
                    CreatedAtUtc = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    RowVersion = table.Column<byte[]>(type: "rowversion", rowVersion: true, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_CaseMessages", x => x.Id);
                    table.ForeignKey(
                        name: "FK_CaseMessages_DentalCases_CaseId",
                        column: x => x.CaseId,
                        principalTable: "DentalCases",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "DesignComments",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    TenantId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    CaseDesignId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    AuthorType = table.Column<int>(type: "int", nullable: false),
                    AuthorUserId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    AuthorDoctorId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    AuthorName = table.Column<string>(type: "nvarchar(160)", maxLength: 160, nullable: false),
                    Comment = table.Column<string>(type: "nvarchar(2000)", maxLength: 2000, nullable: false),
                    ReferenceStorageKey = table.Column<string>(type: "nvarchar(320)", maxLength: 320, nullable: true),
                    ReferenceFileName = table.Column<string>(type: "nvarchar(260)", maxLength: 260, nullable: true),
                    ReferenceContentType = table.Column<string>(type: "nvarchar(120)", maxLength: 120, nullable: true),
                    CreatedAtUtc = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    RowVersion = table.Column<byte[]>(type: "rowversion", rowVersion: true, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_DesignComments", x => x.Id);
                    table.ForeignKey(
                        name: "FK_DesignComments_CaseDesigns_CaseDesignId",
                        column: x => x.CaseDesignId,
                        principalTable: "CaseDesigns",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "DoctorPortalLinks",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    TenantId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    DoctorId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    TokenHash = table.Column<string>(type: "nvarchar(128)", maxLength: 128, nullable: false),
                    ProtectedToken = table.Column<string>(type: "nvarchar(1024)", maxLength: 1024, nullable: false),
                    ExpiresAtUtc = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: true),
                    IsRevoked = table.Column<bool>(type: "bit", nullable: false),
                    RevokedAtUtc = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: true),
                    LastAccessedAtUtc = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: true),
                    AccessCount = table.Column<int>(type: "int", nullable: false),
                    CreatedByUserId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    CreatedByName = table.Column<string>(type: "nvarchar(160)", maxLength: 160, nullable: false),
                    CreatedAtUtc = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    RowVersion = table.Column<byte[]>(type: "rowversion", rowVersion: true, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_DoctorPortalLinks", x => x.Id);
                    table.ForeignKey(
                        name: "FK_DoctorPortalLinks_Doctors_DoctorId",
                        column: x => x.DoctorId,
                        principalTable: "Doctors",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "DoctorPortalSettings",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    TenantId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    DoctorId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    ShowProductionTimeline = table.Column<bool>(type: "bit", nullable: false),
                    ShowPatientInformation = table.Column<bool>(type: "bit", nullable: false),
                    ShowDesigns = table.Column<bool>(type: "bit", nullable: false),
                    AllowFileDownloads = table.Column<bool>(type: "bit", nullable: false),
                    AllowComments = table.Column<bool>(type: "bit", nullable: false),
                    AllowModificationRequests = table.Column<bool>(type: "bit", nullable: false),
                    AllowDesignApproval = table.Column<bool>(type: "bit", nullable: false),
                    ShowDeliveredCases = table.Column<bool>(type: "bit", nullable: false),
                    CreatedAtUtc = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    RowVersion = table.Column<byte[]>(type: "rowversion", rowVersion: true, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_DoctorPortalSettings", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "OutsourcingRequests",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    TenantId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    RequestNumber = table.Column<string>(type: "nvarchar(40)", maxLength: 40, nullable: false),
                    CaseId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    CaseNumberSnapshot = table.Column<string>(type: "nvarchar(40)", maxLength: 40, nullable: false),
                    SupplierId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    SupplierNameSnapshot = table.Column<string>(type: "nvarchar(160)", maxLength: 160, nullable: false),
                    TechnicalInstructions = table.Column<string>(type: "nvarchar(2500)", maxLength: 2500, nullable: false),
                    Notes = table.Column<string>(type: "nvarchar(1500)", maxLength: 1500, nullable: true),
                    ExpectedDeliveryDateUtc = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    EstimatedCost = table.Column<decimal>(type: "decimal(18,5)", precision: 18, scale: 5, nullable: false),
                    AgreedCost = table.Column<decimal>(type: "decimal(18,5)", precision: 18, scale: 5, nullable: false),
                    ActualCost = table.Column<decimal>(type: "decimal(18,5)", precision: 18, scale: 5, nullable: false),
                    SupplierInvoiceNumber = table.Column<string>(type: "nvarchar(80)", maxLength: 80, nullable: true),
                    PaidAmount = table.Column<decimal>(type: "decimal(18,5)", precision: 18, scale: 5, nullable: false),
                    RemainingAmount = table.Column<decimal>(type: "decimal(18,5)", precision: 18, scale: 5, nullable: false),
                    PaymentStatus = table.Column<int>(type: "int", nullable: false),
                    Status = table.Column<int>(type: "int", nullable: false),
                    AccountingPosted = table.Column<bool>(type: "bit", nullable: false),
                    JournalEntryId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    ResumeStageId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    ShareTokenHash = table.Column<string>(type: "nvarchar(128)", maxLength: 128, nullable: true),
                    ProtectedShareToken = table.Column<string>(type: "nvarchar(1024)", maxLength: 1024, nullable: true),
                    ShareExpiresAtUtc = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: true),
                    ShareRevoked = table.Column<bool>(type: "bit", nullable: false),
                    CreatedByUserId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    CreatedByName = table.Column<string>(type: "nvarchar(160)", maxLength: 160, nullable: false),
                    IsDeleted = table.Column<bool>(type: "bit", nullable: false),
                    DeletedAtUtc = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: true),
                    CreatedAtUtc = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    RowVersion = table.Column<byte[]>(type: "rowversion", rowVersion: true, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_OutsourcingRequests", x => x.Id);
                    table.ForeignKey(
                        name: "FK_OutsourcingRequests_DentalCases_CaseId",
                        column: x => x.CaseId,
                        principalTable: "DentalCases",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_OutsourcingRequests_Suppliers_SupplierId",
                        column: x => x.SupplierId,
                        principalTable: "Suppliers",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "RemakeReasonOptions",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    TenantId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    Code = table.Column<string>(type: "nvarchar(48)", maxLength: 48, nullable: false),
                    NameAr = table.Column<string>(type: "nvarchar(160)", maxLength: 160, nullable: false),
                    NameEn = table.Column<string>(type: "nvarchar(160)", maxLength: 160, nullable: false),
                    NameFr = table.Column<string>(type: "nvarchar(160)", maxLength: 160, nullable: false),
                    IsDefault = table.Column<bool>(type: "bit", nullable: false),
                    IsActive = table.Column<bool>(type: "bit", nullable: false),
                    SortOrder = table.Column<int>(type: "int", nullable: false),
                    CreatedAtUtc = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    RowVersion = table.Column<byte[]>(type: "rowversion", rowVersion: true, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_RemakeReasonOptions", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "SmartReminderRules",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    TenantId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    DesignApprovalFirstHours = table.Column<int>(type: "int", nullable: false),
                    DesignApprovalSecondHours = table.Column<int>(type: "int", nullable: false),
                    CaseOverdueReminderHours = table.Column<int>(type: "int", nullable: false),
                    SupplierOverdueReminderHours = table.Column<int>(type: "int", nullable: false),
                    LowStockReminderHours = table.Column<int>(type: "int", nullable: false),
                    ReceivablesOverdueDays = table.Column<int>(type: "int", nullable: false),
                    IsEnabled = table.Column<bool>(type: "bit", nullable: false),
                    CreatedAtUtc = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    RowVersion = table.Column<byte[]>(type: "rowversion", rowVersion: true, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_SmartReminderRules", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "UserNotificationPreferences",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    TenantId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    UserId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    EnabledCategoriesJson = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    InAppEnabled = table.Column<bool>(type: "bit", nullable: false),
                    BrowserPushEnabled = table.Column<bool>(type: "bit", nullable: false),
                    EmailEnabled = table.Column<bool>(type: "bit", nullable: false),
                    WhatsAppEnabled = table.Column<bool>(type: "bit", nullable: false),
                    CreatedAtUtc = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    RowVersion = table.Column<byte[]>(type: "rowversion", rowVersion: true, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_UserNotificationPreferences", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "OutsourcingFiles",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    TenantId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    OutsourcingRequestId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    FileKind = table.Column<string>(type: "nvarchar(32)", maxLength: 32, nullable: false),
                    FileName = table.Column<string>(type: "nvarchar(260)", maxLength: 260, nullable: false),
                    StorageKey = table.Column<string>(type: "nvarchar(320)", maxLength: 320, nullable: false),
                    ContentType = table.Column<string>(type: "nvarchar(120)", maxLength: 120, nullable: false),
                    SizeBytes = table.Column<long>(type: "bigint", nullable: false),
                    SourceAttachmentId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    SourceDesignId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    UploadedByName = table.Column<string>(type: "nvarchar(160)", maxLength: 160, nullable: false),
                    CreatedAtUtc = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    RowVersion = table.Column<byte[]>(type: "rowversion", rowVersion: true, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_OutsourcingFiles", x => x.Id);
                    table.ForeignKey(
                        name: "FK_OutsourcingFiles_OutsourcingRequests_OutsourcingRequestId",
                        column: x => x.OutsourcingRequestId,
                        principalTable: "OutsourcingRequests",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "OutsourcingItems",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    TenantId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    OutsourcingRequestId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    CaseItemId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    ToothNumbersCsv = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                    ServiceName = table.Column<string>(type: "nvarchar(180)", maxLength: 180, nullable: false),
                    Material = table.Column<string>(type: "nvarchar(120)", maxLength: 120, nullable: false),
                    Shade = table.Column<string>(type: "nvarchar(24)", maxLength: 24, nullable: false),
                    QuantitySent = table.Column<int>(type: "int", nullable: false),
                    QuantityReceived = table.Column<int>(type: "int", nullable: false),
                    QuantityApproved = table.Column<int>(type: "int", nullable: false),
                    QuantityRejected = table.Column<int>(type: "int", nullable: false),
                    UnitEstimatedCost = table.Column<decimal>(type: "decimal(18,5)", precision: 18, scale: 5, nullable: false),
                    UnitActualCost = table.Column<decimal>(type: "decimal(18,5)", precision: 18, scale: 5, nullable: false),
                    CreatedAtUtc = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    RowVersion = table.Column<byte[]>(type: "rowversion", rowVersion: true, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_OutsourcingItems", x => x.Id);
                    table.ForeignKey(
                        name: "FK_OutsourcingItems_OutsourcingRequests_OutsourcingRequestId",
                        column: x => x.OutsourcingRequestId,
                        principalTable: "OutsourcingRequests",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "OutsourcingPayments",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    TenantId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    OutsourcingRequestId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    SupplierId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    ReceiptNumber = table.Column<string>(type: "nvarchar(40)", maxLength: 40, nullable: false),
                    Amount = table.Column<decimal>(type: "decimal(18,5)", precision: 18, scale: 5, nullable: false),
                    Method = table.Column<int>(type: "int", nullable: false),
                    ReferenceNumber = table.Column<string>(type: "nvarchar(120)", maxLength: 120, nullable: true),
                    Notes = table.Column<string>(type: "nvarchar(600)", maxLength: 600, nullable: true),
                    PaidByUserId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    PaidByName = table.Column<string>(type: "nvarchar(160)", maxLength: 160, nullable: false),
                    PaymentDateUtc = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    JournalEntryId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    CreatedAtUtc = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    RowVersion = table.Column<byte[]>(type: "rowversion", rowVersion: true, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_OutsourcingPayments", x => x.Id);
                    table.ForeignKey(
                        name: "FK_OutsourcingPayments_OutsourcingRequests_OutsourcingRequestId",
                        column: x => x.OutsourcingRequestId,
                        principalTable: "OutsourcingRequests",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "OutsourcingQualityInspections",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    TenantId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    OutsourcingRequestId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    Result = table.Column<int>(type: "int", nullable: false),
                    RejectionAction = table.Column<int>(type: "int", nullable: false),
                    InspectorUserId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    InspectorName = table.Column<string>(type: "nvarchar(160)", maxLength: 160, nullable: false),
                    Notes = table.Column<string>(type: "nvarchar(1500)", maxLength: 1500, nullable: true),
                    PhotoStorageKey = table.Column<string>(type: "nvarchar(320)", maxLength: 320, nullable: true),
                    PhotoFileName = table.Column<string>(type: "nvarchar(260)", maxLength: 260, nullable: true),
                    PhotoContentType = table.Column<string>(type: "nvarchar(120)", maxLength: 120, nullable: true),
                    InspectedAtUtc = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    CreatedAtUtc = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    RowVersion = table.Column<byte[]>(type: "rowversion", rowVersion: true, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_OutsourcingQualityInspections", x => x.Id);
                    table.ForeignKey(
                        name: "FK_OutsourcingQualityInspections_OutsourcingRequests_OutsourcingRequestId",
                        column: x => x.OutsourcingRequestId,
                        principalTable: "OutsourcingRequests",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "OutsourcingReceipts",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    TenantId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    OutsourcingRequestId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    ReceivedAtUtc = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    ReceivedByUserId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    ReceivedByName = table.Column<string>(type: "nvarchar(160)", maxLength: 160, nullable: false),
                    TotalQuantityReceived = table.Column<int>(type: "int", nullable: false),
                    ActualCost = table.Column<decimal>(type: "decimal(18,5)", precision: 18, scale: 5, nullable: false),
                    Notes = table.Column<string>(type: "nvarchar(1000)", maxLength: 1000, nullable: true),
                    ItemsJson = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    PhotoStorageKey = table.Column<string>(type: "nvarchar(320)", maxLength: 320, nullable: true),
                    PhotoFileName = table.Column<string>(type: "nvarchar(260)", maxLength: 260, nullable: true),
                    PhotoContentType = table.Column<string>(type: "nvarchar(120)", maxLength: 120, nullable: true),
                    CreatedAtUtc = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    RowVersion = table.Column<byte[]>(type: "rowversion", rowVersion: true, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_OutsourcingReceipts", x => x.Id);
                    table.ForeignKey(
                        name: "FK_OutsourcingReceipts_OutsourcingRequests_OutsourcingRequestId",
                        column: x => x.OutsourcingRequestId,
                        principalTable: "OutsourcingRequests",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "OutsourcingStatusHistories",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    TenantId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    OutsourcingRequestId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    FromStatus = table.Column<int>(type: "int", nullable: false),
                    ToStatus = table.Column<int>(type: "int", nullable: false),
                    ActorName = table.Column<string>(type: "nvarchar(160)", maxLength: 160, nullable: false),
                    Notes = table.Column<string>(type: "nvarchar(600)", maxLength: 600, nullable: true),
                    CreatedAtUtc = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    RowVersion = table.Column<byte[]>(type: "rowversion", rowVersion: true, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_OutsourcingStatusHistories", x => x.Id);
                    table.ForeignKey(
                        name: "FK_OutsourcingStatusHistories_OutsourcingRequests_OutsourcingRequestId",
                        column: x => x.OutsourcingRequestId,
                        principalTable: "OutsourcingRequests",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_AppNotifications_TenantId_DedupeKey",
                table: "AppNotifications",
                columns: new[] { "TenantId", "DedupeKey" });

            migrationBuilder.CreateIndex(
                name: "IX_CaseMessages_CaseId",
                table: "CaseMessages",
                column: "CaseId");

            migrationBuilder.CreateIndex(
                name: "IX_CaseMessages_TenantId_CaseId_IsInternalLabNote_CreatedAtUtc",
                table: "CaseMessages",
                columns: new[] { "TenantId", "CaseId", "IsInternalLabNote", "CreatedAtUtc" });

            migrationBuilder.CreateIndex(
                name: "IX_DesignComments_CaseDesignId",
                table: "DesignComments",
                column: "CaseDesignId");

            migrationBuilder.CreateIndex(
                name: "IX_DesignComments_TenantId_CaseDesignId_CreatedAtUtc",
                table: "DesignComments",
                columns: new[] { "TenantId", "CaseDesignId", "CreatedAtUtc" });

            migrationBuilder.CreateIndex(
                name: "IX_DoctorPortalLinks_DoctorId",
                table: "DoctorPortalLinks",
                column: "DoctorId");

            migrationBuilder.CreateIndex(
                name: "IX_DoctorPortalLinks_TenantId_DoctorId_IsRevoked",
                table: "DoctorPortalLinks",
                columns: new[] { "TenantId", "DoctorId", "IsRevoked" });

            migrationBuilder.CreateIndex(
                name: "IX_DoctorPortalLinks_TokenHash",
                table: "DoctorPortalLinks",
                column: "TokenHash",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_DoctorPortalSettings_TenantId_DoctorId",
                table: "DoctorPortalSettings",
                columns: new[] { "TenantId", "DoctorId" },
                unique: true,
                filter: "[DoctorId] IS NOT NULL");

            migrationBuilder.CreateIndex(
                name: "IX_OutsourcingFiles_OutsourcingRequestId",
                table: "OutsourcingFiles",
                column: "OutsourcingRequestId");

            migrationBuilder.CreateIndex(
                name: "IX_OutsourcingFiles_TenantId_OutsourcingRequestId",
                table: "OutsourcingFiles",
                columns: new[] { "TenantId", "OutsourcingRequestId" });

            migrationBuilder.CreateIndex(
                name: "IX_OutsourcingItems_OutsourcingRequestId",
                table: "OutsourcingItems",
                column: "OutsourcingRequestId");

            migrationBuilder.CreateIndex(
                name: "IX_OutsourcingItems_TenantId_OutsourcingRequestId",
                table: "OutsourcingItems",
                columns: new[] { "TenantId", "OutsourcingRequestId" });

            migrationBuilder.CreateIndex(
                name: "IX_OutsourcingPayments_OutsourcingRequestId",
                table: "OutsourcingPayments",
                column: "OutsourcingRequestId");

            migrationBuilder.CreateIndex(
                name: "IX_OutsourcingPayments_TenantId_OutsourcingRequestId",
                table: "OutsourcingPayments",
                columns: new[] { "TenantId", "OutsourcingRequestId" });

            migrationBuilder.CreateIndex(
                name: "IX_OutsourcingPayments_TenantId_ReceiptNumber",
                table: "OutsourcingPayments",
                columns: new[] { "TenantId", "ReceiptNumber" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_OutsourcingQualityInspections_OutsourcingRequestId",
                table: "OutsourcingQualityInspections",
                column: "OutsourcingRequestId");

            migrationBuilder.CreateIndex(
                name: "IX_OutsourcingQualityInspections_TenantId_OutsourcingRequestId",
                table: "OutsourcingQualityInspections",
                columns: new[] { "TenantId", "OutsourcingRequestId" });

            migrationBuilder.CreateIndex(
                name: "IX_OutsourcingReceipts_OutsourcingRequestId",
                table: "OutsourcingReceipts",
                column: "OutsourcingRequestId");

            migrationBuilder.CreateIndex(
                name: "IX_OutsourcingReceipts_TenantId_OutsourcingRequestId",
                table: "OutsourcingReceipts",
                columns: new[] { "TenantId", "OutsourcingRequestId" });

            migrationBuilder.CreateIndex(
                name: "IX_OutsourcingRequests_CaseId",
                table: "OutsourcingRequests",
                column: "CaseId");

            migrationBuilder.CreateIndex(
                name: "IX_OutsourcingRequests_ShareTokenHash",
                table: "OutsourcingRequests",
                column: "ShareTokenHash",
                unique: true,
                filter: "[ShareTokenHash] IS NOT NULL AND [ShareTokenHash] <> ''");

            migrationBuilder.CreateIndex(
                name: "IX_OutsourcingRequests_SupplierId",
                table: "OutsourcingRequests",
                column: "SupplierId");

            migrationBuilder.CreateIndex(
                name: "IX_OutsourcingRequests_TenantId_CaseId",
                table: "OutsourcingRequests",
                columns: new[] { "TenantId", "CaseId" });

            migrationBuilder.CreateIndex(
                name: "IX_OutsourcingRequests_TenantId_RequestNumber",
                table: "OutsourcingRequests",
                columns: new[] { "TenantId", "RequestNumber" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_OutsourcingRequests_TenantId_SupplierId_Status",
                table: "OutsourcingRequests",
                columns: new[] { "TenantId", "SupplierId", "Status" });

            migrationBuilder.CreateIndex(
                name: "IX_OutsourcingStatusHistories_OutsourcingRequestId",
                table: "OutsourcingStatusHistories",
                column: "OutsourcingRequestId");

            migrationBuilder.CreateIndex(
                name: "IX_OutsourcingStatusHistories_TenantId_OutsourcingRequestId_CreatedAtUtc",
                table: "OutsourcingStatusHistories",
                columns: new[] { "TenantId", "OutsourcingRequestId", "CreatedAtUtc" });

            migrationBuilder.CreateIndex(
                name: "IX_RemakeReasonOptions_TenantId_Code",
                table: "RemakeReasonOptions",
                columns: new[] { "TenantId", "Code" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_SmartReminderRules_TenantId",
                table: "SmartReminderRules",
                column: "TenantId",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_UserNotificationPreferences_TenantId_UserId",
                table: "UserNotificationPreferences",
                columns: new[] { "TenantId", "UserId" },
                unique: true);

            // Backfill legacy rows safely for existing databases
            migrationBuilder.Sql("UPDATE Laboratories SET NextOutsourcingNumber = 1 WHERE NextOutsourcingNumber < 1;");
            migrationBuilder.Sql("UPDATE CaseDesigns SET IsSentToDoctor = 1, Extension = '.html', ContentType = 'text/html' WHERE Extension = '';");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "CaseMessages");

            migrationBuilder.DropTable(
                name: "DesignComments");

            migrationBuilder.DropTable(
                name: "DoctorPortalLinks");

            migrationBuilder.DropTable(
                name: "DoctorPortalSettings");

            migrationBuilder.DropTable(
                name: "OutsourcingFiles");

            migrationBuilder.DropTable(
                name: "OutsourcingItems");

            migrationBuilder.DropTable(
                name: "OutsourcingPayments");

            migrationBuilder.DropTable(
                name: "OutsourcingQualityInspections");

            migrationBuilder.DropTable(
                name: "OutsourcingReceipts");

            migrationBuilder.DropTable(
                name: "OutsourcingStatusHistories");

            migrationBuilder.DropTable(
                name: "RemakeReasonOptions");

            migrationBuilder.DropTable(
                name: "SmartReminderRules");

            migrationBuilder.DropTable(
                name: "UserNotificationPreferences");

            migrationBuilder.DropTable(
                name: "OutsourcingRequests");

            migrationBuilder.DropIndex(
                name: "IX_AppNotifications_TenantId_DedupeKey",
                table: "AppNotifications");

            migrationBuilder.DropColumn(
                name: "NextOutsourcingNumber",
                table: "Laboratories");

            migrationBuilder.DropColumn(
                name: "Specialization",
                table: "Doctors");

            migrationBuilder.DropColumn(
                name: "RemakeCost",
                table: "DentalCases");

            migrationBuilder.DropColumn(
                name: "RemakeDepartmentId",
                table: "DentalCases");

            migrationBuilder.DropColumn(
                name: "RemakeDepartmentName",
                table: "DentalCases");

            migrationBuilder.DropColumn(
                name: "RemakeParentItemsJson",
                table: "DentalCases");

            migrationBuilder.DropColumn(
                name: "RemakePaymentType",
                table: "DentalCases");

            migrationBuilder.DropColumn(
                name: "RemakeReasonId",
                table: "DentalCases");

            migrationBuilder.DropColumn(
                name: "RemakeScope",
                table: "DentalCases");

            migrationBuilder.DropColumn(
                name: "RemakeSupplierId",
                table: "DentalCases");

            migrationBuilder.DropColumn(
                name: "RemakeSupplierName",
                table: "DentalCases");

            migrationBuilder.DropColumn(
                name: "OriginalCaseItemId",
                table: "CaseItems");

            migrationBuilder.DropColumn(
                name: "ContentType",
                table: "CaseDesigns");

            migrationBuilder.DropColumn(
                name: "Extension",
                table: "CaseDesigns");

            migrationBuilder.DropColumn(
                name: "IsSentToDoctor",
                table: "CaseDesigns");

            migrationBuilder.DropColumn(
                name: "ReferenceAttachmentContentType",
                table: "CaseDesigns");

            migrationBuilder.DropColumn(
                name: "ReferenceAttachmentFileName",
                table: "CaseDesigns");

            migrationBuilder.DropColumn(
                name: "ReferenceAttachmentStorageKey",
                table: "CaseDesigns");

            migrationBuilder.DropColumn(
                name: "ReviewedByDoctorId",
                table: "CaseDesigns");

            migrationBuilder.DropColumn(
                name: "RevisionOfDesignId",
                table: "CaseDesigns");

            migrationBuilder.DropColumn(
                name: "SentToDoctorAtUtc",
                table: "CaseDesigns");

            migrationBuilder.DropColumn(
                name: "BodyEn",
                table: "AppNotifications");

            migrationBuilder.DropColumn(
                name: "BodyFr",
                table: "AppNotifications");

            migrationBuilder.DropColumn(
                name: "DedupeKey",
                table: "AppNotifications");

            migrationBuilder.DropColumn(
                name: "EventType",
                table: "AppNotifications");

            migrationBuilder.DropColumn(
                name: "RequiresPermission",
                table: "AppNotifications");

            migrationBuilder.DropColumn(
                name: "TitleEn",
                table: "AppNotifications");

            migrationBuilder.DropColumn(
                name: "TitleFr",
                table: "AppNotifications");
        }
    }
}
