import { CalendarCheck } from './icons'
import { pickLang } from '../api/enums'
import type { Lang } from '../i18n/translations'
import { resolvePeriodBounds, shiftDaysYmd, todayYmd, type PeriodFilterValue, type PeriodMode } from '../lib/periodFilter'









interface PeriodFilterBarProps {
  lang: Lang
  value: PeriodFilterValue
  onChange: (next: PeriodFilterValue) => void
  compact?: boolean
}

export function PeriodFilterBar({ lang, value, onChange, compact = false }: PeriodFilterBarProps) {
  const bounds = resolvePeriodBounds(value, lang)

  const modes: { id: PeriodMode; label: string }[] = [
    { id: 'all', label: pickLang(lang, 'الكل', 'All', 'Tout') },
    { id: 'week', label: pickLang(lang, 'أسبوع', 'Week', 'Semaine') },
    { id: 'month', label: pickLang(lang, 'هذا الشهر', 'This Month', 'Ce mois') },
    { id: 'specific-month', label: pickLang(lang, 'شهر معين', 'Specific Month', 'Mois précis') },
    { id: 'custom-days', label: pickLang(lang, 'عدد أيام / فترة', 'Days / Range', 'Jours / Période') },
  ]

  return (
    <div
      className={`flex flex-wrap items-center gap-2 rounded-2xl border ${compact ? 'p-2.5' : 'p-3'}`}
      style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}
    >
      <span className="inline-flex items-center gap-1.5 text-[11px] font-bold" style={{ color: 'var(--brand-teal-ink)' }}>
        <CalendarCheck size={14} />
        {pickLang(lang, 'الفترة:', 'Period:', 'Période :')}
      </span>

      <div className="flex flex-wrap items-center gap-1">
        {modes.map((m) => (
          <button
            key={m.id}
            type="button"
            onClick={() => onChange({ ...value, mode: m.id })}
            className="cursor-pointer rounded-xl px-2.5 py-1 text-[11px] font-bold transition"
            style={{
              backgroundColor: value.mode === m.id ? 'var(--nav-active-bg)' : 'var(--bg-surface-solid)',
              color: value.mode === m.id ? 'var(--nav-active-fg)' : 'var(--ink-secondary)',
            }}
          >
            {m.label}
          </button>
        ))}
      </div>

      {value.mode === 'specific-month' && (
        <input
          type="month"
          dir="ltr"
          value={value.specificMonth}
          onChange={(e) => onChange({ ...value, specificMonth: e.target.value })}
          className="ui-control font-num h-8 py-1 text-xs"
        />
      )}

      {value.mode === 'custom-days' && (
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1 rounded-xl border px-2 py-0.5" style={{ backgroundColor: 'var(--bg-surface-solid)', borderColor: 'var(--border-hairline)' }}>
            <span className="text-[11px] font-semibold" style={{ color: 'var(--ink-muted)' }}>
              {pickLang(lang, 'آخر', 'Last', 'Derniers')}
            </span>
            <input
              type="number"
              min={1}
              max={365}
              dir="ltr"
              value={value.daysCount}
              onChange={(e) => {
                const days = Math.max(1, Number(e.target.value) || 1)
                onChange({
                  ...value,
                  daysCount: days,
                  useExactRange: false,
                  fromDate: shiftDaysYmd(days - 1),
                  toDate: todayYmd(),
                })
              }}
              className="font-num w-14 bg-transparent text-center text-xs font-bold outline-none"
            />
            <span className="text-[11px] font-semibold" style={{ color: 'var(--ink-muted)' }}>
              {pickLang(lang, 'يوم', 'days', 'jours')}
            </span>
          </div>

          <div className="flex items-center gap-1 text-[11px]">
            {[3, 10, 15, 30].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() =>
                  onChange({
                    ...value,
                    daysCount: d,
                    useExactRange: false,
                    fromDate: shiftDaysYmd(d - 1),
                    toDate: todayYmd(),
                  })
                }
                className="cursor-pointer rounded-lg border px-2 py-0.5 font-num text-[10px] font-bold"
                style={{
                  borderColor: !value.useExactRange && value.daysCount === d ? 'var(--brand-teal)' : 'var(--border-hairline)',
                  backgroundColor: !value.useExactRange && value.daysCount === d ? 'var(--bg-teal-tint)' : 'var(--bg-surface-solid)',
                  color: !value.useExactRange && value.daysCount === d ? 'var(--brand-teal-ink)' : 'var(--ink-muted)',
                }}
              >
                {d}d
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5 text-[11px]">
            <input
              type="date"
              dir="ltr"
              value={value.fromDate}
              onChange={(e) => onChange({ ...value, fromDate: e.target.value, useExactRange: true })}
              className="ui-control font-num h-8 py-1 text-xs"
            />
            <span style={{ color: 'var(--ink-muted)' }}>→</span>
            <input
              type="date"
              dir="ltr"
              value={value.toDate}
              onChange={(e) => onChange({ ...value, toDate: e.target.value, useExactRange: true })}
              className="ui-control font-num h-8 py-1 text-xs"
            />
          </div>
        </div>
      )}

      {value.mode !== 'all' && (
        <span className="ms-auto rounded-lg px-2 py-0.5 font-num text-[10px] font-bold" style={{ backgroundColor: 'var(--bg-teal-tint)', color: 'var(--brand-teal-ink)' }}>
          {bounds.label}
        </span>
      )}
    </div>
  )
}
