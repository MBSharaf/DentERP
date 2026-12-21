import { MapPin, WarningCircle, X } from '../../../components/icons'
import type { Lang } from '../../../i18n/translations'
import { parseAttribution, type CaseDetailDto } from '../types'
import { CaseStatusPill } from './CaseListParts'

interface CaseDetailHeaderProps {
  lang: Lang
  detail: CaseDetailDto
  onClose: () => void
}

export function CaseDetailHeader({ lang, detail, onClose }: CaseDetailHeaderProps) {
  return (
    <div className="flex items-start justify-between gap-3 border-b pb-4" style={{ borderColor: 'var(--border-hairline)' }}>
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <bdi dir="ltr" className="font-mono-code text-base font-bold" style={{ color: 'var(--brand-teal-ink)' }}>
            {detail.caseNumber}
          </bdi>
          <CaseStatusPill lang={lang} status={detail.status} className="rounded-full px-2.5 py-0.5 text-[11px] font-bold" />
          {detail.isUrgent && (
            <span className="rounded-full px-2.5 py-0.5 text-[11px] font-bold" style={{ backgroundColor: 'var(--bg-coral-tint)', color: 'var(--accent-coral-ink)' }}>
              {lang === 'ar' ? 'مستعجل' : 'Urgent'}
            </span>
          )}
        </div>
        <h3 className="font-display mt-1 text-xl font-bold">{detail.patientName}</h3>
        <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>
          {detail.doctorCode && (
            <bdi dir="ltr" className="font-mono-code me-1.5 rounded bg-[var(--bg-surface-2)] px-1.5 py-0.5 text-[10px] font-bold" style={{ color: 'var(--brand-teal-ink)' }}>
              {detail.doctorCode}
            </bdi>
          )}
          {detail.doctorNameAr} · {detail.doctorPhone}
        </p>
        {(detail.clinicName || detail.pickupAddress) && (
          <p className="mt-0.5 inline-flex items-center gap-1 text-[11px]" style={{ color: 'var(--brand-teal-ink)' }}>
            <MapPin size={13} />
            {detail.clinicName ? `${detail.clinicName} — ` : ''}
            {detail.pickupAddress}
          </p>
        )}
      </div>
      <button
        aria-label="إغلاق تفاصيل الحالة · Close case details"
        type="button"
        onClick={onClose}
        className="btn-surface flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl"
      >
        <X size={16} />
      </button>
    </div>
  )
}

/** Who made the original case, and why it came back, for a remake. */
export function RemakeAttributionBanner({ lang, detail }: { lang: Lang; detail: CaseDetailDto }) {
  if (!detail.parentCaseId && !detail.originalResponsibleTechnicianName && !detail.remakeReason) return null
  const attributions = parseAttribution(detail.originalStageAttributionJson)

  return (
    <div className="rounded-2xl border p-4 space-y-2 text-xs" style={{ backgroundColor: 'var(--bg-coral-tint)', borderColor: 'var(--accent-coral)' }}>
      <div className="flex items-center gap-2 font-bold" style={{ color: 'var(--accent-coral-ink)' }}>
        <WarningCircle size={18} />
        <span>{lang === 'ar' ? 'تتبّع إعادة التصنيع (Remake Attribution)' : 'Remake Attribution Tracking'}</span>
      </div>
      {detail.originalResponsibleTechnicianName && (
        <p className="font-bold">
          {lang === 'ar' ? 'الفني المسئول عن الحالة الأصلية: ' : 'Original Responsible Technician: '}
          <span style={{ color: 'var(--accent-coral-ink)' }}>{detail.originalResponsibleTechnicianName}</span>
        </p>
      )}
      {detail.remakeReason && (
        <p>
          <strong>{lang === 'ar' ? 'سبب الإعادة: ' : 'Remake Reason: '}</strong>
          {detail.remakeReason}
        </p>
      )}
      {attributions.length > 0 && (
        <div className="flex flex-wrap gap-1.5 pt-1">
          {attributions.map((a) => {
            const stage = a.Stage ?? a.stage
            const technician = a.TechnicianName ?? a.technicianName
            return (
              <span key={`${stage}-${technician}-${a.CompletedAtUtc ?? a.completedAtUtc ?? ''}`}className="rounded-lg bg-white/80 px-2 py-0.5 text-[10px] font-semibold text-[#303841]">
                {stage}: {technician}
              </span>
            )
          })}
        </div>
      )}
    </div>
  )
}
