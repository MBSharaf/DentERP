import { pickLang } from '../../../api/enums'
import type { Lang } from '../../../i18n/translations'
import type { DoctorTab } from '../types'

interface DoctorTabsBarProps {
  lang: Lang
  active: DoctorTab
  onChange: (tab: DoctorTab) => void
  counts: { cases: number; invoices: number; clinics: number }
}

/** Switches between the doctor's cases, invoices, branches, prices and statement. */
export function DoctorTabsBar({ lang, active, onChange, counts }: DoctorTabsBarProps) {
  const tabs: [DoctorTab, string][] = [
    ['cases', pickLang(lang, `الحالات والفوترة (${counts.cases})`, `Cases & Billing (${counts.cases})`)],
    ['invoices', pickLang(lang, `الفواتير الصادرة (${counts.invoices})`, `Issued Invoices (${counts.invoices})`)],
    ['clinics', pickLang(lang, `فروع العيادة (${counts.clinics})`, `Clinic Branches (${counts.clinics})`)],
    ['prices', pickLang(lang, 'أسعار خاصة بالدكتور', 'Custom Prices')],
    ['statement', pickLang(lang, 'كشف الحساب', 'Statement')],
  ]

  return (
    <div className="flex flex-wrap gap-2">
      {tabs.map(([key, label]) => {
        const isOn = active === key
        return (
          <button
            key={key}
            type="button"
            aria-pressed={isOn}
            onClick={() => onChange(key)}
            className="cursor-pointer rounded-xl px-3.5 py-2 text-xs font-bold transition"
            style={{ background: isOn ? 'var(--nav-active-bg)' : 'var(--bg-surface-2)', color: isOn ? 'var(--nav-active-fg)' : 'var(--ink-secondary)' }}
          >
            {label}
          </button>
        )
      })}
    </div>
  )
}
