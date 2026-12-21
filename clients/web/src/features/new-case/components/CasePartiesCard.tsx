import { useId } from 'react'
import { pickLang } from '../../../api/enums'
import { Buildings, Lightning, UserCircle } from '../../../components/icons'
import { Card } from '../../../components/ui/Card'
import { translations, type Lang } from '../../../i18n/translations'
import type { TechnicianSummaryDto } from '../../cases/types'
import type { CaseDraft, UpdateDraft } from '../hooks/useCaseDraft'
import type { useDoctorSelection } from '../hooks/useDoctorSelection'
import { DoctorPicker } from './DoctorPicker'
import { FIELD_CLASS, LABEL_CLASS, LABEL_STYLE, PANEL_STYLE, SOLID_CONTROL_STYLE } from './formStyles'

interface CasePartiesCardProps {
  lang: Lang
  todayIso: string
  draft: CaseDraft
  update: UpdateDraft
  selection: ReturnType<typeof useDoctorSelection>
  canAssignTech: boolean
  technicians: TechnicianSummaryDto[]
  onAddDoctor: () => void
  onAddBranch: () => void
}

/** Who the case is for: patient, doctor and branch, due date, pickup address, technician and urgency. */
export function CasePartiesCard({ lang, todayIso, draft, update, selection, canAssignTech, technicians, onAddDoctor, onAddBranch }: CasePartiesCardProps) {
  const t = translations[lang]
  const id = useId()

  return (
    <Card className="p-4 sm:p-6 lg:col-span-7">
      <div className="space-y-4">
        <div className="flex items-center justify-between border-b pb-3" style={{ borderColor: 'var(--border-hairline)' }}>
          <h2 className="font-display text-lg font-bold">{t.caseTitle}</h2>
          <span className="text-xs" style={{ color: 'var(--ink-muted)' }}>
            {t.createdDate}: <bdi dir="ltr" className="font-mono-code font-medium">{todayIso}</bdi>
          </span>
        </div>

        <div className="space-y-3.5 rounded-2xl border p-3.5 sm:p-4" style={PANEL_STYLE}>
          <div>
            <label htmlFor={`${id}-patient`} className={LABEL_CLASS} style={LABEL_STYLE}>
              {t.patientLabel} *
            </label>
            <input
              id={`${id}-patient`}
              type="text"
              required
              value={draft.patientName}
              onChange={(e) => update({ patientName: e.target.value })}
              placeholder={t.patientPlaceholder}
              className={FIELD_CLASS}
              style={SOLID_CONTROL_STYLE}
            />
          </div>

          <DoctorPicker lang={lang} selection={selection} onAddDoctor={onAddDoctor} />

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label htmlFor={`${id}-branch`} className="text-xs font-semibold" style={LABEL_STYLE}>
                  {t.clinicBranchLabel}
                </label>
                {selection.doctorId && (
                  <button
                    type="button"
                    onClick={onAddBranch}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-0.5 text-[10px] font-bold"
                    style={{ backgroundColor: 'var(--bg-surface-subtle)', color: 'var(--brand-teal-ink)' }}
                  >
                    <Buildings size={12} />
                    {lang === 'ar' ? '+ فرع جديد' : '+ Branch'}
                  </button>
                )}
              </div>
              <select id={`${id}-branch`} value={selection.clinicId} onChange={(e) => selection.selectClinic(e.target.value)} className={FIELD_CLASS} style={SOLID_CONTROL_STYLE}>
                {selection.doctorClinics.length === 0 ? (
                  <option value="">{lang === 'ar' ? 'لا توجد فروع مسجلة — اضغط + فرع جديد' : 'No branches yet'}</option>
                ) : (
                  selection.doctorClinics.map((cl) => (
                    <option key={cl.id} value={cl.id}>
                      {cl.name} {cl.city ? `(${cl.city})` : ''}
                    </option>
                  ))
                )}
              </select>
            </div>

            <div>
              <label htmlFor={`${id}-due`} className={LABEL_CLASS} style={LABEL_STYLE}>
                {t.dueDateLabel}
              </label>
              <input
                id={`${id}-due`}
                type="date"
                dir="ltr"
                value={draft.dueDate}
                onChange={(e) => update({ dueDate: e.target.value })}
                className={`font-num ${FIELD_CLASS}`}
                style={SOLID_CONTROL_STYLE}
              />
            </div>
          </div>

          <div>
            <label htmlFor={`${id}-address`} className={LABEL_CLASS} style={LABEL_STYLE}>
              {t.clinicAddressLabel}
            </label>
            <input
              id={`${id}-address`}
              type="text"
              value={selection.pickupAddress}
              onChange={(e) => selection.setPickupAddress(e.target.value)}
              placeholder={lang === 'ar' ? 'عنوان فرع العيادة للاستلام والتسليم...' : 'Clinic branch address...'}
              className={FIELD_CLASS}
              style={SOLID_CONTROL_STYLE}
            />
          </div>

          {canAssignTech && (
            <div className="space-y-2 rounded-2xl border p-3.5" style={{ backgroundColor: 'var(--bg-teal-tint)', borderColor: 'var(--brand-teal)' }}>
              <label htmlFor={`${id}-tech`} className="flex items-center gap-1.5 text-xs font-bold" style={{ color: 'var(--brand-teal-ink)' }}>
                <UserCircle size={16} />
                {pickLang(lang, 'الفني المسئول (اختياري)', 'Assigned technician (optional)', 'Technicien assigné (facultatif)')}
              </label>
              <select id={`${id}-tech`} value={draft.initialTechId} onChange={(e) => update({ initialTechId: e.target.value })} className={FIELD_CLASS} style={SOLID_CONTROL_STYLE}>
                <option value="">{pickLang(lang, 'بدون تعيين — تتوزع لاحقاً من لوحة التوزيع', 'Unassigned — assign later from the dispatch board', 'Non assigné — à répartir plus tard')}</option>
                {technicians.map((tech) => (
                  <option key={tech.id} value={tech.id}>
                    {tech.fullName} {tech.specialtyLabel ? `(${tech.specialtyLabel})` : ''}
                  </option>
                ))}
              </select>
            </div>
          )}

          <label
            className="inline-flex cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors"
            style={{
              backgroundColor: draft.isUrgent ? 'var(--bg-coral-tint)' : 'var(--bg-surface-solid)',
              borderColor: draft.isUrgent ? 'var(--accent-coral)' : 'var(--border-hairline)',
              color: draft.isUrgent ? 'var(--accent-coral-ink)' : 'var(--ink-secondary)',
            }}
          >
            <input type="checkbox" checked={draft.isUrgent} onChange={(e) => update({ isUrgent: e.target.checked })} className="h-4 w-4 accent-[#FF5722]" />
            <Lightning size={16} style={{ color: 'var(--accent-coral)' }} />
            <span>{t.urgentLabel}</span>
          </label>
        </div>
      </div>
    </Card>
  )
}
