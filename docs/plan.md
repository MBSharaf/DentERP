# Dent ERP — Modular Master Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:subagent-driven-development` (recommended for this multi-module ERP) or `superpowers:executing-plans` to implement this plan phase-by-phase and task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. Pause at every **Phase Review Gate** when the owner wants to inspect progress.

**Goal:** Build **Dent ERP**, a production-grade multi-tenant SaaS ERP for Egyptian dental laboratories featuring an exocad-style 32-tooth FDI case workstation, fast global search, doctor Excel exports, single & consolidated lab-branded invoicing with Egyptian ETA e-invoicing, case file storage, automated double-entry accounting, and an executive Bento dashboard across Web (React Vite), Desktop (WPF), and Mobile (.NET MAUI).

**Architecture:** Clean Architecture `.NET 10` backend (`Domain ← Application ← Infrastructure / Api`) backed by SQL Server + EF Core 10 with shared-database `TenantId` Global Query Filters and an automated double-entry accounting sub-ledger. A single OpenAPI `/openapi/v1.json` contract generates typed clients for React (`openapi-typescript`) and a shared C# SDK (`src/DentERP.Client`) consumed by both WPF Desktop (`WPF-UI`) and `.NET MAUI` Mobile.

**Tech Stack:** `.NET 10` (`net10.0`), ASP.NET Core Web API, EF Core 10 + SQL Server (`(localdb)\MSSQLLocalDB` dev), ASP.NET Core Identity + JWT Bearer, Scalar OpenAPI, DevExpress Office File API (PDF & Excel), React 19 + Vite + TypeScript + Tailwind CSS v4 + `shadcn/ui` + `21st.dev` (`Origin UI`, `ReUI`, `Tremor/Recharts`, `TanStack Table`, `Three.js`), WPF + `WPF-UI`, `.NET MAUI` + Community Toolkit, xUnit + WebApplicationFactory.

**Spec:** [`docs/prd.md`](./prd.md) & [`DESIGN.md`](../DESIGN.md)

---

## Global Constraints
- Target framework is `net10.0` (machine SDK `10.0.403`); pin all EF Core / ASP.NET NuGet packages to exact `10.0.x` versions via Central Package Management (`Directory.Packages.props`, created **after** all `.csproj` projects via `centralize-packages.ps1`).
- Dependency flow strictly `DentERP.Domain ← DentERP.Application ← DentERP.Infrastructure / DentERP.Api`. `DentERP.Domain` has zero NuGet or project references.
- Every monetary column uses `decimal(18,5)`; all dates/times are UTC `DateTimeOffset`; every list endpoint is paginated (`PagedResult<T>`).
- Strict multi-tenancy: every `ITenantEntity` is filtered by `TenantId` from JWT claim `tenant_id` via EF Core Global Query Filter and stamped/validated by `TenantSaveChangesInterceptor`.
- Bilingual AR/EN UI with native RTL/LTR logical CSS (`ms-`/`me-`/`ps-`/`pe-`) and exact 4-color palette (`#F5F5F5`, `#76ABAE`, `#303841`, `#FF5722`) in both Light and Dark modes.
- Secrets (JWT key, prod connection strings, ETA client secrets) live strictly in `dotnet user-secrets` or env vars; `config.example.env` holds placeholders only.
- Financial records (invoices, payments, journal entries, ETA documents) are never hard-deleted; voids/reversals post balanced counter-entries and audit logs.
- Every API DTO change regenerates both `clients/web/src/api/schema.d.ts` and `src/DentERP.Client`.

## Review Focus (Top 5 Subtle Failure Modes Guarded by Explicit Tests)
1. **Cross-Tenant ID Guessing (`IDOR`):** Lab B sending a valid `CaseId`, `DoctorId`, `InvoiceId`, or `AttachmentId` belonging to Lab A must always receive `404 Not Found` and zero bytes (never leak existence or data) — pinned in **Phase 1 Task 1.3** and **Phase 4 Task 4.2**.
2. **Double-Billing Race Condition on Consolidated Invoicing:** Two concurrent requests attempting to invoice the same `CaseId` (either twice in two single invoices, or one single + one consolidated) must allow only one to succeed and fail the second with `409 Conflict` via DB concurrency/unique check — pinned in **Phase 5 Task 5.1**.
3. **Lab Profile Mutation After Invoice Issuance:** Editing or deleting a lab's name, address, or tax number in Lab Profile must NOT mutate historical issued invoices (which render from their immutable `LabProfileSnapshotJson` while new invoices use the updated profile) — pinned in **Phase 5 Task 5.2**.
4. **ETA Canonical Rounding & Duplicate Submission Trap:** Line-level rounding vs document-level totals (`10.50` vs `10.5` literal text hashing) and retrying a timed-out HTTP 202 submission within 10 minutes must remain strictly idempotent by `internalId` and match ETA's ±0.5 tolerance — pinned in **Phase 7 Task 7.2**.
5. **Unbalanced Double-Entry Ledger or Stale Partial Payment Allocation:** Over-allocating a payment beyond its `UnallocatedAmount`, allocating more than an invoice's `BalanceDue`, or posting any `JournalEntry` where `SUM(Debit) != SUM(Credit)` must throw a domain invariant error and roll back atomically — pinned in **Phase 6 Task 6.1 & 6.2**.

---

## Repository & Module Map

```text
D:\DentERP\
├─ DentERP.sln
├─ Directory.Build.props
├─ Directory.Packages.props
├─ DESIGN.md
├─ AGENTS.md
├─ README.md
├─ config.example.env
├─ docs/
│  ├─ prd.md
│  └─ plan.md
├─ src/
│  ├─ DentERP.Domain/            # Pure entities, enums, value objects, domain invariants
│  ├─ DentERP.Application/       # Use cases, DTOs, interfaces, FluentValidation, pricing & accounting services
│  ├─ DentERP.Infrastructure/    # EF Core AppDbContext, migrations, Identity/JWT, Storage, DevExpress PDF/Excel, Eta/
│  ├─ DentERP.Api/               # Thin versioned controllers (/api/v1), ProblemDetails, OpenAPI/Scalar, Health
│  └─ DentERP.Client/            # Shared generated typed C# API client for WPF & MAUI
├─ tests/
│  ├─ DentERP.Domain.Tests/      # Fast unit tests (pricing, stages, odontogram validation, double-entry, ETA canonical)
│  └─ DentERP.Integration.Tests/ # WebApplicationFactory + LocalDB tests (tenant isolation, invoicing, exports)
└─ clients/
   ├─ web/                       # React 19 + Vite + TypeScript + Tailwind v4 + shadcn/21st.dev
   ├─ desktop/                   # WPF (.NET 10) + WPF-UI Fluent + Print + ETA USB Token Signer Bridge
   └─ mobile/                    # .NET MAUI (.NET 10) + Community Toolkit + QR Scanner
```

---

## Phase Index (Quick Review Roadmap)

| Phase | Module / Deliverable | Independently Reviewable Outcome |
|---|---|---|
| **Phase 0** | Solution Foundation & Clean Architecture Scaffold | Clean `.sln`, DB connection, `/health` Healthy, `/scalar` OpenAPI docs |
| **Phase 1** | Multi-Tenancy, Auth, RBAC & Audit Log | Login/JWT/Refresh, Tenant isolation proved by test, Staff roles & Audit interceptor |
| **Phase 2** | Lab Profile Branding Studio, Services & Doctors | Full Lab Profile + Logo/Stamp, Seeded Egyptian Dental Catalog, Doctors + Custom Prices |
| **Phase 3** | Dental Cases, FDI Odontogram & Production Workflow | Case CRUD, multi-line restorations, FDI validation, stages, remakes, fast search |
| **Phase 4** | Case File Attachments & Secure Digital Storage | Upload/Stream/Download STL/OBJ/PLY/Images/PDF with magic-byte & tenant checks |
| **Phase 5** | Invoicing Engine, Lab-Branded PDF & Excel Exports | Single & Consolidated invoices, double-billing guard, DevExpress PDF & `.xlsx` |
| **Phase 6** | Automated Double-Entry Accounting & Dashboard APIs | Chart of Accounts, Journal Entries, Payments, Expenses, P&L, Aging, Bento KPI APIs |
| **Phase 7** | Egyptian Tax Authority (ETA) E-Invoicing & E-Receipt | PreProd ETA v1.0 & v1.2, canonical serializer, CAdES-BES signing flow, poller |
| **Phase 8** | Web Application (`clients/web` — React Vite) | Full Bilingual RTL/LTR Dark/Light Bento ERP UI + LabStage-style Odontogram + 3D STL |
| **Phase 9** | Shared C# SDK, WPF Desktop & `.NET MAUI` Mobile | Desktop printing + ETA USB signer + offline drafts; Mobile KPI/QR/Courier; Final QA |

