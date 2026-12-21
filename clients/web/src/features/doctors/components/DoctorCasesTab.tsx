import { CASE_STATUS_META, fmtDate, fmtMoney, pickLang } from '../../../api/enums'
import { CheckSquare, FilePdf, FileText, Printer, Receipt, Square } from '../../../components/icons'
import { PeriodFilterBar } from '../../../components/PeriodFilterBar'
import type { Lang } from '../../../i18n/translations'
import type { PeriodFilterValue } from '../../../lib/periodFilter'
import type { useDoctorBilling } from '../hooks/useDoctorBilling'
import type { DoctorCaseDto, DoctorInvoiceDto } from '../types'

interface DoctorCasesTabProps {
  lang: Lang
  financeLocked: boolean
  cases: DoctorCaseDto[]
  isLoading: boolean
  period: PeriodFilterValue
  onPeriodChange: (next: PeriodFilterValue) => void
  billing: ReturnType<typeof useDoctorBilling>
  consolidatedInvoices: DoctorInvoiceDto[]
  onBill: () => void
  onOpenCase: (caseId: string) => void
  onOpenPdf: (invoiceId: string, kind: 'invoice' | 'receipt') => void
}

const blur = (locked: boolean) => (locked ? 'finance-blur' : '')

function BillingStrip({ lang, financeLocked, billing, onBill }: Pick<DoctorCasesTabProps, 'lang' | 'financeLocked' | 'billing' | 'onBill'>) {
  const selected = billing.selectedIds.length
  const total = billing.uninvoiced.length
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border px-3.5 py-2.5 text-xs" style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-bold" style={{ color: 'var(--brand-teal-ink)' }}>
          {pickLang(lang, `المحدد للفوترة: ${selected} من ${total} حالة غير مفوترة`, `Selected to bill: ${selected} of ${total} uninvoiced`)}
        </span>
        {selected > 0 && <span className={`font-num font-extrabold ${blur(financeLocked)}`}>· {fmtMoney(billing.billableTotal, lang)}</span>}
      </div>
      <div className="flex items-center gap-2">
        {selected > 0 && (
          <button type="button" onClick={billing.clear} className="btn-surface cursor-pointer rounded-xl px-2.5 py-1 text-[11px] font-semibold">
            {pickLang(lang, 'إلغاء التحديد', 'Clear')}
          </button>
        )}
        <button
          type="button"
          disabled={billing.consolidated.isPending}
          onClick={onBill}
          className="btn-coral inline-flex cursor-pointer items-center gap-1 rounded-xl px-3 py-1.5 text-[11px] font-bold disabled:opacity-60"
        >
          <Receipt size={13} />
          {selected > 0
            ? pickLang(lang, `إصدار فاتورة للمحدد (${selected})`, `Bill Selected (${selected})`)
            : pickLang(lang, `فوترة الكل في الفترة (${total})`, `Bill All in Period (${total})`)}
        </button>
      </div>
    </div>
  )
}

