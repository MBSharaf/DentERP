---
name: react-tailwind-clean-code
description: Comprehensive Clean Code, Architecture, Tailwind CSS, Accessibility, and High-Performance engineering rules for React frontend development. Enforces feature-based organization, hook discipline, Tailwind utility best practices, rendering optimization, full UI state handling, and phased responsive quality audits.
---

# React & Tailwind CSS Clean Code & High-Performance Frontend Skill

Apply these rules strictly whenever designing, building, refactoring, or reviewing any React + Tailwind CSS frontend code. Every component, hook, page, and style block MUST comply with these standards before being considered complete.

## 1. Architecture & Feature-Based Organization

Separate UI rendering, stateful business logic, and API communication cleanly so components stay small, reusable, and easy to test.

| Layer | Responsibility | Strictly Forbidden |
| :--- | :--- | :--- |
| **UI Components (`components/ui/`)** | Pure, reusable presentational building blocks (Button, Modal, Input, Card, Table) driven strictly by props. | Direct API calls, global app state, feature-specific business rules. |
| **Feature Modules (`features/<name>/`)** | Domain-specific components, feature hooks, schemas, types, and API functions grouped together. | Cross-importing internal files from unrelated features. |
| **Custom Hooks (`hooks/`)** | Encapsulated stateful logic, data-fetching queries/mutations, form logic, and side effects. | Returning JSX markup (unless intentionally a render hook, which should be rare). |
| **API / Services (`services/` or `lib/`)** | Centralized HTTP client (Axios/Fetch), auth interceptors, error normalization, and typed endpoint wrappers. | UI notifications/toasts tightly coupled inside low-level fetch helpers. |
| **Utils & Types (`utils/`, `types/`)** | Pure deterministic helper functions (`formatCurrency`, `cn`) and shared TypeScript interfaces/types. | Side effects, DOM manipulation, or React hook calls. |

### Recommended Project Structure

```text
src/
├── app/                      # App entry, router, global providers (Query, Theme, Auth)
├── components/
│   ├── ui/                   # Reusable design-system primitives (Button, Input, Dialog)
│   └── layout/               # Navbar, Sidebar, PageShell, ErrorBoundary
├── features/
│   └── orders/               # Self-contained domain feature
│       ├── api/              # Feature API endpoints & React Query hooks
│       ├── components/       # OrderCard, OrderTable, OrderFilters
│       ├── hooks/            # useOrderFilters, useOrderForm
│       ├── schemas/          # Zod validation schemas
│       └── types/            # Feature TypeScript types
├── hooks/                    # Shared app-wide custom hooks (useDebounce, useMediaQuery)
├── lib/                      # Configured libraries (apiClient.ts, queryClient.ts, cn.ts)
└── utils/                    # Pure formatting & helper functions
```

---

## 2. React Clean Code Rules (Non-Negotiable)

### Component & Naming Conventions
- **Functional Components Only:** Always use functional components and hooks; never write class components (except an `ErrorBoundary` if not using `react-error-boundary`).
- **Single Responsibility & Size:** Keep components focused on one job (aim for under 120–150 lines). If a component mixes fetching, complex state, and large JSX, extract a custom hook for logic and sub-components for UI sections.
- **Naming Standards:**
  - `PascalCase` for components and component files (`UserProfileCard.tsx`).
  - `camelCase` with `use` prefix for custom hooks (`useOrderSummary.ts`).
  - `handleX` for internal event handlers (`handleSubmit`), and `onX` for callback props (`onSubmit`).
  - Clear boolean prefixes: `isLoading`, `hasError`, `canEdit`, `shouldAutoFocus`.
- **Never Define Components Inside Components:** Always declare child components at module scope; defining a component inside another component forces React to unmount and remount it on every render, destroying state and hurting performance.

### Props & State Discipline
- **Destructure Props Cleanly:** Always destructure props with explicit TypeScript interfaces/types (avoid `any`).
- **Colocate State:** Keep state as close to where it is used as possible. Lift state up only when sibling components genuinely need to share it.
- **Avoid Prop Drilling:** Do not pass props through more than 2–3 intermediate layers; use component composition (`children`), React Context (for low-frequency state like theme/auth), or lightweight state stores (Zustand) for complex shared client state.
- **Derive, Don't Duplicate State:** If a value can be computed from existing props or state (e.g., `filteredItems`, `totalPrice`, `fullName`), calculate it directly during render instead of storing a duplicate `useState` synced via `useEffect`.

