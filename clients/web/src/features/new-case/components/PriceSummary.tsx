import { useId, type ReactNode } from 'react'
import { fmtMoney, pickLang } from '../../../api/enums'
import { translations, type Lang } from '../../../i18n/translations'
import type { CaseTotals, PricedLine } from '../intake'
import { PANEL_STYLE, TEAL_CHIP_STYLE, TILE_STYLE } from './formStyles'

interface PriceSummaryProps {
  lang: Lang
  patientName: string
  teethCount: number
  /** One per restoration type; the case's own type with no units before any tooth is picked. */
  priced: PricedLine[]
  totals: CaseTotals
  deposit: number
  discount: number
  onDepositChange: (value: number) => void
  onDiscountChange: (value: number) => void
}

const nonNegative = (raw: string) => Math.max(0, Number(raw) || 0)

function Tile({ label, children }: { label: ReactNode; children: ReactNode }) {
  return (
    <div className="rounded-2xl border p-3" style={TILE_STYLE}>
      <p className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
        {label}
      </p>
      {children}
    </div>
  )
}

/** Live summary of the case and its price; the doctor's own rate wins over the lab's list price. */
export function PriceSummary(props: PriceSummaryProps) {
  const { lang, totals } = props
  const t = translations[lang]
  const id = useId()
  const nameOf = (line: PricedLine) => (line.service ? pickLang(lang, line.service.nameAr, line.service.nameEn) : '—')

  return (
    <div aria-live="polite" className="rounded-2xl border p-4" style={PANEL_STYLE}>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Tile label={t.summaryPatient}>
          <p className="mt-1 truncate text-sm font-bold">{props.patientName || '—'}</p>
        </Tile>
        <Tile label={t.summaryTeethCount}>
          <p className="font-num mt-1 text-xl font-bold">{props.teethCount}</p>
        </Tile>
        <Tile label={t.summaryType}>
          <p className="mt-1 line-clamp-2 text-xs font-bold">{props.priced.map(nameOf).join(pickLang(lang, '، ', ', ')) || '—'}</p>
        </Tile>
        <div className="bento-hero rounded-2xl p-3.5">
          <p className="text-[11px] text-white/70">{t.summaryTotal}</p>
          <p className="font-num mt-1 text-lg font-bold">{fmtMoney(totals.total, lang)}</p>
        </div>
        <div className="rounded-2xl border p-3" style={TILE_STYLE}>
          <label htmlFor={`${id}-deposit`} className="block text-[11px]" style={{ color: 'var(--ink-muted)' }}>
            {t.summaryDeposit}
          </label>
          <input
            id={`${id}-deposit`}
            type="number"
            min={0}
            max={totals.total}
            value={props.deposit}
            onChange={(e) => props.onDepositChange(nonNegative(e.target.value))}
            className="font-num mt-1 w-full rounded-lg border px-2.5 py-1 text-sm font-semibold focus:border-[var(--brand-teal)]"
            style={PANEL_STYLE}
          />
        </div>
        <Tile label={t.summaryRemaining}>
          <p className="font-num mt-1 text-base font-bold" style={{ color: 'var(--brand-teal-ink)' }}>
            {fmtMoney(totals.remaining, lang)}
          </p>
        </Tile>
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <ul className="flex flex-wrap gap-1.5">
          {props.priced.map((line) => (
            <li key={line.serviceId} className="rounded-full px-3 py-1 font-semibold" style={TEAL_CHIP_STYLE}>
              {props.priced.length > 1 ? `${nameOf(line)}: ${line.units} × ` : `${line.isCustomRate ? t.summaryPriceBadgeDoctor : t.summaryPriceBadgeLab} · `}
              {fmtMoney(line.unitPrice, lang)}
              {props.priced.length > 1 ? null : ` / ${t.unitSingular}`}
            </li>
          ))}
        </ul>
        <label className="inline-flex items-center gap-2">
          <span style={{ color: 'var(--ink-muted)' }}>{lang === 'ar' ? 'خصم:' : 'Discount:'}</span>
          <input
            type="number"
            min={0}
            value={props.discount}
            onChange={(e) => props.onDiscountChange(nonNegative(e.target.value))}
            className="font-num w-24 rounded-lg border px-2 py-1 text-xs font-semibold"
            style={TILE_STYLE}
          />
        </label>
      </div>
    </div>
  )
}