function ConsolidatedStrip({ lang, invoices, onOpenPdf }: { lang: Lang; invoices: DoctorInvoiceDto[]; onOpenPdf: DoctorCasesTabProps['onOpenPdf'] }) {
  return (
    <div className="space-y-2 rounded-2xl border p-3.5" style={{ backgroundColor: 'var(--bg-teal-tint)', borderColor: 'var(--brand-teal)' }}>
      <p className="text-xs font-bold" style={{ color: 'var(--brand-teal-ink)' }}>
        {pickLang(
          lang,
          `الفواتير المجمّعة الصادرة للدكتور (${invoices.length}) — متاحة دائماً للتحميل في أي وقت:`,
          `Issued Consolidated Invoices (${invoices.length}) — always available to re-download:`,
        )}
      </p>
      <ul className="flex flex-wrap gap-2">
        {invoices.map((inv) => (
          <li key={inv.id} className="inline-flex items-center gap-2 rounded-xl border bg-white/90 px-3 py-1.5 text-[11px] text-[#303841]" style={{ borderColor: 'var(--border-hairline)' }}>
            <bdi dir="ltr" className="font-mono-code font-bold">
              {inv.invoiceNumber}
            </bdi>
            <span className="font-num text-[10px] text-[#5B6470]">
              ({fmtDate(inv.issueDateUtc)} · {inv.lineCount} {pickLang(lang, 'حالة', 'cases')})
            </span>
            <button
              type="button"
              onClick={() => onOpenPdf(inv.id, 'invoice')}
              aria-label={pickLang(lang, `فاتورة ${inv.invoiceNumber}`, `Invoice ${inv.invoiceNumber}`)}
              className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-[#303841] px-2 py-0.5 text-[10px] font-bold text-white hover:opacity-90"
            >
              <FilePdf size={12} /> {pickLang(lang, 'الفاتورة', 'Invoice', 'Facture')}
            </button>
            <button
              type="button"
              onClick={() => onOpenPdf(inv.id, 'receipt')}
              aria-label={pickLang(lang, `إيصال ${inv.invoiceNumber}`, `Receipt ${inv.invoiceNumber}`)}
              className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#303841]/25 px-2 py-0.5 text-[10px] font-bold text-[#303841] hover:bg-black/5"
            >
              <Printer size={12} /> {pickLang(lang, 'الإيصال', 'Receipt', 'Reçu')}
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}

function CaseRow({ lang, financeLocked, row, billing, onOpenCase, onOpenPdf }: { lang: Lang; financeLocked: boolean; row: DoctorCaseDto } & Pick<DoctorCasesTabProps, 'billing' | 'onOpenCase' | 'onOpenPdf'>) {
  const checked = billing.selectedIds.includes(row.id)
  const st = CASE_STATUS_META[row.status] ?? CASE_STATUS_META[0]
  return (
    <tr className="border-b hover:bg-[var(--bg-surface-hover)]" style={{ borderColor: 'var(--border-hairline)' }}>
      <td className="px-3 py-2.5 text-center">
        {!row.invoiceId && (
          <button
            type="button"
            role="checkbox"
            aria-checked={checked}
            aria-label={pickLang(lang, `تحديد الحالة ${row.caseNumber} للفوترة`, `Select case ${row.caseNumber} for invoicing`)}
            onClick={() => billing.toggle(row.id)}
            className="cursor-pointer"
          >
            {checked ? <CheckSquare size={16} style={{ color: 'var(--brand-teal-ink)' }} /> : <Square size={16} />}
          </button>
        )}
      </td>
      <td className="px-3 py-2.5">
        <button type="button" onClick={() => onOpenCase(row.id)} className="font-mono-code cursor-pointer font-bold hover:underline" style={{ color: 'var(--brand-teal-ink)' }}>
          {row.caseNumber}
        </button>
        <div>
          <span className="rounded-full px-1.5 py-0.5 text-[9px] font-bold" style={{ backgroundColor: st.bg, color: st.fg }}>
            {lang === 'ar' ? st.ar : st.en}
          </span>
        </div>
      </td>
      <td className="px-3 py-2.5">
        <p className="font-semibold">{row.patientName}</p>
        {row.clinicName && (
          <p className="text-[10px]" style={{ color: 'var(--ink-muted)' }}>
            {row.clinicName}
          </p>
        )}
      </td>
      <td className="px-3 py-2.5">
        {lang === 'ar' ? row.primaryServiceAr : row.primaryServiceEn} ({row.totalUnits}u · {row.primaryShade})
      </td>
      <td className={`font-num px-3 py-2.5 font-bold ${blur(financeLocked)}`}>{fmtMoney(row.totalAmount, lang)}</td>
      <td className="px-3 py-2.5 text-end">
        {row.invoiceId ? (
          <button
            type="button"
            onClick={() => onOpenPdf(row.invoiceId ?? '', 'invoice')}
            className="font-mono-code inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-bold"
            style={{ backgroundColor: 'var(--semantic-success-bg)', color: 'var(--semantic-success)' }}
          >
            <FileText size={12} /> {row.invoiceNumber}
          </button>
        ) : (
          <button
            type="button"
            disabled={billing.single.isPending}
            onClick={() => billing.single.mutate(row.id)}
            aria-label={pickLang(lang, `فاتورة منفردة للحالة ${row.caseNumber}`, `Single invoice for ${row.caseNumber}`)}
            className="btn-surface cursor-pointer rounded-lg px-2.5 py-1 text-[10px] font-bold disabled:opacity-60"
          >
            {pickLang(lang, 'فاتورة منفردة', 'Single Invoice')}
          </button>
        )}
      </td>
    </tr>
  )
}

/** The doctor's cases in the chosen period, with ticking for one consolidated invoice. */
export function DoctorCasesTab(props: DoctorCasesTabProps) {
  const { lang, financeLocked, cases, billing } = props
  return (
    <div className="space-y-4">
      <PeriodFilterBar lang={lang} value={props.period} onChange={props.onPeriodChange} compact />
      {billing.uninvoiced.length > 0 && <BillingStrip lang={lang} financeLocked={financeLocked} billing={billing} onBill={props.onBill} />}
      {props.consolidatedInvoices.length > 0 && <ConsolidatedStrip lang={lang} invoices={props.consolidatedInvoices} onOpenPdf={props.onOpenPdf} />}

      <div className="overflow-x-auto rounded-2xl border" style={{ borderColor: 'var(--border-hairline)' }}>
        <table className="w-full text-start text-xs">
          <thead>
            <tr className="border-b" style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-2)' }}>
              <th className="w-9 px-3 py-2.5 text-center">
                {billing.uninvoiced.length > 0 && (
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={billing.allTicked}
                    aria-label={pickLang(lang, 'تحديد كل الحالات غير المفوترة', 'Select all uninvoiced cases')}
                    onClick={billing.toggleAll}
                    className="cursor-pointer"
                  >
                    {billing.allTicked ? <CheckSquare size={16} style={{ color: 'var(--brand-teal-ink)' }} /> : <Square size={16} />}
                  </button>
                )}
              </th>
              <th className="px-3 py-2.5 text-start font-bold">{pickLang(lang, 'الحالة', 'Case')}</th>
              <th className="px-3 py-2.5 text-start font-bold">{pickLang(lang, 'المريض / الفرع', 'Patient / Branch')}</th>
              <th className="px-3 py-2.5 text-start font-bold">{pickLang(lang, 'التركيبة', 'Restoration')}</th>
              <th className="px-3 py-2.5 text-start font-bold">{pickLang(lang, 'القيمة', 'Total')}</th>
              <th className="px-3 py-2.5 text-end font-bold">{pickLang(lang, 'الفاتورة', 'Invoice')}</th>
            </tr>
          </thead>
          <tbody>
            {props.isLoading && (
              <tr>
                <td colSpan={6} role="status" className="px-4 py-8 text-center" style={{ color: 'var(--ink-muted)' }}>
                  {pickLang(lang, 'جاري تحميل الحالات...', 'Loading cases...')}
                </td>
              </tr>
            )}
            {!props.isLoading && cases.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center" style={{ color: 'var(--ink-muted)' }}>
                  {pickLang(lang, 'مفيش حالات للدكتور ده في الفترة دي.', 'No cases for this doctor in this period.')}
                </td>
              </tr>
            )}
            {cases.map((c) => (
              <CaseRow key={c.id} lang={lang} financeLocked={financeLocked} row={c} billing={billing} onOpenCase={props.onOpenCase} onOpenPdf={props.onOpenPdf} />
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
