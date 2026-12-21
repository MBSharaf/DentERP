import { useId } from 'react'
import { VITA_3D_MASTER_SHADES, VITA_CLASSICAL_SHADES, VITA_SHADES } from '../../../api/enums'
import { translations, type Lang } from '../../../i18n/translations'
import type { ShadeSystem } from '../types'
import { FIELD_CLASS, LABEL_STYLE, SUBTLE_CONTROL_STYLE } from './formStyles'

const SYSTEMS: { id: ShadeSystem; label: string; shades: readonly { code: string }[]; fallback: string }[] = [
  { id: 'classical', label: 'Classical', shades: VITA_CLASSICAL_SHADES, fallback: 'A2' },
  { id: '3d-master', label: '3D-Master', shades: VITA_3D_MASTER_SHADES, fallback: '2M2' },
]
const NEUTRAL_SWATCH = '#EFE6CE'

interface ShadePickerProps {
  lang: Lang
  system: ShadeSystem
  shade: string
  onChange: (next: { shadeSystem: ShadeSystem; shade: string }) => void
}

/** VITA shade guide: switching systems keeps the shade if it exists there, else falls back to that guide's default. */
export function ShadePicker({ lang, system, shade, onChange }: ShadePickerProps) {
  const t = translations[lang]
  const selectId = useId()
  const active = SYSTEMS.find((s) => s.id === system) ?? SYSTEMS[0]

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={selectId} className="text-xs font-semibold" style={LABEL_STYLE}>
          {t.shadeLabel}
        </label>
        <div className="inline-flex rounded-lg border p-0.5" style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-2)' }}>
          {SYSTEMS.map((s) => {
            const isOn = s.id === system
            return (
              <button
                key={s.id}
                type="button"
                aria-pressed={isOn}
                onClick={() => onChange({ shadeSystem: s.id, shade: s.shades.some((x) => x.code === shade) ? shade : s.fallback })}
                className="cursor-pointer rounded-md px-2 py-0.5 text-[10px] font-bold transition-colors"
                style={{ backgroundColor: isOn ? 'var(--brand-teal-solid)' : 'transparent', color: isOn ? '#FFFFFF' : 'var(--ink-muted)' }}
              >
                {s.label}
              </button>
            )
          })}
        </div>
      </div>
      <div className="flex items-center gap-2">
        <span
          aria-hidden="true"
          className="h-10 w-10 shrink-0 rounded-xl border shadow-inner transition-colors"
          style={{ backgroundColor: VITA_SHADES.find((s) => s.code === shade)?.swatch ?? NEUTRAL_SWATCH, borderColor: 'var(--border-strong)' }}
        />
        <select
          id={selectId}
          value={shade}
          onChange={(e) => onChange({ shadeSystem: system, shade: e.target.value })}
          className={`font-num font-semibold ${FIELD_CLASS}`}
          style={SUBTLE_CONTROL_STYLE}
        >
          {active.shades.map((s) => (
            <option key={s.code} value={s.code}>
              {s.code}
            </option>
          ))}
        </select>
      </div>
    </div>
  )
}
