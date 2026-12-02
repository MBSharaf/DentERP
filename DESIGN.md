---
version: 1.0.0
name: Dent-ERP-Design-System
product: Dent ERP (دنت إي آر بي)
description: >-
  Clinical precision meets modern Egyptian dental-lab operations. Built around a
  strict 4-color core palette — Alabaster Canvas (#F5F5F5), Clinical Teal (#76ABAE),
  Deep Slate Charcoal (#303841), and Precision Coral (#FF5722) — supporting first-class
  Light & Dark themes, bilingual Arabic/English (RTL/LTR) typography, Bento-card
  executive analytics, and an exocad-inspired two-column FDI Odontogram workstation.

palette_core:
  canvas-light: "#F5F5F5"
  brand-teal: "#76ABAE"
  slate-charcoal: "#303841"
  accent-coral: "#FF5722"

colors_light:
  canvas: "#F5F5F5"
  surface-1: "#FFFFFF"
  surface-2: "#FAFAFB"
  surface-subtle: "#EEF2F3"
  surface-teal-tint: "#ECF5F5"
  surface-coral-tint: "#FFF1EC"
  primary: "#76ABAE"
  primary-hover: "#5E9699"
  primary-active: "#4B7F82"
  primary-ink: "#2F6669"
  on-primary: "#FFFFFF"
  accent: "#FF5722"
  accent-hover: "#E64A19"
  accent-active: "#CC3F14"
  on-accent: "#FFFFFF"
  ink: "#303841"
  ink-secondary: "#4A5562"
  ink-muted: "#6B7785"
  ink-subtle: "#8F9AA6"
  hairline: "#E3E7EA"
  hairline-strong: "#CDD4DA"
  hero-card-bg: "#303841"
  hero-card-ink: "#F5F5F5"
  semantic-success: "#16A34A"
  semantic-success-bg: "#EAF8EF"
  semantic-warning: "#D97706"
  semantic-warning-bg: "#FEF5E7"
  semantic-danger: "#DC2626"
  semantic-danger-bg: "#FDECEC"
  semantic-info: "#0284C7"
  semantic-info-bg: "#EBF6FC"

colors_dark:
  canvas: "#1B2026"
  surface-1: "#232A32"
  surface-2: "#303841"
  surface-elevated: "#39434E"
  surface-teal-tint: "#233539"
  surface-coral-tint: "#3B2622"
  primary: "#76ABAE"
  primary-hover: "#8FC1C4"
  primary-active: "#5E9699"
  primary-ink: "#96C7CA"
  on-primary: "#12181C"
  accent: "#FF5722"
  accent-hover: "#FF7043"
  accent-active: "#E64A19"
  on-accent: "#FFFFFF"
  ink: "#F5F5F5"
  ink-secondary: "#D0D7DE"
  ink-muted: "#9BA6B2"
  ink-subtle: "#6E7A87"
  hairline: "#3A444F"
  hairline-strong: "#4B5764"
  hero-card-bg: "#263B3E"
  hero-card-ink: "#F5F5F5"
  semantic-success: "#22C55E"
  semantic-success-bg: "#163024"
  semantic-warning: "#F59E0B"
  semantic-warning-bg: "#352915"
  semantic-danger: "#F87171"
  semantic-danger-bg: "#3A1F23"
  semantic-info: "#38BDF8"
  semantic-info-bg: "#172E3E"

typography:
  apple-display: "-apple-system, BlinkMacSystemFont, 'SF Pro Display', 'SF Arabic', 'Inter Variable', 'Noto Sans Arabic Variable', 'Dubai', system-ui, sans-serif"
  apple-body: "-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'SF Arabic', 'Inter Variable', 'Noto Sans Arabic Variable', 'Dubai', system-ui, sans-serif"
  mono: "'SF Mono', 'JetBrains Mono Variable', ui-monospace, monospace"

radius:
  xs: "6px"
  sm: "10px"
  md: "14px"
  lg: "18px"
  xl: "22px"
  bento: "24px"
  pill: "9999px"

spacing_scale: [4, 8, 12, 16, 20, 24, 32, 40, 48, 64]
---

# Dent ERP — Brand Identity & Design System

## 1. Brand Identity

### 1.1 Brand Essence & Positioning
- **Brand Name:** **Dent ERP** (`دنت إي آر بي`)
- **Tagline (EN):** *Precision Operations for Modern Dental Labs.*
- **Tagline (AR):** *إدارة دقيقة لمعامل الأسنان الحديثة.*
- **Archetype:** **The Precision Craftsperson** — clinical calm, zero visual clutter, authoritative accounting clarity, and tactile CAD/CAM confidence.
- **What makes Dent ERP feel distinct:** Traditional ERPs feel like grey 2005 spreadsheets; consumer medical apps feel overly soft or childish. Dent ERP fuses **clinical architectural calm** (`#F5F5F5` + `#76ABAE` + `#303841`) with **sharp operational urgency** (`#FF5722`) and **modern Bento SaaS ergonomics**.

### 1.2 Logo System & Mark Specification
The **Dent ERP** mark is a minimalist geometric monogram combining:
1. A precision **stylized dental crown / molar silhouette** carved into a crisp rounded squircle (`rx="10"` on a `40×40` grid).
2. A subtle **CAD caliper notch / letter "D" contour** forming the outer frame, evoking digital milling precision.

**Reference SVG Mark (Primary Light & Dark):**
```xml
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40" fill="none" role="img" aria-label="Dent ERP">
  <rect width="40" height="40" rx="11" fill="#303841"/>
  <!-- Stylized precision crown / molar silhouette -->
  <path d="M12.5 12.2C14.6 10.4 17 11.1 20 12.2C23 11.1 25.4 10.4 27.5 12.2C29.8 14.2 29.2 18.2 28 21.4C27.1 23.8 26.6 26.8 25.4 28.6C24.6 29.8 23.2 29.7 22.7 28.2L21.5 24C21.1 22.8 18.9 22.8 18.5 24L17.3 28.2C16.8 29.7 15.4 29.8 14.6 28.6C13.4 26.8 12.9 23.8 12 21.4C10.8 18.2 10.2 14.2 12.5 12.2Z" fill="#76ABAE"/>
  <!-- Precision CAD spark / accent dot -->
  <circle cx="29.5" cy="10.5" r="3.2" fill="#FF5722"/>
</svg>
```

**Logo Lockup Rules:**
- **Horizontal Lockup (EN):** `[Mark 36px]` + `10px gap` + **Dent** (`#303841` in Light / `#F5F5F5` in Dark, Bold 700) + **ERP** (`#76ABAE`, Semibold 600, tracked `+0.04em`).
- **Horizontal Lockup (AR):** `[Mark 36px]` + `10px gap` + **Dent** + **ERP** (brand name stays crisp Latin in the mark, paired with subtitle `إدارة معامل الأسنان` on login/splash screens; Arabic copy reads `دنت إي آر بي` in body text when needed).
- **Clear Space:** Minimum padding equal to `0.5 × Mark height` on all 4 sides.
- **Minimum Size:** `24×24px` (icon only), `120px` width (full lockup).
- **Multi-Tenant White-Label Rule (Invoices & Exports):** Inside the ERP workspace, the **Dent ERP** wordmark lives quietly in the sidebar header, while the **active Lab's name and uploaded logo** appear prominently in the top workspace switcher and **exclusively** on all exported PDF invoices, Excel statements, and case job tickets (no forced Dent ERP branding on a lab's client-facing invoice unless the lab enables a small footer credit).

### 1.3 Brand Voice & Bilingual Copy Guidelines
- **Tone:** Direct, respectful, practical Egyptian/Modern Standard Arabic for UI labels (clear, everyday dental-lab terms Egyptian technicians actually use: `حالة`، `تركيبة`، `طبعة`، `لون الأسنان`، `كشف حساب`، `فاتورة مجمعة`).
- **Consistency:** Never mix English jargon unnecessarily inside Arabic labels except established clinical terms technicians expect (`STL / OBJ / PLY`, `Mockup`, `FDI`, `E.max`, `Zirconia`, `PFM`, `CAD/CAM`, `ETA`).
- **Action Verbs:** Always concrete (`إنشاء حالة جديدة / New Case`, `إصدار فاتورة مجمعة / Issue Consolidated Invoice`, `تصدير Excel / Export Excel`) — never vague (`Submit`, `Save Data`).

---

## 2. Color System & Contrast Discipline

### 2.1 Core 4-Color Palette Contract
Every color in **Dent ERP** derives strictly from the owner's chosen 4-color palette:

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

### 2.3 Light & Dark Mode CSS Custom Properties (Tailwind v4 Ready)
```css
:root,
[data-theme="light"] {
  --bg-canvas: #F5F5F5;
  --bg-surface-1: #FFFFFF;
  --bg-surface-2: #FAFAFB;
  --bg-surface-subtle: #EEF2F3;
  --bg-teal-tint: #ECF5F5;
  --bg-coral-tint: #FFF1EC;

  --brand-teal: #76ABAE;
  --brand-teal-hover: #5E9699;
  --brand-teal-solid: #3E787B;
  --brand-teal-ink: #2F6669;

  --accent-coral: #FF5722;
  --accent-coral-hover: #E64A19;
  --accent-coral-ink: #C83E12;

  --ink-primary: #303841;
  --ink-secondary: #4A5562;
  --ink-muted: #6B7785;
  --ink-subtle: #8F9AA6;

  --border-hairline: #E3E7EA;
  --border-strong: #CDD4DA;

  --hero-card-bg: #303841;
  --hero-card-fg: #F5F5F5;
  --tooltip-bg: #303841;
  --tooltip-fg: #F5F5F5;

  --shadow-card: 0 1px 2px rgba(48, 56, 65, 0.04), 0 8px 24px rgba(48, 56, 65, 0.04);
  --shadow-float: 0 12px 32px rgba(48, 56, 65, 0.12);
}

[data-theme="dark"] {
  --bg-canvas: #1B2026;
  --bg-surface-1: #232A32;
  --bg-surface-2: #303841;
  --bg-surface-subtle: #2A323B;
  --bg-teal-tint: #233539;
  --bg-coral-tint: #3B2622;

  --brand-teal: #76ABAE;
  --brand-teal-hover: #8FC1C4;
  --brand-teal-solid: #76ABAE;
  --brand-teal-ink: #96C7CA;

  --accent-coral: #FF5722;
  --accent-coral-hover: #FF7043;
  --accent-coral-ink: #FF8A65;

  --ink-primary: #F5F5F5;
  --ink-secondary: #D0D7DE;
  --ink-muted: #9BA6B2;
  --ink-subtle: #6E7A87;

  --border-hairline: #36404A;
  --border-strong: #4A5663;

  --hero-card-bg: linear-gradient(135deg, #274447 0%, #303841 100%);
  --hero-card-fg: #F5F5F5;
  --tooltip-bg: #15191E;
  --tooltip-fg: #F5F5F5;

  --shadow-card: 0 1px 2px rgba(0, 0, 0, 0.25), 0 10px 28px rgba(0, 0, 0, 0.22);
  --shadow-float: 0 16px 40px rgba(0, 0, 0, 0.45);
}
```

### 2.4 Semantic Status Colors (Case & Invoice Lifecycle)
| Domain State | Light Badge (Bg / Text) | Dark Badge (Bg / Text) |
|---|---|---|
| **Received / Draft** | `#EEF2F3` / `#4A5562` | `#2A323B` / `#D0D7DE` |
| **In Production (Design/Milling/Layering/Glazing)** | `#ECF5F5` / `#2F6669` | `#233539` / `#96C7CA` |
| **Ready for Delivery / Valid (ETA)** | `#EAF8EF` / `#15803D` | `#163024` / `#4ADE80` |
| **Delivered / Completed / Paid** | `#303841` / `#F5F5F5` | `#76ABAE` / `#12181C` |
| **Urgent / Due Today / Partially Paid** | `#FEF5E7` / `#B45309` | `#352915` / `#FBBF24` |
| **Overdue / Remake / Invalid (ETA) / Unpaid** | `#FFF1EC` / `#C83E12` (accent `#FF5722`) | `#3B2622` / `#FF8A65` |

---

## 3. Typography & Bilingual RTL/LTR Architecture

### 3.1 Font Pairing
- **Arabic UI & Data:** `IBM Plex Sans Arabic` (weights 400, 500, 600, 700) — engineered specifically for crisp numerals, dense financial tables, and clean horizontal baselines.
- **Arabic Display / KPIs:** `Alexandria` (weights 600, 700) — geometric, modern dashboard headers.
- **English UI & Display:** `Plus Jakarta Sans` (weights 400, 500, 600, 700) — sleek SaaS clarity matching our dashboard references.
- **Monospace / Identifiers:** `IBM Plex Mono` (weights 400, 500, 600) — Case IDs (`CASE-2026-00412`), FDI tooth lists (`11, 12, 21`), Invoice numbers, ETA UUIDs, and tabular currency figures.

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
3. **BiDi Isolation:** Wrap phone numbers, FDI tooth lists (`11, 12, 21`), case codes (`CASE-2026-0012`), dates (`2026-12-02`), email addresses, and ETA UUIDs in `<bdi dir="ltr">` so RTL punctuation never scrambles them.
4. **Icon Mirroring:** Directional icons (chevrons, back arrows, sidebar collapse arrows) flip with `rtl:rotate-180`; non-directional icons (tooth, printer, check, search, chart) never flip.
5. **Currency Formatting:** `EGP` / `ج.م` with `tabular-nums` alignment in all accounting columns so decimal points line up vertically.

---

## 4. Layout System & Bento Dashboard Architecture

Synthesizing the 3 owner-supplied visual references into one coherent **Dent ERP** spatial system:

### 4.1 App Shell Structure
- **Canvas:** Full-viewport `#F5F5F5` (Light) / `#1B2026` (Dark) with generous `20px–24px` outer gutters.
- **Navigation Sidebar (Start Edge):**
  - Expanded (`252px`) or Collapsible Slim Icon Rail (`76px`) — floating rounded container (`rounded-[24px]`, `--bg-surface-1`, `1px solid --border-hairline`).
  - Grouped nav sections (inspired by Reference 1):
    - **OPERATIONS / العمليات:** Dashboard (`لوحة المتابعة`), New Case (`+ حالة جديدة` — Coral quick button), Cases (`الحالات`), Production Board (`خط الإنتاج`), Doctors (`الدكاترة والعيادات`).
    - **FINANCE / المالية والمحاسبة:** Invoices (`الفواتير`), Doctor Statements (`كشوفات الحساب`), Payments (`المدفوعات`), Expenses (`المصروفات`), ETA E-Invoicing (`الفاتورة الإلكترونية`).
    - **LAB SETUP / إعدادات المعمل:** Lab Profile & Branding (`ملف المعمل وهوية الفاتورة`), Price List & Services (`قائمة الأسعار`), Staff & Roles (`الفنيون والصلاحيات`), Audit Log (`سجل التدقيق`).
  - Active item uses solid `#303841` pill with `#F5F5F5` text in Light Mode and `#76ABAE` pill with `#12181C` text in Dark Mode.
- **Top Header Bar (`64px`):**
  - Page greeting/title + current date on the start side.
  - Center **Global Search Trigger** (`ابحث برقم الحالة، اسم الدكتور، أو المريض...` + `⌘K` badge — opens instant command palette).
  - End actions: **Finance Privacy Lock Toggle** (blurs/masks all EGP revenue cards until Finance PIN entered), **Language Switch (`AR / EN`)**, **Theme Toggle (`Sun / Moon`)**, **Notifications Bell**, and **Lab + User Profile Pill**.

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

Directly preserving the exact layout and workflow of the owner's proven `LabStage` reference (`desktop-order-form-full.png`), upgraded for **Dent ERP's lab-side multi-tenant workflow** and **Light/Dark Bento styling**:

### 5.1 Two-Column Split (`grid-cols-1 lg:grid-cols-12`, gap `20px`)
- **Start Pane (`7 cols` — "حالة جديدة / New Case"):**
  - Header: Title + Auto-generated Preview Case # (`CASE-2026-XXXXX`) + Creation Date (`<bdi dir="ltr">`).
  - **Box 1 — Doctor, Patient & Delivery:**
    - **Doctor Combobox** (searchable by name/phone/clinic + inline `+ إضافة دكتور جديد` quick modal — replaces LabStage's Lab selector because in Dent ERP the Lab is logged in!).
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
| **Desktop (`clients/desktop`)** — WPF on `.NET 10` | **WPF-UI (`lepo.co/wpf-ui`)** — Windows 11 Fluent Design, native Mica/Dark/Light theme engine | Custom `DentErp.Tokens.xaml` (`ResourceDictionary`) mirroring `DESIGN.md` 1:1; `FlowDirection` bound to AR/EN; custom Canvas/Path FDI Odontogram | **LiveChartsCore.SkiaSharpView.WPF** (smooth Bento charts), **DevExpress Office File API** (A4/Thermal PDF & `.xlsx` exports) |
| **Mobile (`clients/mobile`)** — `.NET MAUI` on `.NET 10` | **.NET MAUI Community Toolkit** (`AppThemeBinding` Light/Dark, popups, validation) | **SwiftPieces-inspired** mobile ergonomics (tactile bottom sheets, floating glass action bar, swipe-to-advance stage gestures, Syncfusion open-source MAUI page patterns) | **LiveChartsCore.SkiaSharpView.Maui** + SkiaSharp interactive FDI Odontogram + **ZXing.Net.Maui** (QR case job-ticket scanner) |

---

## 7. Motion & Interaction Guidelines
- **Duration:** Micro-interactions `140–180ms`, drawers/modals `220–260ms`, chart transitions `400ms`.
- **Easing:** `cubic-bezier(0.22, 1, 0.36, 1)` (crisp, decisive deceleration — never bouncy or sluggish).
- **Reduced Motion:** Respect `prefers-reduced-motion: reduce` globally across Web, WPF, and MAUI.
- **Tactile Feedback:** Selecting a tooth on the Odontogram triggers a subtle scale pulse (`1 → 1.06 → 1`) + instant live price update with smooth number count transition.

---

## 8. Print & Invoice Visual Spec (Lab-Branded Stationery)
Every exported PDF Invoice & Excel Report follows a strict clean grid:
- **Header Band:** Active Lab's Logo (up to `160×56px`) + Lab Name (AR/EN) + Address, Phone, WhatsApp, Tax Reg #, Commercial Register.
- **Invoice Meta Box:** Invoice Number, Issue Date, Due Date, Invoice Type (`فاتورة حالة مفردة` / `فاتورة مجمعة`), ETA UUID & QR Code (when ETA-submitted), Doctor Name & Clinic Address.
- **Itemized Table:** Clean hairline borders, Slate `#303841` header band with white text (or lab's optional custom header accent color), columns: `# | Case # | Patient | Restoration | Teeth (FDI) | Qty | Unit Price | Total`.
- **Totals & Payment Footer:** Subtotal, Discount, VAT (if applicable), Net Payable, Paid Amount, Balance Due + Lab's Bank/InstaPay details + Lab Stamp/Signature image + Custom Footer Note.
