import { pickLang } from '../../../api/enums'
import { DoctorPortalAccess } from '../../../components/DoctorPortalAccess'
import { DownloadSimple, FileXls, PencilSimple, Receipt } from '../../../components/icons'
import type { Lang } from '../../../i18n/translations'
import type { DoctorDetailDto, DoctorInvoiceDto } from '../types'

interface DoctorHeaderProps {
  lang: Lang
  doctor: DoctorDetailDto
  /** Owners and managers may edit the doctor and manage their portal login. */
  canManage: boolean
  uninvoicedCount: number
  selectedCount: number
  isBilling: boolean
  latestConsolidated: DoctorInvoiceDto | null
  onEdit: () => void
  onExportCases: () => void
  onBill: () => void
  onOpenInvoice: (invoiceId: string) => void
}

/** The doctor's identity and the actions that apply to all of their work. */
export function DoctorHeader(props: DoctorHeaderProps) {
  const { lang, doctor, canManage, uninvoicedCount, selectedCount, latestConsolidated } = props
  const billCount = selectedCount > 0 ? selectedCount : uninvoicedCount
  const billLabel =
    selectedCount > 0
      ? pickLang(lang, `إصدار فاتورة مجمّعة (${billCount})`, `Consolidated Invoice (${billCount})`)
      : pickLang(lang, `إصدار فاتورة مجمّعة (${billCount})`, `Bill All Uninvoiced (${billCount})`)

  return (
    <div className="flex flex-wrap items-start justify-between gap-3 border-b pb-4" style={{ borderColor: 'var(--border-hairline)' }}>
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono-code rounded-lg px-2 py-0.5 text-xs font-extrabold" style={{ backgroundColor: 'var(--bg-teal-tint)', color: 'var(--brand-teal-ink)' }}>
            <bdi dir="ltr">{doctor.code}</bdi>
          </span>
          <h2 className="font-display text-xl font-bold">{doctor.fullNameAr}</h2>
          {canManage && (
            <button
              type="button"
              onClick={props.onEdit}
              title={pickLang(lang, 'تعديل كود وبيانات الدكتور', 'Edit doctor code & details')}
              className="btn-surface inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold"
              style={{ color: 'var(--brand-teal-ink)' }}
            >
              <PencilSimple size={13} />
              {pickLang(lang, 'تعديل', 'Edit', 'Modifier')}
            </button>
          )}
        </div>
        <p className="mt-1 text-xs" style={{ color: 'var(--ink-muted)' }}>
          {doctor.phone}
          {doctor.clinics.length > 0 && (
            <>
              {' '}
              · {doctor.clinics.length} {pickLang(lang, 'فرع عيادة', 'clinic branch(es)')}
            </>
          )}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        {canManage && (
          <DoctorPortalAccess
            key={doctor.id}
            lang={lang}
            doctorId={doctor.id}
            defaultPhone={doctor.phone ?? ''}
            doctorName={lang === 'ar' ? doctor.fullNameAr : doctor.fullNameEn || doctor.fullNameAr}
          />
        )}
        <button
          type="button"
          onClick={props.onExportCases}
          className="btn-surface inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold"
          style={{ color: 'var(--brand-teal-ink)' }}
        >
          <FileXls size={16} />
          {pickLang(lang, 'كشف حالات الدكتور Excel', 'Doctor cases Excel', 'Cas du dentiste Excel')}
        </button>

        {uninvoicedCount > 0 && (
          <button
            type="button"
            disabled={props.isBilling}
            onClick={props.onBill}
            className="btn-coral inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold disabled:opacity-60"
          >
            <Receipt size={16} />
            {billLabel}
          </button>
        )}

        {latestConsolidated && (
          <button
            type="button"
            onClick={() => props.onOpenInvoice(latestConsolidated.id)}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold text-white transition hover:brightness-110"
            style={{ backgroundColor: 'var(--brand-teal-solid)' }}
          >
            <DownloadSimple size={15} />
            {pickLang(lang, `إعادة تحميل الفاتورة المجمّعة (${latestConsolidated.invoiceNumber})`, `Re-Download Consolidated (${latestConsolidated.invoiceNumber})`)}
          </button>
        )}
      </div>
    </div>
  )
}
