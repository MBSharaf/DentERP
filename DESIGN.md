---
version: 3.0.0
name: Denttag-Design-System
product: دنت تاج (Denttag)
description: >-
  Clinical-instrument design system for an Egyptian dental-lab ERP. Flat solid surfaces,
  hairline structure, one typeface for Arabic and Latin, and the owner's 4-colour palette —
  Canvas #F5F5F5, Teal #76ABAE, Slate #303841, Coral #FF5722 — in Light and Dark themes.
source_of_truth: clients/web/src/styles/tokens.css

palette_core:
  canvas-light: "#F5F5F5"
  brand-teal: "#76ABAE"
  slate-charcoal: "#303841"
  accent-coral: "#FF5722"

aa_safe_fills:
  coral-button: "#CF4116"   # 4.75:1 with white text
  teal-solid: "#3A7578"     # 5.26:1 with white text
  teal-ink-text: "#275D60"
  coral-ink-text: "#B8380F"

typography:
  ui: "'IBM Plex Sans Arabic' (400/500/600/700) — Arabic and Latin in one family"
  mono: "'JetBrains Mono Variable' — case numbers, FDI lists, invoice numbers"

radius:
  control: "10px"   # inputs, buttons, nav items (Tailwind rounded-xl)
  card: "14px"      # cards (rounded-2xl)
  panel: "18px"     # modals, drawers (rounded-3xl)
  pill: "9999px"

spacing_scale: [4, 8, 12, 16, 20, 24, 32, 40, 48, 64]
---

# Denttag — Brand Identity & Design System

## 1. Brand Identity

### 1.1 Brand Essence & Positioning
- **Brand Name:** **دنت تاج** (`Denttag`)
- **Tagline (EN):** *Precision Operations for Modern Dental Labs.*
- **Tagline (AR):** *إدارة دقيقة لمعامل الأسنان الحديثة.*
- **Archetype:** **The Precision Craftsperson** — clinical calm, zero visual clutter, authoritative accounting clarity, and tactile CAD/CAM confidence.
- **What makes Denttag feel distinct:** Traditional ERPs feel like grey 2005 spreadsheets; consumer medical apps feel overly soft or childish. Denttag fuses **clinical architectural calm** (`#F5F5F5` + `#76ABAE` + `#303841`) with **sharp operational urgency** (`#FF5722`) and **modern Bento SaaS ergonomics**.

