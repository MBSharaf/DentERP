# Dent ERP — Product Requirements Document (PRD) & Technical Architecture

- **Product:** Dent ERP (`دنت إي آر بي`)
- **Version:** 1.0 — Master Specification
- **Target Market:** Dental Laboratories in Egypt (Multi-Tenant B2B SaaS)
- **Design System Reference:** [`DESIGN.md`](../DESIGN.md)
- **Fixed Technical Stack:**
  - **Backend:** ASP.NET Core Web API (`.NET 10`, Clean Architecture: `Domain ← Application ← Infrastructure / Api`)
  - **Database:** SQL Server + EF Core 10 (`(localdb)\MSSQLLocalDB` dev, SQL Server prod)
  - **Web Client:** React 19 + Vite + TypeScript + Tailwind CSS v4 + `shadcn/ui` + `21st.dev` (`clients/web`)
  - **Desktop Client:** WPF on `.NET 10` + `WPF-UI` Fluent Design (`clients/desktop`)
  - **Mobile Client:** `.NET MAUI` on `.NET 10` + Community Toolkit (`clients/mobile`)
  - **Shared C# Client SDK:** `src/DentERP.Client` (generated from `/openapi/v1.json`)
  - **PDF & Excel Engine:** DevExpress Office File API (Spreadsheet & PDF/Reporting)
  - **Egyptian Tax Integration:** ETA E-Invoicing v1.0 & E-Receipt v1.2 (`Infrastructure/Eta/`)

---

## 1. Executive Vision & Problem Statement

### 1.1 The Problem in Egyptian Dental Labs
Most Egyptian dental labs manage hundreds of active prosthetic cases per month across notebooks, scattered WhatsApp threads, and disconnected Excel sheets. This leads to:
- Lost patient/doctor details, wrong tooth numbers or shades, and missed delivery deadlines.
- Painful end-of-month billing: manually aggregating 20–80 cases per dentist into Excel or Word invoices — causing calculation errors, double-billing, or forgotten cases.
- Zero visibility into real lab profitability (invoiced vs. actually collected money, doctor aging debt, material costs, and remake losses).
- Scattered 3D digital scans (`.stl`, `.ply`, `.obj`) and clinical photos lost on different technician PCs.
- Friction complying with Egypt's Tax Authority (**ETA — مصلحة الضرائب المصرية**) e-invoicing mandate.

### 1.2 Product Goal
**Dent ERP** is a **multi-tenant SaaS ERP** built specifically for dental laboratories in Egypt. Any dental lab can subscribe, sign in to its isolated workspace, configure its brand identity for invoices, register incoming cases using a familiar **exocad-inspired interactive 32-tooth FDI workstation**, attach digital scans and clinical files, track production stages across technicians, search any case in milliseconds, export doctor case sheets to Excel, issue **single-case or consolidated multi-case lab-branded invoices (including ETA e-invoices)**, and monitor real-time accounting & cash flow across **Web, Windows Desktop, and Mobile**.

