import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { authedJson } from '../../api/client'
import { fmtDate, fmtMoney, pickLang } from '../../api/enums'
import type { Lang } from '../../i18n/translations'
import { ArrowsClockwise, Bank, CheckCircle, Coins, LockSimple, MagnifyingGlass, Scales, Wallet, type IconComponent } from '../icons'
import { Button } from '../ui/Button'
import { Card } from '../ui/Card'
import { Field } from '../ui/Field'
import { Modal } from '../ui/Modal'

// Shapes of the /api/v1/treasury responses (money as numbers; the generated schema also allows strings).
interface Overview {
  accounts: { account: number; code: string; nameAr: string; nameEn: string; balance: number }[]
  total: number
  today: string
  todayClosed: boolean
  lastClosedDate?: string | null
}
interface Movement {
  journalEntryId: string
  entryNumber: string
  dateUtc: string
  sourceType: string
  description: string
  account: number
  in: number
  out: number
}
interface CashClose {
  id: string
  date: string
  openingBalance: number
  cashIn: number
  cashOut: number
  expectedBalance: number
  countedBalance: number
  difference: number
  notes?: string | null
  closedByName: string
  closedAtUtc: string
}
interface CashDay {
  date: string
  openingBalance: number
  cashIn: number
  cashOut: number
  expectedBalance: number
  movements: Movement[]
  close?: CashClose | null
}
interface OpeningBalances {
  cash: number
  wallets: number
  bank: number
  startDate?: string | null
  suggestedStartDate: string
}
type Paged<T> = { items: T[]; page: number; totalPages: number; totalCount: number }
type DoctorRow = { id: string; code: string; fullNameAr: string; fullNameEn: string; openingBalance: number }

/** Matches the server's TreasuryAccount enum. */
const TreasuryAccount = { Cash: 0, Wallets: 1, Bank: 2 } as const

const ACCOUNTS: { id: number; icon: IconComponent; ar: string; en: string; fr: string }[] = [
  { id: TreasuryAccount.Cash, icon: Coins, ar: 'الخزنة (كاش)', en: 'Cash drawer', fr: 'Caisse' },
  { id: TreasuryAccount.Wallets, icon: Wallet, ar: 'إنستا باي والمحافظ', en: 'InstaPay & wallets', fr: 'InstaPay et portefeuilles' },
  { id: TreasuryAccount.Bank, icon: Bank, ar: 'البنك', en: 'Bank', fr: 'Banque' },
]

const CENTS = 100
const ISO_DAY_LENGTH = 'yyyy-mm-dd'.length

/** Rounds to piastres so a counted amount compares cleanly with the expected one. */
const roundMoney = (n: number) => Math.round(n * CENTS) / CENTS

/** The calendar day part of an ISO timestamp, e.g. "2026-12-13". */
const isoDay = (iso: string) => iso.slice(0, ISO_DAY_LENGTH)

const SOURCE_LABELS: Record<string, [string, string, string]> = {
  Payment: ['تحصيل من دكتور', 'Doctor payment', 'Paiement dentiste'],
  PaymentReversal: ['إلغاء تحصيل', 'Payment reversed', 'Paiement annulé'],
  Expense: ['مصروف', 'Expense', 'Dépense'],
  ExpenseReversal: ['إلغاء مصروف', 'Expense reversed', 'Dépense annulée'],
  MaterialPurchase: ['شراء خامات', 'Material purchase', 'Achat de matériaux'],
  SupplierPayment: ['سداد لمورد', 'Supplier payment', 'Paiement fournisseur'],
  OutsourcingPayment: ['دفع تصنيع خارجي', 'Outsourcing payment', 'Paiement sous-traitance'],
  TreasuryTransfer: ['تحويل بين الحسابات', 'Transfer', 'Virement interne'],
  OpeningBalance: ['رصيد أول المدة', 'Opening balance', "Solde d'ouverture"],
  CashOverShort: ['فرق جرد الخزنة', 'Cash count difference', 'Écart de caisse'],
}

const accountLabel = (lang: Lang, id: number) => {
  const a = ACCOUNTS.find((x) => x.id === id) ?? ACCOUNTS[0]
  return pickLang(lang, a.ar, a.en, a.fr)
}

const sourceLabel = (lang: Lang, source: string) => {
  const l = SOURCE_LABELS[source]
  return l ? pickLang(lang, l[0], l[1], l[2]) : source
}

const toNumber = (v: string) => {
  const n = Number(v.replaceAll(',', ''))
  return Number.isFinite(n) ? n : NaN
}

const inputCls = 'h-10 w-full rounded-xl border px-3 text-sm focus:border-[var(--brand-teal)]'
const inputStyle = { backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }

