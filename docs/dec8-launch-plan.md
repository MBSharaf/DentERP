# Denttag — Dec 8 Production Launch & V1.5 Feature Plan

**Target Go-Live Date:** December 8, 2026 (First 5 Real Egyptian Dental Labs)
**Scope Rules:**
- **NO** external Telegram / WhatsApp / Email automation (deferred to future phase).
- **NO** marketing Landing Page (direct entry to Login / Lab Registration).
- **100% Web-First Production Readiness** (Desktop, Tablet, Mobile responsive + PWA + aggressive Code Splitting for maximum speed).

---

## Track 1: 3 High-Impact Dental Lab Features

### 1.1 Technician Productivity, Commissions & Quality Score (Remake Rate)
- **Database & Domain (`src/Denttag.Domain`, `src/Denttag.Infrastructure`):**
  - `TechnicianCompensationProfile` entity (per `TenantId` + `TechnicianUserId`):
    - `PayModel`: `PerUnitFixed`, `PerServiceRate`, `BaseSalaryPlusPerUnit`, `FixedSalaryOnly`
    - `BaseMonthlySalary` (`decimal(18,5)`), `DefaultRatePerUnit` (`decimal(18,5)`)
    - `ServiceRatesJson` (optional custom rate per `LabServiceId`, e.g., Zirconia vs E.max vs PFM)
    - `RemakePenaltyModel`: `None`, `DeductUnitCommission`, `FixedAmountPerRemake`, `PercentageOfLine`
    - `RemakePenaltyValue` (`decimal(18,5)`)
  - `TechnicianPayrollSettlement` entity (tracks posted settlements per technician & date period so double-posting to Expenses/Accounting is impossible; links to `ExpenseId`).
- **API (`GET/PUT /api/v1/lab/technician-commissions/config/{techId}`, `GET /api/v1/lab/technician-commissions/report`, `POST /api/v1/lab/technician-commissions/post-expense`, `GET /api/v1/lab/technician-commissions/export-excel`):**
  - Computes per technician across any selected period (`fromUtc`, `toUtc`):
    - Completed stages & cases count
    - Total units produced (with breakdown by restoration service type)
    - Attributed Remakes (`RemakeFaultParty == LabFault` linked via `OriginalResponsibleTechnicianId` or stage attribution)
    - **Quality Score %** = `100 - (Remakes / max(TotalCases, 1) * 100)`
    - Gross Commission + Base Salary − Remake Deductions = **Net Payout (`صافي المستحقات`)**
  - **1-Click Post to Expenses / Double-Entry Accounting** (creates `Expense` + balanced `JournalEntry`).
  - **1-Click Arabic RTL Excel Export** (`.xlsx` via ClosedXML).
- **Frontend (`clients/web/src/views/TechniciansPayrollView.tsx` — lazy-loaded):**
  - Dedicated sidebar tab `"إنتاجية وعمولات الفنيين"` for `LabOwner`, `LabManager`, `Accountant`.
  - Summary KPI cards (Total Units, Lab Quality Rate %, Total Net Payout, Top Technician), per-technician breakdown table, inline Compensation Settings Drawer, 1-click Post to Expenses, and Excel Export.

### 1.2 Case Box Barcode / QR Sticker Print + Quick Camera & USB Scanner
- **Sticker Printing (`clients/web/src/components/CaseStickerPrintModal.tsx` — lazy-loaded):**
  - Triggered directly from Case Details, Cases Table, and Production Board (`"طباعة ستيكر العلبة"`).
  - Supports **Thermal Label sizes (`50×30mm`, `60×40mm`)** and **A4 Sticker Sheet**, crisp black-on-white print CSS (`@media print`).
  - Pure SVG **QR Code** (encodes `DENTTAG:CASE:<CaseNumber>`) + **Code128 Barcode** (encodes `<CaseNumber>`) — zero external API calls, works offline!
  - Displays: Lab Name, Case Number, Doctor + Clinic Branch, Patient Name, Restoration Summary + Units + Shade, Due Date, and bold **REMAKE** alert banner when applicable.
