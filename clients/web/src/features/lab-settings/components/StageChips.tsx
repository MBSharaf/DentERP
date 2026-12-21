import { pickLang } from '../../../api/enums'
import type { Lang } from '../../../i18n/translations'
import { STAGE_OPTIONS, csvHas } from '../staffRules'

interface StageChipsProps {
  lang: Lang
  label: string
  /** The ticked stage codes, comma-separated. */
  valueCsv: string
  onToggle: (code: string) => void
}

/** Toggle buttons for the built-in production stages. */
export function StageChips({ lang, label, valueCsv, onToggle }: StageChipsProps) {
  return (
    <div className="flex flex-wrap items-center gap-2 text-[11px]" role="group" aria-label={label}>
      <span className="font-semibold" style={{ color: 'var(--ink-muted)' }}>
        {label}
      </span>
      {STAGE_OPTIONS.map((st) => {
        const active = csvHas(valueCsv, st.code)
        return (
          <button
            key={st.code}
            type="button"
            aria-pressed={active}
            onClick={() => onToggle(st.code)}
            className="cursor-pointer rounded-lg border px-2.5 py-1 text-[10px] font-bold transition"
            style={{
              backgroundColor: active ? 'var(--bg-teal-tint)' : 'var(--bg-surface-2)',
              borderColor: active ? 'var(--brand-teal)' : 'var(--border-hairline)',
              color: active ? 'var(--brand-teal-ink)' : 'var(--ink-muted)',
            }}
          >
            {pickLang(lang, st.ar, st.en)}
          </button>
        )
      })}
    </div>
  )
}
