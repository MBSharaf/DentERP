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
| `Email__SmtpHost` / `Email__SmtpPort` | SMTP server of your mail provider (port 587 with STARTTLS). Empty host turns email off |
| `Email__SmtpUsername` / `Email__SmtpPassword` | SMTP login (secret) |
| `Email__FromAddress` | Sender, e.g. `no-reply@example.com` (the domain needs SPF/DKIM records at the provider) |
| `Email__PublicAppUrl` | Public HTTPS address of the app; verification links point here |

> **Email:** with SMTP set, new labs get a "confirm your email" link and *Forgot password* emails a
> 6-digit code (30 minutes, single use) straight to the account. Without SMTP, nothing is emailed:
> new accounts are not asked to verify, and reset requests go to the lab owner (staff) or the platform
> team (lab owners), who issue the code by hand.

> **Subscription payments:** labs pay by InstaPay or mobile wallet to the platform number and report the
> transaction number in the app. Staff with *Approve payments* confirm or reject each report on
> Platform Finance; confirming activates the plan. There is no payment gateway and nothing to configure.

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

## Shared Hostinger VPS (denttag.com, live since 2026-12-14)

The server also runs other sites (its own nginx on 80/443, other containers). Denttag stays inside
`/opt/denttag` and the `denttag-*` containers; never edit other sites' nginx files, containers or databases.

- **Stack:** `deploy/docker-compose.prod.yml` + `deploy/vps/docker-compose.vps.yml` (Caddy off, web on
  `127.0.0.1:8090`, private SQL Server capped at 1.5 GB). Secrets live only in `/opt/denttag/deploy/.env` (root, 600).
- **Edge:** host nginx site `/etc/nginx/sites-available/denttag` (from `deploy/vps/nginx-denttag.conf`),
  certificate by certbot (`certbot --nginx -d denttag.com -d www.denttag.com`), renewed by the existing certbot timer.
- **Release:** build on a workstation, upload only the output, rebuild the two light images:
  ```powershell
  dotnet publish src/Denttag.Api/Denttag.Api.csproj -c Release -o deploy/out/api
  cd clients/web; npm.cmd run build; Copy-Item -Recurse -Force dist ../../deploy/out/web; cd ../..
  tar czf - deploy/docker-compose.prod.yml deploy/nginx.conf deploy/sql-init.sql deploy/vps deploy/out | ssh root@<server> 'tar xzf - -C /opt/denttag'
  ssh root@<server> 'cd /opt/denttag/deploy && docker compose -p denttag -f docker-compose.prod.yml -f vps/docker-compose.vps.yml --env-file .env up -d --build'
  ```
  Delete `deploy/out/web` before copying so old bundles do not pile up. Migrations run on API start.
- **Backups:** `deploy/vps/backup-denttag.sh`, root cron at 02:30 Cairo time. Database backup (checksummed,
  verified) and uploaded files, gzip + AES-256 (`BACKUP_PASSPHRASE` in `.env`), kept 35 days in
  `/opt/denttag/deploy/backups`. The encrypted database file is emailed to `BACKUP_EMAIL_TO` through Gmail
  SMTP once `BACKUP_SMTP_APP_PASSWORD` (a Google App Password) is set; failures send an alert email.
  Log: `/var/log/denttag-backup.log`. **Keep a copy of `BACKUP_PASSPHRASE` off the server**, or the
  emailed backups cannot be opened if the server is lost.
- **Restore:** `deploy/vps/restore-denttag.sh <file.bak.gz.enc>` (asks to type RESTORE). To open a backup
  elsewhere: `openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -in <file> | gunzip > DenttagProdDb.bak`.
- **Email:** the site sends from `denttag1@gmail.com` through Gmail SMTP (`SMTP_HOST=smtp.gmail.com`, port 587).
  The Google App Password lives only in `.env`. Set or change any secret without it showing on screen:
  `ssh -t root@<server> /opt/denttag/deploy/vps/set-secret.sh SMTP_PASSWORD` (or `BACKUP_SMTP_APP_PASSWORD`).
  Gmail allows about 500 messages a day; move to a transactional provider if signups grow past that.
- **Monitoring:** UptimeRobot (account denttag1@gmail.com) checks `https://denttag.com/health` and the home page
  every 5 minutes and emails on failure. Errors go to Sentry (web and API share one project).
- **Search:** Google Search Console property `https://denttag.com/` (owner's Google account), sitemap submitted.