---

## Phase 0: Project Foundation & Clean Architecture Scaffold

**Phase Goal:** Establish the clean `.NET 10` solution, Central Package Management, EF Core SQL Server baseline, OpenAPI + Scalar, HealthChecks, and repository rules.

### Task 0.1: Repository Initialization & Solution Layout
**Files:**
- Create: `DentERP.sln`, `Directory.Build.props`, `.gitignore`, `config.example.env`, `AGENTS.md`, `README.md`
- Create: `src/DentERP.Domain/DentERP.Domain.csproj`, `src/DentERP.Application/DentERP.Application.csproj`, `src/DentERP.Infrastructure/DentERP.Infrastructure.csproj`, `src/DentERP.Api/DentERP.Api.csproj`
- Create: `tests/DentERP.Domain.Tests/DentERP.Domain.Tests.csproj`, `tests/DentERP.Integration.Tests/DentERP.Integration.Tests.csproj`
- Create: `Directory.Packages.props` (generated via `centralize-packages.ps1` **after** all `.csproj` files exist)

**Interfaces:**
- Produces: Clean Architecture project references (`Api -> Application, Infrastructure`; `Infrastructure -> Application`; `Application -> Domain`; `Domain -> none`).

- [ ] **Step 1:** Verify machine toolchain (`dotnet --list-sdks` includes `10.0.403`, `node -v`, `dotnet ef --version`).
- [ ] **Step 2:** Run `git init`, `dotnet new gitignore`, append Node/Vite/`.env`/storage ignores to `.gitignore`.
- [ ] **Step 3:** Create `.sln`, `Directory.Build.props` (`net10.0`, `Nullable=enable`, `ImplicitUsings=enable`, `TreatWarningsAsErrors=true` for `src`), all 4 `src/` projects and 2 `tests/` projects, wire project references.
- [ ] **Step 4:** Run `C:\Users\MMO\.gemini\config\plugins\team-dev-kit\skills\new-project\scripts\centralize-packages.ps1` to generate `Directory.Packages.props` without `NU1008`.
- [ ] **Step 5:** Add exact `10.0.x` pinned packages (`Microsoft.EntityFrameworkCore.SqlServer`, `Microsoft.EntityFrameworkCore.Design`, `Microsoft.AspNetCore.OpenApi`, `Scalar.AspNetCore`, `Microsoft.Extensions.Diagnostics.HealthChecks.EntityFrameworkCore`, `FluentValidation.DependencyInjectionExtensions`).
- [ ] **Step 6:** Create `config.example.env`, `AGENTS.md` (from team template tailored to Dent ERP), and `README.md`.
- [ ] **Step 7:** Verify `dotnet build` exits 0 with 0 warnings/errors.
- [ ] **Step 8:** Commit `chore: scaffold DentERP clean architecture solution`.

### Task 0.2: Base `AppDbContext`, `Program.cs`, OpenAPI, Scalar & `/health`
**Files:**
- Create: `src/DentERP.Domain/Common/BaseEntity.cs`, `src/DentERP.Domain/Common/ITenantEntity.cs`, `src/DentERP.Domain/Common/ISoftDeletable.cs`
- Create: `src/DentERP.Application/Common/PagedResult.cs`, `src/DentERP.Application/Common/PagedQuery.cs`
- Create: `src/DentERP.Infrastructure/Persistence/AppDbContext.cs`, `src/DentERP.Infrastructure/DependencyInjection.cs`
- Modify: `src/DentERP.Api/Program.cs`, `src/DentERP.Api/appsettings.Development.json`
- Test: `tests/DentERP.Integration.Tests/HealthEndpointTests.cs`

**Interfaces:**
- Produces: `ITenantEntity { Guid TenantId { get; set; } }`, `PagedResult<T>(IReadOnlyList<T> Items, int Page, int PageSize, int TotalCount, int TotalPages)`, `GET /health`, `GET /openapi/v1.json`, `GET /scalar`.

- [ ] **Step 1:** Write failing integration test `HealthEndpointTests.GetHealth_ReturnsHealthy()` using `WebApplicationFactory<Program>`.
- [ ] **Step 2:** Run `dotnet test tests/DentERP.Integration.Tests --filter HealthEndpointTests` → confirm FAIL.
- [ ] **Step 3:** Implement `BaseEntity`, `ITenantEntity`, `ISoftDeletable`, `PagedResult<T>`, `AppDbContext` configured for LocalDB `DentErpDevDb`, and wire `Program.cs` (`AddProblemDetails`, `UseExceptionHandler`, `AddOpenApi`, `MapScalarApiReference`, CORS from config, `AddHealthChecks().AddDbContextCheck<AppDbContext>()`).
- [ ] **Step 4:** Run `dotnet test` → confirm PASS; verify `/health` returns `Healthy` and `/scalar` loads.
- [ ] **Step 5:** Commit `feat(core): wire AppDbContext, OpenAPI Scalar, ProblemDetails, and health checks`.

> **Phase 0 Review Gate:** `dotnet build` & `dotnet test` green, LocalDB reachable, `/openapi/v1.json` & `/scalar` live.

---

## Phase 1: Multi-Tenancy, Identity, RBAC & Audit Logging

**Phase Goal:** Enforce bulletproof per-lab data isolation, JWT + Refresh Token authentication, Role permissions, Finance PIN lock, and automatic Audit Logging from day one.

### Task 1.1: Tenant Context, `Laboratory` & `AppUser` Entities
**Files:**
- Create: `src/DentERP.Domain/Entities/Laboratory.cs`, `src/DentERP.Domain/Entities/AuditLog.cs`, `src/DentERP.Domain/Enums/AppRoles.cs`, `src/DentERP.Domain/Enums/SubscriptionStatus.cs`
- Create: `src/DentERP.Application/Abstractions/ITenantContext.cs`, `src/DentERP.Application/Abstractions/ICurrentUser.cs`
- Create: `src/DentERP.Infrastructure/Identity/AppUser.cs`, `src/DentERP.Infrastructure/Identity/RefreshToken.cs`
- Create: `src/DentERP.Infrastructure/Persistence/Interceptors/TenantSaveChangesInterceptor.cs`, `src/DentERP.Infrastructure/Persistence/Interceptors/AuditSaveChangesInterceptor.cs`
- Modify: `src/DentERP.Infrastructure/Persistence/AppDbContext.cs`

**Interfaces:**
- Produces: `ITenantContext { Guid? TenantId { get; } bool IsPlatformAdmin { get; } }`, `ICurrentUser { Guid? UserId { get; } string? Role { get; } string? FullName { get; } }`.

- [ ] **Step 1:** Write failing unit tests in `tests/DentERP.Domain.Tests/Tenancy/TenantInterceptorTests.cs` verifying: (a) new `ITenantEntity` auto-receives current `TenantId`, (b) modifying an entity with mismatched `TenantId` throws `TenantViolationException`.
- [ ] **Step 2:** Run tests → confirm FAIL.
- [ ] **Step 3:** Implement `Laboratory`, `AppUser`, `RefreshToken`, `AuditLog`, Global Query Filters in `AppDbContext.OnModelCreating` (filtering all `ITenantEntity` by `TenantId` and `ISoftDeletable` by `!IsDeleted`), `TenantSaveChangesInterceptor`, and `AuditSaveChangesInterceptor`.
- [ ] **Step 4:** Add EF Core migration `InitialIdentityAndTenancy` and update LocalDB.
- [ ] **Step 5:** Run tests → confirm PASS.
- [ ] **Step 6:** Commit `feat(tenancy): add Laboratory tenant model, Global Query Filters, and Audit interceptor`.