### `useEffect` & List Rules
- **Minimize `useEffect`:** Use `useEffect` ONLY to synchronize with external systems (subscriptions, DOM APIs, timers, third-party widgets). Handle user actions in event handlers, and handle API data fetching with a data-fetching library (TanStack Query / SWR).
- **Clean Up Side Effects:** Always return a cleanup function in `useEffect` for event listeners, intervals, WebSockets, and `AbortController` requests.
- **Honest Dependencies:** Never suppress `exhaustive-deps` lint warnings to hide bugs; fix the underlying dependency or refactor the logic.
- **Stable List Keys:** ALWAYS use a unique, stable ID (`key={item.id}`). NEVER use array `index` as `key` on lists that can be filtered, sorted, inserted into, or deleted from.

#### Bad vs. Good Example

```tsx
// BAD: Derived state in useEffect, index key, dynamic Tailwind string, raw fetch in UI
function ProductList({ products }: { products: any[] }) {
  const [filtered, setFiltered] = useState<any[]>([]);
  const color = "blue";

  useEffect(() => {
    setFiltered(products.filter((p) => p.inStock));
  }, [products]);

  return (
    <div>
      {filtered.map((p, idx) => (
        <div key={idx} className={`p-4 bg-${color}-500`} onClick={() => alert(p.name)}>
          {p.name}
        </div>
      ))}
    </div>
  );
}

// GOOD: Derived during render, stable key, semantic button, static Tailwind classes
interface Product {
  id: string;
  name: string;
  inStock: boolean;
}

interface ProductListProps {
  products: readonly Product[];
  onSelect: (product: Product) => void;
}

export function ProductList({ products, onSelect }: ProductListProps) {
  const availableProducts = products.filter((p) => p.inStock);

  if (availableProducts.length === 0) {
    return <p className="text-sm text-slate-500">No products currently in stock.</p>;
  }

  return (
    <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {availableProducts.map((product) => (
        <li key={product.id}>
          <button
            type="button"
            onClick={() => onSelect(product)}
            className="w-full rounded-xl border border-slate-200 bg-white p-4 text-start transition hover:border-blue-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
          >
            {product.name}
          </button>
        </li>
      ))}
    </ul>
  );
}
```

---

## 3. Tailwind CSS Clean Code Rules

- **Utility-First, Minimal Custom CSS:** Style directly with Tailwind utilities. Reserve custom CSS strictly for theme tokens, base resets, or complex keyframe animations.
- **NEVER Dynamically Concatenate Class Names:** Tailwind scans static strings at build time.
  - **BAD:** ``className={`text-${statusColor}-600`}`` (purged in production builds).
  - **GOOD:** Use an explicit lookup map of complete static class strings:

```ts
const STATUS_STYLES = {
  success: "bg-emerald-50 text-emerald-700 border-emerald-200",
  warning: "bg-amber-50 text-amber-700 border-amber-200",
  error: "bg-rose-50 text-rose-700 border-rose-200",
} as const;
```

- **Use a `cn()` Helper:** Combine `clsx` and `tailwind-merge` in `lib/cn.ts` so conditional classes and external `className` overrides merge cleanly without conflicting utilities.
- **Mobile-First Responsive Design:** Write base styles for mobile first, then layer `sm:`, `md:`, `lg:`, `xl:` breakpoints. Every page and component MUST render cleanly without horizontal overflow on mobile, tablet, and desktop.
- **RTL-Ready Logical Properties (When Supporting Arabic/RTL):** Prefer logical spacing and alignment utilities (`ps-4`, `pe-4`, `ms-auto`, `me-2`, `text-start`, `text-end`) over directional ones (`pl-4`, `pr-4`, `text-left`) so RTL/LTR switching works effortlessly.
- **Component Extraction Over `@apply`:** When the same long utility string repeats across multiple places (e.g., buttons, cards, badges), extract a reusable React component (optionally with `cva` variants) instead of creating bloated `@apply` CSS classes.
- **Semantic Design Tokens:** Define brand colors, spacing, and radii in the Tailwind theme configuration instead of scattering arbitrary values (`bg-[#1e293b]`, `p-[13px]`) across JSX.

---

## 4. High-Efficiency & Performance Optimization

- **Server State Management:** Use **TanStack Query (React Query)** or **SWR** for API data to get automatic caching, request deduplication, background revalidation, pagination support, and cancellation out of the box.
- **Intentional Memoization:**
  - Use `useMemo` only for genuinely expensive calculations or to stabilize object/array references passed to memoized children.
  - Use `useCallback` only for functions passed to `React.memo` children or `useEffect` dependencies.
  - Do NOT wrap trivial calculations or every function in `useMemo`/`useCallback` (adds memory and comparison overhead for zero gain).
