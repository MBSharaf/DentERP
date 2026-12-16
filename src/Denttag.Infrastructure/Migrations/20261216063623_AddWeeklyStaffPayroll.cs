using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Denttag.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class AddWeeklyStaffPayroll : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<decimal>(
                name: "WeeklySalary",
                table: "TechnicianCompensationProfiles",
                type: "decimal(18,5)",
                precision: 18,
                scale: 5,
                nullable: false,
                defaultValue: 0m);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "WeeklySalary",
                table: "TechnicianCompensationProfiles");
        }
    }
}
