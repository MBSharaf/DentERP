import { ArrowCounterClockwise, Bank, Buildings, ChartBar, CheckCircle, ClockCountdown, CurrencyDollar, Factory, FileXls, Notebook, Plus, Scales, ShieldCheck, TreeStructure, Wallet } from '../components/icons'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { authedJson, downloadAuthedFile } from '../api/client'
import {
  EXPENSE_CATEGORY_LABELS,
  ExpenseCategory,
  PAYMENT_METHOD_LABELS,
  PaymentMethod,
  fmtDate,
  fmtMoney,
  pickLang,
} from '../api/enums'
import { BalanceSheetPanel } from '../components/accounting/BalanceSheetPanel'
import { ChequesPanel } from '../components/accounting/ChequesPanel'
import { CostCentersPanel } from '../components/accounting/CostCentersPanel'
import { FixedAssetsPanel } from '../components/accounting/FixedAssetsPanel'
import { JournalsPanel } from '../components/accounting/JournalsPanel'
import { LedgerDialog } from '../components/accounting/LedgerDialog'
import { PeriodLockCard } from '../components/accounting/PeriodLockCard'
import { ReverseExpenseDialog } from '../components/accounting/ReverseExpenseDialog'
import { TreasuryPanel } from '../components/accounting/TreasuryPanel'
import { AuditLogPanel } from '../components/audit/AuditLogPanel'
import { CardGridSkeleton } from '../components/Skeleton'
import { Badge } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { Modal } from '../components/ui/Modal'
import type { CostCenter } from '../components/accounting/ledgerShared'
import type { Lang } from '../i18n/translations'

interface ProfitAndLossDto {
  grossRevenue: number
  salesDiscounts: number
  netRevenue: number
  collectedCash: number
  materialsExpense: number
  technicianWages: number
  operatingExpenses: number
  totalExpenses: number
  netProfit: number
  otherIncome?: number
  otherExpenses?: number
}

interface PaymentDto {
  id: string
  receiptNumber: string
  doctorNameAr: string
  doctorNameEn: string
  paymentDateUtc: string
  method: number
  amount: number
  unallocatedAmount: number
  referenceNumber?: string | null
  isReversed: boolean
}

interface ExpenseDto {
  id: string
  category: number
  accountCode: string
  vendorName: string
  description: string
  amount: number
  paymentMethod: number
  expenseDateUtc: string
  isReversed?: boolean
  reversalReason?: string | null
  reversedByName?: string | null
}

interface AgingReceivablesDto {
  totalReceivables: number
  doctors: {
    doctorId: string
    doctorNameAr: string
    doctorNameEn: string
    current: number
    days1To30: number
    days31To60: number
    days61To90: number
    over90Days: number
    totalBalance: number
  }[]
}

interface TrialBalanceDto {
  sumDebit: number
  sumCredit: number
  isBalanced: boolean
  lines: {
    code: string
    nameAr: string
    nameEn: string
    totalDebit: number
    totalCredit: number
    netBalance: number
  }[]
}

interface AccountingViewProps {
  lang: Lang
  financeLocked: boolean
  /** The lab owner also sets the opening balances brought over from before Denttag. */
  isOwner?: boolean
}

