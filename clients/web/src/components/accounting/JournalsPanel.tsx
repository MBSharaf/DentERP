import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Fragment, useState } from 'react'
import { authedJson } from '../../api/client'
import { fmtDate, fmtMoney, pickLang } from '../../api/enums'
import type { Lang } from '../../i18n/translations'
import { ArrowCounterClockwise, CaretDown, Plus, Trash } from '../icons'
import { Badge } from '../ui/Badge'
import { Button } from '../ui/Button'
import { Card } from '../ui/Card'
import { Field } from '../ui/Field'
import { Modal } from '../ui/Modal'
import {
  type CostCenter,
  type JournalEntry,
  type LedgerAccount,
  SOURCE_TYPES,
  accountName,
  sourceLabel,
} from './ledgerShared'
import { JournalLinesTable } from './JournalLinesTable'

const PAGE_SIZE = 20
const CENTS = 100
const MIN_LINES = 2
const RECEIVABLES = '1200'
const inputCls = 'ui-control w-full'
const inputStyle = {}

const toCents = (v: string) => Math.round((Number(v.replaceAll(',', '')) || 0) * CENTS)

interface DraftLine {
  key: number
  accountCode: string
  debit: string
  credit: string
  doctorId: string
  costCenterId: string
  memo: string
}

let nextKey = 0
const emptyLine = (): DraftLine => ({ key: nextKey++, accountCode: '', debit: '', credit: '', doctorId: '', costCenterId: '', memo: '' })

