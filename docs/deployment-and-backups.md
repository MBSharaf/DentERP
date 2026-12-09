# Denttag — Production Deployment, Backups & Operations Runbook

## 1. Environment & Secrets Checklist

Never commit secrets to Git. Configure production settings via environment variables, Azure Key Vault, or `dotnet user-secrets` (local):

| Key | Purpose |
|---|---|
| `ConnectionStrings__DefaultConnection` | SQL Server production connection string with `Encrypt=True;TrustServerCertificate=False` |
| `Jwt__SigningKey` | 256-bit cryptographically random secret (`openssl rand -base64 48`) |
| `Storage__RootPath` | Dedicated SSD/network volume for tenant STL/PDF/logo files |
| `Cors__AllowedOrigins__0` | Production HTTPS origin of React web client |
| `ASPNETCORE_ENVIRONMENT` | `Production` |
| `Paymob__SecretKey` | Paymob dashboard → Settings → Account info → Secret key (server only) |
| `Paymob__PublicKey` | Paymob dashboard → Settings → Account info → Public key |
| `Paymob__HmacSecret` | Paymob dashboard → Settings → Account info → HMAC; verifies transaction callbacks |
| `Paymob__IntegrationIds` | Comma-separated payment integration ids to offer (card, mobile wallet), e.g. `123456,234567` |
| `Paymob__PublicAppUrl` | Public HTTPS address of the app, e.g. `https://erp.example.com` (callback and return URLs are built from it) |
| `Email__SmtpHost` / `Email__SmtpPort` | SMTP server of your mail provider (port 587 with STARTTLS). Empty host turns email off |
| `Email__SmtpUsername` / `Email__SmtpPassword` | SMTP login (secret) |
| `Email__FromAddress` | Sender, e.g. `no-reply@example.com` (the domain needs SPF/DKIM records at the provider) |
| `Email__PublicAppUrl` | Public HTTPS address of the app; verification links point here |

> **Email:** with SMTP set, new labs get a "confirm your email" link and *Forgot password* emails a
> 6-digit code (30 minutes, single use) straight to the account. Without SMTP, nothing is emailed:
> new accounts are not asked to verify, and reset requests go to the lab owner (staff) or the platform
> team (lab owners), who issue the code by hand.

> **Paymob callback:** in the Paymob dashboard set the *Transaction processed callback* to
> `{PublicAppUrl}/api/v1/payments/paymob/webhook`. The API rejects callbacks whose HMAC does not match
> `Paymob__HmacSecret`, and it only activates a package when the paid amount matches the checkout.
> Paymob cannot reach `localhost`, so test the full flow on a public URL (or a tunnel) with Paymob's test keys.
>
> Local development uses user-secrets (placeholders shown, never commit real values):
> ```powershell
> dotnet user-secrets set "Paymob:SecretKey" "<secret-key>" --project src/Denttag.Api
> dotnet user-secrets set "Paymob:PublicKey" "<public-key>" --project src/Denttag.Api
> dotnet user-secrets set "Paymob:HmacSecret" "<hmac-secret>" --project src/Denttag.Api
> dotnet user-secrets set "Paymob:IntegrationIds" "<card-id>,<wallet-id>" --project src/Denttag.Api
> dotnet user-secrets set "Paymob:PublicAppUrl" "https://<your-tunnel-or-domain>" --project src/Denttag.Api
> ```

> **Data Protection Key Ring:** Persist ASP.NET Core DataProtection keys to a durable encrypted volume or Azure Key Vault (`PersistKeysToFileSystem` / `ProtectKeysWithCertificate`) so encrypted data and sign-in tokens remain readable across container/server restarts.

## 2. Database Migrations

Apply EF Core migrations cleanly during release deployment (never run `EnsureCreated` in production):

```powershell
dotnet ef database update --project src/Denttag.Infrastructure --startup-project src/Denttag.Api
```

## 3. SQL Server Automated Backups & Restore Drill

1. **Daily Full Backup (02:00 Cairo Time)** + **Hourly Transaction Log Backup**:
   ```sql
   BACKUP DATABASE [DenttagProdDb]
   TO DISK = N'E:\SqlBackups\DenttagProdDb_Full.bak'
   WITH COMPRESSION, CHECKSUM, INIT, STATS = 10;
   ```
2. **Off-site Replication:** Copy `.bak` + `.trn` files and the `Storage__RootPath` attachment directory nightly to encrypted object storage (S3/Azure Blob/GCS).
3. **Monthly Restore Verification Drill:** Restore the latest `.bak` into a staging SQL Server instance, run `DBCC CHECKDB`, and verify trial-balance invariants (`SUM(Debit) == SUM(Credit)`) per tenant.

## 4. Client Packaging

- **React Web (`clients/web`):** `npm.cmd run build` → serve `dist/` behind IIS / Nginx / Caddy with HTTPS and SPA fallback to `index.html`.
- **WPF Desktop (`clients/desktop`):** `dotnet publish clients/desktop/Denttag.Desktop.csproj -c Release -r win-x64 --self-contained false` (install on lab reception PCs).
- **`.NET MAUI` Mobile (`clients/mobile`):** Requires the `.NET MAUI` workload:
  ```powershell
  dotnet workload install maui
  dotnet build clients/mobile/Denttag.Mobile.csproj -f net10.0-android
  ```

## 5. Security & Multi-Tenant Guarantees

- Every tenant-owned entity enforces `ITenantEntity` via EF Core Global Query Filters + `TenantAndAuditSaveChangesInterceptor`.
- All invoices freeze `LabProfileSnapshotJson` at issuance so subsequent lab branding changes never mutate historical invoices.
- Case attachments are validated by magic bytes (`.exe` renamed to `.stl`/`.png` is rejected) and streamed strictly inside the authenticated tenant scope.