### Task 1.2: JWT Authentication, Refresh Token Rotation & Finance Lock PIN
**Files:**
- Create: `src/DentERP.Application/Auth/IAuthService.cs`, `src/DentERP.Application/Auth/AuthDtos.cs`
- Create: `src/DentERP.Infrastructure/Identity/JwtTokenService.cs`, `src/DentERP.Infrastructure/Identity/AuthService.cs`
- Create: `src/DentERP.Api/Controllers/AuthController.cs`, `src/DentERP.Api/Authorization/PermissionPolicies.cs`
- Test: `tests/DentERP.Integration.Tests/Auth/AuthFlowTests.cs`

**Interfaces:**
- Produces: `POST /api/v1/auth/login`, `POST /api/v1/auth/refresh`, `POST /api/v1/auth/logout`, `GET /api/v1/auth/me`, `POST /api/v1/auth/change-password`, `POST /api/v1/auth/finance-pin/verify`.

- [ ] **Step 1:** Write failing integration tests for Login (valid/invalid + lockout throttle), Refresh token rotation (old refresh token rejected after rotation), and Finance PIN verification.
- [ ] **Step 2:** Run tests → confirm FAIL.
- [ ] **Step 3:** Implement `JwtTokenService` (claims: `sub`, `tenant_id`, `role`, `can_view_prices`), `AuthService`, RBAC authorization policies (`CanManageLab`, `CanManageCases`, `CanManageFinance`, `IsPlatformAdmin`), and `AuthController`.
- [ ] **Step 4:** Run tests → confirm PASS.
- [ ] **Step 5:** Commit `feat(auth): implement JWT auth, refresh token rotation, RBAC policies, and finance PIN`.

### Task 1.3: Multi-Tenant Onboarding, Staff Management & Cross-Tenant Isolation Proof
**Files:**
- Create: `src/DentERP.Application/Tenants/ITenantOnboardingService.cs`, `src/DentERP.Application/Staff/IStaffService.cs`
- Create: `src/DentERP.Infrastructure/Services/TenantOnboardingService.cs`, `src/DentERP.Infrastructure/Services/StaffService.cs`
- Create: `src/DentERP.Api/Controllers/AdminTenantsController.cs`, `src/DentERP.Api/Controllers/StaffController.cs`, `src/DentERP.Api/Controllers/AuditLogsController.cs`
- Test: `tests/DentERP.Integration.Tests/Tenancy/CrossTenantIsolationTests.cs`

**Interfaces:**
- Produces: `POST /api/v1/admin/tenants` (creates lab + owner + seeds defaults), `CRUD /api/v1/lab/staff`, `GET /api/v1/lab/audit-logs`.