/** Journal entries of every kind, with manual entries posted and reversed from here. */
export function JournalsPanel({ lang, blur, onToast }: { lang: Lang; blur?: boolean; onToast: (m: string) => void }) {
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [source, setSource] = useState('')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [openId, setOpenId] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const [reversing, setReversing] = useState<JournalEntry | null>(null)

  const query = useQuery({
    queryKey: ['journals', from, to, source, search, page],
    queryFn: () => {
      const params = new URLSearchParams({ page: String(page), pageSize: String(PAGE_SIZE) })
      if (from) params.set('from', from)
      if (to) params.set('to', to)
      if (source) params.set('sourceType', source)
      if (search.trim()) params.set('search', search.trim())
      return authedJson<{ items: JournalEntry[]; totalPages: number }>(`/api/v1/accounting/journals?${params.toString()}`)
    },
  })
  const reset = (set: (v: string) => void) => (v: string) => {
    set(v)
    setPage(1)
  }

  return (
    <Card className="overflow-hidden">
      <div className="flex flex-wrap items-end gap-2 border-b p-4 text-xs" style={{ borderColor: 'var(--border-hairline)' }}>
        <input
          type="search"
          value={search}
          onChange={(e) => reset(setSearch)(e.target.value)}
          placeholder={pickLang(lang, 'دور برقم القيد أو البيان', 'Search number or description', 'Rechercher')}
          aria-label={pickLang(lang, 'بحث', 'Search', 'Rechercher')}
          className="h-9 min-w-48 flex-1 rounded-lg border px-2 text-xs"
          style={inputStyle}
        />
        <select value={source} onChange={(e) => reset(setSource)(e.target.value)} aria-label={pickLang(lang, 'النوع', 'Type', 'Type')} className="h-9 rounded-lg border px-2 text-xs" style={inputStyle}>
          <option value="">{pickLang(lang, 'كل الأنواع', 'All types', 'Tous les types')}</option>
          {SOURCE_TYPES.map((s) => (
            <option key={s} value={s}>
              {sourceLabel(lang, s)}
            </option>
          ))}
        </select>
        <label className="flex items-center gap-1.5">
          {pickLang(lang, 'من', 'From', 'Du')}
          <input type="date" value={from} max={to || undefined} onChange={(e) => reset(setFrom)(e.target.value)} className="h-9 rounded-lg border px-2 text-xs" style={inputStyle} />
        </label>
        <label className="flex items-center gap-1.5">
          {pickLang(lang, 'إلى', 'To', 'Au')}
          <input type="date" value={to} min={from || undefined} onChange={(e) => reset(setTo)(e.target.value)} className="h-9 rounded-lg border px-2 text-xs" style={inputStyle} />
        </label>
        <Button variant="primary" size="sm" icon={Plus} onClick={() => setCreating(true)} className="ms-auto">
          {pickLang(lang, 'قيد يدوي جديد', 'New manual entry', 'Nouvelle écriture')}
        </Button>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-start text-xs">
          <thead>
            <tr className="border-b" style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-2)' }}>
              <th className="px-4 py-2.5 text-start">{pickLang(lang, 'القيد', 'Entry', 'Écriture')}</th>
              <th className="px-4 py-2.5 text-start">{pickLang(lang, 'التاريخ', 'Date', 'Date')}</th>
              <th className="px-4 py-2.5 text-start">{pickLang(lang, 'النوع', 'Type', 'Type')}</th>
              <th className="px-4 py-2.5 text-start">{pickLang(lang, 'البيان', 'Description', 'Libellé')}</th>
              <th className="px-4 py-2.5 text-end">{pickLang(lang, 'المبلغ', 'Amount', 'Montant')}</th>
              <th className="px-4 py-2.5" aria-label={pickLang(lang, 'إجراء', 'Action', 'Action')} />
            </tr>
          </thead>
          <tbody>
            {query.isPending && (
              <tr>
                <td colSpan={6} className="px-4 py-6 text-center" role="status" style={{ color: 'var(--ink-muted)' }}>
                  {pickLang(lang, 'جاري تحميل القيود…', 'Loading entries…', 'Chargement…')}
                </td>
              </tr>
            )}
            {query.isError && (
              <tr>
                <td colSpan={6} className="px-4 py-6 text-center" role="alert">
                  {pickLang(lang, 'مقدرناش نجيب القيود. جرّب تاني.', 'Could not load the entries.', 'Chargement impossible.')}
                </td>
              </tr>
            )}
            {query.data && query.data.items.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-6 text-center" style={{ color: 'var(--ink-muted)' }}>
                  {pickLang(lang, 'مفيش قيود بالشروط دي.', 'No entries match.', 'Aucune écriture.')}
                </td>
              </tr>
            )}
            {query.data?.items.map((e) => {
              const open = openId === e.id
              return (
                <Fragment key={e.id}>
                  <tr className="border-b" style={{ borderColor: 'var(--border-hairline)', opacity: e.reversedByEntryId ? 0.6 : 1 }}>
                    <td className="px-4 py-2.5">
                      <button type="button" aria-expanded={open} onClick={() => setOpenId(open ? null : e.id)} className="inline-flex cursor-pointer items-center gap-1 font-mono-code font-bold whitespace-nowrap">
                        {e.entryNumber}
                        <CaretDown size={12} className={open ? 'rotate-180' : ''} />
                      </button>
                    </td>
                    <td className="px-4 py-2.5 font-num whitespace-nowrap">{fmtDate(e.entryDateUtc)}</td>
                    <td className="px-4 py-2.5">{sourceLabel(lang, e.sourceType)}</td>
                    <td className="px-4 py-2.5">{e.description}</td>
                    <td className={`px-4 py-2.5 text-end font-num font-bold ${blur ? 'finance-blur' : ''}`}>{fmtMoney(e.total, lang)}</td>
                    <td className="px-4 py-2.5 text-end">
                      {e.reversedByEntryId ? (
                        <Badge>{pickLang(lang, 'ملغي', 'Reversed', 'Contrepassé')}</Badge>
                      ) : (
                        e.isManual && (
                          <button
                            type="button"
                            onClick={() => setReversing(e)}
                            className="btn-surface inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1 text-[10px] font-semibold"
                          >
                            <ArrowCounterClockwise size={12} />
                            {pickLang(lang, 'إلغاء بقيد عكسي', 'Reverse', 'Contrepasser')}
                          </button>
                        )
                      )}
                    </td>
                  </tr>
                  {open && (
                    <tr className="border-b" style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-2)' }}>
                      <td colSpan={6} className="px-4 py-3">
                        <JournalLinesTable lang={lang} lines={e.lines} blur={blur} />
                      </td>
                    </tr>
                  )}
                </Fragment>
              )
            })}
          </tbody>
        </table>
      </div>

      {query.data && query.data.totalPages > 1 && (
        <div className="flex items-center justify-between p-3 text-xs">
          <Button size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
            {pickLang(lang, 'الأحدث', 'Newer', 'Plus récent')}
          </Button>
          <span className="font-num">
            {page} / {query.data.totalPages}
          </span>
          <Button size="sm" disabled={page >= query.data.totalPages} onClick={() => setPage((p) => p + 1)}>
            {pickLang(lang, 'الأقدم', 'Older', 'Plus ancien')}
          </Button>
        </div>
      )}

      {creating && (
        <ManualJournalDialog
          lang={lang}
          onClose={() => setCreating(false)}
          onDone={(entryNumber) => {
            setCreating(false)
            onToast(pickLang(lang, `القيد ${entryNumber} اتسجل.`, `Entry ${entryNumber} posted.`, `Écriture ${entryNumber} enregistrée.`))
          }}
        />
      )}
      {reversing && (
        <ReverseJournalDialog
          lang={lang}
          entry={reversing}
          onClose={() => setReversing(null)}
          onDone={() => {
            setReversing(null)
            onToast(pickLang(lang, 'القيد اتلغى بقيد عكسي.', 'Entry reversed.', 'Écriture contrepassée.'))
          }}
        />
      )}
    </Card>
  )
}

