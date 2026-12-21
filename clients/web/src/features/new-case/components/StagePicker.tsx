import type { CSSProperties } from 'react'
import { pickLang } from '../../../api/enums'
import { CheckCircle, Plus, X } from '../../../components/icons'
import { translations, type Lang } from '../../../i18n/translations'
import type { LabProductionStageDto } from '../types'

interface StagePickerProps {
  lang: Lang
  stages: LabProductionStageDto[]
  isActive: (code: string) => boolean
  onToggle: (code: string) => void
  /** Only owners and managers may remove a lab's custom stages. */
  canRemoveCustom: boolean
  isRemoving: boolean
  onRemove: (stageId: string) => void
  onAddStage: () => void
}

function pillStyle(active: boolean): CSSProperties {
  return {
    backgroundColor: active ? 'var(--brand-teal-solid)' : 'var(--bg-surface-2)',
    borderColor: active ? 'var(--brand-teal)' : 'var(--border-hairline)',
    color: active ? '#ffffff' : 'var(--ink-muted)',
  }
}

/** The production stages this case will pass through; custom stages carry their board color. */
export function StagePicker({ lang, stages, isActive, onToggle, canRemoveCustom, isRemoving, onRemove, onAddStage }: StagePickerProps) {
  const t = translations[lang]

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-semibold" style={{ color: 'var(--ink-secondary)' }}>
          {t.stagesLabel}
        </p>
        <button
          type="button"
          onClick={onAddStage}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border-2 px-3.5 py-1.5 text-xs font-bold transition-colors hover:opacity-90"
          style={{ backgroundColor: 'var(--bg-coral-tint)', borderColor: 'var(--accent-coral)', color: 'var(--accent-coral-ink)' }}
        >
          <Plus size={14} />
          <span>{pickLang(lang, 'إضافة مرحلة جديدة', 'Add new stage', 'Ajouter une étape')}</span>
        </button>
      </div>
      <ul className="flex flex-wrap gap-2">
        {stages.map((st) => {
          const active = isActive(st.code)
          const removable = !st.isBuiltIn && canRemoveCustom
          return (
            <li key={st.id} className="inline-flex items-center">
              <button
                type="button"
                aria-pressed={active}
                onClick={() => onToggle(st.code)}
                className={`inline-flex cursor-pointer items-center gap-1.5 border px-3.5 py-1.5 text-xs font-semibold transition-colors ${removable ? 'rounded-s-full' : 'rounded-full'}`}
                style={pillStyle(active)}
              >
                {active && <CheckCircle size={14} />}
                {!st.isBuiltIn && <span aria-hidden="true" className="h-2 w-2 rounded-full" style={{ backgroundColor: active ? '#ffffff' : st.colorHex }} />}
                {pickLang(lang, st.nameAr, st.nameEn, st.nameFr ?? st.nameEn)}
              </button>
              {removable && (
                <button
                  type="button"
                  title={pickLang(lang, 'حذف المرحلة المخصصة', 'Remove custom stage', 'Supprimer l’étape')}
                  aria-label={pickLang(lang, `حذف مرحلة ${st.nameAr}`, `Remove stage ${st.nameEn}`)}
                  disabled={isRemoving}
                  onClick={() => onRemove(st.id)}
                  className="inline-flex h-full cursor-pointer items-center rounded-e-full border border-s-0 px-2 py-1.5 text-[11px] transition-colors hover:bg-[var(--bg-coral-tint)] disabled:opacity-50"
                  style={pillStyle(active)}
                >
                  <X size={11} />
                </button>
              )}
            </li>
          )
        })}
      </ul>
    </div>
  )
}
