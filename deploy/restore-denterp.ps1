<#
.SYNOPSIS
  Verified Disaster Restore Script for Dent ERP SQL Server Backup (.bak).
#>
param(
    [Parameter(Mandatory=$true)][string]$BackupFilePath,
    [string]$SqlInstance = "(localdb)\MSSQLLocalDB",
    [string]$TargetDatabase = "DentErpRestoredDb"
)

$ErrorActionPreference = "Stop"
if (-not (Test-Path $BackupFilePath)) { throw "Backup file not found: $BackupFilePath" }

Write-Host "Verifying backup checksum integrity..."
sqlcmd -S $SqlInstance -E -b -Q "RESTORE VERIFYONLY FROM DISK = N'$BackupFilePath' WITH CHECKSUM;"
if ($LASTEXITCODE -ne 0) { throw "Backup checksum verification failed!" }

Write-Host "Restoring '$BackupFilePath' into [$TargetDatabase]..."
$sql = @"
IF DB_ID(N'$TargetDatabase') IS NOT NULL
BEGIN
    ALTER DATABASE [$TargetDatabase] SET SINGLE_USER WITH ROLLBACK IMMEDIATE;
END
RESTORE DATABASE [$TargetDatabase] FROM DISK = N'$BackupFilePath' WITH REPLACE, RECOVERY, CHECKSUM, STATS = 25;
ALTER DATABASE [$TargetDatabase] SET MULTI_USER;
DBCC CHECKDB([$TargetDatabase]) WITH NO_INFOMSGS;
"@
sqlcmd -S $SqlInstance -E -b -Q $sql
if ($LASTEXITCODE -ne 0) { throw "Restore or DBCC CHECKDB failed!" }

Write-Host "Database [$TargetDatabase] restored & verified via DBCC CHECKDB successfully!"
