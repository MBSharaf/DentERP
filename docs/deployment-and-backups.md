# Dent ERP — Production Deployment, Backups & Operations Runbook

## 1. Environment & Secrets Checklist

Never commit secrets to Git. Configure production settings via environment variables, Azure Key Vault, or `dotnet user-secrets` (local):

| Key | Purpose |
|---|---|
| `ConnectionStrings__DefaultConnection` | SQL Server production connection string with `Encrypt=True;TrustServerCertificate=False` |
| `Jwt__SigningKey` | 256-bit cryptographically random secret (`openssl rand -base64 48`) |
| `Storage__RootPath` | Dedicated SSD/network volume for tenant STL/PDF/logo files |
| `Cors__AllowedOrigins__0` | Production HTTPS origin of React web client |
| `ASPNETCORE_ENVIRONMENT` | `Production` |

> **Data Protection Key Ring:** Persist ASP.NET Core DataProtection keys to a durable encrypted volume or Azure Key Vault (`PersistKeysToFileSystem` / `ProtectKeysWithCertificate`) so per-lab encrypted Egypt ETA credentials remain readable across container/server restarts.

## 2. Database Migrations

Apply EF Core migrations cleanly during release deployment (never run `EnsureCreated` in production):

```powershell
dotnet ef database update --project src/DentERP.Infrastructure --startup-project src/DentERP.Api
```

## 3. SQL Server Automated Backups & Restore Drill

1. **Daily Full Backup (02:00 Cairo Time)** + **Hourly Transaction Log Backup**:
   ```sql
   BACKUP DATABASE [DentErpProdDb]
   TO DISK = N'E:\SqlBackups\DentErpProdDb_Full.bak'
   WITH COMPRESSION, CHECKSUM, INIT, STATS = 10;
   ```
2. **Off-site Replication:** Copy `.bak` + `.trn` files and the `Storage__RootPath` attachment directory nightly to encrypted object storage (S3/Azure Blob/GCS).
3. **Monthly Restore Verification Drill:** Restore the latest `.bak` into a staging SQL Server instance, run `DBCC CHECKDB`, and verify trial-balance invariants (`SUM(Debit) == SUM(Credit)`) per tenant.

## 4. Client Packaging

- **React Web (`clients/web`):** `npm.cmd run build` → serve `dist/` behind IIS / Nginx / Caddy with HTTPS and SPA fallback to `index.html`.
- **WPF Desktop (`clients/desktop`):** `dotnet publish clients/desktop/DentERP.Desktop.csproj -c Release -r win-x64 --self-contained false` (install on lab reception PCs with Egypt Trust / MCDR USB e-Token drivers for live ETA CAdES-BES signing).
- **`.NET MAUI` Mobile (`clients/mobile`):** Requires the `.NET MAUI` workload:
  ```powershell
  dotnet workload install maui
  dotnet build clients/mobile/DentERP.Mobile.csproj -f net10.0-android
  ```

## 5. Security & Multi-Tenant Guarantees

- Every tenant-owned entity enforces `ITenantEntity` via EF Core Global Query Filters + `TenantAndAuditSaveChangesInterceptor`.
- All invoices freeze `LabProfileSnapshotJson` at issuance so subsequent lab branding changes never mutate historical invoices.
- Case attachments are validated by magic bytes (`.exe` renamed to `.stl`/`.png` is rejected) and streamed strictly inside the authenticated tenant scope.
