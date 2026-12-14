import {
  Bank,
  ChartLineUp,
  Coins,
  CreditCard,
  FileXls,
  Tag,
} from '../components/icons'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import {
  authedJson,
  downloadAuthedFile,
  type PlatformFinanceSummary,
} from '../api/client'
import { fmtDate, fmtMoney } from '../api/enums'
import { Card } from '../components/ui/Card'
import { PaymentReviewQueue } from '../components/PaymentReviewQueue'
import type { Lang } from '../i18n/translations'

/** Subscription payments that arrive on the platform's phone. */
const TRANSFER_METHODS = new Set(['InstaPay', 'Wallet'])

export function PlatformFinanceView({ lang, financeLocked = false }: { lang: Lang; financeLocked?: boolean }) {
  const [methodFilter, setMethodFilter] = useState('')
  const [searchTerm, setSearchTerm] = useState('')
  const [exporting, setExporting] = useState(false)

  const financeQuery = useQuery({
    queryKey: ['platform-finance', methodFilter],
    queryFn: () =>
      authedJson<PlatformFinanceSummary>(
        `/api/v1/platform/finance${methodFilter ? `?method=${encodeURIComponent(methodFilter)}` : ''}`,
      ),
  })

  const handleExport = async () => {
    setExporting(true)
    try {
      await downloadAuthedFile('/api/v1/platform/reports/collections-excel', `Denttag-Platform-Finance-${new Date().toISOString().slice(0, 10)}.xlsx`)
    } finally {
      setExporting(false)
    }
  }

  const f = financeQuery.data
  const transfers = (f?.methodBreakdown ?? []).filter((m) => TRANSFER_METHODS.has(m.method))
  const transferTotal = transfers.reduce((sum, m) => sum + m.totalEgp, 0)
  const transferCount = transfers.reduce((sum, m) => sum + m.count, 0)
  const chartData = (f?.monthlySeries ?? []).map((m) => ({
    name: lang === 'ar' ? m.labelAr : m.labelEn,
    cash: m.cashCollectedEgp,
    payments: m.paymentsCount,
  }))

  const filteredLedger = (f?.ledger ?? []).filter((row) => {
    if (!searchTerm.trim()) return true
    const q = searchTerm.trim().toLowerCase()
    return (
      row.labNameAr.toLowerCase().includes(q) ||
      row.referenceNumber.toLowerCase().includes(q) ||
      row.planNameAr.toLowerCase().includes(q) ||
      row.paymentMethod.toLowerCase().includes(q)
    )
  })

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-bold">
            {lang === 'ar' ? 'النظام المالي وتحصيلات المنصة (Platform Finance)' : 'Platform Finance & Revenue Ledger'}
          </h2>
          <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>
            {lang === 'ar'
              ? 'تأكيد تحويلات المعامل، ومتابعة كل الأموال الداخلة للمنصة حسب الباقة، وخصومات الأكواد'
              : 'Confirm lab transfers, and follow every payment by plan and promo discount'}
          </p>
        </div>
        <button
          type="button"
          disabled={exporting}
          onClick={() => void handleExport()}
          className="btn-coral inline-flex cursor-pointer items-center gap-1.5 rounded-2xl px-4 py-2 text-xs font-bold"
        >
          <FileXls size={16} />
          {exporting
            ? lang === 'ar' ? 'جاري التصدير...' : 'Exporting...'
            : lang === 'ar' ? 'تصدير التقرير المالي Excel' : 'Export Finance Excel'}
        </button>
      </div>

      {/* Transfers waiting for confirmation come first: a lab is waiting on each one */}
      <PaymentReviewQueue lang={lang} />

      {/* 4 Financial KPIs */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Card variant="hero" className="p-4">
          <div className="flex items-center justify-between text-xs text-white/75">
            <span>{lang === 'ar' ? 'إجمالي الداخل للمنصة (كلي)' : 'Total Platform Revenue'}</span>
            <Coins size={19} className="text-[#9FD0D3]" />
          </div>
          <p className="font-num mt-2 text-2xl font-bold text-white">{fmtMoney(f?.cashCollectedAllTimeEgp ?? 0, lang)}</p>
          <p className="mt-1 text-[11px] text-white/75">
            {lang === 'ar' ? `عدد العمليات المؤكدة: ${f?.confirmedPaymentsCount ?? 0}` : `${f?.confirmedPaymentsCount ?? 0} confirmed payments`}
          </p>
        </Card>

        <Card className="p-4">
          <div className="flex items-center justify-between text-xs" style={{ color: 'var(--ink-muted)' }}>
            <span>{lang === 'ar' ? 'تحصيل هذا الشهر / ربع سنوي' : 'This Month / Quarter'}</span>
            <ChartLineUp size={19} style={{ color: 'var(--semantic-success)' }} />
          </div>
          <p className="font-num mt-2 text-2xl font-bold" style={{ color: 'var(--semantic-success)' }}>
            {fmtMoney(f?.cashCollectedThisMonthEgp ?? 0, lang)}
          </p>
          <p className="mt-1 text-[11px]" style={{ color: 'var(--ink-muted)' }}>
            {lang === 'ar' ? 'آخر 3 شهور:' : 'Quarter:'}{' '}
            <strong className="font-num">{fmtMoney(f?.cashCollectedQuarterEgp ?? 0, lang)}</strong>
          </p>
        </Card>

        <Card className="p-4">
          <div className="flex items-center justify-between text-xs" style={{ color: 'var(--ink-muted)' }}>
            <span>{lang === 'ar' ? 'المحصّل بإنستا باي والمحافظ' : 'Collected by InstaPay & wallets'}</span>
            <CreditCard size={19} style={{ color: 'var(--brand-teal-ink)' }} />
          </div>
          <p className="font-num mt-2 text-2xl font-bold" style={{ color: 'var(--brand-teal-ink)' }}>
            {fmtMoney(transferTotal, lang)}
          </p>
          <p className="mt-1 text-[11px]" style={{ color: 'var(--ink-muted)' }}>
            {lang === 'ar' ? `${transferCount} تحويل اتأكد` : `${transferCount} confirmed transfers`}
          </p>
        </Card>

        <Card className="p-4">
          <div className="flex items-center justify-between text-xs" style={{ color: 'var(--ink-muted)' }}>
            <span>{lang === 'ar' ? 'MRR + إجمالي خصومات الكوبونات' : 'MRR & Promo Discounts'}</span>
            <Tag size={19} style={{ color: 'var(--brand-teal-ink)' }} />
          </div>
          <p className="font-num mt-2 text-2xl font-bold" style={{ color: 'var(--brand-teal-ink)' }}>
            {fmtMoney(f?.mrrEgp ?? 0, lang)}
          </p>
          <p className="mt-1 text-[11px]" style={{ color: 'var(--ink-muted)' }}>
            {lang === 'ar' ? 'إجمالي خصومات الكوبونات:' : 'Discounts:'}{' '}
            <strong className="font-num">{fmtMoney(f?.totalPromoDiscountsGivenEgp ?? 0, lang)}</strong>
          </p>
        </Card>
      </div>

      {/* Chart + Payment Methods Breakdown */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <Card className="p-4 sm:p-5 lg:col-span-8">
          <h3 className="font-display mb-3 text-sm font-bold">
            {lang === 'ar' ? 'تطور التحصيلات الشهرية للمنصة (ج.م)' : 'Monthly Platform Revenue Trend (EGP)'}
          </h3>
          <div className={`h-[230px] w-full ${financeLocked ? 'finance-blur' : ''}`} dir="ltr">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData} margin={{ top: 12, right: 20, left: 6, bottom: 0 }}>
                <defs>
                  <linearGradient id="platFinFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#3A7578" stopOpacity={0.38} />
                    <stop offset="95%" stopColor="#3A7578" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(118,171,174,0.16)" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: 'var(--ink-muted)' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: 'var(--ink-muted)' }} axisLine={false} tickLine={false} width={54} hide={financeLocked} />
                {!financeLocked && (
                  <Tooltip contentStyle={{ borderRadius: '14px', border: '1px solid var(--border-hairline)', backgroundColor: 'var(--bg-surface-solid)', fontSize: '12px' }} />
                )}
                <Area
                  type="monotone"
                  dataKey="cash"
                  name={lang === 'ar' ? 'التحصيل (ج.م)' : 'Collected (EGP)'}
                  stroke="#3A7578"
                  strokeWidth={2.6}
                  fill="url(#platFinFill)"
                  dot={{ r: 4, fill: '#3A7578', stroke: '#FFFFFF', strokeWidth: 2 }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="p-4 sm:p-5 lg:col-span-4 space-y-3">
          <h3 className="font-display flex items-center gap-1.5 text-sm font-bold">
            <CreditCard size={17} style={{ color: 'var(--brand-teal-ink)' }} />
            {lang === 'ar' ? 'التحصيل حسب وسيلة الدفع' : 'Revenue by Payment Method'}
          </h3>
          {(f?.methodBreakdown ?? []).length === 0 ? (
            <p className="py-8 text-center text-xs" style={{ color: 'var(--ink-muted)' }}>
              {lang === 'ar' ? 'لا توجد تحصيلات مؤكدة بعد.' : 'No confirmed payments yet.'}
            </p>
          ) : (
            <div className="space-y-2">
              {f!.methodBreakdown.map((m) => (
                <div
                  key={m.method}
                  className="flex items-center justify-between rounded-xl border px-3 py-2.5 text-xs"
                  style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}
                >
                  <div>
                    <p className="font-bold">{m.method}</p>
                    <p className="text-[10px]" style={{ color: 'var(--ink-muted)' }}>
                      {m.count} {lang === 'ar' ? 'عملية' : 'payments'}
                    </p>
                  </div>
                  <p className="font-num font-bold" style={{ color: 'var(--semantic-success)' }}>
                    {fmtMoney(m.totalEgp, lang)}
                  </p>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* Full Payments Ledger Table */}
      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b p-4" style={{ borderColor: 'var(--border-hairline)' }}>
          <h3 className="font-display flex items-center gap-1.5 text-sm font-bold">
            <Bank size={17} style={{ color: 'var(--brand-teal-ink)' }} />
            {lang === 'ar' ? `دفتر التحصيلات والمدفوعات المؤكدة (${filteredLedger.length})` : `Confirmed Collections Ledger (${filteredLedger.length})`}
          </h3>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={methodFilter}
              onChange={(e) => setMethodFilter(e.target.value)}
              className="rounded-xl border px-3 py-1.5 text-xs font-semibold"
              style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}
            >
              <option value="">{lang === 'ar' ? 'كل وسائل الدفع' : 'All Methods'}</option>
              <option value="InstaPay">{lang === 'ar' ? 'إنستا باي' : 'InstaPay'}</option>
              <option value="Wallet">{lang === 'ar' ? 'محفظة' : 'Wallet'}</option>
              <option value="Admin">Admin Activation</option>
            </select>
            <input
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder={lang === 'ar' ? 'بحث بالمعمل أو المرجع...' : 'Filter lab or ref...'}
              className="rounded-xl border px-3 py-1.5 text-xs"
              style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}
            />
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-start text-xs">
            <thead>
              <tr className="border-b" style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-2)' }}>
                <th className="px-4 py-2.5 text-start font-bold">{lang === 'ar' ? 'التاريخ' : 'Date'}</th>
                <th className="px-4 py-2.5 text-start font-bold">{lang === 'ar' ? 'المعمل' : 'Lab'}</th>
                <th className="px-4 py-2.5 text-start font-bold">{lang === 'ar' ? 'الباقة والفترة' : 'Plan & Period'}</th>
                <th className="px-4 py-2.5 text-start font-bold">{lang === 'ar' ? 'وسيلة الدفع والمرجع' : 'Method & Ref'}</th>
                <th className="px-4 py-2.5 text-end font-bold">{lang === 'ar' ? 'المبلغ' : 'Amount'}</th>
              </tr>
            </thead>
            <tbody>
              {filteredLedger.map((row) => (
                <tr key={row.id} className="border-b hover:bg-[var(--bg-surface-hover)]" style={{ borderColor: 'var(--border-hairline)' }}>
                  <td className="font-num whitespace-nowrap px-4 py-2.5 text-[11px]" style={{ color: 'var(--ink-muted)' }}>{fmtDate(row.paidAtUtc)}</td>
                  <td className="px-4 py-2.5 font-bold">{row.labNameAr}</td>
                  <td className="px-4 py-2.5">
                    <p className="font-semibold">{row.planNameAr}</p>
                    <p className="font-num text-[10px]" style={{ color: 'var(--ink-muted)' }}>
                      {fmtDate(row.periodStartsAtUtc)} → {fmtDate(row.periodEndsAtUtc)}
                    </p>
                  </td>
                  <td className="px-4 py-2.5">
                    <p className="font-semibold">{row.paymentMethod}</p>
                    <p dir="ltr" className="font-mono-code text-[10px]" style={{ color: 'var(--ink-muted)' }}>{row.referenceNumber}</p>
                  </td>
                  <td className="font-num px-4 py-2.5 text-end font-bold" style={{ color: 'var(--semantic-success)' }}>
                    {fmtMoney(row.amountEgp, lang)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  )
}