interface TreasuryPanelProps {
  lang: Lang
  isOwner: boolean
  onToast: (message: string) => void
}

export function TreasuryPanel({ lang, isOwner, onToast }: TreasuryPanelProps) {
  const queryClient = useQueryClient()
  const [accountFilter, setAccountFilter] = useState<number | null>(null)
  const [page, setPage] = useState(1)
  const [dialog, setDialog] = useState<'transfer' | 'close' | 'opening' | null>(null)

  const overviewQuery = useQuery({
    queryKey: ['treasury'],
    queryFn: () => authedJson<Overview>('/api/v1/treasury'),
  })
  const movementsQuery = useQuery({
    queryKey: ['treasury-movements', accountFilter, page],
    queryFn: () =>
      authedJson<Paged<Movement>>(
        `/api/v1/treasury/movements?page=${page}&pageSize=15${accountFilter === null ? '' : `&account=${accountFilter}`}`,
      ),
  })
  const closesQuery = useQuery({
    queryKey: ['treasury-closes'],
    queryFn: () => authedJson<Paged<CashClose>>('/api/v1/treasury/cash-closes?pageSize=7'),
  })

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ['treasury'] })
    void queryClient.invalidateQueries({ queryKey: ['treasury-movements'] })
    void queryClient.invalidateQueries({ queryKey: ['treasury-closes'] })
    void queryClient.invalidateQueries({ queryKey: ['treasury-cash-day'] })
    void queryClient.invalidateQueries({ queryKey: ['accounting-trial'] })
    void queryClient.invalidateQueries({ queryKey: ['dashboard-executive'] })
  }

  const overview = overviewQuery.data
  const balanceOf = (id: number) => overview?.accounts.find((a) => a.account === id)?.balance ?? 0

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {ACCOUNTS.map((a) => {
          const row = overview?.accounts.find((x) => x.account === a.id)
          const Icon = a.icon
          return (
            <Card key={a.id} className="space-y-2 p-3 sm:p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 text-xs font-bold" style={{ color: 'var(--ink-secondary)' }}>
                  <Icon size={18} style={{ color: 'var(--brand-teal-ink)' }} />
                  {pickLang(lang, a.ar, a.en, a.fr)}
                </span>
                <span className="font-num text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                  {row?.code ?? ''}
                </span>
              </div>
              <p className="font-num text-lg font-bold sm:text-2xl">{overview ? fmtMoney(row?.balance ?? 0, lang) : '…'}</p>
            </Card>
          )
        })}
        <Card className="space-y-2 p-3 sm:p-4" style={{ backgroundColor: 'var(--bg-teal-tint)', borderColor: 'var(--brand-teal)' }}>
          <span className="inline-flex items-center gap-2 text-xs font-bold" style={{ color: 'var(--brand-teal-ink)' }}>
            <Scales size={18} />
            {pickLang(lang, 'إجمالي الفلوس المتاحة', 'Total available', 'Total disponible')}
          </span>
          <p className="font-num text-lg font-bold sm:text-2xl" style={{ color: 'var(--brand-teal-ink)' }}>
            {overview ? fmtMoney(overview.total, lang) : '…'}
          </p>
        </Card>
      </div>

      {overview && overview.accounts.some((a) => a.balance < 0) && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-sm"
          style={{ borderColor: 'var(--accent-coral-ink)', backgroundColor: 'var(--bg-surface-1)' }}
        >
          <p>
            {isOwner
              ? pickLang(
                  lang,
                  'فيه حساب رصيده بالسالب. غالباً الفلوس اللي كانت معاك قبل دنت تاج لسه متسجلتش.',
                  'An account is below zero. The money you held before Denttag is probably not entered yet.',
                  "Un compte est négatif. Les soldes d'avant Denttag ne sont probablement pas encore saisis.",
                )
              : pickLang(
                  lang,
                  'فيه حساب رصيده بالسالب. اطلب من صاحب المعمل يدخل أرصدة أول المدة.',
                  'An account is below zero. Ask the lab owner to enter the opening balances.',
                  "Un compte est négatif. Demandez au propriétaire de saisir les soldes d'ouverture.",
                )}
          </p>
          {isOwner && (
            <Button size="sm" icon={Scales} onClick={() => setDialog('opening')}>
              {pickLang(lang, 'سجّل أرصدة أول المدة', 'Enter opening balances', "Saisir les soldes d'ouverture")}
            </Button>
          )}
        </div>
      )}

      <Card className="flex flex-wrap items-center justify-between gap-3 p-4">
        <p className="inline-flex items-center gap-2 text-sm font-semibold">
          {overview?.todayClosed ? (
            <>
              <CheckCircle size={18} style={{ color: 'var(--semantic-success)' }} />
              {pickLang(lang, 'خزنة النهارده اتقفلت', "Today's cash is closed", 'La caisse du jour est clôturée')}
            </>
          ) : (
            <>
              <LockSimple size={18} style={{ color: 'var(--accent-coral-ink)' }} />
              {pickLang(lang, 'خزنة النهارده لسه متقفلتش', "Today's cash is not closed yet", "La caisse du jour n'est pas encore clôturée")}
              {overview?.lastClosedDate && (
                <span className="text-xs font-normal" style={{ color: 'var(--ink-muted)' }}>
                  · {pickLang(lang, 'آخر تقفيل', 'Last closed', 'Dernière clôture')} {fmtDate(overview.lastClosedDate, lang)}
                </span>
              )}
            </>
          )}
        </p>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" icon={ArrowsClockwise} onClick={() => setDialog('transfer')}>
            {pickLang(lang, 'تحويل بين الحسابات', 'Transfer', 'Virement')}
          </Button>
          <Button size="sm" variant="primary" icon={LockSimple} onClick={() => setDialog('close')}>
            {pickLang(lang, 'تقفيل الخزنة', 'Close the cash', 'Clôturer la caisse')}
          </Button>
          {isOwner && (
            <Button size="sm" icon={Scales} onClick={() => setDialog('opening')}>
              {pickLang(lang, 'أرصدة أول المدة', 'Opening balances', "Soldes d'ouverture")}
            </Button>
          )}
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="space-y-3 p-4 lg:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold">{pickLang(lang, 'حركة الفلوس', 'Money movements', 'Mouvements')}</h3>
            <div className="flex flex-wrap gap-1.5" role="group" aria-label={pickLang(lang, 'الحساب', 'Account', 'Compte')}>
              {[null, ...ACCOUNTS.map((a) => a.id)].map((id) => (
                <button
                  key={id ?? 'all'}
                  type="button"
                  aria-pressed={accountFilter === id}
                  onClick={() => {
                    setAccountFilter(id)
                    setPage(1)
                  }}
                  className="cursor-pointer rounded-xl px-3 py-1.5 text-xs font-bold"
                  style={{
                    background: accountFilter === id ? 'var(--nav-active-bg)' : 'var(--bg-surface-2)',
                    color: accountFilter === id ? 'var(--nav-active-fg)' : 'var(--ink-secondary)',
                  }}
                >
                  {id === null ? pickLang(lang, 'الكل', 'All', 'Tous') : accountLabel(lang, id)}
                </button>
              ))}
            </div>
          </div>

          <MovementsTable lang={lang} query={movementsQuery} />

          {(movementsQuery.data?.totalPages ?? 0) > 1 && (
            <div className="flex items-center justify-between gap-2 pt-1 text-xs">
              <Button size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                {pickLang(lang, 'الأحدث', 'Newer', 'Plus récents')}
              </Button>
              <span className="font-num" style={{ color: 'var(--ink-muted)' }}>
                {page} / {movementsQuery.data!.totalPages}
              </span>
              <Button size="sm" disabled={page >= movementsQuery.data!.totalPages} onClick={() => setPage((p) => p + 1)}>
                {pickLang(lang, 'الأقدم', 'Older', 'Plus anciens')}
              </Button>
            </div>
          )}
        </Card>

        <Card className="space-y-3 p-4">
          <h3 className="text-sm font-bold">{pickLang(lang, 'آخر تقفيلات الخزنة', 'Recent cash closes', 'Dernières clôtures')}</h3>
          {(closesQuery.data?.items.length ?? 0) === 0 ? (
            <p className="text-sm" style={{ color: 'var(--ink-muted)' }}>
              {pickLang(lang, 'لسه مفيش تقفيل. اقفل الخزنة آخر اليوم بعد ما تعد الفلوس.', 'No closes yet. Close the cash at the end of the day after counting it.', 'Aucune clôture pour le moment.')}
            </p>
          ) : (
            <ul className="space-y-2">
              {closesQuery.data!.items.map((c) => (
                <li key={c.id} className="rounded-xl border p-3 text-xs" style={{ borderColor: 'var(--border-hairline)' }}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-num font-bold">{fmtDate(c.date, lang)}</span>
                    <DifferenceBadge lang={lang} difference={c.difference} />
                  </div>
                  <p className="mt-1" style={{ color: 'var(--ink-muted)' }}>
                    {pickLang(lang, 'المعدود', 'Counted', 'Compté')} <span className="font-num">{fmtMoney(c.countedBalance, lang)}</span> ·{' '}
                    {c.closedByName}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      {dialog === 'transfer' && (
        <TransferDialog
          lang={lang}
          balanceOf={balanceOf}
          onClose={() => setDialog(null)}
          onDone={() => {
            refresh()
            setDialog(null)
            onToast(pickLang(lang, 'تم التحويل.', 'Transfer saved.', 'Virement enregistré.'))
          }}
        />
      )}
      {dialog === 'close' && overview && (
        <CashCloseDialog
          lang={lang}
          today={overview.today}
          onClose={() => setDialog(null)}
          onDone={() => {
            refresh()
            setDialog(null)
            onToast(pickLang(lang, 'تم تقفيل الخزنة.', 'Cash closed.', 'Caisse clôturée.'))
          }}
        />
      )}
      {dialog === 'opening' && (
        <OpeningBalancesDialog
          lang={lang}
          onClose={() => setDialog(null)}
          onDone={() => {
            refresh()
            void queryClient.invalidateQueries({ queryKey: ['doctors'] })
            setDialog(null)
            onToast(pickLang(lang, 'تم حفظ أرصدة أول المدة.', 'Opening balances saved.', "Soldes d'ouverture enregistrés."))
          }}
        />
      )}
    </div>
  )
}

function MovementsTable({ lang, query }: { lang: Lang; query: { isError: boolean; isLoading: boolean; data?: Paged<Movement> } }) {
  if (query.isError)
    return (
      <p className="text-sm" style={{ color: 'var(--accent-coral-ink)' }}>
              {pickLang(lang, 'تعذر تحميل الحركة.', 'Could not load the movements.', 'Impossible de charger les mouvements.')}
            </p>
    )
  if (!query.data || query.data.items.length === 0)
    return (
      <p className="py-6 text-center text-sm" style={{ color: 'var(--ink-muted)' }}>
              {query.isLoading
                ? pickLang(lang, 'جاري التحميل…', 'Loading…', 'Chargement…')
                : pickLang(lang, 'مفيش حركة لسه. أول تحصيل أو مصروف هيظهر هنا.', 'No movements yet. The first payment or expense will show here.', 'Aucun mouvement pour le moment.')}
            </p>
    )
  return (
    <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr style={{ color: 'var(--ink-muted)' }}>
                    <th className="py-2 text-start font-semibold">{pickLang(lang, 'التاريخ', 'Date', 'Date')}</th>
                    <th className="py-2 text-start font-semibold">{pickLang(lang, 'النوع', 'Type', 'Type')}</th>
                    <th className="py-2 text-start font-semibold">{pickLang(lang, 'الحساب', 'Account', 'Compte')}</th>
                    <th className="py-2 text-end font-semibold">{pickLang(lang, 'داخل', 'In', 'Entrée')}</th>
                    <th className="py-2 text-end font-semibold">{pickLang(lang, 'خارج', 'Out', 'Sortie')}</th>
                  </tr>
                </thead>
                <tbody>
                  {query.data.items.map((m) => (
                    <tr key={`${m.journalEntryId}-${m.account}`} className="border-t" style={{ borderColor: 'var(--border-hairline)' }}>
                      <td className="py-2 font-num whitespace-nowrap">{fmtDate(m.dateUtc, lang)}</td>
                      <td className="py-2">
                        <span className="font-semibold">{sourceLabel(lang, m.sourceType)}</span>
                        <span className="block max-w-[22rem] truncate" style={{ color: 'var(--ink-muted)' }} title={m.description}>
                          {m.entryNumber}
                        </span>
                      </td>
                      <td className="py-2 whitespace-nowrap">{accountLabel(lang, m.account)}</td>
                      <td className="py-2 text-end font-num font-semibold" style={{ color: 'var(--semantic-success)' }}>
                        {m.in > 0 ? fmtMoney(m.in, lang) : ''}
                      </td>
                      <td className="py-2 text-end font-num font-semibold" style={{ color: 'var(--accent-coral-ink)' }}>
                        {m.out > 0 ? fmtMoney(m.out, lang) : ''}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
  )
}

function DifferenceBadge({ lang, difference }: { lang: Lang; difference: number }) {
  if (difference === 0)
    return (
      <span className="rounded-lg px-2 py-0.5 font-bold" style={{ backgroundColor: 'var(--bg-teal-tint)', color: 'var(--brand-teal-ink)' }}>
        {pickLang(lang, 'مظبوطة', 'Balanced', 'Juste')}
      </span>
    )
  const short = difference < 0
  return (
    <span className="rounded-lg px-2 py-0.5 font-bold font-num" style={{ backgroundColor: 'var(--bg-surface-2)', color: short ? 'var(--accent-coral-ink)' : 'var(--semantic-success)' }}>
      {short ? pickLang(lang, 'عجز', 'Short', 'Manque') : pickLang(lang, 'زيادة', 'Over', 'Excédent')} {fmtMoney(Math.abs(difference), lang)}
    </span>
  )
}

function transferError(lang: Lang, from: number, to: number, amount: string, value: number, available: number): string | null {
  if (from === to) return pickLang(lang, 'اختار حسابين مختلفين.', 'Choose two different accounts.', 'Choisissez deux comptes différents.')
  if (amount && !(value > 0)) return pickLang(lang, 'اكتب مبلغ أكبر من صفر.', 'Enter an amount above zero.', 'Saisissez un montant positif.')
  if (value > available)
    return pickLang(lang, `الحساب فيه ${fmtMoney(available, lang)} بس.`, `The account holds ${fmtMoney(available, lang)} only.`, `Le compte ne contient que ${fmtMoney(available, lang)}.`)
  return null
}

function TransferDialog({
  lang,
  balanceOf,
  onClose,
  onDone,
}: {
  lang: Lang
  balanceOf: (id: number) => number
  onClose: () => void
  onDone: () => void
}) {
  const [from, setFrom] = useState<number>(TreasuryAccount.Cash)
  const [to, setTo] = useState<number>(TreasuryAccount.Bank)
  const [amount, setAmount] = useState('')
  const [notes, setNotes] = useState('')
  const value = toNumber(amount)
  const available = balanceOf(from)

  const error = transferError(lang, from, to, amount, value, available)

  const mutation = useMutation({
    mutationFn: () =>
      authedJson('/api/v1/treasury/transfers', {
        method: 'POST',
        body: JSON.stringify({ from, to, amount: value, notes: notes.trim() || null }),
      }),
    onSuccess: onDone,
    // The dialog shows the error itself; this keeps the global toast from repeating it.
    onError: () => {},
  })

  const accountSelect = (val: number, set: (n: number) => void) => (
    <select value={val} onChange={(e) => set(Number(e.target.value))} className={inputCls} style={inputStyle}>
      {ACCOUNTS.map((a) => (
        <option key={a.id} value={a.id}>
          {pickLang(lang, a.ar, a.en, a.fr)} — {fmtMoney(balanceOf(a.id), lang)}
        </option>
      ))}
    </select>
  )

  return (
    <Modal
      open
      onClose={onClose}
      dismissible={!mutation.isPending}
      title={pickLang(lang, 'تحويل بين الحسابات', 'Transfer between accounts', 'Virement entre comptes')}
      description={pickLang(
        lang,
        'مثلاً: إيداع كاش في البنك، أو سحب من إنستا باي للخزنة.',
        'For example, depositing cash at the bank or withdrawing from InstaPay into the drawer.',
        'Par exemple, déposer des espèces à la banque.',
      )}
      footer={
        <div className="flex justify-end gap-2">
          <Button onClick={onClose} disabled={mutation.isPending}>
            {pickLang(lang, 'إلغاء', 'Cancel', 'Annuler')}
          </Button>
          <Button variant="primary" icon={ArrowsClockwise} loading={mutation.isPending} disabled={!amount || error !== null} onClick={() => mutation.mutate()}>
            {pickLang(lang, 'حوّل', 'Transfer', 'Virer')}
          </Button>
        </div>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={pickLang(lang, 'من', 'From', 'De')}>{accountSelect(from, setFrom)}</Field>
        <Field label={pickLang(lang, 'إلى', 'To', 'Vers')}>{accountSelect(to, setTo)}</Field>
        <Field label={pickLang(lang, 'المبلغ (ج.م)', 'Amount (EGP)', 'Montant (EGP)')} error={error ?? undefined} required>
          <input inputMode="decimal" dir="ltr" value={amount} onChange={(e) => setAmount(e.target.value)} className={`font-num ${inputCls}`} style={inputStyle} />
        </Field>
        <Field label={pickLang(lang, 'ملاحظة', 'Note', 'Note')}>
          <input value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={200} className={inputCls} style={inputStyle} />
        </Field>
      </div>
      {mutation.isError && (
        <p className="mt-3 text-sm" role="alert" style={{ color: 'var(--accent-coral-ink)' }}>
          {mutation.error instanceof Error ? mutation.error.message : 'Error'}
        </p>
      )}
    </Modal>
  )
}

function differenceHint(lang: Lang, difference: number | null): string | undefined {
  if (difference === null) return undefined
  if (difference === 0) return pickLang(lang, 'الخزنة مظبوطة.', 'The drawer matches.', 'La caisse est juste.')
  if (difference < 0) return pickLang(lang, `عجز ${fmtMoney(-difference, lang)}`, `Short by ${fmtMoney(-difference, lang)}`, `Manque ${fmtMoney(-difference, lang)}`)
  return pickLang(lang, `زيادة ${fmtMoney(difference, lang)}`, `Over by ${fmtMoney(difference, lang)}`, `Excédent ${fmtMoney(difference, lang)}`)
}

function CashCloseDialog({ lang, today, onClose, onDone }: { lang: Lang; today: string; onClose: () => void; onDone: () => void }) {
  const [date, setDate] = useState(today)
  const [counted, setCounted] = useState('')
  const [notes, setNotes] = useState('')

  const dayQuery = useQuery({
    queryKey: ['treasury-cash-day', date],
    queryFn: () => authedJson<CashDay>(`/api/v1/treasury/cash-day?date=${date}`),
    enabled: Boolean(date),
  })
  const day = dayQuery.data
  const closed = day?.close ?? null
  const countedValue = toNumber(counted)
  const difference = counted && Number.isFinite(countedValue) && day ? roundMoney(countedValue - day.expectedBalance) : null

  const mutation = useMutation({
    mutationFn: () =>
      authedJson('/api/v1/treasury/cash-closes', {
        method: 'POST',
        body: JSON.stringify({ date, countedBalance: countedValue, notes: notes.trim() || null }),
      }),
    onSuccess: onDone,
    // The dialog shows the error itself; this keeps the global toast from repeating it.
    onError: () => {},
  })

  const row = (label: string, value: number, tone?: string) => (
    <div className="flex items-center justify-between gap-3 py-1.5 text-sm">
      <span style={{ color: 'var(--ink-secondary)' }}>{label}</span>
      <span className="font-num font-bold" style={tone ? { color: tone } : undefined}>
        {fmtMoney(value, lang)}
      </span>
    </div>
  )

  return (
    <Modal
      open
      onClose={onClose}
      dismissible={!mutation.isPending}
      title={pickLang(lang, 'تقفيل الخزنة', 'Close the cash drawer', 'Clôturer la caisse')}
      description={pickLang(
        lang,
        'عد الفلوس اللي في الخزنة واكتب المبلغ. لو فيه فرق هيتسجل عجز أو زيادة.',
        'Count the cash in the drawer and enter the amount. Any difference is recorded as short or over.',
        "Comptez l'argent de la caisse et saisissez le montant.",
      )}
      footer={
        closed ? (
          <div className="flex justify-end">
            <Button onClick={onClose}>{pickLang(lang, 'إغلاق', 'Close', 'Fermer')}</Button>
          </div>
        ) : (
          <div className="flex justify-end gap-2">
            <Button onClick={onClose} disabled={mutation.isPending}>
              {pickLang(lang, 'إلغاء', 'Cancel', 'Annuler')}
            </Button>
            <Button
              variant="primary"
              icon={LockSimple}
              loading={mutation.isPending}
              disabled={!day || !counted || !(countedValue >= 0)}
              onClick={() => mutation.mutate()}
            >
              {pickLang(lang, 'اقفل اليوم', 'Close the day', 'Clôturer la journée')}
            </Button>
          </div>
        )
      }
    >
      <div className="space-y-4">
        <Field label={pickLang(lang, 'اليوم', 'Day', 'Jour')}>
          <input type="date" value={date} max={today} onChange={(e) => setDate(e.target.value)} className={`font-num ${inputCls}`} style={inputStyle} />
        </Field>

        {dayQuery.isLoading && <p className="text-sm">{pickLang(lang, 'جاري الحساب…', 'Calculating…', 'Calcul…')}</p>}
        {dayQuery.isError && (
          <p className="text-sm" style={{ color: 'var(--accent-coral-ink)' }}>
            {pickLang(lang, 'تعذر حساب اليوم.', 'Could not load this day.', 'Impossible de charger cette journée.')}
          </p>
        )}

        {day && (
          <div className="rounded-2xl border p-3" style={{ borderColor: 'var(--border-hairline)' }}>
            {row(pickLang(lang, 'رصيد أول اليوم', 'Opening', 'Ouverture'), day.openingBalance)}
            {row(pickLang(lang, `دخل الخزنة (${day.movements.filter((m) => m.in > 0).length})`, 'Cash in', 'Entrées'), day.cashIn, 'var(--semantic-success)')}
            {row(pickLang(lang, `خرج من الخزنة (${day.movements.filter((m) => m.out > 0).length})`, 'Cash out', 'Sorties'), day.cashOut, 'var(--accent-coral-ink)')}
            <div className="mt-1 border-t pt-1" style={{ borderColor: 'var(--border-hairline)' }}>
              {row(pickLang(lang, 'المفروض يكون في الخزنة', 'Expected in the drawer', 'Attendu en caisse'), day.expectedBalance)}
            </div>
          </div>
        )}

        {closed ? (
          <div className="rounded-2xl p-3 text-sm" style={{ backgroundColor: 'var(--bg-teal-tint)' }}>
            <p className="inline-flex items-center gap-2 font-bold" style={{ color: 'var(--brand-teal-ink)' }}>
              <CheckCircle size={16} />
              {pickLang(lang, 'اليوم ده اتقفل', 'This day is closed', 'Cette journée est clôturée')}
            </p>
            <p className="mt-1">
              {pickLang(lang, 'المعدود', 'Counted', 'Compté')} <span className="font-num font-bold">{fmtMoney(closed.countedBalance, lang)}</span> ·{' '}
              {closed.closedByName}
            </p>
            <div className="mt-2">
              <DifferenceBadge lang={lang} difference={closed.difference} />
            </div>
            {closed.notes && <p className="mt-2" style={{ color: 'var(--ink-muted)' }}>{closed.notes}</p>}
          </div>
        ) : (
          day && (
            <>
              <Field
                label={pickLang(lang, 'الفلوس اللي اتعدت فعلاً', 'Cash counted', 'Espèces comptées')}
                hint={differenceHint(lang, difference)}
                required
              >
                <input inputMode="decimal" dir="ltr" value={counted} onChange={(e) => setCounted(e.target.value)} className={`font-num ${inputCls}`} style={inputStyle} />
              </Field>
              <Field label={pickLang(lang, 'ملاحظة', 'Note', 'Note')}>
                <input value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={500} className={inputCls} style={inputStyle} />
              </Field>
            </>
          )
        )}

        {mutation.isError && (
          <p className="text-sm" role="alert" style={{ color: 'var(--accent-coral-ink)' }}>
            {mutation.error instanceof Error ? mutation.error.message : 'Error'}
          </p>
        )}
      </div>
    </Modal>
  )
}

function OpeningBalancesDialog({ lang, onClose, onDone }: { lang: Lang; onClose: () => void; onDone: () => void }) {
  const [form, setForm] = useState<{ cash: string; wallets: string; bank: string; asOf: string } | null>(null)
  const [search, setSearch] = useState('')
  const [doctorEdits, setDoctorEdits] = useState<Record<string, string>>({})
  const [todayIso] = useState(() => isoDay(new Date().toISOString()))

  const openingQuery = useQuery({
    queryKey: ['treasury-opening'],
    queryFn: () => authedJson<OpeningBalances>('/api/v1/treasury/opening-balances'),
  })
  const doctorsQuery = useQuery({
    queryKey: ['opening-doctors', search],
    queryFn: () =>
      authedJson<Paged<DoctorRow>>(`/api/v1/doctors?pageSize=50${search.trim() ? `&search=${encodeURIComponent(search.trim())}` : ''}`),
  })

  const loaded = openingQuery.data
  const values = form ?? {
    cash: loaded ? String(loaded.cash) : '',
    wallets: loaded ? String(loaded.wallets) : '',
    bank: loaded ? String(loaded.bank) : '',
    asOf: loaded?.startDate ?? loaded?.suggestedStartDate ?? todayIso,
  }
  const set = (key: keyof typeof values, v: string) => setForm({ ...values, [key]: v })
  const amounts = [values.cash, values.wallets, values.bank].map((v) => (v.trim() === '' ? 0 : toNumber(v)))
  const invalid = amounts.some((n) => !(n >= 0)) || Object.values(doctorEdits).some((v) => v.trim() !== '' && !Number.isFinite(toNumber(v)))

  const mutation = useMutation({
    mutationFn: () => {
      return authedJson('/api/v1/treasury/opening-balances', {
        method: 'PUT',
        body: JSON.stringify({
          cash: amounts[0],
          wallets: amounts[1],
          bank: amounts[2],
          startDate: values.asOf,
          doctors: Object.entries(doctorEdits).map(([doctorId, v]) => ({ doctorId, balance: v.trim() === '' ? 0 : toNumber(v) })),
        }),
      })
    },
    onSuccess: onDone,
    // The dialog shows the error itself; this keeps the global toast from repeating it.
    onError: () => {},
  })

  return (
    <Modal
      open
      size="lg"
      onClose={onClose}
      dismissible={!mutation.isPending}
      title={pickLang(lang, 'أرصدة أول المدة', 'Opening balances', "Soldes d'ouverture")}
      description={pickLang(
        lang,
        'اكتب الفلوس اللي كانت معاك يوم ما بدأت دنت تاج، واللي كان على كل دكتور. لو حفظت تاني هيتعدل الرصيد، مش هيتضاف عليه.',
        'Enter what you held on the day you started Denttag, and what each doctor owed. Saving again replaces the values instead of adding to them.',
        "Saisissez ce que vous aviez le jour du démarrage et ce que chaque dentiste devait.",
      )}
      footer={
        <div className="flex justify-end gap-2">
          <Button onClick={onClose} disabled={mutation.isPending}>
            {pickLang(lang, 'إلغاء', 'Cancel', 'Annuler')}
          </Button>
          <Button variant="primary" loading={mutation.isPending} disabled={!loaded || invalid} onClick={() => mutation.mutate()}>
            {pickLang(lang, 'حفظ الأرصدة', 'Save balances', 'Enregistrer')}
          </Button>
        </div>
      }
    >
      <div className="space-y-5">
        <section className="space-y-3">
          <h4 className="text-sm font-bold">{pickLang(lang, '1. فلوس المعمل', '1. Lab money', "1. Trésorerie")}</h4>
          <div className="grid gap-3 sm:grid-cols-4">
            <Field
              label={pickLang(lang, 'تاريخ البداية', 'Start date', 'Date de début')}
              hint={pickLang(lang, 'أول يوم اشتغلت فيه على دنت تاج', 'Your first day on Denttag', 'Votre premier jour sur Denttag')}
            >
              <input type="date" value={values.asOf} max={todayIso} onChange={(e) => set('asOf', e.target.value)} className={`font-num ${inputCls}`} style={inputStyle} />
            </Field>
            {(['cash', 'wallets', 'bank'] as const).map((key, i) => (
              <Field key={key} label={pickLang(lang, ACCOUNTS[i].ar, ACCOUNTS[i].en, ACCOUNTS[i].fr)}>
                <input inputMode="decimal" dir="ltr" placeholder="0" value={values[key]} onChange={(e) => set(key, e.target.value)} className={`font-num ${inputCls}`} style={inputStyle} />
              </Field>
            ))}
          </div>
        </section>

        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-sm font-bold">{pickLang(lang, '2. المديونية القديمة على الدكاترة', '2. What doctors owed', '2. Dû par les dentistes')}</h4>
            <label className="flex items-center gap-2 rounded-xl border px-3 py-1.5" style={inputStyle}>
              <MagnifyingGlass size={14} style={{ color: 'var(--ink-muted)' }} />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={pickLang(lang, 'دور على دكتور', 'Find a doctor', 'Chercher un dentiste')}
                aria-label={pickLang(lang, 'دور على دكتور', 'Find a doctor', 'Chercher un dentiste')}
                className="w-40 bg-transparent text-xs"
              />
            </label>
          </div>
          {(doctorsQuery.data?.items.length ?? 0) === 0 ? (
            <p className="text-sm" style={{ color: 'var(--ink-muted)' }}>
              {doctorsQuery.isLoading
                ? pickLang(lang, 'جاري التحميل…', 'Loading…', 'Chargement…')
                : pickLang(lang, 'مفيش دكاترة. ضيف الدكاترة الأول من قسم الدكاترة.', 'No doctors yet. Add them in the doctors section first.', 'Aucun dentiste.')}
            </p>
          ) : (
            <div className="max-h-72 overflow-y-auto rounded-xl border" style={{ borderColor: 'var(--border-hairline)' }}>
              <table className="w-full text-xs">
                <tbody>
                  {doctorsQuery.data!.items.map((d) => (
                    <tr key={d.id} className="border-b last:border-b-0" style={{ borderColor: 'var(--border-hairline)' }}>
                      <td className="px-3 py-2">
                        <span className="font-semibold">{lang === 'ar' ? d.fullNameAr : d.fullNameEn || d.fullNameAr}</span>
                        <span className="ms-2 font-num" style={{ color: 'var(--ink-muted)' }}>{d.code}</span>
                      </td>
                      <td className="w-40 px-3 py-1.5">
                        <input
                          inputMode="decimal"
                          dir="ltr"
                          aria-label={`${pickLang(lang, 'رصيد أول المدة', 'Opening balance', "Solde d'ouverture")} — ${d.fullNameAr}`}
                          value={doctorEdits[d.id] ?? String(d.openingBalance)}
                          onChange={(e) => setDoctorEdits((prev) => ({ ...prev, [d.id]: e.target.value }))}
                          className={`font-num h-9 ${inputCls}`}
                          style={inputStyle}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {(doctorsQuery.data?.totalCount ?? 0) > (doctorsQuery.data?.items.length ?? 0) && (
            <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>
              {pickLang(lang, 'ظاهر أول 50 دكتور. استخدم البحث للباقي.', 'Showing the first 50 doctors. Search to find the rest.', 'Les 50 premiers dentistes sont affichés.')}
            </p>
          )}
        </section>

        {mutation.isError && (
          <p className="text-sm" role="alert" style={{ color: 'var(--accent-coral-ink)' }}>
            {mutation.error instanceof Error ? mutation.error.message : 'Error'}
          </p>
        )}
      </div>
    </Modal>
  )
}
