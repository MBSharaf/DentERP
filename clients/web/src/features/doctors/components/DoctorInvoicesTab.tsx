import { INVOICE_STATUS_META, InvoiceMode, InvoiceStatus, fmtDate, fmtMoney, pickLang } from '../../../api/enums'
import { FilePdf, Printer } from '../../../components/icons'
import { PeriodFilterBar } from '../../../components/PeriodFilterBar'
import type { Lang } from '../../../i18n/translations'
import type { PeriodFilterValue } from '../../../lib/periodFilter'
import type { DoctorInvoiceDto } from '../types'

interface DoctorInvoicesTabProps {
  lang: Lang
  financeLocked: boolean
  invoices: DoctorInvoiceDto[]
  isLoading: boolean
  period: PeriodFilterValue
  onPeriodChange: (next: PeriodFilterValue) => void
  onOpenPdf: (invoiceId: string, kind: 'invoice' | 'receipt') => void
}

function modeLabel(lang: Lang, inv: DoctorInvoiceDto) {
  return inv.invoiceMode === InvoiceMode.Consolidated
    ? pickLang(lang, `فاتورة مجمّعة (${inv.lineCount})`, `Consolidated (${inv.lineCount})`)
    : pickLang(lang, 'فاتورة حالة مفردة', 'Single Case')
}

/** Every invoice issued to the doctor in the period, each downloadable again as invoice or receipt. */
export function DoctorInvoicesTab({ lang, financeLocked, invoices, isLoading, period, onPeriodChange, onOpenPdf }: DoctorInvoicesTabProps) {
  const blur = financeLocked ? 'finance-blur' : ''
  return (
    <div className="space-y-3">
      <PeriodFilterBar lang={lang} value={period} onChange={onPeriodChange} compact />
      <div className="overflow-x-auto rounded-2xl border" style={{ borderColor: 'var(--border-hairline)' }}>
        <table className="w-full text-start text-xs">
          <thead>
            <tr className="border-b" style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-2)' }}>
              <th className="px-3 py-2.5 text-start font-bold">{pickLang(lang, 'رقم الفاتورة', 'Invoice #')}</th>
              <th className="px-3 py-2.5 text-start font-bold">{pickLang(lang, 'النوع والتاريخ', 'Type & Date')}</th>
              <th className="px-3 py-2.5 text-start font-bold">{pickLang(lang, 'الحالة', 'Status')}</th>
              <th className="px-3 py-2.5 text-end font-bold">{pickLang(lang, 'الإجمالي', 'Total')}</th>
              <th className="px-3 py-2.5 text-end font-bold">{pickLang(lang, 'المتبقي', 'Balance')}</th>
              <th className="px-3 py-2.5 text-end font-bold">{pickLang(lang, 'إعادة تحميل PDF', 'Re-Download PDF')}</th>
            </tr>
          </thead>
          <tbody>
            {isLoading && (
              <tr>
                <td colSpan={6} role="status" className="px-4 py-8 text-center" style={{ color: 'var(--ink-muted)' }}>
                  {pickLang(lang, 'جاري تحميل الفواتير...', 'Loading invoices...')}
                </td>
              </tr>
            )}
            {!isLoading && invoices.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center" style={{ color: 'var(--ink-muted)' }}>
                  {pickLang(lang, 'لم تصدر فواتير لهذا الدكتور بعد.', 'No invoices issued for this doctor yet.')}
                </td>
              </tr>
            )}
            {invoices.map((inv) => {
              const st = INVOICE_STATUS_META[inv.status] ?? INVOICE_STATUS_META[InvoiceStatus.Issued]
              const consolidated = inv.invoiceMode === InvoiceMode.Consolidated
              return (
                <tr key={inv.id} className="border-b hover:bg-[var(--bg-surface-hover)]" style={{ borderColor: 'var(--border-hairline)' }}>
                  <td className="font-mono-code px-3 py-2.5 font-bold" style={{ color: 'var(--brand-teal-ink)' }}>
                    {inv.invoiceNumber}
                  </td>
                  <td className="px-3 py-2.5">
                    <span
                      className="rounded-md px-2 py-0.5 text-[10px] font-bold"
                      style={{ backgroundColor: consolidated ? 'var(--bg-teal-tint)' : 'var(--bg-surface-2)', color: consolidated ? 'var(--brand-teal-ink)' : 'var(--ink-secondary)' }}
                    >
                      {modeLabel(lang, inv)}
                    </span>
                    <p className="font-num mt-0.5 text-[10px]" style={{ color: 'var(--ink-muted)' }}>
                      {fmtDate(inv.issueDateUtc)}
                    </p>
                  </td>
                  <td className="px-3 py-2.5">
                    <span className="rounded-full px-2 py-0.5 text-[10px] font-bold" style={{ backgroundColor: st.bg, color: st.fg }}>
                      {lang === 'ar' ? st.ar : st.en}
                    </span>
                  </td>
                  <td className={`font-num px-3 py-2.5 text-end font-bold ${blur}`}>{fmtMoney(inv.totalAmount, lang)}</td>
                  <td className={`font-num px-3 py-2.5 text-end font-bold ${blur}`}>{fmtMoney(inv.balanceDue, lang)}</td>
                  <td className="px-3 py-2.5 text-end">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onOpenPdf(inv.id, 'invoice')}
                        aria-label={pickLang(lang, `فاتورة ${inv.invoiceNumber}`, `Invoice ${inv.invoiceNumber}`)}
                        className="btn-surface inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1 text-[10px] font-bold"
                      >
                        <FilePdf size={14} style={{ color: 'var(--accent-coral)' }} />
                        {pickLang(lang, 'الفاتورة', 'Invoice', 'Facture')}
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenPdf(inv.id, 'receipt')}
                        aria-label={pickLang(lang, `إيصال ${inv.invoiceNumber}`, `Receipt ${inv.invoiceNumber}`)}
                        className="btn-surface inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1 text-[10px] font-bold"
                      >
                        <Printer size={13} />
                        {pickLang(lang, 'الإيصال', 'Receipt', 'Reçu')}
                      </button>
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}