- **Code Splitting & Lazy Loading:** Lazy-load route pages and heavy non-critical modules (charts, rich text editors, heavy modals) using `React.lazy()` + `<Suspense fallback={...}>`.
- **Tree-Shakable Imports:** Always use named imports (`import { Search } from "lucide-react"`) rather than wildcard or full-library imports.
- **Image & Layout Stability (Zero CLS):** Set explicit dimensions or `aspect-*` containers on images, use `loading="lazy"` for below-the-fold images, and serve modern formats (WebP/AVIF).
- **Virtualize Long Lists:** For lists/tables exceeding ~100–200 complex rows, use list virtualization (`@tanstack/react-virtual`) or backend pagination instead of rendering thousands of DOM nodes.

---

## 5. Reliability, Accessibility (a11y) & Security

### Mandatory 4-State UI Handling
Every asynchronous view or data widget MUST explicitly handle all four states:
1. **Loading:** Clean skeleton loaders or spinners matching the layout height (avoid jarring layout shifts).
2. **Error:** User-friendly message with a clear retry action (never a blank white screen or raw technical error object).
3. **Empty:** Clear, helpful empty state with a primary call-to-action when no data exists.
4. **Success:** The actual rendered data.

### Error Boundaries & Form Validation
- Wrap the application root and major feature routes in **Error Boundaries** so a single widget crash never takes down the entire app.
- Validate all forms with a schema library (**Zod** + **React Hook Form**), showing clear inline field errors and disabling submit buttons while a mutation is in flight (`isPending`) to prevent duplicate submissions.

### Accessibility & Security
- **Semantic HTML:** Use `<button>` for actions, `<a href>` for navigation, `<main>`, `<nav>`, `<header>`, and properly linked `<label htmlFor="...">` elements. Never use clickable `<div onClick>` for buttons.
- **Keyboard & Focus:** Ensure every interactive control has visible focus rings (`focus-visible:ring-2`) and works with keyboard navigation (`Tab`, `Enter`, `Escape`).
- **Labels & Alt Text:** Provide meaningful `alt` attributes on images (`alt=""` for decorative images) and `aria-label` on icon-only buttons.
- **XSS & Secrets Protection:** NEVER pass untrusted user data into `dangerouslySetInnerHTML` (sanitize with DOMPurify if rich HTML is strictly required). NEVER embed private API keys or secrets in frontend `.env` variables (`VITE_*` / `NEXT_PUBLIC_*` are public).

---

## 6. Phased Execution & Pre-Delivery Quality Audit

Build and refactor frontend features in **modular, ordered phases**:
1. **Phase 1 — Types, Schemas & API:** TypeScript interfaces, Zod validation schemas, and typed API/React Query hooks.
2. **Phase 2 — Reusable UI Primitives:** Clean, accessible Tailwind components in `components/ui/`.
3. **Phase 3 — Feature Assembly:** Feature components, custom hooks, and all 4 UI states (Loading, Error, Empty, Success).
4. **Phase 4 — Responsive & UX Polish:** Mobile, tablet, and desktop layout verification, keyboard/focus checks, and RTL check (if applicable).
5. **Phase 5 — Verification:** TypeScript type-check (`tsc --noEmit`), linter, production build (`npm run build`), and tests.

Review and verify each phase before advancing to the next.

### Mandatory Pre-Delivery Checklist

Before completing any frontend task, verify every item below:

- [ ] **Clean Separation:** Components are concise and focused; API calls and complex logic live in services/custom hooks, not inside JSX.
- [ ] **React Discipline:** Zero components defined inside other components; derived state computed during render (not synced via `useEffect`); stable unique IDs used as `key`.
- [ ] **Tailwind Integrity:** Zero dynamically concatenated Tailwind class strings; `cn()` used for overrides; mobile-first responsive classes verified on mobile, tablet, and desktop with zero horizontal overflow.
- [ ] **4-State Coverage:** Loading, Error, Empty, and Success states are all handled cleanly, with submit buttons disabled during pending mutations.
- [ ] **Performance:** Heavy routes/modals lazy-loaded; images use `loading="lazy"` and explicit aspect ratios; no unnecessary global re-renders.
- [ ] **Accessibility & Security:** Semantic buttons/links, visible focus states, `aria-label` on icon-only buttons, zero unsanitized `dangerouslySetInnerHTML`, zero leaked secrets.
- [ ] **Build & Types Clean:** Zero TypeScript errors, zero ESLint/Hooks warnings, and production build passes cleanly.
