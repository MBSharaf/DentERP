import { useQuery } from '@tanstack/react-query'
import { Fragment, useState } from 'react'
import { authedJson } from '../../api/client'
import { fmtDate, fmtMoney, pickLang } from '../../api/enums'
import type { Lang } from '../../i18n/translations'
import { Button } from '../ui/Button'
import { Modal } from '../ui/Modal'
import { type CostCenter, type JournalEntry, sourceLabel } from './ledgerShared'
import { JournalLinesTable } from './JournalLinesTable'

interface LedgerLine {
  journalEntryId: string
  entryNumber: string
  entryDateUtc: string
  sourceType: string
  description: string
  memo?: string | null
  debit: number
  credit: number
  balance: number
  doctorName?: string | null
  costCenterName?: string | null
}

interface Ledger {
  openingBalance: number
  totalDebit: number
  totalCredit: number
  closingBalance: number
  lines: { items: LedgerLine[]; page: number; totalPages: number }
}

const PAGE_SIZE = 25
const inputCls = 'h-9 rounded-lg border px-2 text-xs'
const inputStyle = { borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-2)' }

/** A balance shown as an amount plus its side, so liability and revenue accounts read naturally. */
function Side({ lang, value, blur }: { lang: Lang; value: number; blur?: boolean }) {
  if (value === 0) return <span className="font-num">{fmtMoney(0, lang)}</span>
  return (
    <span className={`font-num ${blur ? 'finance-blur' : ''}`}>
      {fmtMoney(Math.abs(value), lang)}{' '}
      <span className="text-[10px]" style={{ color: 'var(--ink-muted)' }}>
        {value > 0 ? pickLang(lang, 'مدين', 'Dr', 'D') : pickLang(lang, 'دائن', 'Cr', 'C')}
      </span>
    </span>
  )
}

/**
 * Drill-down from the trial balance: every movement on one account, oldest first, with a running
 * balance. Each row opens the full journal entry behind it.
 */
