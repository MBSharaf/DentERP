import { useId } from 'react'
import { IMPRESSION_LABELS, fmtMoney } from '../../../api/enums'
import { Plus } from '../../../components/icons'
import { ToothChart } from '../../../components/odontogram/ToothChart'
import { Card } from '../../../components/ui/Card'
import { translations, type Lang } from '../../../i18n/translations'
import type { CaseDraft, UpdateDraft } from '../hooks/useCaseDraft'
import type { LabServiceDto } from '../types'
import { FIELD_CLASS, LABEL_CLASS, LABEL_STYLE, SUBTLE_CONTROL_STYLE, TEAL_CHIP_STYLE } from './formStyles'
import { ShadePicker } from './ShadePicker'

interface TeethCardProps {
  lang: Lang
  draft: CaseDraft
  update: UpdateDraft
  services: LabServiceDto[]
  /** The type teeth follow unless they have their own. */
  serviceId: string
  onAddService: () => void
}

/** What to make: restoration type (or a mockup), teeth on the FDI chart, shade and impression. */
export function TeethCard({ lang, draft, update, services, serviceId, onAddService }: TeethCardProps) {
  const t = translations[lang]
  const id = useId()
  const realServices = services.filter((s) => !s.isMockupService)

  return (
    <Card className="p-4 sm:p-6 lg:col-span-5 lg:row-span-2">
      <div className="space-y-4">
        <div className="border-b pb-3" style={{ borderColor: 'var(--border-hairline)' }}>
          <h2 className="font-display text-lg font-bold">{t.teethSectionTitle}</h2>
        </div>

        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <label htmlFor={`${id}-service`} className="text-xs font-semibold" style={LABEL_STYLE}>
              {t.restorationLabel}
            </label>
            <button type="button" onClick={onAddService} className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-0.5 text-[11px] font-bold" style={TEAL_CHIP_STYLE}>
              <Plus size={12} />
              {lang === 'ar' ? 'إضافة نوع تركيبة' : 'Add Restoration'}
            </button>
          </div>
          <select
            id={`${id}-service`}
            value={draft.serviceId}
            disabled={draft.isMockup}
            onChange={(e) => update({ serviceId: e.target.value })}
            className={`${FIELD_CLASS} disabled:opacity-50`}
            style={SUBTLE_CONTROL_STYLE}
          >
            {realServices.map((sv) => (
              <option key={sv.id} value={sv.id}>
                {lang === 'ar' ? sv.nameAr : sv.nameEn} — {fmtMoney(sv.defaultPrice, lang)}
              </option>
            ))}
          </select>
        </div>

        <label
          className="flex cursor-pointer items-start gap-3 rounded-2xl border p-3.5 transition-colors hover:border-[var(--brand-teal)]"
          style={{
            backgroundColor: draft.isMockup ? 'var(--bg-teal-tint)' : 'var(--bg-surface-2)',
            borderColor: draft.isMockup ? 'var(--brand-teal)' : 'var(--border-hairline)',
          }}
        >
          <input type="checkbox" checked={draft.isMockup} onChange={(e) => update({ isMockup: e.target.checked })} className="mt-1 h-4 w-4 accent-[#3A7578]" />
          <span>
            <strong className="block text-xs font-bold">{t.mockupTitle}</strong>
            <small className="block text-[11px] leading-relaxed" style={{ color: 'var(--ink-muted)' }}>
              {t.mockupDesc}
            </small>
          </span>
        </label>

        <ToothChart
          lang={lang}
          chart={draft.chart}
          onChange={(chart) => update({ chart })}
          services={realServices}
          defaults={{ serviceId, shade: draft.shade }}
          hideService={draft.isMockup}
        />

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <ShadePicker lang={lang} system={draft.shadeSystem} shade={draft.shade} onChange={update} />

          <div>
            <label htmlFor={`${id}-impression`} className={LABEL_CLASS} style={LABEL_STYLE}>
              {t.impressionLabel}
            </label>
            <select id={`${id}-impression`} value={draft.impression} onChange={(e) => update({ impression: Number(e.target.value) })} className={FIELD_CLASS} style={SUBTLE_CONTROL_STYLE}>
              {IMPRESSION_LABELS.map((imp) => (
                <option key={imp.value} value={imp.value}>
                  {lang === 'ar' ? imp.ar : imp.en}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>
    </Card>
  )
}