- **Quick Scan (`clients/web/src/components/QuickScanModal.tsx` — lazy-loaded):**
  - Header button `"مسح باركود"` + shortcut on Production Board & Technician Dashboard.
  - **Dual-Mode Scanning:**
    1. **Mobile / Tablet Camera** (`BarcodeDetector` API + pure-JS QR/Barcode fallback via `html5-qrcode` or lightweight scanner chunk loaded ONLY when modal opens).
    2. **USB Handheld Barcode Scanner** (auto-focused input capturing fast keyboard wedge + Enter).
  - **Instant Case Action Sheet upon scan:**
    - Calls `GET /api/v1/cases/by-number/{caseNumber}` (tenant-scoped, respecting technician permissions).
    - Shows Case card, current stage, assigned technician, Remake flag.
    - **1-Tap Actions:** `"إنهاء مرحلتي والانتقال للتالي"` (Technician/Supervisor), `"نقل لمرحلة..."` / `"تعيين فني..."` (Supervisor/Owner), `"فتح تفاصيل الحالة"`.

### 1.3 Built-in Interactive 3D CAD Viewer (`STL / OBJ / PLY`) Inside Case Page
- **Backend Verification (`CaseService.cs` / `CaseAttachmentService`):**
  - Ensure `.stl` (both Binary & ASCII), `.obj`, and `.ply` files up to **50 MB** pass upload validation cleanly with safe magic-byte / header checks (rejecting executables/scripts renamed to `.stl`).
- **Frontend (`clients/web/src/components/StlModelViewer3D.tsx` — strictly `React.lazy`):**
  - Uses existing `three` package (`STLLoader`, `OBJLoader`, `PLYLoader`, `OrbitControls` from `three/examples/jsm/*`) — **0 KB added to initial page load**.
  - Inside Case Details Attachments list, any `.stl`, `.obj`, or `.ply` file displays a prominent **`"معاينة 3D"`** button.
  - Interactive Viewer Modal/Panel:
    - Smooth 360° Orbit / Pan / Zoom (mouse + touch pinch-to-zoom)
    - Dental Material Presets: **جبس ديجيتال (Stone)**, **زيركون (Zirconia Gloss)**, **شبكة (Wireframe)**, **شفاف (X-Ray)**
    - Camera View Presets: **علوي (Occlusal)**, **أمامي (Anterior)**, **جانبي (Buccal)**, **إعادة ضبط**
    - Auto-centered & auto-scaled mesh with live **Dimensions in mm (`X × Y × Z mm`)**, Triangle/Vertex count, Fullscreen toggle, and Download button.

---

## Track 2: Dec 8 Production Go-Live Hardening (100% Online Readiness)

### 2.1 Hide Demo Accounts in Production + Secure Production CEO Bootstrap
- Gate Quick Demo Login buttons and pre-filled credentials in `AuthView.tsx` strictly behind `import.meta.env.DEV`. In production builds (`vite build`), email & password start empty and zero demo UI exists.
- Add `ProductionPlatformBootstrapper` running safely on startup in `Production`:
  - Applies pending migrations when `Database:AutoMigrateOnStartup=true`.
  - Ensures default `PlatformPaymentConfig` row exists.
  - Bootstraps the initial `PlatformAdmin` (CEO) account from `PlatformBootstrap:CeoEmail` + `PlatformBootstrap:CeoPassword` + `PlatformBootstrap:CeoFullName` env vars ONLY if no `PlatformAdmin` user exists yet.
  - Fails fast on startup in Production if `Jwt:SigningKey` is missing or `< 32` characters, or if `Cors:AllowedOrigins` contains no HTTPS production origin.

