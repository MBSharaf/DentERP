import { fmtDate, fmtMoney, pickLang } from '../../../api/enums'
import { Barcode, Eye, Lightning, Receipt } from '../../../components/icons'
import { ListRowsSkeleton } from '../../../components/Skeleton'
import { Card } from '../../../components/ui/Card'
import type { Lang } from '../../../i18n/translations'
import { pressable } from '../../../lib/pressable'
import type { CaseSummaryDto } from '../types'
import { CaseStatusPill, CasesEmptyMessage, ProgressBar, TryInBadge } from './CaseListParts'

export interface CaseListProps {
  lang: Lang
  cases: CaseSummaryDto[]
  isLoading: boolean
  isScopedTech: boolean
  canSeePrices: boolean
  financeLocked: boolean
  onOpen: (caseId: string) => void
  onPrintTicket: (caseId: string) => void
  onPrintReceipt: (caseId: string) => void
}

/** The case list on phones (below md): one card per case, no squeezed table. */
export function CaseCardList({ lang, cases, isLoading, isScopedTech, canSeePrices, financeLocked, onOpen, onPrintTicket, onPrintReceipt }: CaseListProps) {
  if (isLoading) {
    return (
      <div className="space-y-3 md:hidden">
        <ListRowsSkeleton rows={5} />
      </div>
    )
  }

  if (cases.length === 0) {
    return (
      <div className="space-y-3 md:hidden">
        <Card className="p-8 text-center text-xs" style={{ color: 'var(--ink-muted)' }}>
          <CasesEmptyMessage lang={lang} isScopedTech={isScopedTech} />
        </Card>
      </div>
    )
  }

  return (
    <div className="space-y-3 md:hidden">
      {cases.map((c) => (
        <Card key={c.id} className="p-3.5 space-y-2.5">
          <div className="flex items-start justify-between gap-2" {...pressable(() => onOpen(c.id))}>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <bdi dir="ltr" className="font-mono-code text-xs font-bold" style={{ color: 'var(--brand-teal-ink)' }}>
                  {c.caseNumber}
                </bdi>
                {c.isUrgent && <Lightning size={13} style={{ color: 'var(--accent-coral)' }} />}
                {c.isRemake && (
                  <span className="rounded-full px-1.5 py-0.5 text-[9px] font-bold" style={{ backgroundColor: 'var(--bg-coral-tint)', color: 'var(--accent-coral-ink)' }}>
                    {lang === 'ar' ? 'إعادة' : 'Remake'}
                  </span>
                )}
              </div>
              <p className="mt-1 text-sm font-bold">{c.patientName}</p>
              <p className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                {c.doctorCode ? `[${c.doctorCode}] ` : ''}
                {c.doctorNameAr}
                {c.clinicName ? ` · ${c.clinicName}` : ''}
              </p>
              {c.hasTryIn && <TryInBadge lang={lang} status={c.tryInStatus} wording="card" />}
            </div>
            <CaseStatusPill lang={lang} status={c.status} className="shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-bold" />
          </div>

          <div className="rounded-xl border px-3 py-2 text-[11px] space-y-1" style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}>
            <p className="font-semibold">{lang === 'ar' ? c.primaryServiceAr : c.primaryServiceEn}</p>
            <p className="font-mono-code text-[10px]" style={{ color: 'var(--ink-muted)' }}>
              FDI: {c.toothNumbersSummary || '—'} · {c.totalUnits}u · {c.primaryShade} · {fmtDate(c.dueDateUtc)}
            </p>
            <div className="flex items-center gap-2 pt-0.5">
              <ProgressBar percent={c.progressPercent} trackClassName="h-1.5 flex-1 overflow-hidden rounded-full" />
              <span className="font-num text-[10px] font-bold">{c.progressPercent}%</span>
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 pt-0.5">
            {canSeePrices ? (
              <div className="text-xs leading-tight">
                <span className={`block font-num font-bold ${financeLocked ? 'finance-blur' : ''}`}>
                  {c.totalAmount != null ? fmtMoney(c.totalAmount, lang) : '—'}
                </span>
                {c.invoiceNumber && (
                  <bdi dir="ltr" className="block font-mono-code text-[10px] font-semibold" style={{ color: 'var(--semantic-success)' }}>
                    {c.invoiceNumber}
                  </bdi>
                )}
              </div>
            ) : (
              <span className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                {c.assignedTechnicianName || ''}
              </span>
            )}
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => onOpen(c.id)}
                className="btn-coral inline-flex cursor-pointer items-center gap-1 rounded-xl px-3 py-1.5 text-[11px] font-bold"
              >
                <Eye size={13} />
                {lang === 'ar' ? 'التفاصيل' : 'Open'}
              </button>
              <button
                type="button"
                onClick={() => onPrintTicket(c.id)}
                className="btn-surface inline-flex cursor-pointer items-center gap-1 rounded-xl px-2.5 py-1.5 text-[11px] font-bold"
                style={{ color: 'var(--brand-teal-ink)' }}
              >
                <Barcode size={14} /> {pickLang(lang, 'التذكرة', 'Ticket', 'Fiche')}
              </button>
              <button
                type="button"
                onClick={() => onPrintReceipt(c.id)}
                className="btn-surface inline-flex cursor-pointer items-center gap-1 rounded-xl px-2.5 py-1.5 text-[11px] font-bold"
              >
                <Receipt size={14} /> {pickLang(lang, 'الإيصال', 'Receipt', 'Reçu')}
              </button>
            </div>
          </div>
        </Card>
      ))}
    </div>
  )
}