### 1.2 Logo System
The mark is a **crowned molar** (Arabic "تاج" = crown, the lab's core product) drawn in two inks with CAD/CAM crosshair nodes.

- **Colours (exact design-system values):** light artwork = slate `#303841` + teal `#76ABAE`; dark artwork = canvas `#F5F5F5` + teal `#76ABAE`.
- **Wordmark:** `Dent` in ink + `tag` in teal (`--brand-teal-solid`, AA-safe on light); Arabic `دنت` + `تاج` the same way.
- **Source of truth:** `clients/web/brand/logo-master.png` (untouched two-ink master). `python clients/web/scripts/brand-icons.py` recolours it to the palette constants and writes every logo, PWA icon, favicon and the OG card. Never edit the generated PNG/WebP/AVIF files by hand.
- **Clear space:** 0.5 × mark height on all sides. **Minimum size:** 24px (mark), 120px wide (lockup).
- **White-label rule:** inside the workspace and on invoices the lab's own logo leads; the Denttag mark stays in the sidebar header only.

### 1.3 Brand Voice & Bilingual Copy Guidelines
- **Tone:** Direct, respectful, practical Egyptian/Modern Standard Arabic for UI labels (clear, everyday dental-lab terms Egyptian technicians actually use: `حالة`، `تركيبة`، `طبعة`، `لون الأسنان`، `كشف حساب`، `فاتورة مجمعة`).
- **Consistency:** Never mix English jargon unnecessarily inside Arabic labels except established clinical terms technicians expect (`STL / OBJ / PLY`, `Mockup`, `FDI`, `E.max`, `Zirconia`, `PFM`, `CAD/CAM`).
- **Action Verbs:** Always concrete (`إنشاء حالة جديدة / New Case`, `إصدار فاتورة مجمعة / Issue Consolidated Invoice`, `تصدير Excel / Export Excel`) — never vague (`Submit`, `Save Data`).

---

## 2. Color System & Contrast Discipline

### 2.1 Core 4-Color Palette Contract
Every color in **Denttag** derives strictly from the owner's chosen 4-color palette:

| Token | Hex | RGB | Brand Role | Usage Budget |
|---|---|---|---|---|
| **Alabaster Canvas** | `#F5F5F5` | `245, 245, 245` | Light mode app background, dark mode primary ink | 60% (Light canvas) |
| **Clinical Teal** | `#76ABAE` | `118, 171, 174` | Primary brand identity, active nav pills, odontogram selected teeth, primary charts, focus rings | 15–20% |
| **Deep Slate Charcoal** | `#303841` | `48, 56, 65` | Light mode primary ink & hero KPI card; Dark mode elevated card surface & tooltips | 15–20% |
| **Precision Coral** | `#FF5722` | `255, 87, 34` | High-priority CTAs (`+ حالة جديدة`, `إصدار فاتورة`), urgent/overdue pills, active warning highlights | ≤5% (intentional accent only) |

### 2.2 WCAG AA Accessibility Guardrails
> **Critical Engineering Note on `#76ABAE`:** Pure `#76ABAE` on `#FFFFFF` has a contrast ratio of `2.65:1`, which is great for large visual fills, borders, icons, charts, and dark-background badges, **but fails WCAG AA (4.5:1) for small body text on white**.
- **Rule 1:** For text links, active text labels, and badges on light surfaces, ALWAYS use `--primary-ink` (`#2F6669`, contrast `6.2:1` on `#FFFFFF`).
- **Rule 2:** For buttons filled with `#76ABAE`, use `#12181C` (`8.1:1`) or darken the solid teal button fill to `#3E787B` (`5.0:1` with `#FFFFFF` text). Reserve raw `#76ABAE` for soft borders, chart fills, selected tooth glowing fills with `#12181C` or crisp bold white-on-deep-teal labels, and Dark Mode accents (`#76ABAE` on `#232A32` = `5.8:1` — passes WCAG AA cleanly!).
- **Rule 3:** `#FF5722` with `#FFFFFF` bold button text (`≥14px bold`) is used for key CTAs; for small coral text on light backgrounds, use `#C83E12` (`5.1:1`).

### 2.3 Tokens
All values live in `clients/web/src/styles/tokens.css` (light + dark) and are exposed to Tailwind as
`bg-surface`, `text-ink`, `text-ink-muted`, `border-hairline`, `bg-teal-tint`, `text-teal-ink`, `bg-coral-tint`, `text-coral-ink`,
`text-success|warning|danger|info`. Do not paste hex values into components; add a token instead.

- **No glass, glow or gradient surfaces.** Cards are solid `--bg-surface-solid` with a 1px `--border-hairline`.
- **One shadow for cards, one for floating layers** (`--shadow-card`, `--shadow-float`).
- **Focus:** every interactive element shows a 2px `--focus-ring` outline on keyboard focus (global rule in `index.css`).

### 2.4 Semantic Status Colors (Case & Invoice Lifecycle)
| Domain State | Light Badge (Bg / Text) | Dark Badge (Bg / Text) |
|---|---|---|
| **Received / Draft** | `#EEF2F3` / `#4A5562` | `#2A323B` / `#D0D7DE` |
| **In Production (Design/Milling/Layering/Glazing)** | `#ECF5F5` / `#2F6669` | `#233539` / `#96C7CA` |
| **Ready for Delivery** | `#EAF8EF` / `#15803D` | `#163024` / `#4ADE80` |
| **Delivered / Completed / Paid** | `#303841` / `#F5F5F5` | `#76ABAE` / `#12181C` |
| **Urgent / Due Today / Partially Paid** | `#FEF5E7` / `#B45309` | `#352915` / `#FBBF24` |
| **Overdue / Remake / Unpaid** | `#FFF1EC` / `#C83E12` (accent `#FF5722`) | `#3B2622` / `#FF8A65` |

---

## 3. Typography & Bilingual RTL/LTR Architecture

### 3.1 Typeface
- **UI, data and display:** `IBM Plex Sans Arabic` 400/500/600/700. One family keeps Arabic and Latin on the same baseline and weight in mixed rows (doctor names, case codes, prices).
- **Identifiers:** `JetBrains Mono Variable` for case numbers, FDI lists and invoice numbers, wrapped in `<bdi dir="ltr">`.
- **Weights:** 700 is the heaviest weight. Do not use `font-extrabold`/`font-black` in new code.

### 3.2 Type Scale
| Role | Size | Weight | Line Height | Notes |
|---|---|---|---|---|
| **KPI Hero Number** | `32px` | `700` | `1.1` | `font-variant-numeric: tabular-nums` |
| **Page Title (`h1`)** | `24px` | `700` | `1.25` | Top of every workspace view |
| **Bento Card Title (`h2`)** | `16px` | `600` | `1.35` | Paired with `12px` muted subtitle |
| **Section / Form Heading (`h3`)** | `15px` | `600` | `1.4` | Case entry panes & settings sections |
| **Body Default** | `14px` | `400` | `1.5` | Tables, inputs, notes |
| **Body Small / Table Cell** | `13px` | `400/500` | `1.45` | Dense ERP tables |
| **Caption / Eyebrow / Pill** | `12px` | `500/600` | `1.3` | Sidebar group labels, delta pills |
| **Micro Meta** | `11px` | `500` | `1.2` | Timestamps, keyboard shortcuts (`⌘K`) |

### 3.3 Mandatory RTL / LTR Engineering Rules
1. `<html lang="ar" dir="rtl">` or `<html lang="en" dir="ltr">` switched live without page reload, persisted per user profile + `localStorage`.
2. **Logical CSS ONLY:** Zero `ml-`, `mr-`, `pl-`, `pr-`, `left-`, `right-`, `text-left`, `text-right`. Always use `ms-`, `me-`, `ps-`, `pe-`, `start-`, `end-`, `text-start`, `text-end`.
3. **BiDi Isolation:** Wrap phone numbers, FDI tooth lists (`11, 12, 21`), case codes (`CASE-2026-0012`), dates (`2026-12-02`), and email addresses in `<bdi dir="ltr">` so RTL punctuation never scrambles them.
4. **Icon Mirroring:** Directional icons (chevrons, back arrows, sidebar collapse arrows) flip with `rtl:rotate-180`; non-directional icons (tooth, printer, check, search, chart) never flip.
5. **Currency Formatting:** `EGP` / `ج.م` with `tabular-nums` alignment in all accounting columns so decimal points line up vertically.

---

## 4. Layout System & Bento Dashboard Architecture

Synthesizing the 3 owner-supplied visual references into one coherent **Denttag** spatial system:

### 4.1 App Shell Structure
- **Sidebar (start edge):** full height, flush to the edge, `--bg-surface-solid` with a hairline end border. Expanded 256px, collapsed rail 72px. Group labels are plain sentence-case `text-xs` muted text (no tracked capitals). The active item is a solid `--nav-active-bg` row with `aria-current="page"`.
- **Top bar:** sticky, flush, hairline bottom border; page title + lab name, global search (`Ctrl K`), notifications, finance mask, language, theme.
- **Content:** max width 1440px, 16px gutters on mobile, 24px from `sm`.
- **Mobile (<lg):** bottom tab bar + slide-over drawer; no hover-only affordances.

### 4.2 Executive Bento Dashboard Grid (Inspired by References 1, 2 & 3)
A 12-column responsive Bento grid (`gap: 16px`, cards `rounded-[22px]`, padding `20px–24px`):
- **Row 1 — 4 KPI Stat Cards (`col-span-3` each on XL):**
  1. **Hero Card (Dark Slate `#303841` in Light / Deep Teal-Slate gradient in Dark):** *Monthly Lab Revenue (إيراد الشهر)* — large `32px` figure + green/coral delta pill (`+12.4%`) + mini sparkline.
  2. **Active Cases In Lab (`الحالات قيد التنفيذ`):** count + breakdown badge (e.g., `14 Design · 9 Milling`).
  3. **Ready / Due Today (`جاهز / تسليم اليوم`):** count + `#FF5722` urgent dot if any overdue.
  4. **Doctor Receivables (`مستحقات عند الدكاترة`):** outstanding EGP balance + overdue delta pill.
- **Row 2 — Analytics Bento (`col-span-8` + `col-span-4`):**
  - **Left (`8 cols`) — Revenue & Collections Chart:** Grouped rounded-top bar chart (Invoiced vs Collected vs Expenses, inspired by Reference 1 & Reference 2's active-month striped highlight + `#303841` floating dark pill tooltip), with period pills (`Week / Month / Year`).
  - **Right (`4 cols`) — Restoration Mix Radial/Donut Chart:** Concentric or donut chart showing top restoration types (Zirconia, E.max, PFM, Implants, Mockup) with unit counts & percentage deltas.
- **Row 3 — Operations Bento (`col-span-4` + `col-span-4` + `col-span-4`):**
  - **Active Doctors Strip (Reference 2 inspired):** Circular monogram avatars of top/recent doctors with active case counts, unpaid balance, and 1-click jump to Doctor Statement / Excel / Invoice.
  - **Due-Date Progress Tracker (Reference 3 inspired):** Top 4 upcoming/urgent cases with linear stage progress bar (`75% — Layering`) and countdown pill (`2 days left` Teal / `Overdue 1d` `#FF5722` Coral).
  - **Production Bottleneck & Quick Actions:** Stage counts (`Design`, `Milling`, `Layering`, `Glazing`, `QC`) + one-click shortcuts (`+ New Case`, `Issue Doctor Invoice`, `Record Payment`).

---

## 5. Signature Workstation Spec: Exocad-Style Case Entry Screen

Directly preserving the exact layout and workflow of the owner's proven `LabStage` reference (`desktop-order-form-full.png`), upgraded for **Denttag's lab-side multi-tenant workflow** and **Light/Dark Bento styling**:

### 5.1 Two-Column Split (`grid-cols-1 lg:grid-cols-12`, gap `20px`)
- **Start Pane (`7 cols` — "حالة جديدة / New Case"):**
  - Header: Title + Auto-generated Preview Case # (`CASE-2026-XXXXX`) + Creation Date (`<bdi dir="ltr">`).
  - **Box 1 — Doctor, Patient & Delivery:**
    - **Doctor Combobox** (searchable by name/phone/clinic + inline `+ إضافة دكتور جديد` quick modal — replaces LabStage's Lab selector because in دنت تاج the Lab is logged in!).
    - **Clinic Branch** (auto-populated from selected doctor's clinics; auto-fills delivery address).
    - **Patient Name** (required, max 120 chars).
    - **Due Date** (auto-defaulted to `Today + Service.EstimatedDays`) + **Urgent Flag toggle** (`حالة مستعجلة` — highlights case in `#FF5722`).
    - **Delivery Method** (`مندوب المعمل / Lab Courier` | `استلام من المعمل / Lab Pickup`) + conditional **Clinic Address for Courier**.
  - **Box 2 — Technical Notes & Digital Scans / Attachments:**
    - Notes textarea (`خط الحواف، نقاط التماس، الإطباق، أو أي تعليمات أخرى`).
    - Drag-and-drop multi-file uploader (`STL / PLY / OBJ / DCM / Images / PDF`) with live file list, size badges, and remove buttons.
  - **Box 3 — Live Financial Summary Card (`aria-live="polite"`):**
    - Displays: Patient Name, Selected Teeth Count, Restoration Type(s), Unit Price (with badge showing whether it came from **Doctor Custom Price List** or **Lab Standard Catalog**, plus optional authorized price override), Optional Discount, **Total Cost (`EGP`)**, Optional Advance Payment (`عربون`), and Remaining Balance.
  - **Box 4 — Production Stages & Assignment:**
    - Pill checkboxes: `التصميم (Design)`, `التفريز (Milling)`, `الطبقات (Layering)`, `الجليز (Glazing)`, plus optional `مراجعة الجودة (QC)`.
    - Optional expandable Technician Assignment per selected stage.
  - **Primary CTA:** Full-width `#FF5722` (hover `#E64A19`) button: **`حفظ وتسجيل الحالة / Save & Register Case`** + secondary button **`حفظ وطباعة تذكرة المعمل / Save & Print Job Ticket`**.

- **End Pane (`5 cols` — "الأسنان والتركيبة / Teeth & Restoration"):**
  - **Restoration Type Selector** (grouped by category: Fixed Prosthetics, Veneers, Implants, Removable, Mockup — loaded from the logged-in Lab's Service Catalog).
  - **Mockup Toggle (`Mockup — تصميم فقط`):** Locks stages to `Design` only and switches pricing to the lab's Mockup service rate.
  - **Interactive 32-Tooth FDI Arch Odontogram (`viewBox="0 0 380 500"`):**
    - Preserves the exact anatomical arch geometry from `LabStage` (`18..11`, `21..28` Upper; `48..41`, `31..38` Lower).
    - **Visual States:**
      - Default tooth: `--bg-surface-2` fill, `--border-strong` stroke, crisp `IBM Plex Mono` FDI label.
      - Hover tooth: `#76ABAE` stroke + subtle elevation.
      - Selected tooth: `#76ABAE` fill (with inner clinical sheen) + `#12181C` bold label in Dark Mode / `#3E787B` fill + `#FFFFFF` bold label in Light Mode + soft teal halo.
      - Multi-item badge option: When adding a second restoration line to the same case (e.g., upper bridge + lower crown), previously assigned teeth show a subtle `#FF5722` indicator dot so the user sees all active teeth at a glance!
    - **Quick-Select Toolbar:** `القواطع العلوية (11,21)`, `الأمامية العلوية (13–23)`, `الأمامية السفلية (43–33)`, `الفك العلوي`, `الفك السفلي`, `مسح التحديد`.
    - Keyboard accessible (`Tab` + `Enter`/`Space`, `aria-pressed`).
  - **Shade & Impression Row:**
    - **Tooth Shade:** VITA Classical (`A1, A2 [default], A3, A3.5, A4, B1–B4, C1–C4, D2–D4`) + Bleach (`BL1–BL4`) with tiny visual color swatch dot next to each shade!
    - **Impression Mode:** `مسح فموي رقمي (Intraoral Digital Scan)`, `موديل جبس (Gypsum Cast)`, `فكين مع تسجيل العضة (Dual Arch + Bite)`, `طبعة سيليكون (Silicone Impression)`.
  - **Multi-Line Support:** Clean `+ إضافة تركيبة أخرى لنفس الحالة / Add another restoration to this case` button (collapsed by default so single-restoration cases stay 100% as fast as LabStage!).

---

## 6. Cross-Platform Component & UI Library Map

| Platform | Core UI Foundation | Curated Extensions & Visual Libraries | Charts & Data Grids |
|---|---|---|---|
| **Web (`clients/web`)** — React 19 + Vite + Tailwind CSS v4 | `shadcn/ui` (Radix UI primitives — full RTL & accessibility) | **21st.dev** registry: **Origin UI** (advanced comboboxes, file dropzones, input masks), **ReUI** (filter bars, badges), **Magic UI / React Bits** (subtle KPI number tickers & smooth transitions — zero gimmick bloat) | **TanStack Table v8** (server pagination, multi-select for batch invoicing), **Recharts / Tremor** (Bento charts), **Three.js** (`@react-three/fiber` lightweight STL/OBJ viewer), **Lucide React** icons |
| **Desktop (`clients/desktop`)** — WPF on `.NET 10` | **WPF-UI (`lepo.co/wpf-ui`)** — Windows 11 Fluent Design, native Mica/Dark/Light theme engine | Custom `Denttag.Tokens.xaml` (`ResourceDictionary`) mirroring `DESIGN.md` 1:1; `FlowDirection` bound to AR/EN; custom Canvas/Path FDI Odontogram | **LiveChartsCore.SkiaSharpView.WPF** (smooth Bento charts), **DevExpress Office File API** (A4/Thermal PDF & `.xlsx` exports) |
| **Mobile (`clients/mobile`)** — `.NET MAUI` on `.NET 10` | **.NET MAUI Community Toolkit** (`AppThemeBinding` Light/Dark, popups, validation) | **SwiftPieces-inspired** mobile ergonomics (tactile bottom sheets, floating glass action bar, swipe-to-advance stage gestures, Syncfusion open-source MAUI page patterns) | **LiveChartsCore.SkiaSharpView.Maui** + SkiaSharp interactive FDI Odontogram + **ZXing.Net.Maui** (QR case job-ticket scanner) |

---

## 7. Motion & Interaction Guidelines
- **Duration:** colour/border changes 140ms; drawers and modals 220ms.
- **Easing:** `cubic-bezier(0.22, 1, 0.36, 1)`.
- **No decorative motion in the workspace:** no hover lifts, pointer spotlights, 3D tilt or scale-on-hover. Motion explains a change of state, nothing else. Marketing pages may use scroll-driven reveals.
- **Reduced motion:** a global `prefers-reduced-motion` rule turns animations and transitions off.

## 8. Components & Icons
- **Shared components** (`clients/web/src/components/ui/`): `Card`, `Button` (primary · secondary · ghost · danger, sm · md, loading), `Field` (label + control + hint + error with ARIA wiring), `Modal` (portal, Esc, focus trap, focus return, scroll lock, bottom sheet on mobile), `Badge` (tones).
- **CSS classes** for legacy markup: `.bento-card`, `.bento-hero`, `.btn-coral`, `.btn-surface`, `.field`.
- **Icons** (`clients/web/src/components/icons/`): Font Awesome Free (solid + brands), rendered as inline SVG with no runtime library. Shapes FA only ships in Pro (shield-check, shield-warning, octagon warning, up-right arrow, alarm) are hand-drawn on the same 512 grid and weight in `customPaths.ts`. Icons are decorative (`aria-hidden`) unless given a `title`.

## 9. Printed Documents
The lab prints exactly three documents, all rendered server-side with QuestPDF (`src/Denttag.Infrastructure/Documents`). No tax lines anywhere.

| Document | Size | Endpoint | Contents |
|---|---|---|---|
| Invoice | A4 | `GET /invoices/{id}/pdf?format=invoice` | Charcoal `#303841` header band with a curved teal-crested edge; logo, lab name and tagline on the start side, contacts on the end side. Large title, "Invoice to" doctor block, details box (number, date, due date, case count), optional QR. Teal-ink `#3A7578` table header; each case is a tinted row (case #, patient, clinic, in/out dates, case total) followed by its zebra-striped lines. Totals with a charcoal GRAND TOTAL bar, paid and balance due. Payment info, terms, thanks, doctor and lab signature lines (lab stamp when enabled). |
| Receipt | 80mm roll | `GET /invoices/{id}/pdf?format=receipt` | Lab, doctor, every case with its services and line totals, totals bar, signature line, footer note. Same for single and consolidated invoices. |
| Case ticket | A6 | `GET /cases/{id}/job-ticket.pdf` | Case number, scannable QR, urgent/remake/try-in badges, doctor, clinic, patient, received and due dates, each restoration with shade, units and a Palmer tooth chart, notes, stage checklist. |

Rules: Arabic renders right-to-left, tooth numbers stay left-to-right, the Palmer chart never mirrors. Use regular and bold weights only (the bundled Arabic font has no semibold). Lab display options (patient name, teeth, shade, stamp, payment info, QR) apply to the invoice and receipt.

Excel exports use `ExcelReport` (`src/Denttag.Infrastructure/Exports`): right-to-left sheets, title and date rows, charcoal header, frozen header, filters, currency and date formats, a totals row with SUM formulas.
