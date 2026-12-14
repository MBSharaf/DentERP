# دنت تاج (`Denttag`)

Production-ready multi-tenant SaaS ERP for dental laboratories in Egypt, built with Clean Architecture on **`.NET 10`**, **SQL Server + EF Core 10**, **React 19 + TypeScript + Tailwind v4 + Three.js WebGL (PWA)**, **WPF Fluent Desktop**, and **`.NET MAUI` Mobile**.

---

## Core Modules & Capabilities

- **Multi-Tenant Dental Lab Operations (`src/Denttag.*`, `clients/web`):**
  - Exocad-style 32-tooth FDI odontogram, lab-managed restoration catalog, doctor profiles with multiple clinic branches & custom price lists, central incisor shade diagram canvas.
  - **A5 Lab Job Tickets (PDF)** with QR + **Thermal Case Box Barcode/QR Stickers (`50×30mm`, `60×40mm`, `A4`)** + **Quick Barcode/QR Scanner** (USB handheld + mobile camera).
  - **Built-in 3D CAD Viewer (`STL / OBJ / PLY`)** with dental materials (Zirconia, Stone, Wireframe, X-Ray), camera presets, and live `mm` dimensions HUD (max 50 MB upload with magic-byte validation).
  - **Production Pipeline & Technician Dispatch (Drag & Drop):** per-technician scoped visibility, direct technician assignment on case intake, Remake fault attribution, and **Technician Productivity, Commissions & Quality Score (`Remake Rate`)** with 1-click Expense/Accounting posting and Arabic RTL Excel export.
  - **Warehouse & Suppliers:** stock tracking, reorder alerts, supplier payables, cash/credit purchases, and Excel export.
  - **Invoicing & Double-Entry Accounting:** single & consolidated lab-branded PDF invoices, payment allocation, expenses, Trial Balance, P&L, Doctor Statements, and Arabic RTL Excel exports across all financial views.
- **SaaS Subscription & Platform Control Center:**
  - New self-registered labs wait for platform approval; the 30-day free trial (1 per unique normalized Egyptian mobile number) starts on approval. Packages (25% off + free months): 3 months + 1 free (`4,700 EGP`), 6 months + 2 free (`9,000 EGP`), and 12 months + 3 free (`18,750 EGP`), auto-lockout paywall, 1-time 7-day grace request (CEO can grant exceptional grace > 7 days), and payment by InstaPay or mobile wallet to the platform number: the lab reports the transaction number and staff confirm it on Platform Finance, which activates the package.
  - **CEO Dashboard & Unified Platform Admin** (strictly no sales team), Platform Finance & Ledger, Tenant 360° Profile, Support Tickets Desk, Promo Codes, Broadcast Announcements, Persistent In-App Notifications, Universal Global Search (`Ctrl+K`), and **CEO System Health & Error Monitor**.
- **Enterprise Security & Scale Hardening:**
  - Strict Backend-first authorization, EF Core Multi-Tenant Global Query Filters, PBKDF2 password hashing, JWT + rotating refresh tokens, supervised 6-digit expiring OTP password resets, ASP.NET Core Rate Limiting (`429`), Security Headers (`HSTS`, `X-Frame-Options: DENY`, `nosniff`, `Permissions-Policy`), static SQL atomic sequence generator, SQL-side pagination (`AsSplitQuery`), and aggressive frontend `React.lazy` code splitting (~103 KB initial shell).

---

## Repository Layout

| Path | Description |
|---|---|
| `src/Denttag.Domain` | Pure domain entities, enums, FDI tooth validator, pricing rules |
| `src/Denttag.Application` | Use-case interfaces, DTOs, file signature validator |
| `src/Denttag.Infrastructure` | EF Core 10 + SQL Server, migrations, Identity/JWT, atomic sequences, QuestPDF, ClosedXML, accounting engine |
| `src/Denttag.Api` | ASP.NET Core Web API (`net10.0`), rate limiting, security headers, subscription guard, `/health` |
| `src/Denttag.Client` | Shared typed C# SDK consumed by Desktop & Mobile |
| `clients/web` | Bilingual (`AR RTL` / `EN LTR`), Light/Dark React 19 + Vite PWA |
| `clients/desktop` | Windows WPF (`WPF-UI`) Fluent Desktop workstation |
| `clients/mobile` | `.NET MAUI` mobile companion (`net10.0-android;net10.0-ios`) |
| `deploy/` | Production Docker (`docker-compose.prod.yml`, Nginx), Windows IIS publisher, and automated SQL/Storage Backup & Restore scripts |
| `tests/` | `Denttag.Domain.Tests` (10 unit tests) + `Denttag.Integration.Tests` (22 E2E, security & concurrency stress tests) |

---

## Quick Start (Local Development)

```powershell
# 1. Start Backend API (http://localhost:5280 — auto-migrates and seeds demo labs in Development only)
dotnet run --project src/Denttag.Api --launch-profile http

# 2. Start React Web App (http://localhost:5173)
Set-Location clients/web
npm install
npm run dev

# 3. Run All Domain, Integration, Security & Concurrency Tests
dotnet test Denttag.slnx
```

## Production Deployment (Docker or Windows IIS)

1. Copy [`config.example.env`](./config.example.env) to `deploy/.env` and fill strong production secrets (`SQL_SA_PASSWORD`, `SQL_APP_PASSWORD`, `JWT_SIGNING_KEY`, `DOMAIN`, `ACME_EMAIL`, `CEO_EMAIL`, `CEO_PASSWORD`). Point the domain's DNS at the server first: Caddy issues the HTTPS certificate automatically.
2. **Docker (Linux/Windows VPS):**
   ```bash
   docker compose -f deploy/docker-compose.prod.yml --env-file deploy/.env up -d --build
   ```
3. **Windows Server + IIS:**
   ```powershell
   .\deploy\publish-windows.ps1
   ```
4. **Automated Daily Backups:** Schedule [`deploy/backup-denttag.ps1`](./deploy/backup-denttag.ps1) (Windows Task Scheduler) or [`deploy/backup-denttag.sh`](./deploy/backup-denttag.sh) (Linux cron).

## Documentation

- [DESIGN.md](./DESIGN.md) — Brand identity, 4-color Light/Dark tokens, typography, and component system.
- [docs/prd.md](./docs/prd.md) — Full Product Requirements Document, ERD, RBAC matrix, and API specification.
- [docs/dec8-launch-plan.md](./docs/dec8-launch-plan.md) — Production launch hardening & feature architecture.
- [docs/deployment-and-backups.md](./docs/deployment-and-backups.md) — Production deployment, secrets, SQL Server backups, and restore drill runbook.
