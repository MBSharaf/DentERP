import { CASE_STATUS_META, pickLang } from '../../../api/enums'
import type { Lang } from '../../../i18n/translations'

// Try-in states as the API numbers them.
const TRY_IN_OUT = 1
const TRY_IN_APPROVED = 3

type TryInWording = 'card' | 'table'
type TryInState = 'out' | 'approved' | 'returned'

// The table uses the shorter "Try-In ..." wording, the phone cards spell it out.
const TRY_IN_LABELS: Record<TryInWording, Record<TryInState, { ar: string; en: string }>> = {
  card: {
    out: { ar: 'بروفة: عند الدكتور', en: 'Try-In: Out' },
    approved: { ar: 'بروفة: معتمدة', en: 'Try-In: Approved' },
    returned: { ar: 'بروفة: رجعت للمعمل', en: 'Try-In: Returned' },
  },
  table: {
    out: { ar: 'Try-In عند الدكتور', en: 'Try-In Out' },
    approved: { ar: 'Try-In معتمدة', en: 'Try-In Approved' },
    returned: { ar: 'Try-In رجعت للمعمل', en: 'Try-In Returned' },
  },
}

function tryInState(status?: number): TryInState {
  if (status === TRY_IN_OUT) return 'out'
  if (status === TRY_IN_APPROVED) return 'approved'
  return 'returned'
}

interface TryInBadgeProps {
  lang: Lang
  status?: number
  wording: TryInWording
}

export function TryInBadge({ lang, status, wording }: TryInBadgeProps) {
  const state = tryInState(status)
  const isOut = state === 'out'
  const text = TRY_IN_LABELS[wording][state]
  const label = pickLang(lang, text.ar, text.en)

  return (
    <span
      className={wording === 'card' ? 'mt-1 inline-block rounded-full px-2 py-0.5 text-[9px] font-bold' : 'mt-0.5 inline-block rounded-full px-2 py-0.5 text-[9px] font-bold'}
      style={{
        backgroundColor: isOut ? 'var(--bg-coral-tint)' : 'var(--bg-teal-tint)',
        color: isOut ? 'var(--accent-coral-ink)' : 'var(--brand-teal-ink)',
      }}
    >
      {label}
    </span>
  )
}

export function CaseStatusPill({ lang, status, className }: { lang: Lang; status: number; className: string }) {
  const meta = CASE_STATUS_META[status] ?? CASE_STATUS_META[0]
  return (
    <span className={className} style={{ backgroundColor: meta.bg, color: meta.fg }}>
      {lang === 'ar' ? meta.ar : meta.en}
    </span>
  )
}

/** The empty-list sentence: a technician sees "nothing assigned", everyone else "nothing matches". */
export function CasesEmptyMessage({ lang, isScopedTech }: { lang: Lang; isScopedTech: boolean }) {
  if (isScopedTech) return <>{lang === 'ar' ? 'لا توجد حالات معيّنة لك حالياً.' : 'No cases currently assigned to you.'}</>
  return <>{lang === 'ar' ? 'لا توجد حالات مطابقة للبحث.' : 'No cases match the current filters.'}</>
}

export function ProgressBar({ percent, trackClassName }: { percent: number; trackClassName: string }) {
  return (
    <div className={trackClassName} style={{ backgroundColor: 'var(--bg-surface-subtle)' }}>
      <div className="h-full rounded-full" style={{ width: `${percent}%`, backgroundColor: 'var(--brand-teal)' }} />
    </div>
  )
}