export function LedgerDialog({
  lang,
  code,
  name,
  blur,
  onClose,
}: {
  lang: Lang
  code: string
  name: string
  blur?: boolean
  onClose: () => void
}) {
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [costCenter, setCostCenter] = useState('')
  const [page, setPage] = useState(1)
  const [openEntry, setOpenEntry] = useState<string | null>(null)

  const centers = useQuery({
    queryKey: ['cost-centers'],
    queryFn: () => authedJson<CostCenter[]>('/api/v1/accounting/cost-centers'),
  })
  const ledger = useQuery({
    queryKey: ['ledger', code, from, to, costCenter, page],
    queryFn: () => {
      const params = new URLSearchParams({ page: String(page), pageSize: String(PAGE_SIZE) })
      if (from) params.set('from', from)
      if (to) params.set('to', to)
      if (costCenter) params.set('costCenterId', costCenter)
      return authedJson<Ledger>(`/api/v1/accounting/ledger/${encodeURIComponent(code)}?${params.toString()}`)
    },
  })
  const entry = useQuery({
    queryKey: ['journal', openEntry],
    queryFn: () => authedJson<JournalEntry>(`/api/v1/accounting/journals/${openEntry}`),
    enabled: openEntry !== null,
  })

  const data = ledger.data
  const resetPage = (set: (v: string) => void) => (v: string) => {
    set(v)
    setPage(1)
  }

  return (
    <Modal
      open
      size="xl"
      onClose={onClose}
      title={`${code} · ${name}`}
      description={pickLang(lang, 'كل الحركات على الحساب ده، والرصيد بعد كل حركة.', 'Every movement on this account and the balance after each.', 'Tous les mouvements du compte.')}
      closeLabel={pickLang(lang, 'إغلاق', 'Close', 'Fermer')}
    >
      <div className="mb-3 flex flex-wrap items-end gap-2 text-xs">
        <label className="flex items-center gap-1.5">
          {pickLang(lang, 'من', 'From', 'Du')}
          <input type="date" value={from} max={to || undefined} onChange={(e) => resetPage(setFrom)(e.target.value)} className={inputCls} style={inputStyle} />
        </label>
        <label className="flex items-center gap-1.5">
          {pickLang(lang, 'إلى', 'To', 'Au')}
          <input type="date" value={to} min={from || undefined} onChange={(e) => resetPage(setTo)(e.target.value)} className={inputCls} style={inputStyle} />
        </label>
        {(centers.data?.length ?? 0) > 0 && (
          <label className="flex items-center gap-1.5">
            {pickLang(lang, 'مركز التكلفة', 'Cost center', 'Centre de coût')}
            <select value={costCenter} onChange={(e) => resetPage(setCostCenter)(e.target.value)} className={inputCls} style={inputStyle}>
              <option value="">{pickLang(lang, 'الكل', 'All', 'Tous')}</option>
              {centers.data?.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      {data && (
        <dl className="mb-3 grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
          {(
            [
              [pickLang(lang, 'رصيد أول الفترة', 'Opening', 'Ouverture'), <Side key="o" lang={lang} value={data.openingBalance} blur={blur} />],
              [pickLang(lang, 'إجمالي المدين', 'Total debit', 'Total débit'), <span key="d" className={`font-num ${blur ? 'finance-blur' : ''}`}>{fmtMoney(data.totalDebit, lang)}</span>],
              [pickLang(lang, 'إجمالي الدائن', 'Total credit', 'Total crédit'), <span key="c" className={`font-num ${blur ? 'finance-blur' : ''}`}>{fmtMoney(data.totalCredit, lang)}</span>],
              [pickLang(lang, 'رصيد آخر الفترة', 'Closing', 'Clôture'), <Side key="x" lang={lang} value={data.closingBalance} blur={blur} />],
            ] as const
          ).map(([label, value]) => (
            <div key={label} className="rounded-xl p-2.5" style={{ backgroundColor: 'var(--bg-surface-2)' }}>
              <dt style={{ color: 'var(--ink-muted)' }}>{label}</dt>
              <dd className="mt-0.5 font-bold">{value}</dd>
            </div>
          ))}
        </dl>
      )}

      <div className="overflow-x-auto">
        <table className="w-full text-start text-xs">
          <thead>
            <tr className="border-b" style={{ borderColor: 'var(--border-hairline)' }}>
              <th className="px-2 py-2 text-start">{pickLang(lang, 'التاريخ', 'Date', 'Date')}</th>
              <th className="px-2 py-2 text-start">{pickLang(lang, 'البيان', 'Description', 'Libellé')}</th>
              <th className="px-2 py-2 text-end">{pickLang(lang, 'مدين', 'Debit', 'Débit')}</th>
              <th className="px-2 py-2 text-end">{pickLang(lang, 'دائن', 'Credit', 'Crédit')}</th>
              <th className="px-2 py-2 text-end">{pickLang(lang, 'الرصيد', 'Balance', 'Solde')}</th>
            </tr>
          </thead>
          <tbody>
            {ledger.isError && (
              <tr>
                <td colSpan={5} className="px-2 py-6 text-center" role="alert">
                  {pickLang(lang, 'مقدرناش نجيب الحركات. جرّب تاني.', 'Could not load the movements.', 'Chargement impossible.')}
                </td>
              </tr>
            )}
            {data && data.lines.items.length === 0 && (
              <tr>
                <td colSpan={5} className="px-2 py-6 text-center" style={{ color: 'var(--ink-muted)' }}>
                  {pickLang(lang, 'مفيش حركات في الفترة دي.', 'No movements in this range.', 'Aucun mouvement.')}
                </td>
              </tr>
            )}
            {data?.lines.items.map((l, i) => {
              const open = openEntry === l.journalEntryId
              return (
                <Fragment key={`${l.journalEntryId}-${i}`}>
                  <tr className="border-b" style={{ borderColor: 'var(--border-hairline)' }}>
                    <td className="px-2 py-2 font-num whitespace-nowrap">{fmtDate(l.entryDateUtc)}</td>
                    <td className="px-2 py-2">
                      <button
                        type="button"
                        aria-expanded={open}
                        onClick={() => setOpenEntry(open ? null : l.journalEntryId)}
                        className="cursor-pointer text-start underline-offset-2 hover:underline"
                      >
                        <span className="font-semibold">{sourceLabel(lang, l.sourceType)}</span>{' '}
                        <span className="font-mono-code" style={{ color: 'var(--ink-muted)' }}>{l.entryNumber}</span>
                      </button>
                      <span className="block" style={{ color: 'var(--ink-secondary)' }}>
                        {[l.description, l.doctorName, l.costCenterName, l.memo].filter(Boolean).join(' · ')}
                      </span>
                    </td>
                    <td className={`px-2 py-2 text-end font-num ${blur ? 'finance-blur' : ''}`}>{l.debit ? fmtMoney(l.debit, lang) : ''}</td>
                    <td className={`px-2 py-2 text-end font-num ${blur ? 'finance-blur' : ''}`}>{l.credit ? fmtMoney(l.credit, lang) : ''}</td>
                    <td className="px-2 py-2 text-end">
                      <Side lang={lang} value={l.balance} blur={blur} />
                    </td>
                  </tr>
                  {open && (
                    <tr className="border-b" style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-2)' }}>
                      <td colSpan={5} className="px-3 py-2">
                        {entry.data ? (
                          <JournalLinesTable lang={lang} lines={entry.data.lines} blur={blur} />
                        ) : (
                          <span style={{ color: 'var(--ink-muted)' }}>{pickLang(lang, 'بنحمّل القيد…', 'Loading the entry…', 'Chargement…')}</span>
                        )}
                      </td>
                    </tr>
                  )}
                </Fragment>
              )
            })}
          </tbody>
        </table>
      </div>

      {data && data.lines.totalPages > 1 && (
        <div className="mt-3 flex items-center justify-between text-xs">
          <Button size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
            {pickLang(lang, 'السابق', 'Previous', 'Précédent')}
          </Button>
          <span className="font-num">
            {page} / {data.lines.totalPages}
          </span>
          <Button size="sm" disabled={page >= data.lines.totalPages} onClick={() => setPage((p) => p + 1)}>
            {pickLang(lang, 'التالي', 'Next', 'Suivant')}
          </Button>
        </div>
      )}
    </Modal>
  )
}