/** Everything that shows ledger figures, refreshed after an entry is posted or reversed. */
const LEDGER_QUERY_KEYS = ['journals', 'ledger', 'accounting-trial', 'accounting-pnl', 'treasury', 'treasury-movements', 'cost-center-report', 'dashboard-executive']

function useInvalidateLedger() {
  const queryClient = useQueryClient()
  return () => {
    LEDGER_QUERY_KEYS.forEach((key) => void queryClient.invalidateQueries({ queryKey: [key] }))
  }
}

function ManualJournalDialog({ lang, onClose, onDone }: { lang: Lang; onClose: () => void; onDone: (entryNumber: string) => void }) {
  const invalidate = useInvalidateLedger()
  const [todayIso] = useState(() => new Date().toLocaleDateString('en-CA', { timeZone: 'Africa/Cairo' }))
  const [date, setDate] = useState(todayIso)
  const [description, setDescription] = useState('')
  const [lines, setLines] = useState<DraftLine[]>(() => [emptyLine(), emptyLine()])

  const accounts = useQuery({ queryKey: ['ledger-accounts'], queryFn: () => authedJson<LedgerAccount[]>('/api/v1/accounting/accounts') })
  const centers = useQuery({ queryKey: ['cost-centers'], queryFn: () => authedJson<CostCenter[]>('/api/v1/accounting/cost-centers') })
  const doctors = useQuery({
    queryKey: ['doctors-select'],
    queryFn: () => authedJson<{ items: { id: string; fullNameAr: string; fullNameEn: string }[] }>('/api/v1/doctors?pageSize=100'),
  })

  const debit = lines.reduce((s, l) => s + toCents(l.debit), 0)
  const credit = lines.reduce((s, l) => s + toCents(l.credit), 0)
  const difference = debit - credit
  const filled = lines.filter((l) => l.accountCode && (toCents(l.debit) > 0 || toCents(l.credit) > 0))
  const missingDoctor = filled.some((l) => l.accountCode === RECEIVABLES && !l.doctorId)
  const bothSides = lines.some((l) => toCents(l.debit) > 0 && toCents(l.credit) > 0)
  // A minus sign would let two wrong lines balance each other; amounts are always entered as positive.
  const negative = lines.some((l) => toCents(l.debit) < 0 || toCents(l.credit) < 0)
  const ready = description.trim() !== '' && filled.length >= MIN_LINES && difference === 0 && debit > 0 && !missingDoctor && !bothSides && !negative

  const update = (key: number, patch: Partial<DraftLine>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)))

  const mutation = useMutation({
    mutationFn: () =>
      authedJson<JournalEntry>('/api/v1/accounting/journals', {
        method: 'POST',
        body: JSON.stringify({
          date,
          description: description.trim(),
          lines: filled.map((l) => ({
            accountCode: l.accountCode,
            debit: toCents(l.debit) / CENTS,
            credit: toCents(l.credit) / CENTS,
            doctorId: l.doctorId || null,
            costCenterId: l.costCenterId || null,
            memo: l.memo.trim() || null,
          })),
        }),
      }),
    onSuccess: (res) => {
      invalidate()
      onDone(res.entryNumber)
    },
    // The dialog shows the error itself; this keeps the global toast from repeating it.
    onError: () => {},
  })

  const activeAccounts = (accounts.data ?? []).filter((a) => a.isActive)
  const activeCenters = (centers.data ?? []).filter((c) => c.isActive)

  return (
    <Modal
      open
      size="xl"
      onClose={onClose}
      dismissible={!mutation.isPending}
      title={pickLang(lang, 'قيد يدوي جديد', 'New manual entry', 'Nouvelle écriture manuelle')}
      description={pickLang(
        lang,
        'للتسويات اللي مالهاش شاشة خاصة: إيجار، إهلاك، تصحيح تصنيف. لازم المدين يساوي الدائن.',
        'For adjustments without a screen of their own: rent, depreciation, reclassification. Debits must equal credits.',
        'Pour les ajustements sans écran dédié. Débit = crédit.',
      )}
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-semibold" role="status" style={{ color: difference === 0 ? 'var(--semantic-success)' : 'var(--accent-coral-ink)' }}>
            {pickLang(lang, 'مدين', 'Debit', 'Débit')} {fmtMoney(debit / CENTS, lang)} · {pickLang(lang, 'دائن', 'Credit', 'Crédit')} {fmtMoney(credit / CENTS, lang)}
            {difference !== 0 && ` · ${pickLang(lang, 'الفرق', 'Difference', 'Écart')} ${fmtMoney(Math.abs(difference) / CENTS, lang)}`}
          </p>
          <div className="flex gap-2">
            <Button onClick={onClose} disabled={mutation.isPending}>
              {pickLang(lang, 'إلغاء', 'Cancel', 'Annuler')}
            </Button>
            <Button variant="primary" disabled={!ready} loading={mutation.isPending} onClick={() => mutation.mutate()}>
              {pickLang(lang, 'سجّل القيد', 'Post entry', 'Enregistrer')}
            </Button>
          </div>
        </div>
      }
    >
      <div className="grid gap-3 sm:grid-cols-[10rem_1fr]">
        <Field label={pickLang(lang, 'التاريخ', 'Date', 'Date')}>
          <input type="date" value={date} max={todayIso} onChange={(e) => setDate(e.target.value)} className="h-10 rounded-xl border px-3 text-sm" style={inputStyle} />
        </Field>
        <Field label={pickLang(lang, 'البيان', 'Description', 'Libellé')} required>
          <input
            value={description}
            maxLength={320}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={pickLang(lang, 'مثلاً: إيجار شهر ديسمبر', 'e.g. December rent', 'ex. loyer de décembre')}
            className="h-10 w-full rounded-xl border px-3 text-sm"
            style={inputStyle}
          />
        </Field>
      </div>

      <div className="mt-4 space-y-2">
        {lines.map((l, i) => (
          <fieldset key={l.key} className="grid gap-2 rounded-xl border p-2.5 sm:grid-cols-[minmax(12rem,2fr)_7rem_7rem_minmax(9rem,1fr)_auto]" style={{ borderColor: 'var(--border-hairline)' }}>
            <legend className="sr-only">{pickLang(lang, `السطر ${i + 1}`, `Line ${i + 1}`, `Ligne ${i + 1}`)}</legend>
            <select value={l.accountCode} onChange={(e) => update(l.key, { accountCode: e.target.value })} aria-label={pickLang(lang, 'الحساب', 'Account', 'Compte')} className={inputCls} style={inputStyle}>
              <option value="">{pickLang(lang, 'اختار الحساب', 'Choose account', 'Choisir le compte')}</option>
              {activeAccounts.map((a) => (
                <option key={a.code} value={a.code}>
                  {a.code} · {accountName(lang, a)}
                </option>
              ))}
            </select>
            <input inputMode="decimal" value={l.debit} onChange={(e) => update(l.key, { debit: e.target.value, credit: e.target.value ? '' : l.credit })} placeholder={pickLang(lang, 'مدين', 'Debit', 'Débit')} aria-label={pickLang(lang, 'مدين', 'Debit', 'Débit')} className={`${inputCls} font-num`} style={inputStyle} />
            <input inputMode="decimal" value={l.credit} onChange={(e) => update(l.key, { credit: e.target.value, debit: e.target.value ? '' : l.debit })} placeholder={pickLang(lang, 'دائن', 'Credit', 'Crédit')} aria-label={pickLang(lang, 'دائن', 'Credit', 'Crédit')} className={`${inputCls} font-num`} style={inputStyle} />
            <input value={l.memo} maxLength={200} onChange={(e) => update(l.key, { memo: e.target.value })} placeholder={pickLang(lang, 'ملاحظة (اختياري)', 'Note (optional)', 'Note')} aria-label={pickLang(lang, 'ملاحظة', 'Note', 'Note')} className={inputCls} style={inputStyle} />
            <button
              type="button"
              disabled={lines.length <= MIN_LINES}
              onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))}
              aria-label={pickLang(lang, 'شيل السطر', 'Remove line', 'Supprimer la ligne')}
              className="btn-surface inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Trash size={14} />
            </button>
            {(l.accountCode === RECEIVABLES || activeCenters.length > 0) && (
              <div className="flex flex-wrap gap-2 sm:col-span-5">
                {l.accountCode === RECEIVABLES && (
                  <select value={l.doctorId} onChange={(e) => update(l.key, { doctorId: e.target.value })} aria-label={pickLang(lang, 'الدكتور', 'Doctor', 'Dentiste')} aria-invalid={!l.doctorId} className={`${inputCls} sm:w-60`} style={inputStyle}>
                    <option value="">{pickLang(lang, 'اختار الدكتور (لازم)', 'Choose doctor (required)', 'Dentiste (requis)')}</option>
                    {doctors.data?.items.map((d) => (
                      <option key={d.id} value={d.id}>
                        {lang === 'ar' ? d.fullNameAr : d.fullNameEn}
                      </option>
                    ))}
                  </select>
                )}
                {activeCenters.length > 0 && (
                  <select value={l.costCenterId} onChange={(e) => update(l.key, { costCenterId: e.target.value })} aria-label={pickLang(lang, 'مركز التكلفة', 'Cost center', 'Centre de coût')} className={`${inputCls} sm:w-60`} style={inputStyle}>
                    <option value="">{pickLang(lang, 'من غير مركز تكلفة', 'No cost center', 'Sans centre de coût')}</option>
                    {activeCenters.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            )}
          </fieldset>
        ))}
        <Button size="sm" icon={Plus} onClick={() => setLines((ls) => [...ls, emptyLine()])}>
          {pickLang(lang, 'سطر كمان', 'Add line', 'Ajouter une ligne')}
        </Button>
      </div>

      {negative && (
        <p className="mt-3 text-xs font-semibold" role="alert" style={{ color: 'var(--semantic-danger)' }}>
          {pickLang(lang, 'اكتب المبالغ من غير سالب. اللي بيقل حطه في العمود التاني.', 'Enter amounts without a minus sign; put a decrease in the other column.', 'Saisissez des montants positifs.')}
        </p>
      )}
      {mutation.error instanceof Error && (
        <p className="mt-3 text-xs font-semibold" role="alert" style={{ color: 'var(--semantic-danger)' }}>
          {mutation.error.message}
        </p>
      )}
    </Modal>
  )
}

