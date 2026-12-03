<#
.SYNOPSIS
  1-Click Production Release Publisher for Windows Server + IIS hosting.
  Builds .NET 10 API (Release), builds React Web SPA (Production, zero demo code),
  and outputs a clean IIS-ready deployment directory under deploy\out\.
#>
param(
    [string]$OutputDir = "D:\DentERP\deploy\out"
)

$ErrorActionPreference = "Stop"
$RepoRoot = Split-Path $PSScriptRoot -Parent

Write-Host "[1/4] Publishing DentERP.Api (.NET 10 Release)..."
$apiOut = Join-Path $OutputDir "api"
dotnet publish (Join-Path $RepoRoot "src\DentERP.Api\DentERP.Api.csproj") -c Release -o $apiOut
if ($LASTEXITCODE -ne 0) { throw "API publish failed" }

Write-Host "[2/4] Building DentERP React Web SPA (Production)..."
Push-Location (Join-Path $RepoRoot "clients\web")
try {
    $env:VITE_API_BASE_URL = ""
    npm.cmd run build
    if ($LASTEXITCODE -ne 0) { throw "Web build failed" }
} finally {
    Pop-Location
}

Write-Host "[3/4] Copying Web dist + IIS web.config..."
$webOut = Join-Path $OutputDir "web"
if (Test-Path $webOut) { Remove-Item -Recurse -Force $webOut }
Copy-Item -Recurse -Force (Join-Path $RepoRoot "clients\web\dist") $webOut
Copy-Item -Force (Join-Path $PSScriptRoot "iis-web.config") (Join-Path $webOut "web.config")

Write-Host "[4/4] Verifying zero dev demo credentials exist in production web bundle..."
$leaks = Select-String -Path (Join-Path $webOut "assets\*.js") -Pattern "DentErp@123|Admin@12345|owner@nilelab\.eg" -ErrorAction SilentlyContinue
if ($leaks) {
    throw "SECURITY CHECK FAILED: Dev demo strings found in production bundle!"
}

Write-Host "Production release ready at: $OutputDir (Zero dev demo strings verified!)"
