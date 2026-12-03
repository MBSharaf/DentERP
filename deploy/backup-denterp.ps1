<#
.SYNOPSIS
  Automated Daily Backup for Dent ERP (SQL Server + Tenant Storage + Checksum + 14-day Retention).
  Schedule via Windows Task Scheduler at 02:00 AM Cairo time daily.
#>
param(
    [string]$SqlInstance = "(localdb)\MSSQLLocalDB",
    [string]$DatabaseName = "DentErpProdDb",
    [string]$StorageRoot = "D:\DentERP\storage",
    [string]$BackupRoot = "D:\DentERP\deploy\backups",
    [int]$RetentionDays = 14
)

$ErrorActionPreference = "Stop"
New-Item -ItemType Directory -Force -Path $BackupRoot | Out-Null
New-Item -ItemType Directory -Force -Path (Join-Path $StorageRoot "backups") | Out-Null

$stamp = (Get-Date).ToUniversalTime().ToString("yyyyMMdd_HHmmss")
$bakFile = Join-Path $BackupRoot "${DatabaseName}_${stamp}.bak"
$zipFile = Join-Path $BackupRoot "storage_${stamp}.zip"

Write-Host "[1/4] Backing up SQL Server database '$DatabaseName' with CHECKSUM..."
$sql = "BACKUP DATABASE [$DatabaseName] TO DISK = N'$bakFile' WITH COMPRESSION, CHECKSUM, INIT, STATS = 25; RESTORE VERIFYONLY FROM DISK = N'$bakFile' WITH CHECKSUM;"
sqlcmd -S $SqlInstance -E -b -Q $sql
if ($LASTEXITCODE -ne 0) { throw "SQL Server backup or verify failed!" }

Write-Host "[2/4] Archiving laboratory uploaded files from '$StorageRoot'..."
if (Test-Path $StorageRoot) {
    $itemsToZip = Get-ChildItem -Path $StorageRoot -Exclude "backups"
    if ($itemsToZip.Count -gt 0) {
        Compress-Archive -Path $itemsToZip.FullName -DestinationPath $zipFile -Force
    }
}

Write-Host "[3/4] Writing last-backup.json telemetry for CEO System Health dashboard..."
$bakInfo = Get-Item $bakFile
$meta = @{
    timestampUtc = (Get-Date).ToUniversalTime().ToString("O")
    database = $DatabaseName
    fileName = $bakInfo.Name
    sizeBytes = $bakInfo.Length
    storageArchive = if (Test-Path $zipFile) { (Get-Item $zipFile).Name } else { $null }
    verifiedChecksum = $true
} | ConvertTo-Json -Depth 3

$meta | Set-Content -Path (Join-Path $StorageRoot "backups\last-backup.json") -Encoding UTF8
$meta | Set-Content -Path (Join-Path (Split-Path $BackupRoot -Parent) "last-backup.json") -Encoding UTF8

Write-Host "[4/4] Pruning backups older than $RetentionDays days..."
$cutoff = (Get-Date).AddDays(-$RetentionDays)
Get-ChildItem -Path $BackupRoot -Include "*.bak","*.zip" -Recurse |
    Where-Object { $_.LastWriteTime -lt $cutoff } |
    Remove-Item -Force

Write-Host "Backup completed and verified: $($bakInfo.FullName) ($([Math]::Round($bakInfo.Length / 1MB, 2)) MB)"
