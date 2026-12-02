# Dent ERP (`دنت إي آر بي`)

Multi-tenant SaaS ERP for dental laboratories in Egypt built with Clean Architecture on `.NET 10`, SQL Server + EF Core 10, React + TypeScript + Three.js WebGL, WPF Fluent Desktop, and `.NET MAUI` Mobile.

## Solution Layout

- `src/DentERP.Domain` — Pure domain entities, FDI 32-tooth validator, pricing engine, domain exceptions.
- `src/DentERP.Application` — Use-case contracts and DTOs across Auth, Lab Profile, Catalog, Doctors, Cases, Attachments, Invoices, Accounting, Dashboard, and Egypt ETA.
- `src/DentERP.Infrastructure` — EF Core 10 + SQL Server (`DentErpDevDb`), multi-tenant global query filters & audit interceptor, QuestPDF branded invoice/job-ticket renderer, ClosedXML Excel exporter, Double-Entry Accounting engine, Egypt ETA v1.0 / v1.2 canonical serializer & encrypted config service, and dev demo seeder.
- `src/DentERP.Api` — ASP.NET Core Web API (`net10.0`), OpenAPI `/openapi/v1.json`, Scalar `/scalar`, `/health`.
- `src/DentERP.Client` — Shared typed C# SDK consumed by Desktop and Mobile.
- `clients/web` — Bilingual (AR RTL / EN LTR), Light/Dark React 19 + Vite + Tailwind v4 + Recharts + Three.js 3D Web ERP.
- `clients/desktop` — Windows WPF (`WPF-UI`) Fluent Desktop app with silent PDF printing, SQLite offline draft queue, and Windows X509/CAdES-BES USB e-Token ETA signer bridge.
- `clients/mobile` — `.NET MAUI` mobile companion (`net10.0-android;net10.0-ios`). Requires `dotnet workload install maui` before compiling.
- `tests/DentERP.Domain.Tests` & `tests/DentERP.Integration.Tests` — Unit + end-to-end integration test suites.

## Quick Start (Local Development)

```powershell
# 1. Start Backend API (http://localhost:5280 — auto-migrates and seeds demo labs in Development)
dotnet run --project src/DentERP.Api --launch-profile http

# 2. Start React Web App (http://localhost:5173)
Set-Location clients/web
npm.cmd run dev

# 3. Run WPF Desktop Workstation
dotnet run --project clients/desktop/DentERP.Desktop.csproj

# 4. Run All Tests
dotnet test
```

## Development Demo Accounts (Multi-Tenant Verification)

| Tenant | Email | Password |
|---|---|---|
| Nile Digital Dental Lab (Lab 1) | `owner@nilelab.eg` | `DentErp@123` |
| Cairo Precision CAD/CAM Lab (Lab 2) | `owner@cairolab.eg` | `DentErp@123` |
| Platform SuperAdmin | `admin@denterp.eg` | `Admin@12345` |

## Documentation

- [DESIGN.md](./DESIGN.md) — Brand identity, 4-color Light/Dark tokens, typography, and component system.
- [docs/prd.md](./docs/prd.md) — Full Product Requirements Document, ERD, RBAC matrix, and REST API specification.
- [docs/plan.md](./docs/plan.md) — 10-phase modular implementation roadmap.
- [docs/deployment-and-backups.md](./docs/deployment-and-backups.md) — Production deployment, secrets, SQL Server backups, and restore drill runbook.