export function AccountingView({ lang, financeLocked, isOwner = false }: AccountingViewProps) {
  const queryClient = useQueryClient()
  const [tab, setTab] = useState<'pnl' | 'treasury' | 'payments' | 'expenses' | 'aging' | 'trial' | 'journals' | 'centers' | 'assets' | 'statements' | 'control'>('pnl')
  const [ledgerOf, setLedgerOf] = useState<{ code: string; name: string } | null>(null)
  const [reversingExpense, setReversingExpense] = useState<ExpenseDto | null>(null)
  const [reversingPayment, setReversingPayment] = useState<PaymentDto | null>(null)
  const [toast, setToast] = useState<string | null>(null)

  // New Payment state
  const [payDocId, setPayDocId] = useState('')
  const [payAmount, setPayAmount] = useState('')
  const [payMethod, setPayMethod] = useState<number>(PaymentMethod.Cash)
  const [payChequeDue, setPayChequeDue] = useState('')
  const [payChequeBank, setPayChequeBank] = useState('')
  const [payRef, setPayRef] = useState('')

  // New Expense state
  const [expCat, setExpCat] = useState<number>(ExpenseCategory.Materials)
  const [expVendor, setExpVendor] = useState('')
  const [expCenter, setExpCenter] = useState('')
  const [expDesc, setExpDesc] = useState('')
  const [expAmt, setExpAmt] = useState('')
  const [expMethod, setExpMethod] = useState<number>(PaymentMethod.Cash)

  const showToast = (m: string) => {
    setToast(m)
    setTimeout(() => setToast(null), 3200)
  }

  const pnlQuery = useQuery({
    queryKey: ['accounting-pnl'],
    queryFn: () => authedJson<ProfitAndLossDto>('/api/v1/accounting/pnl'),
  })

  const doctorsQuery = useQuery({
    queryKey: ['doctors-select'],
    queryFn: () => authedJson<{ items: { id: string; fullNameAr: string; fullNameEn: string }[] }>('/api/v1/doctors?pageSize=100'),
  })

  const paymentsQuery = useQuery({
    queryKey: ['payments'],
    queryFn: () => authedJson<{ items: PaymentDto[] }>('/api/v1/payments?pageSize=50'),
    enabled: tab === 'payments',
  })

  const expensesQuery = useQuery({
    queryKey: ['expenses'],
    queryFn: () => authedJson<{ items: ExpenseDto[] }>('/api/v1/expenses?pageSize=50'),
    enabled: tab === 'expenses',
  })

  const agingQuery = useQuery({
    queryKey: ['accounting-aging'],
    queryFn: () => authedJson<AgingReceivablesDto>('/api/v1/accounting/aging-receivables'),
    enabled: tab === 'aging',
  })

  const trialQuery = useQuery({
    queryKey: ['accounting-trial'],
    queryFn: () => authedJson<TrialBalanceDto>('/api/v1/accounting/trial-balance'),
    enabled: tab === 'trial',
  })

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['accounting-pnl'] })
    void queryClient.invalidateQueries({ queryKey: ['payments'] })
    void queryClient.invalidateQueries({ queryKey: ['expenses'] })
    void queryClient.invalidateQueries({ queryKey: ['accounting-aging'] })
    void queryClient.invalidateQueries({ queryKey: ['accounting-trial'] })
    void queryClient.invalidateQueries({ queryKey: ['dashboard-executive'] })
  }

  const recordPaymentMutation = useMutation({
    mutationFn: () =>
      authedJson('/api/v1/payments', {
        method: 'POST',
        body: JSON.stringify({
          doctorId: payDocId || doctorsQuery.data?.items[0]?.id,
          amount: Number(payAmount),
          method: payMethod,
          referenceNumber: payRef.trim() || null,
          autoAllocateFifo: true,
          chequeDueDate: payMethod === PaymentMethod.Cheque && payChequeDue ? payChequeDue : null,
          chequeBankName: payMethod === PaymentMethod.Cheque && payChequeBank.trim() ? payChequeBank.trim() : null,
        }),
      }),
    onSuccess: () => {
      setPayAmount('')
      setPayRef('')
      setPayChequeDue('')
      setPayChequeBank('')
      void queryClient.invalidateQueries({ queryKey: ['cheques'] })
      invalidate()
      showToast(lang === 'ar' ? 'تم تسجيل التحصيل وتوزيعه تلقائياً (FIFO).' : 'Payment recorded & auto-allocated (FIFO).')
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Error'),
  })

  const reversePaymentMutation = useMutation({
    mutationFn: (id: string) => authedJson(`/api/v1/payments/${id}/reverse`, { method: 'POST' }),
    onSuccess: () => {
      setReversingPayment(null)
      invalidate()
      showToast(lang === 'ar' ? 'تم عكس الدفعة والقيد المحاسبي.' : 'Payment reversed.')
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Error'),
  })

  const createExpenseMutation = useMutation({
    mutationFn: () =>
      authedJson('/api/v1/expenses', {
        method: 'POST',
        body: JSON.stringify({
          category: expCat,
          vendorName: expVendor.trim(),
          description: expDesc.trim(),
          amount: Number(expAmt),
          paymentMethod: expMethod,
          costCenterId: expCenter || null,
        }),
      }),
    onSuccess: () => {
      setExpVendor('')
      setExpDesc('')
      setExpAmt('')
      invalidate()
      showToast(lang === 'ar' ? 'تم تسجيل المصروف وترحيله في دفتر الأستاذ.' : 'Expense posted to general ledger.')
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Error'),
  })

  const centersQuery = useQuery({
    queryKey: ['cost-centers'],
    queryFn: () => authedJson<CostCenter[]>('/api/v1/accounting/cost-centers'),
    enabled: tab === 'expenses',
  })
  const activeCenters = (centersQuery.data ?? []).filter((c) => c.isActive)

  const pnl = pnlQuery.data
  const fieldCls = 'ui-control'

  return (
    <div className="space-y-4">
      {toast && (
        <div className="rounded-2xl border px-4 py-2.5 text-xs font-semibold" style={{ backgroundColor: 'var(--bg-teal-tint)', borderColor: 'var(--brand-teal)', color: 'var(--brand-teal-ink)' }}>
          {toast}
        </div>
      )}

      {/* Accounting Sub-Nav + Excel Export */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2">
        {(
          [
            ['pnl', ChartBar, lang === 'ar' ? 'الأرباح والخسائر (P&L)' : 'Profit & Loss (P&L)'],
            ['treasury', Bank, pickLang(lang, 'الخزنة والبنك', 'Cash & bank', 'Caisse et banque')],
            ['payments', CurrencyDollar, lang === 'ar' ? 'التحصيلات والمدفوعات' : 'Payments (FIFO)'],
            ['expenses', Wallet, lang === 'ar' ? 'مصروفات المعمل' : 'Lab Expenses'],
            ['aging', ClockCountdown, lang === 'ar' ? 'أعمار الديون' : 'Aging Receivables'],
            ['trial', Scales, lang === 'ar' ? 'ميزان المراجعة (القيد المزدوج)' : 'Trial Balance'],
            ['journals', Notebook, pickLang(lang, 'القيود اليومية', 'Journal entries', 'Écritures')],
            ['statements', Buildings, pickLang(lang, 'الميزانية وقفل السنة', 'Balance sheet & year close', 'Bilan et clôture')],
            ['assets', Factory, pickLang(lang, 'الأصول الثابتة', 'Fixed assets', 'Immobilisations')],
            ['centers', TreeStructure, pickLang(lang, 'مراكز التكلفة والحسابات', 'Cost centers & accounts', 'Centres et comptes')],
            ['control', ShieldCheck, pickLang(lang, 'الرقابة وقفل الفترة', 'Audit & period lock', 'Contrôle et clôture')],
          ] as const
        ).map(([key, Icon, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-2xl px-4 py-2.5 text-xs font-bold transition"
            style={{
              background: tab === key ? 'var(--nav-active-bg)' : 'var(--bg-surface-1)',
              color: tab === key ? 'var(--nav-active-fg)' : 'var(--ink-secondary)',
            }}
          >
            <Icon size={16} />
            {label}
          </button>
        ))}
        </div>
        <button
          type="button"
          onClick={() => void downloadAuthedFile('/api/v1/accounting/export-excel', `Denttag-Accounting-${new Date().toISOString().slice(0, 10)}.xlsx`)}
          className="btn-surface inline-flex cursor-pointer items-center gap-1.5 rounded-2xl px-3.5 py-2 text-xs font-bold"
          style={{ color: 'var(--semantic-success)' }}
        >
          <FileXls size={16} />
          {lang === 'ar' ? 'تصدير المحاسبة والأرباح Excel' : 'Export Accounting Excel'}
        </button>
      </div>

      {tab === 'treasury' && <TreasuryPanel lang={lang} isOwner={isOwner} onToast={showToast} />}

      {tab === 'assets' && <FixedAssetsPanel lang={lang} blur={financeLocked} onToast={showToast} />}

      {tab === 'statements' && (
        <BalanceSheetPanel lang={lang} blur={financeLocked} isOwner={isOwner} onOpenLedger={(code, name) => setLedgerOf({ code, name })} onToast={showToast} />
      )}

      {tab === 'journals' && <JournalsPanel lang={lang} blur={financeLocked} onToast={showToast} />}

      {tab === 'centers' && <CostCentersPanel lang={lang} blur={financeLocked} onOpenLedger={(code, name) => setLedgerOf({ code, name })} />}

      {ledgerOf && <LedgerDialog lang={lang} code={ledgerOf.code} name={ledgerOf.name} blur={financeLocked} onClose={() => setLedgerOf(null)} />}

      {tab === 'control' && (
        <div className="space-y-4">
          <PeriodLockCard lang={lang} isOwner={isOwner} onToast={showToast} />
          <AuditLogPanel lang={lang} initialGroup="money" />
        </div>
      )}

      {reversingExpense && (
        <ReverseExpenseDialog
          lang={lang}
          expense={reversingExpense}
          onClose={() => setReversingExpense(null)}
          onDone={() => {
            setReversingExpense(null)
            invalidate()
            showToast(pickLang(lang, 'المصروف اتلغى بقيد عكسي.', 'Expense reversed.', 'Dépense contrepassée.'))
          }}
        />
      )}

      {reversingPayment && (
        <Modal
          open
          size="sm"
          onClose={() => setReversingPayment(null)}
          dismissible={!reversePaymentMutation.isPending}
          title={pickLang(lang, `تعكس التحصيل ${reversingPayment.receiptNumber}؟`, `Reverse payment ${reversingPayment.receiptNumber}?`, `Contrepasser ${reversingPayment.receiptNumber} ?`)}
          footer={
            <div className="flex justify-end gap-2">
              <Button onClick={() => setReversingPayment(null)} disabled={reversePaymentMutation.isPending}>
                {pickLang(lang, 'رجوع', 'Back', 'Retour')}
              </Button>
              <Button variant="danger" loading={reversePaymentMutation.isPending} onClick={() => reversePaymentMutation.mutate(reversingPayment.id)}>
                {pickLang(lang, 'اعكس التحصيل', 'Reverse payment', 'Contrepasser')}
              </Button>
            </div>
          }
        >
          <p className="text-sm" style={{ color: 'var(--ink-secondary)' }}>
            {pickLang(
              lang,
              `${fmtMoney(reversingPayment.amount, lang)} من ${reversingPayment.doctorNameAr}. المبلغ هيرجع على حساب الدكتور والفواتير اللي اتسددت بيه هترجع مفتوحة.`,
              `${fmtMoney(reversingPayment.amount, lang)} from ${reversingPayment.doctorNameEn}. The amount goes back on the doctor's account and the invoices it paid reopen.`,
              `${fmtMoney(reversingPayment.amount, lang)} — ${reversingPayment.doctorNameEn}.`,
            )}
          </p>
        </Modal>
      )}

      {/* Tab 1: Profit & Loss */}
      {tab === 'pnl' && pnlQuery.isPending && (
        <div role="status" aria-busy="true" aria-label={pickLang(lang, 'جاري تحميل الأرباح والخسائر', 'Loading profit and loss', 'Chargement du compte de résultat')}>
          <CardGridSkeleton count={4} colsClass="grid-cols-1 sm:grid-cols-2 xl:grid-cols-4" />
        </div>
      )}
      {tab === 'pnl' && pnl && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Card variant="hero" className="p-5">
              <p className="text-xs text-white/70">{lang === 'ar' ? 'صافي الإيرادات' : 'Net Revenue'}</p>
              <p className={`font-num mt-2 text-2xl font-bold ${financeLocked ? 'finance-blur' : ''}`}>
                {fmtMoney(pnl.netRevenue, lang)}
              </p>
              <p className="mt-1 text-[11px] text-white/60">
                {lang === 'ar' ? `تحصيل نقدي: ${financeLocked ? '•••' : fmtMoney(pnl.collectedCash, lang)}` : `Cash collected: ${financeLocked ? '•••' : fmtMoney(pnl.collectedCash, lang)}`}
              </p>
            </Card>
            <Card className="p-5">
              <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>{lang === 'ar' ? 'مصروفات الخامات' : 'Lab Materials'}</p>
              <p className={`font-num mt-2 text-2xl font-bold ${financeLocked ? 'finance-blur' : ''}`}>{fmtMoney(pnl.materialsExpense, lang)}</p>
            </Card>
            <Card className="p-5">
              <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>{lang === 'ar' ? 'إجمالي المصروفات' : 'Total Expenses'}</p>
              <p className={`font-num mt-2 text-2xl font-bold ${financeLocked ? 'finance-blur' : ''}`} style={{ color: 'var(--accent-coral-ink)' }}>
                {fmtMoney(pnl.totalExpenses, lang)}
              </p>
            </Card>
            <Card className="p-5">
              <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>{lang === 'ar' ? 'صافي الربح الفعلي' : 'Net Profit'}</p>
              <p className={`font-num mt-2 text-2xl font-bold ${financeLocked ? 'finance-blur' : ''}`} style={{ color: pnl.netProfit >= 0 ? 'var(--semantic-success)' : 'var(--accent-coral-ink)' }}>
                {fmtMoney(pnl.netProfit, lang)}
              </p>
            </Card>
          </div>

          <Card className="p-5 space-y-2.5 text-xs">
            <h3 className="font-display text-base font-bold">{lang === 'ar' ? 'قائمة الدخل التفصيلية' : 'Income Statement Breakdown'}</h3>
            {[
              [lang === 'ar' ? 'إجمالي إيرادات التركيبات (4100)' : 'Gross Prosthetic Revenue (4100)', pnl.grossRevenue],
              [lang === 'ar' ? 'خصومات الدكاترة (4200)' : 'Sales Discounts (4200)', -pnl.salesDiscounts],
              [lang === 'ar' ? 'صافي الإيرادات' : 'Net Revenue', pnl.netRevenue],
              [lang === 'ar' ? 'خامات ومواد المعمل (5100)' : 'Materials Expense (5100)', -pnl.materialsExpense],
              [lang === 'ar' ? 'رواتب وأجور فريق المعمل (5200)' : 'Lab Team Salaries & Wages (5200)', -pnl.technicianWages],
              [lang === 'ar' ? 'مصروفات تشغيلية أخرى (5300)' : 'Operating Expenses (5300)', -pnl.operatingExpenses],
              ...(pnl.otherIncome ? [[pickLang(lang, 'إيرادات أخرى (بيع أصول وغيرها)', 'Other income (asset sales etc.)', 'Autres produits'), pnl.otherIncome]] : []),
              ...(pnl.otherExpenses
                ? [[pickLang(lang, 'مصروفات أخرى (إهلاك، فروق خزنة، حسابات المعمل)', 'Other expenses (depreciation, cash differences, lab accounts)', 'Autres charges'), -pnl.otherExpenses]]
                : []),
            ].map(([label, val]) => (
              <div key={String(label)} className="flex items-center justify-between border-b py-2" style={{ borderColor: 'var(--border-hairline)' }}>
                <span>{label}</span>
                <span className={`font-num font-bold ${financeLocked ? 'finance-blur' : ''}`}>{fmtMoney(Number(val), lang)}</span>
              </div>
            ))}
            <div className="flex items-center justify-between pt-2 text-sm font-bold">
              <span>{lang === 'ar' ? 'صافي الربح' : 'Net Profit'}</span>
              <span className={`font-num ${financeLocked ? 'finance-blur' : ''}`} style={{ color: 'var(--brand-teal-ink)' }}>
                {fmtMoney(pnl.netProfit, lang)}
              </span>
            </div>
          </Card>
        </div>
      )}

      {/* Tab 2: Payments */}
      {tab === 'payments' && (
        <div className="space-y-4">
          <Card className="p-4">
            <p className="mb-3 text-xs font-bold">{lang === 'ar' ? 'تسجيل تحصيل جديد (توزيع FIFO تلقائي على أقدم الفواتير)' : 'Record New Payment (FIFO Auto-Allocation)'}</p>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-5">
              <select
                value={payDocId || doctorsQuery.data?.items[0]?.id || ''}
                onChange={(e) => setPayDocId(e.target.value)}
                aria-label={pickLang(lang, 'الدكتور', 'Doctor', 'Dentiste')}
                className={fieldCls}
                style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}
              >
                {(doctorsQuery.data?.items ?? []).map((d) => (
                  <option key={d.id} value={d.id}>
                    {lang === 'ar' ? d.fullNameAr : d.fullNameEn}
                  </option>
                ))}
              </select>
              <input
                type="number"
                min={1}
                value={payAmount}
                onChange={(e) => setPayAmount(e.target.value)}
                placeholder={lang === 'ar' ? 'المبلغ (ج.م)' : 'Amount (EGP)'}
                aria-label={lang === 'ar' ? 'المبلغ (ج.م)' : 'Amount (EGP)'}
                className={`font-num ${fieldCls}`}
                style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}
              />
              <select
                value={payMethod}
                onChange={(e) => setPayMethod(Number(e.target.value))}
                aria-label={pickLang(lang, 'طريقة الدفع', 'Payment method', 'Mode de paiement')}
                className={fieldCls}
                style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}
              >
                {Object.entries(PAYMENT_METHOD_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {lang === 'ar' ? v.ar : v.en}
                  </option>
                ))}
              </select>
              <input
                value={payRef}
                onChange={(e) => setPayRef(e.target.value)}
                placeholder={lang === 'ar' ? 'رقم مرجع (اختياري)' : 'Reference #'}
                aria-label={lang === 'ar' ? 'رقم مرجع (اختياري)' : 'Reference #'}
                className={fieldCls}
                style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}
              />
              <button
                type="button"
                disabled={!Number(payAmount) || recordPaymentMutation.isPending}
                onClick={() => recordPaymentMutation.mutate()}
                className="btn-coral inline-flex cursor-pointer items-center justify-center gap-1 rounded-xl py-2 text-xs font-bold disabled:opacity-50"
              >
                <Plus size={14} />
                {lang === 'ar' ? 'تسجيل دفعة' : 'Record'}
              </button>
            </div>
            {payMethod === PaymentMethod.Cheque && (
              <div className="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-[12rem_1fr]">
                <label className="flex flex-col gap-1 text-[11px] font-semibold" style={{ color: 'var(--ink-secondary)' }}>
                  {pickLang(lang, 'تاريخ استحقاق الشيك', 'Cheque due date', 'Échéance du chèque')}
                  <input type="date" value={payChequeDue} onChange={(e) => setPayChequeDue(e.target.value)} className={fieldCls} style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }} />
                </label>
                <label className="flex flex-col gap-1 text-[11px] font-semibold" style={{ color: 'var(--ink-secondary)' }}>
                  {pickLang(lang, 'البنك المسحوب عليه (اختياري)', 'Drawn on bank (optional)', 'Banque tirée (facultatif)')}
                  <input value={payChequeBank} maxLength={120} onChange={(e) => setPayChequeBank(e.target.value)} className={fieldCls} style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }} />
                </label>
                <p className="text-[11px] sm:col-span-2" style={{ color: 'var(--ink-muted)' }}>
                  {payChequeDue
                    ? pickLang(lang, 'الشيك هيفضل في "شيكات تحت التحصيل" لحد ما تعلّم إنه اتصرف أو ارتد.', 'The cheque waits in “cheques under collection” until you mark it cleared or bounced.', 'Le chèque reste « à l’encaissement » jusqu’à son encaissement ou rejet.')
                    : pickLang(lang, 'من غير تاريخ استحقاق، الشيك بيتسجل كأنه اتصرف في البنك على طول.', 'Without a due date the cheque counts as already in the bank.', 'Sans échéance, le chèque est considéré comme encaissé.')}
                </p>
              </div>
            )}
          </Card>

          <ChequesPanel lang={lang} blur={financeLocked} onToast={showToast} />

          <Card className="overflow-hidden">
            <table className="w-full text-start text-xs">
              <thead>
                <tr className="border-b" style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-2)' }}>
                  <th className="px-4 py-3 text-start">{lang === 'ar' ? 'الإيصال' : 'Receipt'}</th>
                  <th className="px-4 py-3 text-start">{lang === 'ar' ? 'الدكتور' : 'Doctor'}</th>
                  <th className="px-4 py-3 text-start">{lang === 'ar' ? 'الطريقة' : 'Method'}</th>
                  <th className="px-4 py-3 text-start">{lang === 'ar' ? 'التاريخ' : 'Date'}</th>
                  <th className="px-4 py-3 text-end">{lang === 'ar' ? 'المبلغ' : 'Amount'}</th>
                  <th className="px-4 py-3 text-end">{lang === 'ar' ? 'إجراء' : 'Action'}</th>
                </tr>
              </thead>
              <tbody>
                {(paymentsQuery.data?.items ?? []).map((p) => (
                  <tr key={p.id} className="border-b" style={{ borderColor: 'var(--border-hairline)', opacity: p.isReversed ? 0.55 : 1 }}>
                    <td className="px-4 py-3 font-mono-code font-bold">{p.receiptNumber}</td>
                    <td className="px-4 py-3 font-semibold">{lang === 'ar' ? p.doctorNameAr : p.doctorNameEn}</td>
                    <td className="px-4 py-3">{lang === 'ar' ? PAYMENT_METHOD_LABELS[p.method]?.ar : PAYMENT_METHOD_LABELS[p.method]?.en}</td>
                    <td className="px-4 py-3 font-num">{fmtDate(p.paymentDateUtc)}</td>
                    <td className={`px-4 py-3 text-end font-num font-bold ${financeLocked ? 'finance-blur' : ''}`}>{fmtMoney(p.amount, lang)}</td>
                    <td className="px-4 py-3 text-end">
                      {!p.isReversed && (
                        <button
                          type="button"
                          onClick={() => setReversingPayment(p)}
                          className="btn-surface inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1 text-[10px] font-semibold"
                        >
                          <ArrowCounterClockwise size={12} />
                          {lang === 'ar' ? 'عكس' : 'Reverse'}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        </div>
      )}

      {/* Tab 3: Expenses */}
      {tab === 'expenses' && (
        <div className="space-y-4">
          <Card className="p-4">
            <p className="mb-3 text-xs font-bold">{lang === 'ar' ? 'تسجيل مصروف جديد للمعمل' : 'Record New Lab Expense'}</p>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-6">
              <select value={expCat} onChange={(e) => setExpCat(Number(e.target.value))} aria-label={pickLang(lang, 'تصنيف المصروف', 'Expense category', 'Catégorie')} className={fieldCls} style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}>
                {Object.entries(EXPENSE_CATEGORY_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {lang === 'ar' ? v.ar : v.en}
                  </option>
                ))}
              </select>
              <input value={expVendor} onChange={(e) => setExpVendor(e.target.value)} placeholder={lang === 'ar' ? 'المورّد / الجهة' : 'Vendor'} aria-label={lang === 'ar' ? 'المورّد / الجهة' : 'Vendor'} className={fieldCls} style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }} />
              <input value={expDesc} onChange={(e) => setExpDesc(e.target.value)} placeholder={lang === 'ar' ? 'الوصف' : 'Description'} aria-label={lang === 'ar' ? 'الوصف' : 'Description'} className={fieldCls} style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }} />
              <input type="number" min={1} value={expAmt} onChange={(e) => setExpAmt(e.target.value)} placeholder={lang === 'ar' ? 'المبلغ (ج.م)' : 'Amount'} aria-label={lang === 'ar' ? 'المبلغ (ج.م)' : 'Amount'} className={`font-num ${fieldCls}`} style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }} />
              <select value={expMethod} onChange={(e) => setExpMethod(Number(e.target.value))} aria-label={pickLang(lang, 'طريقة الدفع', 'Payment method', 'Mode de paiement')} className={fieldCls} style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}>
                {Object.entries(PAYMENT_METHOD_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {lang === 'ar' ? v.ar : v.en}
                  </option>
                ))}
              </select>
              {activeCenters.length > 0 && (
                <select value={expCenter} onChange={(e) => setExpCenter(e.target.value)} aria-label={lang === 'ar' ? 'مركز التكلفة' : 'Cost center'} className={fieldCls} style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}>
                  <option value="">{lang === 'ar' ? 'من غير مركز تكلفة' : 'No cost center'}</option>
                  {activeCenters.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.code} · {c.name}
                    </option>
                  ))}
                </select>
              )}
              <button
                type="button"
                disabled={!expVendor.trim() || !Number(expAmt) || createExpenseMutation.isPending}
                onClick={() => createExpenseMutation.mutate()}
                className="btn-coral inline-flex cursor-pointer items-center justify-center gap-1 rounded-xl py-2 text-xs font-bold disabled:opacity-50"
              >
                <Plus size={14} />
                {lang === 'ar' ? 'حفظ' : 'Add'}
              </button>
            </div>
          </Card>

          <Card className="overflow-hidden">
            <table className="w-full text-start text-xs">
              <thead>
                <tr className="border-b" style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-2)' }}>
                  <th className="px-4 py-3 text-start">{lang === 'ar' ? 'التصنيف' : 'Category'}</th>
                  <th className="px-4 py-3 text-start">{lang === 'ar' ? 'المورّد' : 'Vendor'}</th>
                  <th className="px-4 py-3 text-start">{lang === 'ar' ? 'الوصف' : 'Description'}</th>
                  <th className="px-4 py-3 text-start">{lang === 'ar' ? 'التاريخ' : 'Date'}</th>
                  <th className="px-4 py-3 text-end">{lang === 'ar' ? 'المبلغ' : 'Amount'}</th>
                  <th className="px-4 py-3 text-end">{pickLang(lang, 'إجراء', 'Action', 'Action')}</th>
                </tr>
              </thead>
              <tbody>
                {(expensesQuery.data?.items ?? []).map((e) => (
                  <tr key={e.id} className="border-b" style={{ borderColor: 'var(--border-hairline)', opacity: e.isReversed ? 0.6 : 1 }}>
                    <td className="px-4 py-3 font-semibold">{lang === 'ar' ? EXPENSE_CATEGORY_LABELS[e.category]?.ar : EXPENSE_CATEGORY_LABELS[e.category]?.en}</td>
                    <td className="px-4 py-3">{e.vendorName}</td>
                    <td className="px-4 py-3">
                      {e.description}
                      {e.isReversed && e.reversalReason && (
                        <span className="block text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                          {pickLang(lang, 'السبب:', 'Reason:', 'Motif :')} {e.reversalReason}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 font-num">{fmtDate(e.expenseDateUtc)}</td>
                    <td className={`px-4 py-3 text-end font-num font-bold ${e.isReversed ? 'line-through' : ''} ${financeLocked ? 'finance-blur' : ''}`}>{fmtMoney(e.amount, lang)}</td>
                    <td className="px-4 py-3 text-end">
                      {e.isReversed ? (
                        <Badge tone="neutral">{pickLang(lang, 'ملغي', 'Reversed', 'Contrepassé')}</Badge>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setReversingExpense(e)}
                          className="btn-surface inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1 text-[10px] font-semibold"
                        >
                          <ArrowCounterClockwise size={12} />
                          {pickLang(lang, 'إلغاء بقيد عكسي', 'Reverse', 'Contrepasser')}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        </div>
      )}

      {/* Tab 4: Aging Receivables */}
      {tab === 'aging' && agingQuery.data && (
        <Card className="overflow-hidden">
          <div className="flex items-center justify-between border-b px-5 py-3.5" style={{ borderColor: 'var(--border-hairline)' }}>
            <h3 className="font-display text-sm font-bold">{lang === 'ar' ? 'تقرير أعمار مستحقات الدكاترة' : 'Doctor Aging Receivables'}</h3>
            <span className={`font-num text-sm font-bold ${financeLocked ? 'finance-blur' : ''}`} style={{ color: 'var(--brand-teal-ink)' }}>
              {fmtMoney(agingQuery.data.totalReceivables, lang)}
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-start text-xs">
              <thead>
                <tr className="border-b" style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-2)' }}>
                  <th className="px-4 py-2.5 text-start">{lang === 'ar' ? 'الدكتور' : 'Doctor'}</th>
                  <th className="px-4 py-2.5 text-end">{lang === 'ar' ? 'حالي' : 'Current'}</th>
                  <th className="px-4 py-2.5 text-end">1–30d</th>
                  <th className="px-4 py-2.5 text-end">31–60d</th>
                  <th className="px-4 py-2.5 text-end">61–90d</th>
                  <th className="px-4 py-2.5 text-end">90+d</th>
                  <th className="px-4 py-2.5 text-end">{lang === 'ar' ? 'الإجمالي' : 'Total'}</th>
                </tr>
              </thead>
              <tbody>
                {agingQuery.data.doctors.map((r) => (
                  <tr key={r.doctorId} className="border-b" style={{ borderColor: 'var(--border-hairline)' }}>
                    <td className="px-4 py-2.5 font-bold">{lang === 'ar' ? r.doctorNameAr : r.doctorNameEn}</td>
                    <td className={`px-4 py-2.5 text-end font-num ${financeLocked ? 'finance-blur' : ''}`}>{fmtMoney(r.current, lang)}</td>
                    <td className={`px-4 py-2.5 text-end font-num ${financeLocked ? 'finance-blur' : ''}`}>{fmtMoney(r.days1To30, lang)}</td>
                    <td className={`px-4 py-2.5 text-end font-num ${financeLocked ? 'finance-blur' : ''}`}>{fmtMoney(r.days31To60, lang)}</td>
                    <td className={`px-4 py-2.5 text-end font-num ${financeLocked ? 'finance-blur' : ''}`}>{fmtMoney(r.days61To90, lang)}</td>
                    <td className={`px-4 py-2.5 text-end font-num ${financeLocked ? 'finance-blur' : ''}`} style={{ color: r.over90Days > 0 ? 'var(--accent-coral-ink)' : undefined }}>{fmtMoney(r.over90Days, lang)}</td>
                    <td className={`px-4 py-2.5 text-end font-num font-bold ${financeLocked ? 'finance-blur' : ''}`}>{fmtMoney(r.totalBalance, lang)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Tab 5: Double-Entry Trial Balance */}
      {tab === 'trial' && trialQuery.data && (
        <Card className="overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b px-5 py-3.5" style={{ borderColor: 'var(--border-hairline)' }}>
            <h3 className="font-display text-sm font-bold">{lang === 'ar' ? 'ميزان المراجعة — القيد المزدوج (Double-Entry)' : 'Double-Entry Trial Balance'}</h3>
            <span
              className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold"
              style={{
                backgroundColor: trialQuery.data.isBalanced ? 'var(--semantic-success-bg)' : 'var(--bg-coral-tint)',
                color: trialQuery.data.isBalanced ? 'var(--semantic-success)' : 'var(--accent-coral-ink)',
              }}
            >
              <CheckCircle size={14} />
              {trialQuery.data.isBalanced
                ? lang === 'ar'
                  ? 'متوازن 100% (المدين = الدائن)'
                  : '100% Balanced (Debit == Credit)'
                : 'Unbalanced'}
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-start text-xs">
              <thead>
                <tr className="border-b" style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-2)' }}>
                  <th className="px-4 py-2.5 text-start">{lang === 'ar' ? 'الكود' : 'Code'}</th>
                  <th className="px-4 py-2.5 text-start">{lang === 'ar' ? 'اسم الحساب' : 'Account'}</th>
                  <th className="px-4 py-2.5 text-end">{lang === 'ar' ? 'مدين (Debit)' : 'Debit'}</th>
                  <th className="px-4 py-2.5 text-end">{lang === 'ar' ? 'دائن (Credit)' : 'Credit'}</th>
                  <th className="px-4 py-2.5 text-end">{lang === 'ar' ? 'الصافي' : 'Net'}</th>
                </tr>
              </thead>
              <tbody>
                {trialQuery.data.lines.map((l) => (
                  <tr key={l.code} className="border-b" style={{ borderColor: 'var(--border-hairline)' }}>
                    <td className="px-4 py-2.5 font-mono-code font-bold">{l.code}</td>
                    <td className="px-4 py-2.5 font-semibold">
                      <button
                        type="button"
                        onClick={() => setLedgerOf({ code: l.code, name: lang === 'ar' ? l.nameAr : l.nameEn })}
                        className="cursor-pointer text-start underline decoration-dotted underline-offset-4 hover:decoration-solid"
                      >
                        {lang === 'ar' ? l.nameAr : l.nameEn}
                      </button>
                    </td>
                    <td className={`px-4 py-2.5 text-end font-num ${financeLocked ? 'finance-blur' : ''}`}>{fmtMoney(l.totalDebit, lang)}</td>
                    <td className={`px-4 py-2.5 text-end font-num ${financeLocked ? 'finance-blur' : ''}`}>{fmtMoney(l.totalCredit, lang)}</td>
                    <td className={`px-4 py-2.5 text-end font-num font-bold ${financeLocked ? 'finance-blur' : ''}`}>{fmtMoney(l.netBalance, lang)}</td>
                  </tr>
                ))}
                <tr className="font-bold" style={{ backgroundColor: 'var(--bg-surface-2)' }}>
                  <td colSpan={2} className="px-4 py-3">{lang === 'ar' ? 'الإجمالي الكلي' : 'Totals'}</td>
                  <td className={`px-4 py-3 text-end font-num ${financeLocked ? 'finance-blur' : ''}`}>{fmtMoney(trialQuery.data.sumDebit, lang)}</td>
                  <td className={`px-4 py-3 text-end font-num ${financeLocked ? 'finance-blur' : ''}`}>{fmtMoney(trialQuery.data.sumCredit, lang)}</td>
                  <td className="px-4 py-3 text-end font-num">0.00</td>
                </tr>
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  )
}