- [ ] **Step 1:** Write failing integration test (**Review Focus #1**): provision Lab A and Lab B, authenticate as Lab B, verify Lab B cannot read/update/delete Lab A's staff, profile, or audit logs (always returns `404` or empty list).
- [ ] **Step 2:** Run tests → confirm FAIL.
- [ ] **Step 3:** Implement `TenantOnboardingService`, `StaffService`, and controllers.
- [ ] **Step 4:** Run tests → confirm PASS.
- [ ] **Step 5:** Commit `feat(tenancy): add lab onboarding, staff management, and cross-tenant isolation tests`.

> **Phase 1 Review Gate:** Two separate labs can log in concurrently; zero cross-tenant access possible; every mutation writes an `AuditLog` row.

---

## Phase 2: Lab Profile Branding Studio, Service Catalog & Doctors

**Phase Goal:** Enable every lab to customize its invoice profile freely (add/edit/delete fields, logo, stamp), manage its restoration catalog, and manage doctors/clinics with optional per-doctor custom price overrides.

### Task 2.1: Lab Profile & Invoice Branding Management
**Files:**
- Create: `src/DentERP.Application/LabProfile/ILabProfileService.cs`, `src/DentERP.Application/LabProfile/LabProfileDtos.cs`, `src/DentERP.Application/LabProfile/UpdateLabProfileValidator.cs`
- Create: `src/DentERP.Infrastructure/Services/LabProfileService.cs`
- Create: `src/DentERP.Api/Controllers/LabProfileController.cs`
- Test: `tests/DentERP.Integration.Tests/LabProfile/LabProfileTests.cs`

**Interfaces:**
- Produces: `GET /api/v1/lab/profile`, `PUT /api/v1/lab/profile` (includes add/edit/delete of `CustomInvoiceFields`, `PaymentInstructions`, `InvoiceDisplayOptions`), `POST/DELETE /api/v1/lab/profile/logo`, `POST/DELETE /api/v1/lab/profile/stamp`.

- [ ] **Step 1:** Write failing integration test verifying adding, updating, and removing custom invoice fields, payment instructions, tax ID, and logo/stamp upload + retrieval strictly scoped to the logged-in lab.
- [ ] **Step 2:** Run tests → confirm FAIL.
- [ ] **Step 3:** Implement `LabProfileService` (validating Egyptian 9-digit tax number when set, PNG/SVG/WEBP logo validation) and `LabProfileController`.
- [ ] **Step 4:** Run tests → confirm PASS.
- [ ] **Step 5:** Commit `feat(lab-profile): implement customizable lab profile and invoice branding endpoints`.

### Task 2.2: Dental Restoration Service Catalog & Default Egyptian Lab Seeder
**Files:**
- Create: `src/DentERP.Domain/Entities/LabService.cs`, `src/DentERP.Domain/Enums/ServiceUnitType.cs`
- Create: `src/DentERP.Application/Services/ILabServiceCatalog.cs`, `src/DentERP.Application/Services/LabServiceDtos.cs`
- Create: `src/DentERP.Infrastructure/Persistence/Seeders/DefaultLabCatalogSeeder.cs`, `src/DentERP.Infrastructure/Services/LabServiceCatalog.cs`
- Create: `src/DentERP.Api/Controllers/LabServicesController.cs`
- Test: `tests/DentERP.Integration.Tests/Services/LabServiceCatalogTests.cs`

**Interfaces:**
- Produces: `CRUD /api/v1/lab/services`, `DefaultLabCatalogSeeder.SeedForLabAsync(Guid tenantId)` (seeds all 14 standard Egyptian dental prosthetics including Digital Mockup).

- [ ] **Step 1:** Write failing test verifying onboarding a new lab seeds 14 active bilingual services (including 1 `IsMockupService = true`), and CRUD updates unit price in `decimal(18,5)`.
- [ ] **Step 2:** Run tests → confirm FAIL.
- [ ] **Step 3:** Implement `LabService` entity, EF migration `AddCatalogAndDoctors`, `DefaultLabCatalogSeeder` (hooked into `TenantOnboardingService`), and `LabServicesController`.
- [ ] **Step 4:** Run tests → confirm PASS.
- [ ] **Step 5:** Commit `feat(catalog): add lab restoration service catalog and Egyptian default seeder`.

### Task 2.3: Doctors, Multi-Clinic Branches & Per-Doctor Custom Price Lists
**Files:**
- Create: `src/DentERP.Domain/Entities/Doctor.cs`, `src/DentERP.Domain/Entities/DoctorClinic.cs`, `src/DentERP.Domain/Entities/DoctorServicePrice.cs`
- Create: `src/DentERP.Application/Doctors/IDoctorService.cs`, `src/DentERP.Application/Doctors/DoctorDtos.cs`, `src/DentERP.Application/Pricing/IPriceResolver.cs`
- Create: `src/DentERP.Infrastructure/Services/DoctorService.cs`, `src/DentERP.Application/Pricing/PriceResolver.cs`
- Create: `src/DentERP.Api/Controllers/DoctorsController.cs`
- Test: `tests/DentERP.Domain.Tests/Pricing/PriceResolverTests.cs`, `tests/DentERP.Integration.Tests/Doctors/DoctorsCrudTests.cs`

**Interfaces:**
- Produces: `CRUD /api/v1/doctors`, `CRUD /api/v1/doctors/{id}/clinics`, `GET/PUT /api/v1/doctors/{id}/prices`, `IPriceResolver.ResolveUnitPriceAsync(Guid doctorId, Guid serviceId) -> ResolvedPrice(decimal UnitPrice, PriceSource Source)`.

- [ ] **Step 1:** Write failing unit tests for `PriceResolver` (returns `DoctorCustom` when override exists, falls back to `LabDefault` otherwise) and integration tests for Doctors + Clinics CRUD + search by name/phone.
- [ ] **Step 2:** Run tests → confirm FAIL.
- [ ] **Step 3:** Implement entities, `PriceResolver`, `DoctorService`, and `DoctorsController`.
- [ ] **Step 4:** Run tests → confirm PASS.
- [ ] **Step 5:** Commit `feat(doctors): add doctor directory, multi-clinic support, and custom price resolver`.

> **Phase 2 Review Gate:** Lab can edit/delete invoice branding fields & logo, manage restoration catalog, register doctors with clinics, and set custom doctor prices.

---

## Phase 3: Dental Cases, FDI Odontogram Validation & Production Workflow

**Phase Goal:** Deliver the core dental lab case management engine matching the owner's `LabStage` intake workflow, production stages, remake handling, and high-speed global search.

### Task 3.1: `DentalCase`, `CaseItem`, `CaseStage` Entities & FDI Domain Rules
**Files:**
- Create: `src/DentERP.Domain/Entities/DentalCase.cs`, `src/DentERP.Domain/Entities/CaseItem.cs`, `src/DentERP.Domain/Entities/CaseStage.cs`, `src/DentERP.Domain/Entities/CaseHistory.cs`
- Create: `src/DentERP.Domain/Enums/CaseEnums.cs` (`CaseStatus`, `ProductionStage`, `StageStatus`, `ImpressionMode`, `DeliveryMethod`, `RemakeFaultParty`, `PriceSource`)
- Create: `src/DentERP.Domain/Rules/FdiToothValidator.cs`, `src/DentERP.Domain/Rules/CasePricingCalculator.cs`
- Test: `tests/DentERP.Domain.Tests/Cases/FdiToothValidatorTests.cs`, `tests/DentERP.Domain.Tests/Cases/CasePricingTests.cs`

**Interfaces:**
- Produces: `FdiToothValidator.ParseAndValidate(string csv) -> IReadOnlyList<int>` (validates FDI 11–18, 21–28, 31–38, 41–48, rejects duplicates/invalid like `19` or `00`), `CasePricingCalculator.Calculate(...)`.

- [ ] **Step 1:** Write failing unit tests for `FdiToothValidator` (valid upper/lower quadrants, deduplication, rejection of `19`/`51` invalid numbers), `CasePricingCalculator` (`PerTooth` vs `PerArch` vs `Flat`, discount clamp, `Mockup` forces Design stage only), and stage-to-case status rollup.
- [ ] **Step 2:** Run tests → confirm FAIL.
- [ ] **Step 3:** Implement Domain entities, enums, `FdiToothValidator`, `CasePricingCalculator`, and EF migration `AddDentalCases`.
- [ ] **Step 4:** Run tests → confirm PASS.
- [ ] **Step 5:** Commit `feat(cases-domain): add DentalCase aggregate, FDI validator, and pricing rules`.

### Task 3.2: Case Creation, Sequential Lab Case Numbering & Production Stage Transitions
**Files:**
- Create: `src/DentERP.Application/Cases/ICaseService.cs`, `src/DentERP.Application/Cases/CaseDtos.cs`, `src/DentERP.Application/Cases/CreateCaseValidator.cs`
- Create: `src/DentERP.Infrastructure/Services/CaseService.cs`
- Create: `src/DentERP.Api/Controllers/CasesController.cs`
- Test: `tests/DentERP.Integration.Tests/Cases/CaseLifecycleTests.cs`

**Interfaces:**
- Consumes: `IPriceResolver`.
- Produces: `POST /api/v1/cases`, `GET /api/v1/cases`, `GET /api/v1/cases/{id}`, `PUT /api/v1/cases/{id}`, `PATCH /api/v1/cases/{id}/stages/{stageId}`, `POST /api/v1/cases/{id}/remake`, `PATCH /api/v1/cases/{id}/delivery`.

- [ ] **Step 1:** Write failing integration tests: (a) creating a multi-tooth case generates `CASE-{YYYY}-00001` atomically per tenant and resolves doctor custom price, (b) starting first stage transitions Case to `InProduction` and completing all required stages transitions Case to `ReadyForDelivery`, (c) `Technician` role response masks prices (`UnitPrice = null`, `TotalAmount = null`), (d) creating a `LabFault` remake sets total to `0` and links `ParentCaseId`.
- [ ] **Step 2:** Run tests → confirm FAIL.
- [ ] **Step 3:** Implement atomic per-tenant sequence generator (row-locked `Laboratories.NextCaseNumber`), `CaseService`, and `CasesController`.
- [ ] **Step 4:** Run tests → confirm PASS.
- [ ] **Step 5:** Commit `feat(cases): implement case intake, stage workflow, role price masking, and remakes`.

### Task 3.3: Fast Global Search (`⌘K`) & Multi-Facet Case Filtering
**Files:**
- Create: `src/DentERP.Application/Cases/IGlobalSearchService.cs`, `src/DentERP.Application/Cases/CaseFilterQuery.cs`
- Create: `src/DentERP.Infrastructure/Services/GlobalSearchService.cs`
- Modify: `src/DentERP.Api/Controllers/CasesController.cs`
- Test: `tests/DentERP.Integration.Tests/Cases/CaseSearchTests.cs`

**Interfaces:**
- Produces: `GET /api/v1/cases/search?q=...` (grouped Cases, Doctors, Invoices), `GET /api/v1/cases` (filters: `q`, `doctorId`, `status`, `stage`, `shade`, `serviceId`, `fromDate`, `toDate`, `overdueOnly`, `urgentOnly`, `billingState`).

- [ ] **Step 1:** Write failing integration tests searching by exact Case Number (`CASE-2026-00007`), partial Case Number (`7`), Arabic/English Patient Name, and Doctor Name — verifying strict tenant isolation and accurate pagination counts.
- [ ] **Step 2:** Run tests → confirm FAIL.
- [ ] **Step 3:** Add composite SQL Server indexes in EF configuration (`(TenantId, CaseNumber)`, `(TenantId, PatientName)`, `(TenantId, DoctorId, CreatedAtUtc)`), implement `GlobalSearchService` and filter query pipeline.
- [ ] **Step 4:** Run tests → confirm PASS.
- [ ] **Step 5:** Commit `feat(search): implement indexed global search and multi-facet case filtering`.

> **Phase 3 Review Gate:** Full case intake, FDI validation, stage workflow, remakes, and millisecond search by doctor/patient/case# verified via tests.

---

## Phase 4: Case File Attachments & Digital Archive

**Phase Goal:** Allow labs to attach `.stl`, `.ply`, `.obj`, `.dcm`, images, and PDFs to any case and retrieve/download them securely anytime.

### Task 4.1: `IFileStorageService` & File Security Validator
**Files:**
- Create: `src/DentERP.Domain/Entities/CaseAttachment.cs`, `src/DentERP.Domain/Enums/AttachmentCategory.cs`
- Create: `src/DentERP.Application/Abstractions/IFileStorageService.cs`, `src/DentERP.Application/Attachments/FileSignatureValidator.cs`
- Create: `src/DentERP.Infrastructure/Storage/LocalFileStorageService.cs`
- Test: `tests/DentERP.Domain.Tests/Attachments/FileSignatureValidatorTests.cs`

**Interfaces:**
- Produces: `IFileStorageService { SaveAsync(Stream, StoragePath, CancellationToken); OpenReadAsync(string storageKey, CancellationToken); DeleteAsync(string storageKey, CancellationToken); }`, `FileSignatureValidator.Validate(string fileName, ReadOnlySpan<byte> headerBytes, long sizeBytes)`.

- [ ] **Step 1:** Write failing unit tests proving valid PNG/JPEG/PDF/ASCII-STL/Binary-STL/OBJ/PLY pass, while `.exe` renamed to `.jpg` or oversized files (>25MB image / >150MB STL) are rejected.
- [ ] **Step 2:** Run tests → confirm FAIL.
- [ ] **Step 3:** Implement `CaseAttachment`, EF migration `AddCaseAttachments`, `FileSignatureValidator`, and `LocalFileStorageService` (storing under `{StorageRoot}/{TenantId}/{Year}/{Month}/{Guid}{ext}` with SHA-256 hash).
- [ ] **Step 4:** Run tests → confirm PASS.
- [ ] **Step 5:** Commit `feat(storage): add local file storage abstraction and magic-byte validator`.

### Task 4.2: Case Attachment Upload, Listing, Download & Tenant Security Tests
**Files:**
- Create: `src/DentERP.Application/Attachments/ICaseAttachmentService.cs`, `src/DentERP.Application/Attachments/AttachmentDtos.cs`
- Create: `src/DentERP.Infrastructure/Services/CaseAttachmentService.cs`
- Create: `src/DentERP.Api/Controllers/CaseAttachmentsController.cs`
- Test: `tests/DentERP.Integration.Tests/Attachments/CaseAttachmentTests.cs`

**Interfaces:**
- Produces: `POST /api/v1/cases/{caseId}/attachments`, `GET /api/v1/cases/{caseId}/attachments`, `GET /api/v1/cases/{caseId}/attachments/{id}/download`, `DELETE /api/v1/cases/{caseId}/attachments/{id}`.

- [ ] **Step 1:** Write failing integration tests covering upload (image + STL), metadata listing, byte-identical streaming download, soft-delete, and (**Review Focus #1**) Lab B attempting to download Lab A's `AttachmentId` returns `404`.
- [ ] **Step 2:** Run tests → confirm FAIL.
- [ ] **Step 3:** Implement `CaseAttachmentService` and `CaseAttachmentsController` (configuring Kestrel/FormOptions request body limit up to 160MB on upload action only).
- [ ] **Step 4:** Run tests → confirm PASS.
- [ ] **Step 5:** Commit `feat(attachments): add secure case attachment upload, download, and isolation tests`.

> **Phase 4 Review Gate:** Uploading/downloading scans & clinical files works end-to-end with SHA-256 integrity and zero cross-tenant exposure.

---

## Phase 5: Invoicing Engine, Lab-Branded PDF & Doctor Excel Exports

**Phase Goal:** Enable issuing single-case invoices OR consolidated multi-case invoices per doctor, prevent double billing, render Lab-branded PDF invoices & Job Tickets, and export formatted Doctor Case sheets to Excel (`.xlsx`).

### Task 5.1: Invoice Aggregate, Single & Consolidated Issuance & Double-Billing Guard
**Files:**
- Create: `src/DentERP.Domain/Entities/Invoice.cs`, `src/DentERP.Domain/Entities/InvoiceLine.cs`, `src/DentERP.Domain/Enums/InvoiceEnums.cs`
- Create: `src/DentERP.Application/Invoices/IInvoiceService.cs`, `src/DentERP.Application/Invoices/InvoiceDtos.cs`
- Create: `src/DentERP.Infrastructure/Services/InvoiceService.cs`
- Create: `src/DentERP.Api/Controllers/InvoicesController.cs`
- Test: `tests/DentERP.Integration.Tests/Invoices/InvoiceIssuanceTests.cs`

**Interfaces:**
- Produces: `POST /api/v1/invoices/single-case`, `POST /api/v1/invoices/consolidated`, `GET /api/v1/invoices`, `GET /api/v1/invoices/{id}`, `POST /api/v1/invoices/{id}/void`, `POST /api/v1/invoices/{id}/credit-note`.

- [ ] **Step 1:** Write failing integration tests covering: (a) issuing single-case invoice sets `Case.InvoiceId`, (b) issuing consolidated invoice for 5 selected cases of Doctor X creates itemized lines per case & rejects mixed-doctor cases (`400`), (c) (**Review Focus #2**) issuing a second invoice containing an already-invoiced case fails with `409 Conflict`, (d) voiding an invoice releases `Case.InvoiceId` so it can be re-billed cleanly.
- [ ] **Step 2:** Run tests → confirm FAIL.
- [ ] **Step 3:** Implement `Invoice`, `InvoiceLine`, EF migration `AddInvoices`, snapshot serialization of active `Laboratory` profile into `Invoice.LabProfileSnapshotJson`, and `InvoiceService` inside a serializable/row-locked transaction.
- [ ] **Step 4:** Run tests → confirm PASS.
- [ ] **Step 5:** Commit `feat(invoices): implement single/consolidated invoicing and double-billing guard`.

### Task 5.2: Branded Lab PDF Invoice & Lab Job Ticket Generator (DevExpress Office File API)
**Files:**
- Create: `src/DentERP.Application/Documents/IDocumentExportService.cs`
- Create: `src/DentERP.Infrastructure/Documents/InvoicePdfRenderer.cs`, `src/DentERP.Infrastructure/Documents/JobTicketPdfRenderer.cs`
- Modify: `src/DentERP.Api/Controllers/InvoicesController.cs`, `src/DentERP.Api/Controllers/CasesController.cs`
- Test: `tests/DentERP.Integration.Tests/Documents/InvoicePdfTests.cs`

**Interfaces:**
- Produces: `GET /api/v1/invoices/{id}/pdf?format=a4|thermal80&lang=ar|en`, `GET /api/v1/cases/{id}/job-ticket.pdf`.

- [ ] **Step 1:** Write failing integration tests verifying: (a) generated PDF starts with `%PDF-` magic bytes and is non-empty for both `ar` (RTL) and `en` (LTR) formats, (b) (**Review Focus #3**) mutating Lab Profile name after Invoice #1 is issued leaves Invoice #1's PDF using the snapshotted original lab name while Invoice #2 uses the new lab name.
- [ ] **Step 2:** Run tests → confirm FAIL.
- [ ] **Step 3:** Implement `InvoicePdfRenderer` (rendering Lab Logo, Name, Tax ID, Commercial Register, Stamp, Custom Fields, Payment Instructions, Itemized Case Lines, VAT/Totals, QR code via DevExpress Office File API) and `JobTicketPdfRenderer` (case box slip with QR code + tooth list + shade).
- [ ] **Step 4:** Run tests → confirm PASS.
- [ ] **Step 5:** Commit `feat(pdf): add lab-branded bilingual PDF invoice and case job ticket generator`.

### Task 5.3: Doctor Cases Portfolio & Formatted Excel Export (`.xlsx`)
**Files:**
- Create: `src/DentERP.Infrastructure/Documents/DoctorCasesExcelExporter.cs`
- Modify: `src/DentERP.Api/Controllers/DoctorsController.cs`
- Test: `tests/DentERP.Integration.Tests/Documents/DoctorExcelExportTests.cs`

**Interfaces:**
- Produces: `GET /api/v1/doctors/{id}/cases` (paginated + uninvoiced filter), `GET /api/v1/doctors/{id}/cases/export-excel?from=...&to=...&status=...&lang=ar|en`.

- [ ] **Step 1:** Write failing integration test verifying `.xlsx` download returns valid OpenXML workbook (`PK` header), correct sheet title, exact count of doctor's cases matching date/status filters, and exact `SUM` formula matching DB totals.
- [ ] **Step 2:** Run tests → confirm FAIL.
- [ ] **Step 3:** Implement `DoctorCasesExcelExporter` using DevExpress Spreadsheet Document API with RTL/LTR support, Lab Header, styled header row (`#303841`), currency formatting, auto-fit widths, and summary footer row.
- [ ] **Step 4:** Run tests → confirm PASS.
- [ ] **Step 5:** Commit `feat(excel): add formatted bilingual doctor cases Excel export`.

> **Phase 5 Review Gate:** Lab can export any doctor's cases to `.xlsx`, issue single or multi-case consolidated invoices, and download lab-branded A4/thermal PDFs without double billing.

---

## Phase 6: Automated Double-Entry Accounting & Executive Dashboard APIs

**Phase Goal:** Turn Dent ERP into a real accounting ERP: automatic balanced double-entry journals on every invoice/payment/expense, doctor statements, aging receivables, P&L, and Bento dashboard analytics.

### Task 6.1: Chart of Accounts & Double-Entry `JournalEntry` Engine
**Files:**
- Create: `src/DentERP.Domain/Entities/LedgerAccount.cs`, `src/DentERP.Domain/Entities/JournalEntry.cs`, `src/DentERP.Domain/Entities/JournalLine.cs`
- Create: `src/DentERP.Application/Accounting/IAccountingEngine.cs`
- Create: `src/DentERP.Infrastructure/Persistence/Seeders/DefaultChartOfAccountsSeeder.cs`, `src/DentERP.Infrastructure/Accounting/AccountingEngine.cs`
- Test: `tests/DentERP.Domain.Tests/Accounting/JournalInvariantTests.cs`

**Interfaces:**
- Produces: `IAccountingEngine.PostJournalAsync(PostJournalRequest)` (enforces `Lines.Count >= 2` and `SUM(Debit) == SUM(Credit)` in `decimal(18,5)`).

- [ ] **Step 1:** Write failing unit test (**Review Focus #5a**) confirming an unbalanced journal entry throws `UnbalancedJournalException`, while balanced Invoice, Payment, Void Reversal, and Expense postings succeed cleanly.
- [ ] **Step 2:** Run tests → confirm FAIL.
- [ ] **Step 3:** Implement Ledger entities, EF migration `AddAccountingAndExpenses`, `DefaultChartOfAccountsSeeder` (hooked into `TenantOnboardingService`), `AccountingEngine`, and hook automatic journal posting into `InvoiceService` (issue/void/credit-note).
- [ ] **Step 4:** Run tests → confirm PASS.
- [ ] **Step 5:** Commit `feat(accounting): add chart of accounts and automated double-entry journal engine`.

### Task 6.2: Doctor Payments, Multi-Invoice Allocation & Lab Expenses
**Files:**
- Create: `src/DentERP.Domain/Entities/Payment.cs`, `src/DentERP.Domain/Entities/PaymentAllocation.cs`, `src/DentERP.Domain/Entities/Expense.cs`
- Create: `src/DentERP.Application/Accounting/IPaymentService.cs`, `src/DentERP.Application/Accounting/IExpenseService.cs`
- Create: `src/DentERP.Infrastructure/Services/PaymentService.cs`, `src/DentERP.Infrastructure/Services/ExpenseService.cs`
- Create: `src/DentERP.Api/Controllers/PaymentsController.cs`, `src/DentERP.Api/Controllers/ExpensesController.cs`
- Test: `tests/DentERP.Integration.Tests/Accounting/PaymentsAndExpensesTests.cs`

**Interfaces:**
- Consumes: `IAccountingEngine`.
- Produces: `POST/GET /api/v1/payments`, `POST /api/v1/payments/{id}/reverse`, `CRUD /api/v1/expenses`.

- [ ] **Step 1:** Write failing integration tests covering: (a) recording partial payment updates `Invoice.PaidAmount`, `BalanceDue`, and status `PartiallyPaid → Paid`, (b) lump-sum payment auto-allocates FIFO across oldest unpaid invoices, (c) (**Review Focus #5b**) attempting to allocate more than `Payment.UnallocatedAmount` or `Invoice.BalanceDue` returns `400`, (d) recording expense posts balanced `Dr Expense / Cr Cash-Bank`.
- [ ] **Step 2:** Run tests → confirm FAIL.
- [ ] **Step 3:** Implement `PaymentService`, `ExpenseService`, and controllers.
- [ ] **Step 4:** Run tests → confirm PASS.
- [ ] **Step 5:** Commit `feat(finance): add doctor payments, invoice allocations, and lab expense tracking`.

### Task 6.3: Financial Reports (Doctor Statement, P&L, Aging, Trial Balance) & Bento Dashboard APIs
**Files:**
- Create: `src/DentERP.Application/Accounting/IFinancialReportService.cs`, `src/DentERP.Application/Dashboard/IDashboardService.cs`, `src/DentERP.Application/Dashboard/DashboardDtos.cs`
- Create: `src/DentERP.Infrastructure/Services/FinancialReportService.cs`, `src/DentERP.Infrastructure/Services/DashboardService.cs`
- Create: `src/DentERP.Api/Controllers/AccountingReportsController.cs`, `src/DentERP.Api/Controllers/DashboardController.cs`
- Test: `tests/DentERP.Integration.Tests/Dashboard/AccountingAndDashboardTests.cs`

**Interfaces:**
- Produces: `GET /api/v1/doctors/{id}/statement`, `GET /api/v1/accounting/{pnl,aging-receivables,trial-balance}`, `GET /api/v1/dashboard/{summary,revenue-series,restoration-mix,pipeline,urgent-cases,top-doctors}`.

- [ ] **Step 1:** Write failing integration tests asserting Trial Balance `TotalDebit == TotalCredit`, P&L `NetProfit == Revenue - Discounts - Expenses`, Aging buckets (`0-30`, `31-60`, `61-90`, `90+`) match seeded invoice due dates, and Dashboard KPIs respect Finance Lock masking when header/role hides prices.
- [ ] **Step 2:** Run tests → confirm FAIL.
- [ ] **Step 3:** Implement `FinancialReportService` (with `.xlsx` export endpoints) and `DashboardService` (using optimized SQL group-by projections).
- [ ] **Step 4:** Run tests → confirm PASS.
- [ ] **Step 5:** Commit `feat(analytics): add financial statements and executive Bento dashboard APIs`.

> **Phase 6 Review Gate:** Full double-entry books reconcile to 0.00000; Doctor statements, Aging, P&L, and all Bento dashboard endpoints return exact verified figures.

---

## Phase 7: Egyptian Tax Authority (ETA) E-Invoicing v1.0 & E-Receipt v1.2

**Phase Goal:** Build a compliant, resilient, tax-audit-ready `Infrastructure/Eta/` module following the team's `eta-einvoicing` skill (PreProd first).

### Task 7.1: Per-Lab Encrypted ETA Configuration & `EtaDocument` Evidence Store
**Files:**
- Create: `src/DentERP.Domain/Entities/EtaConfiguration.cs`, `src/DentERP.Domain/Entities/EtaDocument.cs`, `src/DentERP.Domain/Enums/EtaEnums.cs`
- Create: `src/DentERP.Application/Eta/IEtaConfigService.cs`, `src/DentERP.Infrastructure/Eta/EtaConfigService.cs`
- Create: `src/DentERP.Api/Controllers/EtaController.cs`
- Test: `tests/DentERP.Integration.Tests/Eta/EtaConfigTests.cs`

**Interfaces:**
- Produces: `GET/PUT /api/v1/eta/config` (encrypts `ClientId` & `ClientSecret` via `IDataProtectionProvider`, never echoes raw secret back).

- [ ] **Step 1:** Write failing test proving raw `ClientSecret` is stored encrypted in SQL Server and masked (`••••`) on `GET`.
- [ ] **Step 2:** Run tests → confirm FAIL.
- [ ] **Step 3:** Implement `EtaConfiguration`, `EtaDocument`, EF migration `AddEtaInvoicing`, and `EtaConfigService`.
- [ ] **Step 4:** Run tests → confirm PASS.
- [ ] **Step 5:** Commit `feat(eta): add encrypted per-lab ETA configuration and evidence schema`.

### Task 7.2: ETA Document Mapper, Canonical Serializer & Golden-File Tests
**Files:**
- Create: `src/DentERP.Infrastructure/Eta/EtaInvoiceMapper.cs`, `src/DentERP.Infrastructure/Eta/EtaCanonicalSerializer.cs`, `src/DentERP.Infrastructure/Eta/EtaReceiptUuidBuilder.cs`
- Test: `tests/DentERP.Domain.Tests/Eta/EtaCanonicalSerializerTests.cs`

**Interfaces:**
- Produces: `EtaInvoiceMapper.MapToInvoiceV1Json(Invoice, Laboratory, Doctor)`, `EtaCanonicalSerializer.Serialize(JsonElement) -> string`, `EtaReceiptUuidBuilder.ComputeUuid(...)`.

- [ ] **Step 1:** Write failing golden-file unit tests (**Review Focus #4a**) verifying exact uppercase property-name concatenation, exact 5-decimal formatting (`round per line then sum`), VAT `T1` (`V009`) calculation within ±0.5 EGP tolerance, and deterministic SHA-256 hash.
- [ ] **Step 2:** Run tests → confirm FAIL.
- [ ] **Step 3:** Implement `EtaInvoiceMapper`, `EtaCanonicalSerializer`, and `EtaReceiptUuidBuilder`.
- [ ] **Step 4:** Run tests → confirm PASS.
- [ ] **Step 5:** Commit `feat(eta): add invoice v1.0 mapper, canonical serializer, and golden-file tests`.

### Task 7.3: ETA HTTP Client (Token Cache + Rate Limiter), Signing Flow & Async Status Poller
**Files:**
- Create: `src/DentERP.Infrastructure/Eta/EtaTokenClient.cs`, `src/DentERP.Infrastructure/Eta/EtaSubmissionClient.cs`, `src/DentERP.Infrastructure/Eta/EtaStatusPollerService.cs`, `src/DentERP.Application/Eta/IEtaWorkflowService.cs`
- Modify: `src/DentERP.Api/Controllers/EtaController.cs`
- Test: `tests/DentERP.Integration.Tests/Eta/EtaWorkflowTests.cs`

**Interfaces:**
- Produces: `POST /api/v1/eta/invoices/{id}/prepare-canonical` (returns exact bytes + canonical string for Desktop USB e-Token CAdES-BES signing), `POST /api/v1/eta/invoices/{id}/submit-signed` (accepts signature, embeds without re-formatting JSON, submits to ETA, stores full raw evidence), `GET /api/v1/eta/documents/{id}/status`, `POST /api/v1/eta/documents/{id}/cancel`.

- [ ] **Step 1:** Write failing tests with mocked `HttpMessageHandler` covering: (a) token caching + `429 Retry-After` backoff, (b) (**Review Focus #4b**) idempotent `internalId` guard preventing duplicate submission within 10 minutes, (c) HTTP 202 → background poller transitions `Submitted → Valid` (or `Invalid` with Arabic error details from `Accept-Language: ar`).
- [ ] **Step 2:** Run tests → confirm FAIL.
- [ ] **Step 3:** Implement `EtaTokenClient`, `EtaSubmissionClient`, `EtaWorkflowService`, `EtaStatusPollerService` (`BackgroundService`), and wire `EtaController`.
- [ ] **Step 4:** Run tests → confirm PASS.
- [ ] **Step 5:** Commit `feat(eta): add ETA submission client, signing bridge endpoints, and status poller`.

> **Phase 7 Review Gate:** Canonical serialization passes golden tests; full PreProd submission & Arabic error lifecycle verified (ready for live PreProd credential smoke test).

---

## Phase 8: Web Application (`clients/web` — React 19 + Vite + TypeScript)

**Phase Goal:** Deliver the complete, stunning, responsive bilingual (AR/EN RTL/LTR) Light/Dark Bento ERP web app adhering 100% to `DESIGN.md` and the owner's `LabStage` case-entry UX.

### Task 8A: Web Scaffold, `DESIGN.md` Tokens, Dual Theme, Bilingual i18n & Typed OpenAPI Client
**Files:**
- Create: `clients/web/` (Vite React-TS + Tailwind CSS v4 + `shadcn/ui` + `openapi-fetch` + `openapi-typescript` + `@tanstack/react-query` + `react-router-dom` + `i18next` + `lucide-react`)
- Create: `clients/web/src/styles/tokens.css`, `clients/web/src/api/client.ts`, `clients/web/src/i18n/{ar.json,en.json}`, `clients/web/src/components/layout/AppShell.tsx`, `clients/web/src/components/layout/GlobalSearchModal.tsx`

- [ ] **Step 1:** Scaffold `clients/web` (`npm.cmd create vite@latest clients/web -- --template react-ts`), install Tailwind v4, `shadcn/ui`, TanStack Query/Table, Recharts, Lucide, `openapi-fetch`, `openapi-typescript`, `i18next`.
- [ ] **Step 2:** Add `gen:api` script in `package.json` generating `src/api/schema.d.ts` from `/openapi/v1.json`; implement `src/api/client.ts` with automatic JWT refresh interceptor & `VITE_API_URL`.
- [ ] **Step 3:** Implement `DESIGN.md` exact Light & Dark CSS custom properties (`#F5F5F5`, `#76ABAE`, `#303841`, `#FF5722`), load `IBM Plex Sans Arabic`, `Alexandria`, `Plus Jakarta Sans`, `IBM Plex Mono`, wire instant `AR/EN` (`dir="rtl"`/`"ltr"`) & `Light/Dark` switchers.
- [ ] **Step 4:** Build Bento `AppShell` (collapsible grouped sidebar, top bar with `⌘K` global search command palette, Finance Privacy Lock button, notifications, user/lab switcher) pulling curated patterns from `21st.dev` (`Origin UI` / `ReUI`).
- [ ] **Step 5:** Verify `npm.cmd run build` passes with zero TS errors and `/health` call succeeds.
- [ ] **Step 6:** Commit `feat(web-core): scaffold React Vite app with DESIGN.md tokens, RTL/Dark, and typed API`.

### Task 8B: Auth Screens, Lab Onboarding & Lab Profile / Invoice Live Preview Studio
**Files:**
- Create: `clients/web/src/features/auth/{LoginPage.tsx,AuthProvider.tsx,FinanceLockModal.tsx}`
- Create: `clients/web/src/features/lab-profile/{LabProfilePage.tsx,InvoiceLivePreview.tsx,StaffPage.tsx,ServiceCatalogPage.tsx}`

- [ ] **Step 1:** Build clean bilingual Login screen + role-protected route guard + Finance PIN unlock modal.
- [ ] **Step 2:** Build **Lab Profile & Invoice Branding Studio** with live side-by-side Invoice Preview updating immediately as the owner adds/edits/deletes Lab Name, Logo, Stamp, Tax ID, Bank/InstaPay details, and Custom Fields.
- [ ] **Step 3:** Build **Lab Service Catalog** (prices, estimated days, default stages, ETA codes) and **Staff & Roles** pages.
- [ ] **Step 4:** Verify build + interactive visual check in both AR-RTL/EN-LTR and Light/Dark modes.
- [ ] **Step 5:** Commit `feat(web-setup): add auth, lab profile branding studio, catalog, and staff UI`.

### Task 8C: Exocad-Style 2-Column Case Entry Workstation, FDI Odontogram & Case Details + 3D STL Viewer
**Files:**
- Create: `clients/web/src/features/cases/components/{FdiOdontogram.tsx,ShadePicker.tsx,CaseFileDropzone.tsx,StlViewerModal.tsx,CasePriceSummaryCard.tsx}`
- Create: `clients/web/src/features/cases/{NewCasePage.tsx,CasesListPage.tsx,CaseDetailPage.tsx,ProductionBoardPage.tsx}`

- [ ] **Step 1:** Build `FdiOdontogram.tsx` preserving the exact 32-tooth anatomical arch geometry (`viewBox="0 0 380 500"`) from `LabStage`, themed with `#76ABAE` / `#3E787B` selection states, quick-select buttons (`القواطع العلوية`, `الأمامية العلوية`, `الأمامية السفلية`, `الفك العلوي`, `الفك السفلي`, `مسح التحديد`), and full keyboard accessibility.
- [ ] **Step 2:** Build `NewCasePage.tsx` matching the exact 2-column `LabStage` layout and workflow: searchable Doctor + Quick Add Doctor drawer, Clinic/Address auto-fill, Patient Name, Due Date + Urgent flag, Delivery method, Restoration Type + Mockup toggle + optional multi-restoration lines, VITA Shade swatches, Impression mode, Production stage pills, drag-drop multi-file uploader, and real-time `CasePriceSummaryCard` showing Doctor Custom vs Lab Standard pricing.
- [ ] **Step 3:** Build `CasesListPage.tsx` (TanStack Table with all search/status/date/billing filters), `ProductionBoardPage.tsx` (stage Kanban), and `CaseDetailPage.tsx` (stage progression, remake button, printable Job Ticket, Attachments gallery with Lightbox, PDF viewer, and lightweight Three.js `StlViewerModal.tsx`).
- [ ] **Step 4:** Write component unit tests (`Vitest`) for `FdiOdontogram` selection/presets and live price summary calculation.
- [ ] **Step 5:** Commit `feat(web-cases): build LabStage-style FDI case workstation, Kanban, and STL viewer`.

### Task 8D: Doctors Portfolio, Excel Export & Single/Consolidated Invoicing Studio
**Files:**
- Create: `clients/web/src/features/doctors/{DoctorsPage.tsx,DoctorDetailPage.tsx,DoctorPriceListTab.tsx}`
- Create: `clients/web/src/features/invoices/{InvoicesPage.tsx,CreateConsolidatedInvoiceModal.tsx,InvoiceDetailPage.tsx,EtaStatusCard.tsx}`

- [ ] **Step 1:** Build `DoctorsPage.tsx` and `DoctorDetailPage.tsx` featuring: Doctor KPI strip, filterable Cases table with multi-row checkboxes, **1-click Export Excel (`.xlsx`)**, **Issue Single-Case Invoice**, **Issue Consolidated Multi-Case Invoice**, Doctor Custom Price List editor, and chronological Account Statement tab.
- [ ] **Step 2:** Build `InvoicesPage.tsx` and `InvoiceDetailPage.tsx` with embedded Lab-branded PDF preview/print (A4 & Thermal 80mm), Void/Credit Note modals, Payment allocation button, and **ETA E-Invoicing Status Card** (Arabic error details, QR code, submit/refresh/cancel controls).
- [ ] **Step 3:** Verify full E2E flow: create 3 cases for a doctor → export `.xlsx` → select 2 cases → issue consolidated invoice → verify 3rd remains uninvoiced while first 2 show billed lock badge → download branded PDF.
- [ ] **Step 4:** Commit `feat(web-billing): add doctors portfolio, Excel export, and invoicing studio`.

### Task 8E: Accounting Pages & Executive Bento Dashboard
**Files:**
- Create: `clients/web/src/features/accounting/{PaymentsPage.tsx,ExpensesPage.tsx,ReportsPage.tsx}`
- Create: `clients/web/src/features/dashboard/{DashboardPage.tsx,RevenueBarChart.tsx,RestorationMixChart.tsx,ActiveDoctorsStrip.tsx,DueProgressFeed.tsx}`

- [ ] **Step 1:** Build `PaymentsPage.tsx` (record cash/InstaPay/bank payments with FIFO or manual invoice allocation), `ExpensesPage.tsx` (categorized lab expenses + receipt upload), and `ReportsPage.tsx` (P&L, Aging Receivables, Trial Balance + Excel export).
- [ ] **Step 2:** Build `DashboardPage.tsx` implementing the exact 12-column Bento layout synthesized from the 3 visual references in `DESIGN.md` (Hero Slate KPI card, Revenue vs Collections vs Expenses rounded bar chart with `#303841` pill tooltip, Restoration Mix radial chart, Active Doctors avatar strip, Due-Date progress bars with `#FF5722` urgency pills, and Finance Lock blur overlay).
- [ ] **Step 3:** Run full accessibility & RTL/Dark visual audit (`a11y-debugging` / `chrome-devtools`).
- [ ] **Step 4:** Commit `feat(web-dashboard): implement accounting workspace and executive Bento dashboard`.

> **Phase 8 Review Gate:** Complete Web ERP live in both Arabic RTL & English LTR, Dark & Light modes, matching `DESIGN.md` and every owner feature.

---

## Phase 9: Shared C# SDK, WPF Desktop & `.NET MAUI` Mobile + Final QA

**Phase Goal:** Extend Dent ERP to Windows Desktop workstations (with silent printing & local ETA USB e-Token signing) and iOS/Android Mobile companions via one shared typed C# client.

### Task 9A: Shared Typed C# Client Library (`src/DentERP.Client`)
**Files:**
- Create: `src/DentERP.Client/DentERP.Client.csproj`, `src/DentERP.Client/DentErpApiClient.g.cs` (generated from `/openapi/v1.json` via NSwag), `src/DentERP.Client/AuthDelegatingHandler.cs`
- Test: `tests/DentERP.Integration.Tests/Client/TypedClientContractTests.cs`

- [ ] **Step 1:** Create `src/DentERP.Client`, add to `DentERP.sln`, configure NSwag codegen script (`scripts/gen-csharp-client.ps1`), and implement automatic JWT + refresh `DelegatingHandler`.
- [ ] **Step 2:** Run integration test calling `/health` and `/api/v1/cases` through `DentErpApiClient`.
- [ ] **Step 3:** Commit `feat(client-sdk): add shared OpenAPI-generated C# client for WPF and MAUI`.

### Task 9B: WPF Desktop Workstation (`clients/desktop` — `WPF-UI` Fluent)
**Files:**
- Create: `clients/desktop/DentERP.Desktop.csproj`, `clients/desktop/Themes/{DentErpLight.xaml,DentErpDark.xaml}`
- Create: `clients/desktop/Views/{DashboardView.xaml,NewCaseView.xaml,CasesView.xaml,InvoicesView.xaml,LabProfileView.xaml}`
- Create: `clients/desktop/Controls/FdiOdontogramControl.xaml`
- Create: `clients/desktop/Services/{SilentPrintService.cs,EtaUsbTokenSignerService.cs,OfflineDraftQueueService.cs}`

- [ ] **Step 1:** Scaffold WPF (`net10.0-windows`), install `WPF-UI`, `CommunityToolkit.Mvvm`, `LiveChartsCore.SkiaSharpView.WPF`, `Microsoft.Data.Sqlite`, `Pkcs11Interop`, reference `src/DentERP.Client`.
- [ ] **Step 2:** Map `DESIGN.md` 4-color palette into `DentErpLight.xaml` / `DentErpDark.xaml` + live `FlowDirection` AR/EN toggle + DPAPI token persistence.
- [ ] **Step 3:** Implement Bento Dashboard, `FdiOdontogramControl` + Fast Case Entry (with local folder STL drag-drop), Cases/Search/Invoicing screens, **`SilentPrintService`** (direct A4 invoice & 80mm thermal job ticket printing), **`OfflineDraftQueueService`** (SQLite queued cases auto-syncing when online), and **`EtaUsbTokenSignerService`** (local PKCS#11 CAdES-BES signing bridge calling `/api/v1/eta/invoices/{id}/prepare-canonical` → signing on local Egypt Trust/MCDR USB token → posting to `/submit-signed`).
- [ ] **Step 4:** Verify `dotnet build clients/desktop` and run smoke test launching Desktop app against local API.
- [ ] **Step 5:** Commit `feat(desktop): build WPF Fluent workstation with silent printing and ETA USB signer`.

### Task 9C: `.NET MAUI` Mobile Companion (`clients/mobile`)
**Files:**
- Create: `clients/mobile/DentERP.Mobile.csproj`, `clients/mobile/Resources/Styles/DentErpColors.xaml`
- Create: `clients/mobile/Pages/{OwnerDashboardPage.xaml,CaseSearchPage.xaml,TechnicianScanPage.xaml,CourierRoutePage.xaml,CaseDetailPage.xaml}`

- [ ] **Step 1:** Verify `maui` workload (`dotnet workload list`), scaffold `clients/mobile`, install `CommunityToolkit.Maui`, `CommunityToolkit.Mvvm`, `ZXing.Net.Maui.Controls`, `LiveChartsCore.SkiaSharpView.Maui`, reference `src/DentERP.Client`.
- [ ] **Step 2:** Implement `AppThemeBinding` Light/Dark tokens (`DESIGN.md`) + AR/EN RTL flow + `SecureStorage` JWT auth + SwiftPieces-inspired bottom sheets & swipe actions.
- [ ] **Step 3:** Build role-tailored flows: **Lab Owner** (Executive KPIs, Doctor Balances, Search), **Technician** (QR Job-Ticket scanner → 1-tap start/complete stage + camera clinical photo upload), **Courier** (daily pickup/delivery checklist + proof-of-delivery photo).
- [ ] **Step 4:** Verify `dotnet build clients/mobile` passes cleanly.
- [ ] **Step 5:** Commit `feat(mobile): build .NET MAUI companion for owners, technicians, and couriers`.

### Task 9D: End-to-End Verification, Hardening & Production Runbook
**Files:**
- Create: `docs/deployment-and-backups.md`

- [ ] **Step 1:** Run full test suite (`dotnet test` + `npm.cmd --prefix clients/web test` + `npm.cmd --prefix clients/web run build`) and verify zero warnings/failures.
- [ ] **Step 2:** Execute end-to-end verification checklist across all 5 Review Focus items (cross-tenant isolation, double-billing race, lab profile invoice snapshot immutability, ETA canonical golden tests, balanced double-entry ledger).
- [ ] **Step 3:** Document production deployment (IIS/Kestrel reverse proxy, SQL Server automated daily backup, attachment storage backup, PreProd → Production ETA cutover checklist).
- [ ] **Step 4:** Commit `docs(release): add production deployment and verification runbook`.

> **Phase 9 Final Release Gate:** Backend, Web, WPF Desktop, and `.NET MAUI` Mobile all verified, tested, and ready for Egyptian dental lab onboarding.
