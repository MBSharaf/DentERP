import { CASE_STATUS_META, pickLang } from '../../../api/enums'
import { ArrowCounterClockwise, Lightning, MagnifyingGlass, Plus } from '../../../components/icons'
import { Card } from '../../../components/ui/Card'
import type { Lang } from '../../../i18n/translations'
import type { BillingFilter, CaseListFilters } from '../hooks/useCasesList'

interface CasesFilterBarProps {
  lang: Lang
  filters: CaseListFilters
  onChange: (patch: Partial<CaseListFilters>) => void
  remakeCount: number
  showBillingFilter: boolean
  /** Shown only to staff who may register cases. */
  onOpenNewCase?: () => void
}

const SELECT_CLASS = 'ui-control'
const SELECT_STYLE = { backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)', color: 'var(--ink-primary)' }

export function CasesFilterBar({ lang, filters, onChange, remakeCount, showBillingFilter, onOpenNewCase }: CasesFilterBarProps) {
  return (
    <Card className="p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-1 flex-wrap items-center gap-2.5">
          <div
            className="flex min-w-[220px] flex-1 items-center gap-2 rounded-xl border px-3 py-2"
            style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}
          >
            <MagnifyingGlass size={16} style={{ color: 'var(--brand-teal-ink)' }} />
            <input
              value={filters.search}
              onChange={(e) => onChange({ search: e.target.value })}
              placeholder={lang === 'ar' ? 'ابحث برقم الحالة أو اسم الدكتور أو المريض...' : 'Search case #, doctor, or patient...'}
              aria-label={pickLang(lang, 'بحث في الحالات', 'Search cases', 'Rechercher des cas')}
              className="w-full bg-transparent text-xs"
            />
          </div>

          <select
            value={filters.status}
            onChange={(e) => onChange({ status: e.target.value })}
            aria-label={pickLang(lang, 'حالة الشغل', 'Case status', 'Statut du cas')}
            className={SELECT_CLASS}
            style={SELECT_STYLE}
          >
            <option value="">{pickLang(lang, 'كل الحالات', 'All Statuses', 'Tous les statuts')}</option>
            {Object.entries(CASE_STATUS_META).map(([k, v]) => (
              <option key={k} value={k}>
                {pickLang(lang, v.ar, v.en, v.fr)}
              </option>
            ))}
          </select>

          {showBillingFilter && (
            <select
              value={filters.billing}
              onChange={(e) => onChange({ billing: e.target.value as BillingFilter })}
              aria-label={pickLang(lang, 'الفوترة', 'Billing', 'Facturation')}
              className={SELECT_CLASS}
              style={SELECT_STYLE}
            >
              <option value="all">{pickLang(lang, 'الفوترة: الكل', 'Billing: All', 'Facturation : Tout')}</option>
              <option value="uninvoiced">{pickLang(lang, 'غير مفوترة فقط', 'Uninvoiced Only', 'Non facturés')}</option>
              <option value="invoiced">{pickLang(lang, 'مفوترة فقط', 'Invoiced Only', 'Facturés')}</option>
            </select>
          )}

          <label
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold"
            style={{
              borderColor: filters.urgentOnly ? 'var(--accent-coral)' : 'var(--border-hairline)',
              backgroundColor: filters.urgentOnly ? 'var(--bg-coral-tint)' : 'var(--bg-surface-2)',
            }}
          >
            <input type="checkbox" checked={filters.urgentOnly} onChange={(e) => onChange({ urgentOnly: e.target.checked })} className="accent-[#FF5722]" />
            <Lightning size={14} style={{ color: 'var(--accent-coral)' }} />
            {pickLang(lang, 'مستعجل', 'Urgent', 'Urgent')}
          </label>

          <label
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold"
            style={{
              borderColor: filters.remakeOnly ? 'var(--accent-coral)' : 'var(--border-hairline)',
              backgroundColor: filters.remakeOnly ? 'var(--bg-coral-tint)' : 'var(--bg-surface-2)',
              color: filters.remakeOnly ? 'var(--accent-coral-ink)' : undefined,
            }}
          >
            <input type="checkbox" checked={filters.remakeOnly} onChange={(e) => onChange({ remakeOnly: e.target.checked })} className="accent-[#FF5722]" />
            <ArrowCounterClockwise size={14} style={{ color: 'var(--accent-coral)' }} />
            {pickLang(lang, `إعادة (${remakeCount})`, `Remake (${remakeCount})`, `Reprises (${remakeCount})`)}
          </label>
        </div>

        {onOpenNewCase && (
          <button
            type="button"
            onClick={onOpenNewCase}
            className="btn-coral inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold"
          >
            <Plus size={14} />
            {pickLang(lang, 'حالة جديدة', 'New Case', 'Nouveau cas')}
          </button>
        )}
      </div>
    </Card>
  )
}