### 2.2 Forgot / Reset Password + Registration Verification (Zero External Automation)
- **Forgot / Reset Password:**
  - `PasswordResetRequest` entity (`UserId`, `TenantId`, `Email`, `RequestedPhone`, `CodeHash`, `ExpiresAtUtc`, `FailedAttempts`, `Status`, `IssuedByUserId`, `CompletedAtUtc`).
  - Public endpoints: `POST /api/v1/auth/forgot-password` (rate-limited, never leaks whether an email exists) & `POST /api/v1/auth/reset-password` (verifies 6-digit single-use code, enforces 30-min expiry & max 5 failed attempts, updates password via Identity, revokes old refresh tokens).
  - In-App Approval endpoints: `GET /api/v1/auth/reset-requests` & `POST /api/v1/auth/reset-requests/{id}/issue-code` (LabOwner/LabManager approves for their own lab staff; PlatformAdmin/Unified Admin approves for Lab Owners). Sends instant in-app `AppNotification` to the responsible manager.
  - Clean `AuthView.tsx` `"نسيت كلمة المرور؟"` flow (2 tabs: Request Code → Enter 6-Digit Code & New Password).
- **Registration Anti-Abuse & Verification:**
  - Normalize Egyptian mobile numbers (`010/011/012/015` → `+201XXXXXXXXX`) in `LabTenant.NormalizedPhonePrimary` with a unique DB index across ALL tenants (including expired/deleted) — blocks duplicate free-trial abuse permanently.
  - Track `IsPhoneVerified`, `IsEmailVerified`, `VerificationCodeHash`, `TermsAcceptedAtUtc`, `TermsVersion` on `LabTenant`.
  - Platform CEO/Admin can issue/verify a 6-digit onboarding confirmation code or toggle verified badge inside Tenant 360° drawer.

### 2.3 API Security Hardening (`Rate Limiting` + `Security Headers` + `Kestrel 50MB`)
- **ASP.NET Core Rate Limiting (`AddRateLimiter`):**
  - `auth-strict` policy: Login (`10 req / 1 min` per IP), Register / Forgot / Reset (`5 req / 15 min` per IP), returning clean Arabic/English `429 Too Many Requests` ProblemDetails.
  - `api-general` policy: `300 req / 1 min` per user/IP.
- **Security Headers Middleware:**
  - `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(self), microphone=(), geolocation=()`, and `HSTS` in Production.
- **50 MB Upload Limit Enforcement:**
  - Configure Kestrel `MaxRequestBodySize = 55 * 1024 * 1024` and `FormOptions.MultipartBodyLengthLimit = 55 * 1024 * 1024` so valid 50 MB STL/PDF uploads never hit ASP.NET Core's default 30 MB 413 cutoff.
  - Support `ForwardedHeaders` (`X-Forwarded-For`, `X-Forwarded-Proto`) for Nginx/IIS/Cloudflare reverse proxy so client IPs and HTTPS redirects work accurately.

### 2.4 Error Monitoring, Structured Logging, Deployment & Automated Backups
- **Error Monitoring & Structured Logging:**
  - Add `Serilog.AspNetCore` + `Serilog.Sinks.File` (rolling daily logs under `logs/denttag-.log`, retained 30 days) + `X-Correlation-Id` middleware.
  - Add `SystemErrorLog` table populated automatically inside `DomainExceptionHandler` for every unhandled 500 error (correlation ID, path, method, user, tenant, exception message, stack trace).
  - Add **"صحة النظام وسجل الأخطاء (System Health & Errors)"** section in CEO Control Center (`GET /api/v1/platform/system-health`) displaying DB status, free disk space, storage usage, active error count (24h), last backup timestamp, and searchable 500 error log!