function ReverseJournalDialog({ lang, entry, onClose, onDone }: { lang: Lang; entry: JournalEntry; onClose: () => void; onDone: () => void }) {
  const invalidate = useInvalidateLedger()
  const [reason, setReason] = useState('')
  const mutation = useMutation({
    mutationFn: () =>
      authedJson(`/api/v1/accounting/journals/${entry.id}/reverse`, {
        method: 'POST',
        body: JSON.stringify({ reason: reason.trim() || null }),
      }),
    onSuccess: () => {
      invalidate()
      onDone()
    },
    // The dialog shows the error itself; this keeps the global toast from repeating it.
    onError: () => {},
  })

  return (
    <Modal
      open
      size="sm"
      onClose={onClose}
      dismissible={!mutation.isPending}
      title={pickLang(lang, `تلغي القيد ${entry.entryNumber}؟`, `Reverse ${entry.entryNumber}?`, `Contrepasser ${entry.entryNumber} ?`)}
      description={pickLang(
        lang,
        'هيتسجل قيد عكسي بتاريخ النهارده يرجّع كل سطر مكانه. القيد الأصلي بيفضل موجود.',
        'An opposite entry dated today undoes every line. The original stays on record.',
        'Une écriture inverse datée du jour annule chaque ligne.',
      )}
      footer={
        <div className="flex justify-end gap-2">
          <Button onClick={onClose} disabled={mutation.isPending}>
            {pickLang(lang, 'رجوع', 'Back', 'Retour')}
          </Button>
          <Button variant="danger" loading={mutation.isPending} onClick={() => mutation.mutate()}>
            {pickLang(lang, 'ألغي القيد', 'Reverse entry', 'Contrepasser')}
          </Button>
        </div>
      }
    >
      <Field
        label={pickLang(lang, 'السبب', 'Reason', 'Motif')}
        hint={pickLang(lang, 'اختياري', 'Optional', 'Facultatif')}
        error={mutation.error instanceof Error ? mutation.error.message : undefined}
      >
        <input value={reason} maxLength={200} onChange={(e) => setReason(e.target.value)} className="h-10 w-full rounded-xl border px-3 text-sm" style={inputStyle} />
      </Field>
    </Modal>
  )
}
