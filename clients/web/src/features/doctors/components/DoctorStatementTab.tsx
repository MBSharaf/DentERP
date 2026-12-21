import { fmtDate, fmtMoney, pickLang } from '../../../api/enums'
import type { Lang } from '../../../i18n/translations'
import type { DoctorStatementDto, StatementEntry } from '../types'

interface DoctorStatementTabProps {
  lang: Lang
  financeLocked: boolean
  statement: DoctorStatementDto | undefined
  isLoading: boolean
}

/** Entries have no id; date, reference and type identify a line (the position breaks same-day ties). */
const entryKey = (row: StatementEntry, position: number) => `${row.dateUtc}|${row.reference}|${row.type}|${position}`

/** Opening balance, invoices and payments, with the running balance after each line. */
export function DoctorStatementTab({ lang, financeLocked, statement, isLoading }: DoctorStatementTabProps) {
  const blur = financeLocked ? 'finance-blur' : ''
  if (isLoading || !statement) {
    return (
      <p role="status" className="py-8 text-center text-xs" style={{ color: 'var(--ink-muted)' }}>
        {pickLang(lang, 'جاري تحميل كشف الحساب...', 'Loading the statement...')}
      </p>
    )
  }

  const totals = [
    { label: pickLang(lang, 'رصيد افتتاحي', 'Opening'), value: statement.openingBalance },
    { label: pickLang(lang, 'إجمالي الفواتير', 'Total Invoiced'), value: statement.totalInvoiced },
    { label: pickLang(lang, 'إجمالي المدفوع', 'Total Paid'), value: statement.totalPaid },
    { label: pickLang(lang, 'الرصيد المتبقي', 'Closing Balance'), value: statement.closingBalance },
  ]

  return (
    <div className="space-y-3">
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {totals.map((b) => (
          <div key={b.label} className="rounded-xl border p-3" style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}>
            <dt className="text-[10px]" style={{ color: 'var(--ink-muted)' }}>
              {b.label}
            </dt>
            <dd className={`font-num mt-1 text-sm font-bold ${blur}`}>{fmtMoney(b.value, lang)}</dd>
          </div>
        ))}
      </dl>
      <div className="overflow-x-auto rounded-2xl border" style={{ borderColor: 'var(--border-hairline)' }}>
        <table className="w-full text-start text-xs">
          <thead>
            <tr className="border-b" style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-2)' }}>
              <th className="px-3 py-2 text-start">{pickLang(lang, 'التاريخ', 'Date')}</th>
              <th className="px-3 py-2 text-start">{pickLang(lang, 'المرجع', 'Ref')}</th>
              <th className="px-3 py-2 text-start">{pickLang(lang, 'البيان', 'Description')}</th>
              <th className="px-3 py-2 text-end">{pickLang(lang, 'مدين', 'Debit')}</th>
              <th className="px-3 py-2 text-end">{pickLang(lang, 'دائن', 'Credit')}</th>
              <th className="px-3 py-2 text-end">{pickLang(lang, 'الرصيد', 'Balance')}</th>
            </tr>
          </thead>
          <tbody>
            {statement.entries.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center" style={{ color: 'var(--ink-muted)' }}>
                  {pickLang(lang, 'مفيش حركات على حساب الدكتور لسه.', 'No entries on this account yet.')}
                </td>
              </tr>
            )}
            {statement.entries.map((row, position) => (
              <tr key={entryKey(row, position)} className="border-b" style={{ borderColor: 'var(--border-hairline)' }}>
                <td className="font-num px-3 py-2">{fmtDate(row.dateUtc)}</td>
                <td className="font-mono-code px-3 py-2 font-semibold">{row.reference}</td>
                <td className="px-3 py-2">{row.description}</td>
                <td className={`font-num px-3 py-2 text-end ${blur}`}>{row.debit > 0 ? fmtMoney(row.debit, lang) : '—'}</td>
                <td className={`font-num px-3 py-2 text-end ${blur}`} style={{ color: 'var(--semantic-success)' }}>
                  {row.credit > 0 ? fmtMoney(row.credit, lang) : '—'}
                </td>
                <td className={`font-num px-3 py-2 text-end font-bold ${blur}`}>{fmtMoney(row.runningBalance, lang)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