- **Deployment & Automated Backup Pack (`deploy/`):**
  - `deploy/Dockerfile.api` (multi-stage `.NET 10` ASP.NET image)
  - `deploy/Dockerfile.web` + `deploy/nginx.conf` (multi-stage Vite build + Nginx gzip, immutable asset caching, `client_max_body_size 55M`, SPA fallback, `/api/` proxy, security headers)
  - `deploy/docker-compose.prod.yml` (SQL Server 2022 + API + Web Nginx + persistent volumes)
  - `deploy/publish-windows.ps1` + `deploy/iis-web.config` (for direct Windows Server + IIS hosting)
  - `deploy/backup-denttag.ps1` & `deploy/backup-denttag.sh` (daily compressed SQL Server `BACKUP DATABASE ... WITH CHECKSUM` + `storage/` archive + 14-day retention pruning + optional off-site copy + writes `last-backup.json` read by `/api/v1/platform/system-health`) + `deploy/restore-denttag.ps1` + updated `config.example.env` & `docs/deployment-and-backups.md`.

### 2.5 Terms of Service & Privacy Policy (`شروط الاستخدام وسياسة الخصوصية`)
- Bilingual (`AR` / `EN`) public policy pages at `/legal/*` (content in `clients/web/src/content/legalDocs.ts`, rendered by the lazy `PublicPageView`; this replaced the old `LegalDocsModal`) covering Egyptian dental lab SaaS terms: Lab data ownership, patient/clinic confidentiality, 30-day trial after platform approval + 4,700 / 9,000 / 18,750 EGP packages (25% off + free months) + 7-day grace rules, manual payment verification SLA, backups & liability, and Egyptian law.
- Mandatory checkbox on Lab Registration (`AuthView.tsx`) storing `TermsAcceptedAtUtc` & `TermsVersion = "2026-12-v1"` on `LabTenant`.
- Footer links accessible from both Login screen and authenticated sidebar/settings.

### 2.6 Frontend Speed Optimization (`React.lazy` Code Splitting + Vite `manualChunks` + PWA)
- Convert ALL 17 views & heavy modals (`AdminTenantsView`, `CeoDashboardView`, `PlatformFinanceView`, `SupportTicketsView`, `ProductionBoardView`, `CasesView`, `NewCaseView`, `AccountingView`, `InventoryView`, `InvoicesView`, `DoctorsView`, `LabProfileView`, `LabBillingView`, `TechniciansPayrollView`, `StlModelViewer3D`, `QuickScanModal`, `CaseStickerPrintModal`, `DentalCrown3D`, `LegalDocsModal`) to `React.lazy()` with instant skeleton fallbacks.
- Configure `vite.config.ts` `build.rollupOptions.output.manualChunks` to isolate `vendor-three`, `vendor-recharts`, `vendor-motion`, `vendor-icons`, `vendor-react`.
- **Performance Goal:** Drop initial entry JS from **~2,226 KB** to **< 450 KB** (> 75% reduction!) so Egyptian 4G & lab desktops load almost instantaneously.
- Add `public/manifest.webmanifest` + app icons so labs can install Denttag on mobile & desktop as a PWA.

---

## Verification Plan Before Dec 8 Sign-Off
1. **Backend Integration Tests (`dotnet test Denttag.slnx`):** Add full tests for Technician Commissions & Remake Rate & Post-to-Expenses, Case Lookup by Number for Quick Scan, STL/OBJ/PLY upload security checks, Forgot/Reset Password flow (expiry, max attempts, role-scoped approval), Duplicate Egyptian Phone Trial Blocking, Rate Limiting `429`, Security Headers, and System Health/Error Log.
2. **Frontend Production Build Audit (`npm.cmd run build`):** Verify chunk sizes (initial entry chunk < 450 KB, `vendor-three` strictly lazy, zero demo login buttons in production bundle).
3. **Live Multi-Role Browser Verification (Desktop `1440×900` & Mobile `390×844`):** Test Commissions & Excel export, Sticker Print preview, Quick Scan modal, real 3D `.stl` upload & interactive viewer, Forgot Password + Legal Modal, CEO System Health & Error Monitor — with 0 console errors, 0 HTTP 4xx/5xx, and 0 layout overflow.