### 1.3 Success Metrics
- New case intake completed in **< 45 seconds** (mirroring the owner's `LabStage` 2-column form ergonomics).
- Global search across 50,000+ cases returns paginated results in **< 150 ms**.
- Issuing a 40-case consolidated monthly doctor invoice + branded PDF + `.xlsx` export takes **< 10 seconds**.
- **Zero cross-tenant data leakage** (enforced structurally at DB query-filter level and proved via automated security tests).
- **100% balanced double-entry accounting** (`SUM(Debit) == SUM(Credit)` enforced in domain invariants on every posted journal entry).

---

## 2. Key Architectural Decisions & Tradeoffs

| Decision Area | Chosen Approach (Recommended) | Alternative Considered | Rationale |
|---|---|---|---|
| **Multi-Tenancy Isolation** | **Shared SQL Server DB + Mandatory `TenantId` (`LabId`) + EF Core Global Query Filters** (verified by `ITenantContext` from signed JWT claim) | Database-per-Tenant | Dramatically simpler EF Core migrations, lower hosting cost for dozens/hundreds of Egyptian labs, easy SuperAdmin analytics, while Global Query Filters + mandatory composite indexes (`TenantId, ...`) + integration tests guarantee strict isolation. |
| **Desktop Framework** | **WPF on `.NET 10` + `WPF-UI` (Fluent Design)** | WinUI 3 / Tauri | WPF has rock-solid compatibility across Windows 10/11 PCs found in Egyptian dental labs, seamless native silent printing (A4 + 80mm thermal), mature DevExpress & PKCS#11 USB e-Token support for Egyptian ETA signing, and zero WinAppSDK deployment headaches. |
| **Accounting Model** | **Automated Double-Entry Sub-Ledger** (clean business UI for Lab Owners + automatic balanced `JournalEntries` in DB) | Manual-only GL / Simple single-table sum | Lab owners never need to type debit/credit codes manually, yet accountants get true trial balances, immutable audit trails, doctor statements, aging receivables, and accurate P&L. |
| **Client API Contract** | **Single OpenAPI `/openapi/v1.json` → Generated Typed Clients** (`openapi-typescript` for React; NSwag/Refit in `src/DentERP.Client` for WPF & MAUI) | Handwritten `fetch` / `HttpClient` calls | Zero contract drift across 3 frontends; every backend DTO update surfaces compile-time errors in all clients immediately. |
| **File Storage** | **`IFileStorageService` Abstraction** (Local structured storage in Dev/On-Prem; S3/Cloudflare R2/Azure Blob in Cloud SaaS) | Storing blobs in SQL Server `varbinary` | Keeps SQL Server fast and backups small even with 50–150 MB `.stl`/`.ply` intraoral scans. |

---

## 3. Multi-Tenancy, Users & Role-Based Access Control (RBAC)

### 3.1 Tenant Isolation Rules
1. Every tenant-scoped entity implements `ITenantEntity` with a non-nullable `Guid TenantId` (the `Laboratory.Id`).
2. `AppDbContext` applies an EF Core **Global Query Filter** (`e => e.TenantId == _tenantContext.TenantId`) to every `ITenantEntity`.
3. `SaveChangesInterceptor` automatically stamps `TenantId` on newly added entities and **throws `TenantViolationException`** if any code attempts to modify or attach an entity belonging to another tenant.
4. `TenantId` is extracted **exclusively from the authenticated JWT access token claim (`tenant_id`)** — never trusted from request body, query string, or client headers (except `PlatformAdmin` explicitly scoped impersonation endpoints audited in `AuditLog`).

### 3.2 Roles & Permission Matrix
Each user belongs to one Lab Tenant (except `PlatformAdmin` who manages the SaaS platform).

| Capability | PlatformAdmin | LabOwner | LabManager | Receptionist | Technician | Accountant | Courier |
|---|:---:|:---:|:---:|:---:|:---:|:---:|:---:|
| Manage SaaS Lab Tenants & Plans | Full | — | — | — | — | — | — |
| Edit Lab Profile & Invoice Branding | — | Full | Read | Read | — | Read | — |
| Manage Staff & Roles | — | Full | — | — | — | — | — |
| Manage Doctors & Custom Price Lists | — | Full | Full | Create/Read | Read (Name only) | Read | Read (Address) |
| Create & Edit Cases | — | Full | Full | Full | View Assigned | Read | View Assigned |
| Upload / Download Case Files | — | Full | Full | Full | Full (Assigned) | Read | Upload POD |
| Update Production Stages | — | Full | Full | Read | Own Stages | Read | Delivery Only |
| View Case Prices & Totals | — | Full* | Full | Optional Flag | Hidden | Full | Hidden |
| Issue Invoices & Export Excel | — | Full* | Full | — | — | Full | — |
| Record Payments & Expenses | — | Full* | — | — | — | Full | Cash Collect Request |
| Submit ETA E-Invoices | — | Full* | — | — | — | Full | — |
| Executive Financial Dashboard | — | Full* | Ops Only | Ops Only | Own Queue | Finance Only | Own Route |
| View Audit Log | Platform | Own Lab | Own Lab | — | — | Finance Logs | — |

*\*Optional **Finance Lock PIN** (inspired by `LabStage`): Lab Owner can enable a separate 4–6 digit PIN to mask all financial KPIs and accounting pages on shared reception monitors until unlocked for the session.*

---

## 4. Detailed Functional Requirements

### FR-01: Authentication, Security & Multi-Lab Onboarding
- Email/username + password login using **ASP.NET Core Identity** (`PasswordHasher` PBKDF2/Argon2-grade strength) issuing short-lived JWT Access Tokens (15 min) + Rotating Refresh Tokens (14 days, hashed in DB, revocable on logout/password reset).
- Token storage: `HttpOnly; Secure; SameSite=Strict` cookie (or memory + refresh cookie) on Web; `SecureStorage` on .NET MAUI; Windows DPAPI encrypted local vault on WPF.
- Account lockout throttling on failed sign-in attempts + optional TOTP 2FA for `LabOwner` and `Accountant`.
- Self-service or PlatformAdmin-assisted **New Lab Onboarding Wizard**: creates `Laboratory` tenant, initial `LabOwner` account, seeds default Egyptian Dental Service Catalog (14 common restorations), seeds default Lab Chart of Accounts, and sets initial invoice numbering sequence.

### FR-02: Lab Profile & Invoice Branding Studio (Feature #6)
Each lab manages its own identity and invoice header/footer freely (**Add / Edit / Delete** fields):
- **Core Identity:** Lab Name (Arabic & English), Tagline/Specialty, Logo upload (PNG/SVG/WEBP, auto-validated & resized for crisp PDF rendering), Optional Stamp / Signature PNG.
- **Contact & Location:** Governorate, City, Street Address, Building/Floor, Primary Phone, Secondary Phone, WhatsApp Number, Email, Website.
- **Tax & Legal (Egypt / ETA):** Tax Registration Number (`الرقم الضريبي` — 9 digits), Commercial Register (`السجل التجاري`), Tax Activity Code (`كود النشاط` e.g. `8690` / lab activity code), Branch Code (`0` default), Default VAT Rate (`0%` or `14%`), Currency (`EGP`).
- **Invoice Customization Fields:**
  - Invoice Prefix (e.g., `INV-`), Starting Number, Reset Yearly toggle.
  - Custom Bank / InstaPay / Vodafone Cash payment instructions block (can add, edit, or delete lines freely).
  - Custom Invoice Terms & Footer Notes (AR & EN — e.g., warranty note, delivery policy).
  - Dynamic **Custom Header/Footer Key-Value Lines** (user can add/edit/remove extra contact or legal lines printed on invoices).
  - Toggle flags: Show Patient Name on Invoice, Show Teeth FDI on Invoice, Show Shade on Invoice, Show Lab Stamp, Show Payment Instructions, Show QR Code.
  - **Live Invoice Preview Pane:** As the owner edits any lab profile field, the right pane renders a live preview of their printed invoice header/footer instantly!

### FR-03: Doctors (Dentists/Clinics) & Lab Pricing Catalog
- **Doctor Entity:** Full Name (AR/EN), Title (`د. / Dr.`), Specialty, Primary Phone, WhatsApp, Email, Dental Syndicate Number, Tax Registration Number & Receiver Type (`P` Person / `B` Business for ETA e-invoicing), Opening Balance (`decimal(18,5)`), Credit Limit (optional alert when exceeded), Default Discount %, Internal Notes, Active/Archived status.
- **Multi-Clinic Support:** A single doctor can have 1 or more Clinics (`Name`, `Governorate`, `City`, `Address`, `Phone`, `IsDefault`) so courier pickup/delivery auto-fills accurately.
- **Lab Service Catalog (`LabService`):**
  - Default Egyptian Dental Lab Catalog seeded per new lab (editable/extensible):
    1. `Zirconia Monolithic Crown` / `تاج زيركون مونوليثيك`
    2. `Zirconia Layered Crown` / `تاج زيركون بطبقات (لايرد)`
    3. `E.max Press Crown` / `تاج إيماكس بريس`
    4. `E.max Veneer` / `فينير إيماكس`
    5. `PFM Crown (Porcelain Fused to Metal)` / `تاج بورسلين على معدن (PFM)`
    6. `PMMA Temporary Crown` / `تاج مؤقت PMMA`
    7. `Implant Custom Abutment + Zirconia Crown` / `دعامة زرعة + تاج زيركون`
    8. `Inlay / Onlay / Overlay` / `حشوة خزفية (Inlay/Onlay)`
    9. `Maryland Bridge (per unit)` / `جسر ميريلاند`
    10. `Digital Mockup (Design Only)` / `موك أب رقمي (تصميم فقط)`
    11. `Night Guard / Splint` / `واقي ليلي (Night Guard)`
    12. `Chrome Cobalt Partial Denture` / `طقم جزئي كروم كوبالت`
    13. `Flexible Valplast Denture` / `طقم مرن فالبلاست`
    14. `Complete Acrylic Denture (per arch)` / `طقم كامل أكريليك`
  - Each service has: `Category`, `NameAr`, `NameEn`, `UnitType` (`PerTooth` | `PerArch` | `Flat`), `DefaultPriceEgp` (`decimal(18,5)`), `EstimatedDays`, `DefaultStagesCsv`, `EtaItemType` (`EGS`/`GS1`), `EtaItemCode`, `EtaUnitCode` (`EA`), `IsActive`.
- **Per-Doctor Custom Price List (`DoctorServicePrice`):** Overrides `DefaultPriceEgp` for any specific doctor + service pair. Automatically picked up during Case Entry with a visual badge (`سعر خاص بالدكتور / Doctor Custom Rate`).

### FR-04: Case Intake Workstation (Feature #1 — Exact LabStage Reference Procedure)
The **New Case** screen preserves the exact two-column layout and procedural flow of the owner's `LabStage` reference (`desktop-order-form-full.png`):

**Exact Step-by-Step Procedure:**
1. **Doctor & Clinic Selection:** Searchable Doctor Combobox (plus 1-click `+ Add Doctor` inline drawer). Selecting a doctor auto-populates their default Clinic and Courier Address and loads their custom price overrides.
2. **Patient & Schedule Details:**
   - Patient Name (`required`, max 120 chars).
   - Delivery Due Date (`date`, auto-calculated from service `EstimatedDays`, editable) + **Urgent Case toggle** (`IsUrgent`).
   - Delivery Method (`LabCourier / مندوب المعمل` | `Pickup / من مقر المعمل`) + Clinic Address field (shown when `LabCourier` selected).
3. **Restoration Selection & Interactive 32-Tooth FDI Odontogram (End Column):**
   - Select Restoration Type from the Lab's Service Catalog.
   - Optional **Mockup — Design Only** checkbox (locks stages to `Design` and selects the Mockup service rate).
   - Click individual teeth on the **32-Tooth Interactive FDI Arch SVG (`viewBox="0 0 380 500"`)**: Upper Right `18–11`, Upper Left `21–28`, Lower Right `48–41`, Lower Left `31–38`.
   - Use Quick-Select Buttons: `Upper Central Incisors (11,21)`, `Upper Anterior (13–23)`, `Lower Anterior (43–33)`, `Upper Arch`, `Lower Arch`, `Clear Selection`.
   - Select **Shade** (`VITA Classical A1–D4` + `Bleach BL1–BL4`, default `A2`, plus optional custom shade note for multi-zone translucency/stump shade).
   - Select **Impression Mode** (`Intraoral Digital Scan / مسح فموي رقمي`, `Gypsum Cast / موديل جبس`, `Dual Arch + Bite / فكين مع تسجيل العضة`, `Silicone Impression / طبعة سيليكون`).
   - **Multi-Restoration Extension:** Optional `+ Add Another Restoration Line` button lets a single case contain e.g. `11, 12, 21, 22 E.max Veneers` + `16 Zirconia Crown` (while default single-line mode requires zero extra clicks!).
4. **Notes & Initial Digital Files:**
   - Technical instructions textarea (margin line, contact points, occlusion, pontic design).
   - Multi-file drag-and-drop uploader accepting `.stl, .ply, .obj, .dcm, .jpg, .jpeg, .png, .webp, .pdf`.
5. **Live Financial Summary Card:**
   - Real-time calculation: `Patient Name`, `Total Units (Teeth)`, `Restoration Type(s)`, `Subtotal`, `Optional Discount`, `Case Total (EGP)`, `Optional Advance Payment (عربون)`, and `Remaining Balance`.
   - Price source indicator: `Doctor Custom Price` vs `Lab Standard Price` (with manual override allowed for `LabOwner`/`LabManager` and logged in Audit Log).
6. **Production Stages Selection:**
   - Toggle checkboxes: `Design (التصميم)`, `Milling (التفريز)`, `Layering (الطبقات)`, `Glazing (الجليز)`, `QC (الجودة)` — defaulted from selected service, optionally assign Technician per stage.
7. **Submit & Post-Save Actions:**
   - Generates unique sequential per-lab Case Number (`CASE-2026-00001`).
   - Optionally opens instant **Printable Lab Job Ticket / Case Box Slip** (with QR code linking straight to the case for technicians on mobile/desktop!).

### FR-05: Production Workflow, Stages & Remakes
- **Case Status State Machine:**
  `Received → InProduction → ReadyForDelivery → Delivered → Completed` (+ `OnHold`, `Remake`, `Cancelled`).
- **Stage Statuses:** `NotStarted → InProgress → Completed` (or `RevisionRequired` / `Skipped`).
- Moving the first stage to `InProgress` automatically transitions Case to `InProduction`. Completing all required stages automatically transitions Case to `ReadyForDelivery`.
- **Remake / Redo Workflow:** Supports logging a remake on an existing case with `RemakeReason` (Margin Fit, Shade Mismatch, Occlusion, Fracture, Clinic Impression Issue), `FaultParty` (`LabFault` — free warranty remake at 0 EGP vs `ClinicFault` — billable remake), and automatic link to `ParentCaseId`.
- **Views:** Paginated Table View + Drag-and-Drop Stage Kanban Board (filterable by Technician, Doctor, Due Date, Urgent).

### FR-06: Global Search & Multi-Facet Filtering (Feature #2)
- **Global Command Bar (`Ctrl+K` / `⌘K`):** Instant search across **Case Number** (exact or trailing digits like `42`), **Patient Name** (AR/EN), **Doctor Name** (AR/EN), and **Doctor Phone** — returns top matches grouped by Cases, Doctors, and Invoices.
- **Cases Directory Filters:** Search text + Doctor + Case Status + Active Stage + Restoration Type + Shade + Date Range (`CreatedAt` or `DueDate`) + `Overdue Only` + `Urgent Only` + `Billing Status (Uninvoiced / Invoiced / Paid / Unpaid)`.
- Every list endpoint is strictly paginated (`page`, `pageSize` max 100, `sortBy`, `sortDir`).

### FR-07: Doctor Portfolio, Excel Export & Flexible Invoicing (Feature #3 & #6)
On any Doctor's profile page (`Doctors → [Dr. Name]`):
1. **Doctor Summary Strip:** Total Cases, Active Cases, Completed Uninvoiced Cases (count & EGP value), Total Billed, Total Paid, Current Balance Due (`decimal(18,5)`).
2. **All Doctor Cases Table:** Filterable by date range, status, and billing status, with multi-row selection checkboxes.
3. **One-Click Excel Export (`.xlsx`):**
   - Exports either **All filtered cases for this doctor**, **Selected cases**, or **Full Doctor Account Statement** using **DevExpress Office File API (Spreadsheet)**.
   - Formatted bilingual RTL/LTR worksheet: Lab Header + Logo, Doctor Name & Phone, Export Period, Styled Header Row (`#303841` fill, white bold text), Itemized rows (Case #, Date, Patient, Restoration, Teeth FDI, Units, Shade, Status, Unit Price, Discount, Total, Invoice #), Auto-Calculated Totals Row, Auto-fit columns, Currency number format `#,##0.00 "EGP"`.
4. **Flexible Invoicing Studio (2 Modes):**
   - **Mode A — Single-Case Invoice:** From any Case row/detail page, click `إصدار فاتورة للحالة / Issue Case Invoice` → generates 1 invoice for that single case.
   - **Mode B — Consolidated Multi-Case Doctor Invoice:** On the Doctor's page, check any subset of uninvoiced cases (or click `تحديد كل الحالات غير المفوترة / Select All Uninvoiced`) → click `إصدار فاتورة مجمعة / Issue Consolidated Invoice` → creates 1 invoice containing every selected case's itemized restoration lines!
   - **Invoice Controls:** Issue Date, Due Date, Optional Invoice-Level Discount, Optional VAT Rate (default from Lab Profile), Internal/External Notes, Option to record immediate cash/InstaPay payment.
   - **Double-Billing Guard:** Each `Case` has a unique link to its active `InvoiceId` (cleared only if that invoice is Voided/Cancelled). Attempting to invoice an already-invoiced case returns `409 Conflict` with the existing invoice number.
   - **Lab-Branded PDF Printout:** Dynamically stamps the logged-in Lab's profile (`Name`, `Logo`, `Address`, `Phones`, `TaxRegNo`, `CommercialReg`, `Stamp`, `Bank/InstaPay`, `Custom Footer`) onto crisp A4 or 80mm thermal PDF generated server-side via DevExpress Office File API.

### FR-08: Case File Attachments & Digital Archive (Feature #7)
- Upload unlimited files per case during creation or anytime later on the Case Detail screen.
- **Supported Types:**
  - 3D Dental Scans: `.stl`, `.ply`, `.obj`, `.dcm` (up to **150 MB** per file via resumable/chunked upload).
  - Clinical Photos & Documents: `.jpg`, `.jpeg`, `.png`, `.webp`, `.pdf` (up to **25 MB** per file).
- **Categorization:** `IntraoralScan`, `ClinicalPhoto`, `RxPrescription`, `DesignPreview`, `DeliveryProof`, `Other` + optional `Stage` tag + caption.
- **Security:** Extension allow-list + magic-byte header verification + SHA-256 checksum deduplication/integrity + randomized `StorageKey` (never trust user filename on disk) + authenticated streaming download endpoint enforcing `TenantId` ownership.
- **In-App Experience:** Image lightbox gallery, inline PDF preview, **interactive 3D STL/OBJ mesh viewer** on Web (rotate/zoom/pan), and 1-click download anytime on Web, WPF Desktop, and MAUI Mobile.

### FR-09: Modern Accounting Engine & Financial Analytics (Feature #4 & Tech #4)
- **Automated Double-Entry Ledger:**
  - Every Lab Tenant gets a seeded standard Egyptian Dental Lab **Chart of Accounts**:
    - `1100` Cash Treasury (`الخزينة النقدية`)
    - `1110` Bank / InstaPay / Digital Wallets (`البنك / إنستا باي / المحافظ`)
    - `1200` Accounts Receivable — Doctors (`ذمم الدكاترة`)
    - `2100` VAT Payable (`ضريبة القيمة المضافة المستحقة`)
    - `2200` Doctor Advance Deposits (`دفعات مقدمة من الدكاترة`)
    - `4100` Prosthetic Cases Revenue (`إيرادات التركيبات والحالات`)
    - `4200` Sales Discounts (`خصومات مسموح بها`)
    - `5100` Dental Materials & Consumables (`خامات ومستهلكات المعمل — زيركون/إيماكس/جبس`)
    - `5200` Technician Wages & Commissions (`أجور وعمولات الفنيين`)
    - `5300` Operating Expenses (`إيجار، كهرباء، صيانة أجهزة CAD/CAM، مناديب`)
  - **Automatic Journal Postings (Zero Manual Bookkeeping Required):**
    - *Issue Invoice* → `Dr 1200 AR-Doctor`, `Cr 4100 Revenue`, `Cr 2100 VAT Payable` (+ `Dr 4200 Discount` if any).
    - *Record Doctor Payment* → `Dr 1100/1110 Cash/Bank`, `Cr 1200 AR-Doctor`.
    - *Issue Credit Note / Void* → exact reversing `JournalEntry` (never hard-delete financial records!).
    - *Record Lab Expense* → `Dr 5100/5200/5300 Expense`, `Cr 1100/1110 Cash/Bank`.
- **Doctor Payments & Allocation:** Record partial payments, full invoice settlements, or lump-sum doctor payments automatically/manually allocated across open invoices (FIFO or user-picked), supporting `Cash`, `InstaPay`, `BankTransfer`, `VodafoneCash`, `Cheque`.
- **Financial Reports (Exportable to Excel & PDF):**
  1. **Profit & Loss Statement (P&L / قائمة الدخل):** Invoiced Revenue, Collected Cash, Discounts, Material Costs, Salaries/Commissions, Operating Expenses, Net Profit by month/quarter/year.
  2. **Doctor Statement of Account (`كشف حساب دكتور`):** Chronological running balance of invoices, credit notes, and payments.
  3. **Accounts Receivable Aging Report (`أعمار الديون`):** Current, `1–30d`, `31–60d`, `61–90d`, `90+ days` overdue per doctor.
  4. **Technician Productivity & Commission Report:** Completed units/stages per technician per period.
  5. **Trial Balance (`ميزان المراجعة`):** Exportable for the lab's external chartered accountant.

### FR-10: Egyptian Tax Authority (ETA) E-Invoicing & E-Receipt (`Infrastructure/Eta/`)
Strictly following the team's `eta-einvoicing` skill specification:
- **Per-Lab Configuration:** Environment toggle (`PreProd` default / `Production`), Client ID, Client Secret, Tax Registration Number, Activity Code, Branch Code, POS Serial/Key (for B2C e-receipts) — all secrets encrypted at rest with ASP.NET Data Protection.
- **Supported Documents:**
  - **B2B E-Invoice v1.0:** Invoice (`I`), Credit Note (`C`), Debit Note (`D`) for registered clinics/doctors.
  - **B2C E-Receipt v1.2:** With SHA-256 UUID chaining and QR code generation when billing non-VAT-registered individual clinics/patients.
- **Workflow & State Machine:** `Draft → Signed → Submitted (HTTP 202) → Valid | Invalid → Cancelled | Rejected`.
- **Canonical Serialization & CAdES-BES Signing:**
  - Exact 5-decimal-place JSON serialization matching ETA's canonical hash rules (`round per line, then sum`).
  - Pluggable `IEtaDocumentSigner`:
    - **Desktop USB Token Bridge (Primary for Egyptian Labs):** WPF Desktop client accesses the lab's local Egypt Trust / MCDR USB e-Token via PKCS#11, signs the canonical hash locally without exporting the private key, and returns the CAdES-BES signature to the API.
    - **Server HSM / Signing Service Adapter:** For labs with cloud/HSM signing certificates.
- **Resilience & Tax Audit Compliance:**
  - Token caching (`expires_in` minus safety margin), per-endpoint rate-limit token bucket (`429 Retry-After` & `503` backoff).
  - Idempotent `internalId` preventing `422 DuplicateSubmission`.
  - Background `IHostedService` poller checking pending submissions for `Valid`/`Invalid` status.
  - Raw audit evidence stored in `EtaDocuments` (`RequestJson`, `CanonicalString`, `SignatureBase64`, `SubmissionUuid`, `DocumentUuid`, `LongId`, `ErrorsJson`, `Status`).
  - Arabic ETA error messages (`Accept-Language: ar`) + direct ETA Portal QR Code & PDF printout link.

### FR-11: Executive Bento Dashboard (Feature #4)
Real-time aggregated workspace overview (matching the 3 visual references in `DESIGN.md`):
- **4 Bento KPI Cards:** Monthly Revenue (Hero card, % vs last month), Active Cases in Production, Ready/Due Today (+ Overdue count in `#FF5722`), Total Unpaid Doctor Receivables.
- **Revenue vs Collections vs Expenses Chart:** Interactive bar/area chart (`This Week / This Month / This Year`).
- **Cases by Restoration Type Radial/Donut Chart:** Top restoration categories by units & revenue share.
- **Production Pipeline Strip:** Live counts across `Received`, `Design`, `Milling`, `Layering`, `Glazing`, `QC`, `Ready`.
- **Top & Active Doctors Strip:** Quick avatars, active cases, unpaid balances, direct links to Statement / Invoice / Excel.
- **Urgent & Upcoming Deadlines Feed:** Progress bars + due countdown pills (`Due Today`, `2 days left`, `Overdue`).

### FR-12: Cross-Platform Client Parity (Web, Desktop, Mobile)
| Platform | Primary Persona | Core Capabilities |
|---|---|---|
| **Web (`clients/web` — React Vite)** | Owner, Manager, Reception, Accountant | Complete 100% ERP feature set: Bento Dashboard, Case Entry + 32-Tooth FDI Odontogram, 3D STL Viewer, Production Kanban, Search `⌘K`, Doctors & Custom Prices, Single/Consolidated Invoicing, Excel/PDF Export, Full Accounting, ETA Management, Lab Profile Studio, SuperAdmin Panel. |
| **Desktop (`clients/desktop` — WPF + `WPF-UI`)** | Front Desk, CAD/CAM Workstation, Accountant | Native Windows Fluent Dark/Light/RTL workstation: High-speed Case Entry + FDI Odontogram, Bulk local STL folder drag-drop, **Direct Silent Printing** (A4 invoices & 80mm/barcode case box job tickets), **Local ETA USB e-Token PKCS#11 Signer Bridge**, SQLite read-cache & offline case draft queue with auto-sync. |
| **Mobile (`clients/mobile` — .NET MAUI)** | Lab Owner, Technician, Courier | Native iOS/Android companion: Owner KPI Dashboard + Doctor Balance Lookup + Approval Alerts; **Technician QR Job-Ticket Scanner** → 1-tap start/complete stage + instant camera clinical photo upload; **Courier Route List** → pickup/delivery check-in with digital signature & proof-of-delivery photo. |

---

## 5. Database Schema (SQL Server + EF Core 10)

### 5.1 Core Entity-Relationship Diagram (ERD)
```mermaid
erDiagram
    Laboratory ||--o{ AppUser : employs
    Laboratory ||--o{ LabService : offers
    Laboratory ||--o{ Doctor : serves
    Laboratory ||--o{ DentalCase : produces
    Laboratory ||--o{ Invoice : issues
    Laboratory ||--o{ LedgerAccount : owns
    Laboratory ||--o{ Expense : incurs
    Laboratory ||--o{ AuditLog : records

    Doctor ||--o{ DoctorClinic : has
    Doctor ||--o{ DoctorServicePrice : overrides
    Doctor ||--o{ DentalCase : submits
    Doctor ||--o{ Invoice : billed
    Doctor ||--o{ Payment : pays

    LabService ||--o{ DoctorServicePrice : priced_for
    LabService ||--o{ CaseItem : used_in

    DentalCase ||--o{ CaseItem : contains
    DentalCase ||--o{ CaseStage : tracks
    DentalCase ||--o{ CaseAttachment : stores
    DentalCase ||--o{ CaseHistory : logs
    Invoice ||--o{ InvoiceLine : itemizes
    Invoice ||--o{ PaymentAllocation : settled_by
    Invoice ||--o| EtaDocument : reported_as
    Payment ||--o{ PaymentAllocation : allocates

    JournalEntry ||--o{ JournalLine : balances
    LedgerAccount ||--o{ JournalLine : posts
```

### 5.2 Key Table Specifications
*(All monetary columns use `decimal(18,5)`; all timestamps use `datetimeoffset(7)` UTC; all tenant tables include `TenantId uniqueidentifier NOT NULL` + `RowVersion rowversion` concurrency token.)*

1. **`Laboratories` (Tenant Root):** `Id (PK)`, `Slug (UQ)`, `NameAr`, `NameEn`, `LogoStorageKey`, `StampStorageKey`, `Governorate`, `City`, `Address`, `PhonePrimary`, `PhoneSecondary`, `WhatsApp`, `Email`, `TaxRegistrationNumber`, `CommercialRegister`, `EtaActivityCode`, `EtaBranchCode`, `DefaultVatRate (decimal(5,2))`, `CurrencyCode ('EGP')`, `InvoicePrefix`, `NextInvoiceNumber (int)`, `NextCaseNumber (int)`, `InvoiceFooterAr`, `InvoiceFooterEn`, `PaymentInstructionsJson`, `CustomInvoiceFieldsJson`, `InvoiceDisplayOptionsJson`, `FinancePinHash`, `SubscriptionPlan`, `SubscriptionStatus`, `SubscriptionEndsAtUtc`, `IsActive`, `CreatedAtUtc`.
2. **`EtaConfigurations` (1:1 per Lab):** `Id`, `TenantId (UQ)`, `Environment ('PreProd'|'Production')`, `ClientIdEncrypted`, `ClientSecretEncrypted`, `PosSerial`, `PosOsVersion`, `DefaultDocumentType ('I'|'R')`, `IsEnabled`, `UpdatedAtUtc`.
3. **`AppUsers` (ASP.NET Identity extended):** `Id`, `TenantId (nullable for PlatformAdmin)`, `FullName`, `Email`, `Phone`, `Role`, `CanViewPrices (bool)`, `PreferredLang ('ar'|'en')`, `PreferredTheme ('light'|'dark'|'system')`, `IsActive`, `CreatedAtUtc`.
4. **`RefreshTokens`:** `Id`, `UserId`, `TenantId`, `TokenHash (UQ)`, `DeviceInfo`, `ExpiresAtUtc`, `RevokedAtUtc`, `ReplacedByTokenId`.
5. **`Doctors`:** `Id`, `TenantId`, `Code`, `FullNameAr`, `FullNameEn`, `Phone`, `WhatsApp`, `Email`, `SyndicateNumber`, `TaxRegistrationNumber`, `EtaReceiverType ('P'|'B')`, `OpeningBalance (decimal(18,5))`, `CreditLimit (decimal(18,5)?)`, `DefaultDiscountPercent (decimal(5,2))`, `Notes`, `IsArchived`, `IsDeleted`, `CreatedAtUtc`.
   - *Indexes:* `(TenantId, FullNameAr)`, `(TenantId, FullNameEn)`, `(TenantId, Phone)`.
6. **`DoctorClinics`:** `Id`, `TenantId`, `DoctorId (FK)`, `Name`, `Governorate`, `City`, `Address`, `Phone`, `IsDefault`.
7. **`LabServices`:** `Id`, `TenantId`, `Category`, `NameAr`, `NameEn`, `UnitType ('PerTooth'|'PerArch'|'Flat')`, `DefaultPrice (decimal(18,5))`, `EstimatedDays (int)`, `DefaultStagesCsv`, `IsMockupService (bool)`, `EtaItemType`, `EtaItemCode`, `EtaUnitCode`, `IsActive`, `SortOrder`.
8. **`DoctorServicePrices`:** `Id`, `TenantId`, `DoctorId (FK)`, `LabServiceId (FK)`, `CustomPrice (decimal(18,5))`, `UpdatedAtUtc`. *Unique Index:* `(TenantId, DoctorId, LabServiceId)`.
9. **`DentalCases`:** `Id`, `TenantId`, `CaseNumber (nvarchar(32))`, `DoctorId (FK)`, `ClinicId (FK?)`, `PatientName (nvarchar(150))`, `ImpressionMode`, `DeliveryMethod`, `PickupAddress`, `DueDateUtc`, `IsUrgent (bool)`, `IsMockup (bool)`, `Notes`, `Status`, `Subtotal (decimal(18,5))`, `DiscountAmount (decimal(18,5))`, `TotalAmount (decimal(18,5))`, `PriceOverriddenByUserId (Guid?)`, `InvoiceId (FK? — double-billing guard)`, `ParentCaseId (FK? — for remakes)`, `RemakeReason`, `RemakeFaultParty`, `CreatedByUserId`, `CreatedAtUtc`, `CompletedAtUtc`, `DeliveredAtUtc`, `IsDeleted`, `DeletedAtUtc`.
   - *Critical Indexes:* `UQ(TenantId, CaseNumber)`, `(TenantId, PatientName)`, `(TenantId, DoctorId, CreatedAtUtc DESC)`, `(TenantId, Status, DueDateUtc)`, `(TenantId, InvoiceId)`.
10. **`CaseItems` (Restoration Lines per Case):** `Id`, `TenantId`, `CaseId (FK)`, `LabServiceId (FK)`, `ServiceNameSnapshotAr`, `ServiceNameSnapshotEn`, `ToothNumbersCsv (e.g. '11,12,21')`, `UnitCount (int)`, `Shade (nvarchar(20))`, `ShadeNotes`, `UnitPrice (decimal(18,5))`, `PriceSource ('LabDefault'|'DoctorCustom'|'ManualOverride')`, `LineTotal (decimal(18,5))`.
11. **`CaseStages`:** `Id`, `TenantId`, `CaseId (FK)`, `Stage ('Design'|'Milling'|'Layering'|'Glazing'|'QC')`, `SortOrder`, `Status`, `AssignedTechnicianId (FK?)`, `Notes`, `StartedAtUtc`, `CompletedAtUtc`.
12. **`CaseAttachments`:** `Id`, `TenantId`, `CaseId (FK)`, `Stage (nullable)`, `Category`, `OriginalFileName`, `StorageKey (UQ)`, `ContentType`, `Extension`, `SizeBytes (bigint)`, `Sha256Hex (char(64))`, `Caption`, `UploadedByUserId`, `UploadedAtUtc`, `IsDeleted`.
13. **`Invoices`:** `Id`, `TenantId`, `InvoiceNumber (nvarchar(40))`, `InvoiceMode ('SingleCase'|'Consolidated')`, `DocumentType ('Invoice'|'CreditNote'|'DebitNote')`, `ReferencedInvoiceId (FK?)`, `DoctorId (FK)`, `IssueDateUtc`, `DueDateUtc`, `Status ('Draft'|'Issued'|'PartiallyPaid'|'Paid'|'Voided')`, `Subtotal (decimal(18,5))`, `DiscountAmount (decimal(18,5))`, `VatRate (decimal(5,2))`, `VatAmount (decimal(18,5))`, `TotalAmount (decimal(18,5))`, `PaidAmount (decimal(18,5))`, `BalanceDue (decimal(18,5))`, `LabProfileSnapshotJson` *(frozen copy of lab name/tax/address at issue time for legal immutability!)*, `Notes`, `CreatedByUserId`, `IssuedAtUtc`, `VoidedAtUtc`, `VoidReason`.
    - *Unique Index:* `UQ(TenantId, InvoiceNumber)`.
14. **`InvoiceLines`:** `Id`, `TenantId`, `InvoiceId (FK)`, `CaseId (FK?)`, `CaseItemId (FK?)`, `CaseNumberSnapshot`, `PatientNameSnapshot`, `DescriptionAr`, `DescriptionEn`, `ToothNumbersSnapshot`, `Quantity (decimal(18,5))`, `UnitPrice (decimal(18,5))`, `DiscountAmount (decimal(18,5))`, `VatRate (decimal(5,2))`, `VatAmount (decimal(18,5))`, `LineTotal (decimal(18,5))`, `EtaItemCodeSnapshot`.
15. **`Payments` & `PaymentAllocations`:**
    - `Payments`: `Id`, `TenantId`, `ReceiptNumber`, `DoctorId (FK)`, `PaymentDateUtc`, `Method ('Cash'|'InstaPay'|'BankTransfer'|'VodafoneCash'|'Cheque')`, `Amount (decimal(18,5))`, `UnallocatedAmount (decimal(18,5))`, `ReferenceNumber`, `Notes`, `ReceivedByUserId`, `IsReversed`, `CreatedAtUtc`.
    - `PaymentAllocations`: `Id`, `TenantId`, `PaymentId (FK)`, `InvoiceId (FK)`, `AllocatedAmount (decimal(18,5))`, `AllocatedAtUtc`.
16. **`LedgerAccounts`, `JournalEntries`, `JournalLines`:**
    - `LedgerAccounts`: `Id`, `TenantId`, `Code (e.g. '1200')`, `NameAr`, `NameEn`, `AccountType ('Asset'|'Liability'|'Equity'|'Revenue'|'Expense')`, `IsSystemAccount`.
    - `JournalEntries`: `Id`, `TenantId`, `EntryNumber`, `EntryDateUtc`, `SourceType ('Invoice'|'Payment'|'CreditNote'|'Expense'|'Manual')`, `SourceId`, `Description`, `CreatedByUserId`, `CreatedAtUtc`.
    - `JournalLines`: `Id`, `TenantId`, `JournalEntryId (FK)`, `LedgerAccountId (FK)`, `DoctorId (FK?)`, `Debit (decimal(18,5))`, `Credit (decimal(18,5))`.
17. **`Expenses`:** `Id`, `TenantId`, `Category ('Materials'|'Salaries'|'Rent'|'Utilities'|'Maintenance'|'Courier'|'Other')`, `LedgerAccountId (FK)`, `VendorName`, `Description`, `Amount (decimal(18,5))`, `PaymentMethod`, `ExpenseDateUtc`, `ReceiptStorageKey`, `CreatedByUserId`, `CreatedAtUtc`.
18. **`EtaDocuments`:** `Id`, `TenantId`, `InvoiceId (FK)`, `InternalId (UQ per Tenant)`, `DocumentType ('I'|'C'|'D'|'R')`, `Status ('Draft'|'Signed'|'Submitted'|'Valid'|'Invalid'|'Cancelled'|'Rejected')`, `SubmissionUuid`, `DocumentUuid`, `LongId`, `PreviousReceiptUuid`, `RequestJson`, `CanonicalSerializedString`, `SignatureBase64`, `ErrorsJson`, `QrPayload`, `SubmittedAtUtc`, `LastPolledAtUtc`, `ValidatedAtUtc`.
19. **`AuditLogs`:** `Id`, `TenantId (nullable)`, `ActorUserId`, `ActorName`, `ActorRole`, `Action`, `EntityType`, `EntityId`, `BeforeJson`, `AfterJson`, `IpAddress`, `UserAgent`, `CreatedAtUtc`.

---

## 6. REST API Contract Surface (`/api/v1/...`)

All endpoints return JSON (`camelCase`), use RFC 7807 `ProblemDetails` for errors, publish full OpenAPI 3.1 schema at `/openapi/v1.json`, and use a uniform pagination envelope: `{ items: T[], page: int, pageSize: int, totalCount: int, totalPages: int }`.

- **Auth & Tenant:** `/api/v1/auth/{login,refresh,logout,me,change-password,finance-pin/verify}`
- **Lab Profile & Setup:** `/api/v1/lab/profile`, `/api/v1/lab/profile/{logo,stamp}`, `/api/v1/lab/services`, `/api/v1/lab/staff`, `/api/v1/lab/audit-logs`
- **Doctors:** `/api/v1/doctors`, `/api/v1/doctors/{id}`, `/api/v1/doctors/{id}/clinics`, `/api/v1/doctors/{id}/prices`, `/api/v1/doctors/{id}/cases`, `/api/v1/doctors/{id}/cases/export-excel`, `/api/v1/doctors/{id}/statement`
- **Cases & Production:** `/api/v1/cases`, `/api/v1/cases/{id}`, `/api/v1/cases/search`, `/api/v1/cases/{id}/stages/{stageId}`, `/api/v1/cases/{id}/remake`, `/api/v1/cases/{id}/job-ticket.pdf`
- **Attachments:** `/api/v1/cases/{id}/attachments` (multipart & chunked upload), `/api/v1/cases/{id}/attachments/{fileId}/download`
- **Invoices:** `/api/v1/invoices/single-case`, `/api/v1/invoices/consolidated`, `/api/v1/invoices/{id}`, `/api/v1/invoices/{id}/pdf`, `/api/v1/invoices/{id}/void`, `/api/v1/invoices/{id}/credit-note`
- **Accounting:** `/api/v1/payments`, `/api/v1/expenses`, `/api/v1/accounting/{accounts,journal-entries,pnl,aging-receivables,trial-balance}`
- **ETA Egypt:** `/api/v1/eta/config`, `/api/v1/eta/invoices/{id}/prepare-canonical`, `/api/v1/eta/invoices/{id}/submit-signed`, `/api/v1/eta/documents/{id}/status`, `/api/v1/eta/documents/{id}/cancel`
- **Dashboard:** `/api/v1/dashboard/{summary,revenue-series,restoration-mix,pipeline,urgent-cases,top-doctors}`
- **Platform Admin:** `/api/v1/admin/tenants`, `/api/v1/admin/tenants/{id}/subscription`

---

## 7. Non-Functional Requirements & Quality Bar
- **Security:** HTTPS enforced, HSTS, strict CORS from config, SQL injection immunity via parameterized EF Core queries, XSS-safe React rendering, CSP headers, rate limiting on auth & upload endpoints, secrets exclusively in `dotnet user-secrets` / env vars (never Git).
- **Data Integrity:** `decimal(18,5)` for every monetary figure, UTC timestamps everywhere (converted to Africa/Cairo in UI display), financial records are append-only (voids/reversals post counter-entries, never destructive delete), optimistic concurrency via `RowVersion`.
- **Reliability & Backups:** Automated daily SQL Server full backup + attachment storage backup guidance; `/health` endpoint verifying SQL Server connectivity and storage writeability.
- **Test Coverage Bar:** Unit tests on all Domain invariants (pricing, stage transitions, double-entry balance, ETA canonical hash), Integration tests (WebApplicationFactory + LocalDB) proving Multi-Tenant Isolation, Single/Consolidated Invoicing double-billing lock, and Excel/PDF generation.
