# Dent ERP — Project Rules & Context

Multi-tenant SaaS ERP for dental laboratories in Egypt: case intake (FDI 32-tooth odontogram), production tracking, file attachments, doctor portfolios, Excel exports, single/consolidated lab-branded invoicing, automated double-entry accounting, and Egyptian Tax Authority (ETA) e-invoicing.

## Stack

| Layer | Technology |
|---|---|
| Backend | ASP.NET Core Web API (`net10.0`), Clean Architecture: `Domain ← Application ← Infrastructure / Api` |
| Database | SQL Server + EF Core 10 (dev: LocalDB `DentErpDevDb`) |
| Web | React 19 + Vite + TypeScript + Tailwind CSS v4 + `shadcn/ui` + `21st.dev` in `clients/web` |
| Desktop | WPF (`.NET 10`) + `WPF-UI` in `clients/desktop` |
| Mobile | `.NET MAUI` (`.NET 10`) + Community Toolkit in `clients/mobile` |
| Shared C# SDK | `src/DentERP.Client` (NSwag-generated from `/openapi/v1.json`) |
| API Contract | OpenAPI at `/openapi/v1.json`; web regenerates via `npm.cmd run gen:api` |

## Run

- API: `dotnet run --project src/DentERP.Api` -> `http://localhost:5280`, Scalar docs at `/scalar`, health at `/health`
- Web: `cd clients/web; npm.cmd run dev` -> `http://localhost:5173`
- Tests: `dotnet test`
- Migrations: `dotnet ef migrations add <Name> -p src/DentERP.Infrastructure -s src/DentERP.Api`

## Rules

1. Reply to the owner in Egyptian Arabic. Code, comments, commits, and docs are in English.
2. `DentERP.Domain` references nothing. Business rules live in `Domain`/`Application`, never in controllers or UI.
3. Every API change: update DTOs, regenerate the typed client (`gen:api`), and add or adjust a test.
4. Money is `decimal(18,5)`, dates are UTC (`DateTimeOffset`), and every list endpoint is paginated (`PagedResult<T>`).
5. Strict multi-tenancy: every `ITenantEntity` is filtered by `TenantId` from the authenticated JWT claim via EF Core Global Query Filters.
6. No secrets in git. Secrets live in `dotnet user-secrets` or `.env` (git-ignored); `config.example.env` holds placeholders only.
7. Bilingual AR/EN with logical CSS (`ms-`/`me-`/`ps-`/`pe-`) and dual Light/Dark themes matching `DESIGN.md`.
8. Follow TDD and commit after each tested chunk. Specs and phased roadmap live in `docs/prd.md`, `DESIGN.md`, and `docs/plan.md`.
