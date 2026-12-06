import {
  ArrowCounterClockwise,
  ChartBar,
  CheckCircle,
  ClockCountdown,
  CurrencyDollar,
  FileXls,
  Plus,
  Scales,
  Trash,
  Wallet,
} from '@phosphor-icons/react'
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
} from '../api/enums'
import { SpotlightCard } from '../components/SpotlightCard'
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
}

export function AccountingView({ lang, financeLocked }: AccountingViewProps) {
  const queryClient = useQueryClient()
  const [tab, setTab] = useState<'pnl' | 'payments' | 'expenses' | 'aging' | 'trial'>('pnl')
  const [toast, setToast] = useState<string | null>(null)

  // New Payment state
  const [payDocId, setPayDocId] = useState('')
  const [payAmount, setPayAmount] = useState('')
  const [payMethod, setPayMethod] = useState<number>(PaymentMethod.Cash)
  const [payRef, setPayRef] = useState('')

  // New Expense state
  const [expCat, setExpCat] = useState<number>(ExpenseCategory.Materials)
  const [expVendor, setExpVendor] = useState('')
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
        }),
      }),
    onSuccess: () => {
      setPayAmount('')
      setPayRef('')
      invalidate()
      showToast(lang === 'ar' ? 'تم تسجيل التحصيل وتوزيعه تلقائياً (FIFO).' : 'Payment recorded & auto-allocated (FIFO).')
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Error'),
  })

  const reversePaymentMutation = useMutation({
    mutationFn: (id: string) => authedJson(`/api/v1/payments/${id}/reverse`, { method: 'POST' }),
    onSuccess: () => {
      invalidate()
      showToast(lang === 'ar' ? 'تم عكس الدفعة والقيد المحاسبي.' : 'Payment reversed.')
    },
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
        }),
      }),
    onSuccess: () => {
      setExpVendor('')
      setExpDesc('')
      setExpAmt('')
      invalidate()
      showToast(lang === 'ar' ? 'تم تسجيل المصروف وترحيله في دفتر الأستاذ.' : 'Expense posted to general ledger.')
    },
  })

  const deleteExpenseMutation = useMutation({
    mutationFn: (id: string) => authedJson(`/api/v1/expenses/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      invalidate()
      showToast(lang === 'ar' ? 'تم حذف المصروف وعكس القيد.' : 'Expense removed & reversed.')
    },
  })

  const pnl = pnlQuery.data
  const fieldCls = 'rounded-xl border px-3 py-2 text-xs outline-none focus:border-[var(--brand-teal)]'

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
            ['payments', CurrencyDollar, lang === 'ar' ? 'التحصيلات والمدفوعات' : 'Payments (FIFO)'],
            ['expenses', Wallet, lang === 'ar' ? 'مصروفات المعمل' : 'Lab Expenses'],
            ['aging', ClockCountdown, lang === 'ar' ? 'أعمار الديون' : 'Aging Receivables'],
            ['trial', Scales, lang === 'ar' ? 'ميزان المراجعة (القيد المزدوج)' : 'Trial Balance'],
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
            <Icon weight="duotone" size={16} />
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
          <FileXls weight="duotone" size={16} />
          {lang === 'ar' ? 'تصدير المحاسبة والأرباح Excel' : 'Export Accounting Excel'}
        </button>
      </div>

      {/* Tab 1: Profit & Loss */}
      {tab === 'pnl' && pnl && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <SpotlightCard variant="hero" tilt3d className="p-5">
              <p className="text-xs text-white/70">{lang === 'ar' ? 'صافي الإيرادات' : 'Net Revenue'}</p>
              <p className={`font-num mt-2 text-2xl font-bold ${financeLocked ? 'finance-blur' : ''}`}>
                {fmtMoney(pnl.netRevenue, lang)}
              </p>
              <p className="mt-1 text-[11px] text-white/60">
                {lang === 'ar' ? `تحصيل نقدي: ${financeLocked ? '•••' : fmtMoney(pnl.collectedCash, lang)}` : `Cash collected: ${financeLocked ? '•••' : fmtMoney(pnl.collectedCash, lang)}`}
              </p>
            </SpotlightCard>
            <SpotlightCard tilt3d className="p-5">
              <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>{lang === 'ar' ? 'مصروفات الخامات' : 'Lab Materials'}</p>
              <p className={`font-num mt-2 text-2xl font-bold ${financeLocked ? 'finance-blur' : ''}`}>{fmtMoney(pnl.materialsExpense, lang)}</p>
            </SpotlightCard>
            <SpotlightCard tilt3d className="p-5">
              <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>{lang === 'ar' ? 'إجمالي المصروفات' : 'Total Expenses'}</p>
              <p className={`font-num mt-2 text-2xl font-bold ${financeLocked ? 'finance-blur' : ''}`} style={{ color: 'var(--accent-coral-ink)' }}>
                {fmtMoney(pnl.totalExpenses, lang)}
              </p>
            </SpotlightCard>
            <SpotlightCard tilt3d className="p-5">
              <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>{lang === 'ar' ? 'صافي الربح الفعلي' : 'Net Profit'}</p>
              <p className={`font-num mt-2 text-2xl font-bold ${financeLocked ? 'finance-blur' : ''}`} style={{ color: pnl.netProfit >= 0 ? 'var(--semantic-success)' : 'var(--accent-coral-ink)' }}>
                {fmtMoney(pnl.netProfit, lang)}
              </p>
            </SpotlightCard>
          </div>

          <SpotlightCard interactive={false} className="p-5 space-y-2.5 text-xs">
            <h3 className="font-display text-base font-bold">{lang === 'ar' ? 'قائمة الدخل التفصيلية' : 'Income Statement Breakdown'}</h3>
            {[
              [lang === 'ar' ? 'إجمالي إيرادات التركيبات (4100)' : 'Gross Prosthetic Revenue (4100)', pnl.grossRevenue],
              [lang === 'ar' ? 'خصومات الدكاترة (4200)' : 'Sales Discounts (4200)', -pnl.salesDiscounts],
              [lang === 'ar' ? 'صافي الإيرادات' : 'Net Revenue', pnl.netRevenue],
              [lang === 'ar' ? 'خامات ومواد المعمل (5100)' : 'Materials Expense (5100)', -pnl.materialsExpense],
              [lang === 'ar' ? 'رواتب وعمولات الفنيين (5200)' : 'Technician Wages (5200)', -pnl.technicianWages],
              [lang === 'ar' ? 'مصروفات تشغيلية أخرى (5300)' : 'Operating Expenses (5300)', -pnl.operatingExpenses],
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
          </SpotlightCard>
        </div>
      )}

      {/* Tab 2: Payments */}
      {tab === 'payments' && (
        <div className="space-y-4">
          <SpotlightCard interactive={false} className="p-4">
            <p className="mb-3 text-xs font-bold">{lang === 'ar' ? 'تسجيل تحصيل جديد (توزيع FIFO تلقائي على أقدم الفواتير)' : 'Record New Payment (FIFO Auto-Allocation)'}</p>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-5">
              <select
                value={payDocId || doctorsQuery.data?.items[0]?.id || ''}
                onChange={(e) => setPayDocId(e.target.value)}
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
                className={`font-num ${fieldCls}`}
                style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}
              />
              <select
                value={payMethod}
                onChange={(e) => setPayMethod(Number(e.target.value))}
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
                className={fieldCls}
                style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}
              />
              <button
                type="button"
                disabled={!Number(payAmount) || recordPaymentMutation.isPending}
                onClick={() => recordPaymentMutation.mutate()}
                className="btn-coral inline-flex cursor-pointer items-center justify-center gap-1 rounded-xl py-2 text-xs font-bold disabled:opacity-50"
              >
                <Plus weight="bold" size={14} />
                {lang === 'ar' ? 'تسجيل دفعة' : 'Record'}
              </button>
            </div>
          </SpotlightCard>

          <SpotlightCard interactive={false} className="overflow-hidden">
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
                          onClick={() => reversePaymentMutation.mutate(p.id)}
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
          </SpotlightCard>
        </div>
      )}

      {/* Tab 3: Expenses */}
      {tab === 'expenses' && (
        <div className="space-y-4">
          <SpotlightCard interactive={false} className="p-4">
            <p className="mb-3 text-xs font-bold">{lang === 'ar' ? 'تسجيل مصروف جديد للمعمل' : 'Record New Lab Expense'}</p>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-6">
              <select value={expCat} onChange={(e) => setExpCat(Number(e.target.value))} className={fieldCls} style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}>
                {Object.entries(EXPENSE_CATEGORY_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {lang === 'ar' ? v.ar : v.en}
                  </option>
                ))}
              </select>
              <input value={expVendor} onChange={(e) => setExpVendor(e.target.value)} placeholder={lang === 'ar' ? 'المورّد / الجهة' : 'Vendor'} className={fieldCls} style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }} />
              <input value={expDesc} onChange={(e) => setExpDesc(e.target.value)} placeholder={lang === 'ar' ? 'الوصف' : 'Description'} className={fieldCls} style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }} />
              <input type="number" min={1} value={expAmt} onChange={(e) => setExpAmt(e.target.value)} placeholder={lang === 'ar' ? 'المبلغ (ج.م)' : 'Amount'} className={`font-num ${fieldCls}`} style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }} />
              <select value={expMethod} onChange={(e) => setExpMethod(Number(e.target.value))} className={fieldCls} style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}>
                {Object.entries(PAYMENT_METHOD_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {lang === 'ar' ? v.ar : v.en}
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={!expVendor.trim() || !Number(expAmt) || createExpenseMutation.isPending}
                onClick={() => createExpenseMutation.mutate()}
                className="btn-coral inline-flex cursor-pointer items-center justify-center gap-1 rounded-xl py-2 text-xs font-bold disabled:opacity-50"
              >
                <Plus weight="bold" size={14} />
                {lang === 'ar' ? 'حفظ' : 'Add'}
              </button>
            </div>
          </SpotlightCard>

          <SpotlightCard interactive={false} className="overflow-hidden">
            <table className="w-full text-start text-xs">
              <thead>
                <tr className="border-b" style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-2)' }}>
                  <th className="px-4 py-3 text-start">{lang === 'ar' ? 'التصنيف' : 'Category'}</th>
                  <th className="px-4 py-3 text-start">{lang === 'ar' ? 'المورّد' : 'Vendor'}</th>
                  <th className="px-4 py-3 text-start">{lang === 'ar' ? 'الوصف' : 'Description'}</th>
                  <th className="px-4 py-3 text-start">{lang === 'ar' ? 'التاريخ' : 'Date'}</th>
                  <th className="px-4 py-3 text-end">{lang === 'ar' ? 'المبلغ' : 'Amount'}</th>
                  <th className="px-4 py-3 text-end">{lang === 'ar' ? 'حذف' : 'Del'}</th>
                </tr>
              </thead>
              <tbody>
                {(expensesQuery.data?.items ?? []).map((e) => (
                  <tr key={e.id} className="border-b" style={{ borderColor: 'var(--border-hairline)' }}>
                    <td className="px-4 py-3 font-semibold">{lang === 'ar' ? EXPENSE_CATEGORY_LABELS[e.category]?.ar : EXPENSE_CATEGORY_LABELS[e.category]?.en}</td>
                    <td className="px-4 py-3">{e.vendorName}</td>
                    <td className="px-4 py-3">{e.description}</td>
                    <td className="px-4 py-3 font-num">{fmtDate(e.expenseDateUtc)}</td>
                    <td className={`px-4 py-3 text-end font-num font-bold ${financeLocked ? 'finance-blur' : ''}`}>{fmtMoney(e.amount, lang)}</td>
                    <td className="px-4 py-3 text-end">
                      <button type="button" onClick={() => deleteExpenseMutation.mutate(e.id)} className="btn-surface inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg" style={{ color: 'var(--accent-coral-ink)' }}>
                        <Trash weight="duotone" size={14} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </SpotlightCard>
        </div>
      )}

      {/* Tab 4: Aging Receivables */}
      {tab === 'aging' && agingQuery.data && (
        <SpotlightCard interactive={false} className="overflow-hidden">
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
        </SpotlightCard>
      )}

      {/* Tab 5: Double-Entry Trial Balance */}
      {tab === 'trial' && trialQuery.data && (
        <SpotlightCard interactive={false} className="overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b px-5 py-3.5" style={{ borderColor: 'var(--border-hairline)' }}>
            <h3 className="font-display text-sm font-bold">{lang === 'ar' ? 'ميزان المراجعة — القيد المزدوج (Double-Entry)' : 'Double-Entry Trial Balance'}</h3>
            <span
              className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold"
              style={{
                backgroundColor: trialQuery.data.isBalanced ? 'var(--semantic-success-bg)' : 'var(--bg-coral-tint)',
                color: trialQuery.data.isBalanced ? 'var(--semantic-success)' : 'var(--accent-coral-ink)',
              }}
            >
              <CheckCircle weight="fill" size={14} />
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
                    <td className="px-4 py-2.5 font-semibold">{lang === 'ar' ? l.nameAr : l.nameEn}</td>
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
        </SpotlightCard>
      )}
    </div>
  )
}
