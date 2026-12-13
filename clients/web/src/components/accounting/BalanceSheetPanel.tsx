import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { authedJson } from '../../api/client'
import { fmtMoney, pickLang } from '../../api/enums'
import type { Lang } from '../../i18n/translations'
import { CheckCircle } from '../icons'
import { Button } from '../ui/Button'
import { Card } from '../ui/Card'
import { Modal } from '../ui/Modal'

interface Line {
  code: string
  nameAr: string
  nameEn: string
  amount: number
}

interface BalanceSheet {
  asOf: string
  assets: Line[]
  liabilities: Line[]
  equity: Line[]
  totalAssets: number
  totalLiabilities: number
  totalEquity: number
  currentEarnings: number
  isBalanced: boolean
}

interface ClosedYear {
  year: number
  entryNumber: string
  netIncome: number
}

const cairoToday = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Africa/Cairo' })
const ISO_YEAR_LENGTH = 4

/**
 * The balance sheet at any day, with account rows that open the ledger, and the year-end close
 * that moves a finished year's profit into retained earnings.
 */
export function BalanceSheetPanel({
  lang,
  blur,
  isOwner,
  onOpenLedger,
  onToast,
}: {
  lang: Lang
  blur?: boolean
  isOwner: boolean
  onOpenLedger: (code: string, name: string) => void
  onToast: (m: string) => void
}) {
  const [today] = useState(cairoToday)
  const [asOf, setAsOf] = useState(today)
  const [closing, setClosing] = useState(false)
  const sheet = useQuery({
    queryKey: ['balance-sheet', asOf],
    queryFn: () => authedJson<BalanceSheet>(`/api/v1/accounting/balance-sheet?asOf=${asOf}`),
  })
  const closed = useQuery({ queryKey: ['closed-years'], queryFn: () => authedJson<ClosedYear[]>('/api/v1/accounting/year-close') })
  const data = sheet.data
  const money = `font-num ${blur ? 'finance-blur' : ''}`
  const name = (l: Line) => (lang === 'ar' ? l.nameAr : l.nameEn)
  const lastYear = Number(today.slice(0, ISO_YEAR_LENGTH)) - 1
  const lastYearClosed = closed.data?.some((y) => y.year === lastYear) ?? false

  const section = (title: string, lines: Line[], total: number, extra?: { label: string; amount: number }) => (
    <section>
      <h4 className="mb-1.5 text-xs font-bold" style={{ color: 'var(--ink-secondary)' }}>
        {title}
      </h4>
      <ul className="text-xs">
        {lines.map((l) => (
          <li key={l.code} className="flex items-center justify-between border-b py-1.5" style={{ borderColor: 'var(--border-hairline)' }}>
            <button type="button" onClick={() => onOpenLedger(l.code, name(l))} className="cursor-pointer text-start hover:underline">
              <span className="font-mono-code" style={{ color: 'var(--ink-muted)' }}>{l.code}</span> {name(l)}
            </button>
            <span className={money}>{fmtMoney(l.amount, lang)}</span>
          </li>
        ))}
        {extra && (
          <li className="flex items-center justify-between border-b py-1.5" style={{ borderColor: 'var(--border-hairline)' }}>
            <span>{extra.label}</span>
            <span className={money}>{fmtMoney(extra.amount, lang)}</span>
          </li>
        )}
        <li className="flex items-center justify-between pt-2 font-bold">
          <span>{pickLang(lang, 'الإجمالي', 'Total', 'Total')}</span>
          <span className={money}>{fmtMoney(total, lang)}</span>
        </li>
      </ul>
    </section>
  )

  return (
    <div className="space-y-4">
      <Card className="p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-sm font-bold">{pickLang(lang, 'الميزانية العمومية', 'Balance sheet', 'Bilan')}</h3>
            <p className="mt-0.5 text-xs" style={{ color: 'var(--ink-muted)' }}>
              {pickLang(lang, 'المعمل يملك إيه وعليه إيه في آخر اليوم ده.', 'What the lab owns and owes at the end of this day.', 'Ce que le labo possède et doit à cette date.')}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {data && (
              <span
                className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold"
                style={{
                  backgroundColor: data.isBalanced ? 'var(--semantic-success-bg)' : 'var(--bg-coral-tint)',
                  color: data.isBalanced ? 'var(--semantic-success)' : 'var(--accent-coral-ink)',
                }}
              >
                <CheckCircle size={12} />
                {data.isBalanced ? pickLang(lang, 'متوازنة', 'Balanced', 'Équilibré') : pickLang(lang, 'مش متوازنة', 'Out of balance', 'Déséquilibré')}
              </span>
            )}
            <label className="flex items-center gap-1.5 text-xs">
              {pickLang(lang, 'في يوم', 'As of', 'Au')}
              <input type="date" value={asOf} max={today} onChange={(e) => setAsOf(e.target.value || today)} className="h-9 rounded-lg border px-2 text-xs" style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-2)' }} />
            </label>
          </div>
        </div>
        {sheet.isError && (
          <p className="py-6 text-center text-xs" role="alert">
            {pickLang(lang, 'مقدرناش نجيب الميزانية. جرّب تاني.', 'Could not load the balance sheet.', 'Chargement impossible.')}
          </p>
        )}
        {data && (
          <div className="grid gap-6 md:grid-cols-2">
            {section(pickLang(lang, 'الأصول', 'Assets', 'Actifs'), data.assets, data.totalAssets)}
            <div className="space-y-5">
              {section(pickLang(lang, 'الالتزامات', 'Liabilities', 'Passifs'), data.liabilities, data.totalLiabilities)}
              {section(pickLang(lang, 'حقوق الملكية', 'Equity', 'Capitaux propres'), data.equity, data.totalEquity + data.currentEarnings, {
                label: pickLang(lang, 'أرباح الفترة (لسه ما اتقفلتش)', 'Profit not yet closed', 'Résultat non clôturé'),
                amount: data.currentEarnings,
              })}
            </div>
          </div>
        )}
      </Card>

      <Card className="p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-sm font-bold">{pickLang(lang, 'قفل السنة المالية', 'Year-end close', 'Clôture annuelle')}</h3>
            <p className="mt-0.5 max-w-xl text-xs" style={{ color: 'var(--ink-muted)' }}>
              {pickLang(
                lang,
                'بعد ما السنة تخلص، ربحها بيترحّل لـ"أرباح مرحّلة" والإيرادات والمصروفات بتبدأ من صفر، والدفاتر بتتقفل لحد 31 ديسمبر.',
                'Once a year ends, its profit moves to retained earnings, revenue and expenses start again from zero, and the books lock through 31 December.',
                'Le résultat passe en report à nouveau et les comptes sont verrouillés au 31 décembre.',
              )}
            </p>
          </div>
          {isOwner && !lastYearClosed && (
            <Button variant="primary" onClick={() => setClosing(true)}>
              {pickLang(lang, `اقفل سنة ${lastYear}`, `Close ${lastYear}`, `Clôturer ${lastYear}`)}
            </Button>
          )}
        </div>
        {(closed.data?.length ?? 0) > 0 && (
          <ul className="mt-3 text-xs">
            {closed.data?.map((y) => (
              <li key={y.year} className="flex items-center justify-between border-t py-2" style={{ borderColor: 'var(--border-hairline)' }}>
                <span className="font-semibold">
                  {y.year} <span className="font-mono-code" style={{ color: 'var(--ink-muted)' }}>{y.entryNumber}</span>
                </span>
                <span className={money}>
                  {pickLang(lang, 'صافي الربح', 'Net income', 'Résultat')} {fmtMoney(y.netIncome, lang)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {closing && (
        <CloseYearDialog
          lang={lang}
          year={lastYear}
          onClose={() => setClosing(false)}
          onDone={(netIncome) => {
            setClosing(false)
            onToast(pickLang(lang, `سنة ${lastYear} اتقفلت. صافي الربح ${fmtMoney(netIncome, lang)}.`, `${lastYear} closed. Net income ${fmtMoney(netIncome, lang)}.`, `${lastYear} clôturé.`))
          }}
        />
      )}
    </div>
  )
}

function CloseYearDialog({ lang, year, onClose, onDone }: { lang: Lang; year: number; onClose: () => void; onDone: (netIncome: number) => void }) {
  const queryClient = useQueryClient()
  const mutation = useMutation({
    mutationFn: () => authedJson<ClosedYear>('/api/v1/accounting/year-close', { method: 'POST', body: JSON.stringify({ year, lockBooks: true }) }),
    onSuccess: (res) => {
      for (const key of ['closed-years', 'balance-sheet', 'accounting-trial', 'journals', 'ledger', 'period-lock', 'lab-audit'])
        void queryClient.invalidateQueries({ queryKey: [key] })
      onDone(res.netIncome)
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
      title={pickLang(lang, `تقفل سنة ${year}؟`, `Close ${year}?`, `Clôturer ${year} ?`)}
      description={pickLang(
        lang,
        `ربح ${year} هيترحّل لأرباح مرحّلة، ومحدش هيقدر يسجّل حاجة بتاريخ ${year} غير لو صاحب المعمل فتح الفترة تاني.`,
        `${year}'s profit moves to retained earnings, and nothing dated in ${year} can be posted unless the owner reopens the period.`,
        `Plus aucune écriture datée de ${year} sans réouverture.`,
      )}
      footer={
        <div className="flex justify-end gap-2">
          <Button onClick={onClose} disabled={mutation.isPending}>
            {pickLang(lang, 'رجوع', 'Back', 'Retour')}
          </Button>
          <Button variant="primary" loading={mutation.isPending} onClick={() => mutation.mutate()}>
            {pickLang(lang, 'اقفل السنة', 'Close the year', 'Clôturer')}
          </Button>
        </div>
      }
    >
      {mutation.error instanceof Error && (
        <p className="text-xs font-semibold" role="alert" style={{ color: 'var(--semantic-danger)' }}>
          {mutation.error.message}
        </p>
      )}
    </Modal>
  )
}
