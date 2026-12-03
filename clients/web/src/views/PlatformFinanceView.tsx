import {
  Bank,
  ChartLineUp,
  CheckCircle,
  Coins,
  CreditCard,
  FileXls,
  FloppyDisk,
  Receipt,
  Tag,
  Wallet,
} from '@phosphor-icons/react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import {
  authedJson,
  downloadAuthedFile,
  type PlatformFinanceSummary,
  type PlatformPaymentConfig,
} from '../api/client'
import { fmtDate, fmtMoney } from '../api/enums'
import { SpotlightCard } from '../components/SpotlightCard'
import type { Lang } from '../i18n/translations'

export function PlatformFinanceView({ lang, financeLocked = false }: { lang: Lang; financeLocked?: boolean }) {
  const queryClient = useQueryClient()
  const [methodFilter, setMethodFilter] = useState('')
  const [searchTerm, setSearchTerm] = useState('')
  const [toast, setToast] = useState<string | null>(null)
  const [exporting, setExporting] = useState(false)

  // Editable Company Payment Channels state
  const [companyNameAr, setCompanyNameAr] = useState('')
  const [instaPayHandle, setInstaPayHandle] = useState('')
  const [instaPayAccountName, setInstaPayAccountName] = useState('')
  const [vodafoneCashNumber, setVodafoneCashNumber] = useState('')
  const [bankName, setBankName] = useState('')
  const [bankAccountNumber, setBankAccountNumber] = useState('')
  const [bankIban, setBankIban] = useState('')
  const [confirmationSlaAr, setConfirmationSlaAr] = useState('')
  const [supportWhatsApp, setSupportWhatsApp] = useState('')

  const financeQuery = useQuery({
    queryKey: ['platform-finance', methodFilter],
    queryFn: () =>
      authedJson<PlatformFinanceSummary>(
        `/api/v1/platform/finance${methodFilter ? `?method=${encodeURIComponent(methodFilter)}` : ''}`,
      ),
  })

  const configQuery = useQuery({
    queryKey: ['platform-payment-config'],
    queryFn: () => authedJson<PlatformPaymentConfig>('/api/v1/platform/payment-config'),
  })

  useEffect(() => {
    const c = configQuery.data
    if (!c) return
    setCompanyNameAr(c.companyNameAr)
    setInstaPayHandle(c.instaPayHandle)
    setInstaPayAccountName(c.instaPayAccountName)
    setVodafoneCashNumber(c.vodafoneCashNumber)
    setBankName(c.bankName)
    setBankAccountNumber(c.bankAccountNumber)
    setBankIban(c.bankIban)
    setConfirmationSlaAr(c.confirmationSlaAr)
    setSupportWhatsApp(c.supportWhatsApp)
  }, [configQuery.data])

  const saveConfigMutation = useMutation({
    mutationFn: () =>
      authedJson<PlatformPaymentConfig>('/api/v1/platform/payment-config', {
        method: 'PUT',
        body: JSON.stringify({
          companyNameAr,
          instaPayHandle,
          instaPayAccountName,
          vodafoneCashNumber,
          bankName,
          bankAccountNumber,
          bankIban,
          confirmationSlaAr,
          supportWhatsApp,
        }),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['platform-payment-config'] })
      setToast(
        lang === 'ar'
          ? 'تم حفظ بيانات التحويل للشركة (إنستاباي والمحفظة والبنك) وظهرت فوراً لجميع المعامل!'
          : 'Company payment channels updated and live for all labs!',
      )
      setTimeout(() => setToast(null), 4500)
    },
  })

  const handleExport = async () => {
    setExporting(true)
    try {
      await downloadAuthedFile('/api/v1/platform/reports/collections-excel', `DentERP-Platform-Finance-${new Date().toISOString().slice(0, 10)}.xlsx`)
    } finally {
      setExporting(false)
    }
  }

  const f = financeQuery.data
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

  const inputCls =
    'w-full rounded-xl border px-3 py-2 text-xs outline-none transition focus:border-[var(--brand-teal)]'

  return (
    <div className="space-y-4">
      {toast && (
        <div
          className="rounded-2xl border px-4 py-2.5 text-xs font-semibold"
          style={{ backgroundColor: 'var(--bg-teal-tint)', borderColor: 'var(--brand-teal)', color: 'var(--brand-teal-ink)' }}
        >
          <CheckCircle weight="fill" size={15} className="inline me-1.5" />
          {toast}
        </div>
      )}

      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-bold">
            {lang === 'ar' ? 'النظام المالي وتحصيلات المنصة (Platform Finance)' : 'Platform Finance & Revenue Ledger'}
          </h2>
          <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>
            {lang === 'ar'
              ? 'متابعة كل الأموال الداخلة للمنصة، التحصيلات حسب وسيلة الدفع والباقة، وتعديل أرقام إنستاباي والمحفظة للشركة'
              : 'Full incoming revenue ledger, payment method breakdown, promo discounts, and company payment accounts'}
          </p>
        </div>
        <button
          type="button"
          disabled={exporting}
          onClick={() => void handleExport()}
          className="btn-coral inline-flex cursor-pointer items-center gap-1.5 rounded-2xl px-4 py-2 text-xs font-bold"
        >
          <FileXls weight="bold" size={16} />
          {exporting
            ? lang === 'ar' ? 'جاري التصدير...' : 'Exporting...'
            : lang === 'ar' ? 'تصدير التقرير المالي Excel' : 'Export Finance Excel'}
        </button>
      </div>

      {/* 4 Financial KPIs */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <SpotlightCard variant="hero" className="p-4">
          <div className="flex items-center justify-between text-xs text-white/75">
            <span>{lang === 'ar' ? 'إجمالي الداخل للمنصة (كلي)' : 'Total Platform Revenue'}</span>
            <Coins weight="duotone" size={19} className="text-[#9FD0D3]" />
          </div>
          <p className="font-num mt-2 text-2xl font-bold text-white">{fmtMoney(f?.cashCollectedAllTimeEgp ?? 0, lang)}</p>
          <p className="mt-1 text-[11px] text-white/75">
            {lang === 'ar' ? `عدد العمليات المؤكدة: ${f?.confirmedPaymentsCount ?? 0}` : `${f?.confirmedPaymentsCount ?? 0} confirmed payments`}
          </p>
        </SpotlightCard>

        <SpotlightCard className="p-4">
          <div className="flex items-center justify-between text-xs" style={{ color: 'var(--ink-muted)' }}>
            <span>{lang === 'ar' ? 'تحصيل هذا الشهر / ربع سنوي' : 'This Month / Quarter'}</span>
            <ChartLineUp weight="duotone" size={19} style={{ color: 'var(--semantic-success)' }} />
          </div>
          <p className="font-num mt-2 text-2xl font-bold" style={{ color: 'var(--semantic-success)' }}>
            {fmtMoney(f?.cashCollectedThisMonthEgp ?? 0, lang)}
          </p>
          <p className="mt-1 text-[11px]" style={{ color: 'var(--ink-muted)' }}>
            {lang === 'ar' ? 'آخر 3 شهور:' : 'Quarter:'}{' '}
            <strong className="font-num">{fmtMoney(f?.cashCollectedQuarterEgp ?? 0, lang)}</strong>
          </p>
        </SpotlightCard>

        <SpotlightCard className="p-4">
          <div className="flex items-center justify-between text-xs" style={{ color: 'var(--ink-muted)' }}>
            <span>{lang === 'ar' ? 'تحويلات بانتظار الاعتماد' : 'Pending Receipts'}</span>
            <Receipt weight="duotone" size={19} style={{ color: 'var(--accent-coral)' }} />
          </div>
          <p className="font-num mt-2 text-2xl font-bold" style={{ color: 'var(--accent-coral)' }}>
            {fmtMoney(f?.pendingReceiptsAmountEgp ?? 0, lang)}
          </p>
          <p className="mt-1 text-[11px]" style={{ color: 'var(--ink-muted)' }}>
            {f?.pendingReceiptsCount ?? 0} {lang === 'ar' ? 'إيصال معلّق' : 'pending receipts'}
          </p>
        </SpotlightCard>

        <SpotlightCard className="p-4">
          <div className="flex items-center justify-between text-xs" style={{ color: 'var(--ink-muted)' }}>
            <span>{lang === 'ar' ? 'MRR + إجمالي خصومات الكوبونات' : 'MRR & Promo Discounts'}</span>
            <Tag weight="duotone" size={19} style={{ color: 'var(--brand-teal-ink)' }} />
          </div>
          <p className="font-num mt-2 text-2xl font-bold" style={{ color: 'var(--brand-teal-ink)' }}>
            {fmtMoney(f?.mrrEgp ?? 0, lang)}
          </p>
          <p className="mt-1 text-[11px]" style={{ color: 'var(--ink-muted)' }}>
            {lang === 'ar' ? 'إجمالي خصومات الكوبونات:' : 'Discounts:'}{' '}
            <strong className="font-num">{fmtMoney(f?.totalPromoDiscountsGivenEgp ?? 0, lang)}</strong>
          </p>
        </SpotlightCard>
      </div>

      {/* Chart + Payment Methods Breakdown */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <SpotlightCard interactive={false} className="p-4 sm:p-5 lg:col-span-8">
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
        </SpotlightCard>

        <SpotlightCard interactive={false} className="p-4 sm:p-5 lg:col-span-4 space-y-3">
          <h3 className="font-display flex items-center gap-1.5 text-sm font-bold">
            <CreditCard weight="duotone" size={17} style={{ color: 'var(--brand-teal-ink)' }} />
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
        </SpotlightCard>
      </div>

      {/* Company Payment Accounts Settings (Shown to all Labs on Renew!) */}
      <SpotlightCard interactive={false} className="p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Wallet weight="duotone" size={20} style={{ color: 'var(--brand-teal-ink)' }} />
            <div>
              <h3 className="font-display text-sm font-bold">
                {lang === 'ar' ? 'حسابات استلام الاشتراكات للشركة (تظهر لجميع المعامل عند التجديد)' : 'Company Payment Channels (Shown to Labs)'}
              </h3>
              <p className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                {lang === 'ar'
                  ? 'ضع رقم إنستاباي وفودافون كاش والحساب البنكي الخاص بشركتك ليقوم العملاء بالتحويل عليها ورفع الإيصال'
                  : 'Configure official InstaPay, Vodafone Cash, and Bank transfer accounts displayed to labs'}
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 text-xs">
          <div>
            <label className="mb-1 block text-[11px] font-semibold">{lang === 'ar' ? 'اسم الشركة المستلمة' : 'Company Name'}</label>
            <input value={companyNameAr} onChange={(e) => setCompanyNameAr(e.target.value)} className={inputCls} style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }} />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold">{lang === 'ar' ? 'حساب إنستاباي (InstaPay Handle)' : 'InstaPay Handle'}</label>
            <input dir="ltr" value={instaPayHandle} onChange={(e) => setInstaPayHandle(e.target.value)} placeholder="denterp@instapay" className={inputCls} style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }} />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold">{lang === 'ar' ? 'الاسم الظاهر في إنستاباي' : 'InstaPay Account Name'}</label>
            <input value={instaPayAccountName} onChange={(e) => setInstaPayAccountName(e.target.value)} className={inputCls} style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }} />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold">{lang === 'ar' ? 'رقم فودافون كاش / المحفظة' : 'Vodafone Cash Number'}</label>
            <input dir="ltr" value={vodafoneCashNumber} onChange={(e) => setVodafoneCashNumber(e.target.value)} placeholder="010..." className={inputCls} style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }} />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold">{lang === 'ar' ? 'اسم البنك ورقم الحساب' : 'Bank Name & Account'}</label>
            <div className="grid grid-cols-2 gap-1.5">
              <input value={bankName} onChange={(e) => setBankName(e.target.value)} placeholder="CIB" className={inputCls} style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }} />
              <input dir="ltr" value={bankAccountNumber} onChange={(e) => setBankAccountNumber(e.target.value)} placeholder="Account #" className={inputCls} style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }} />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold">{lang === 'ar' ? 'رقم الـ IBAN وواتساب الدعم' : 'Bank IBAN & WhatsApp'}</label>
            <div className="grid grid-cols-2 gap-1.5">
              <input dir="ltr" value={bankIban} onChange={(e) => setBankIban(e.target.value)} placeholder="EG..." className={inputCls} style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }} />
              <input dir="ltr" value={supportWhatsApp} onChange={(e) => setSupportWhatsApp(e.target.value)} placeholder="WhatsApp" className={inputCls} style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }} />
            </div>
          </div>
          <div className="sm:col-span-2 lg:col-span-3">
            <label className="mb-1 block text-[11px] font-semibold">{lang === 'ar' ? 'رسالة مدة تأكيد الدفع للعملاء' : 'Payment Confirmation SLA Notice'}</label>
            <input value={confirmationSlaAr} onChange={(e) => setConfirmationSlaAr(e.target.value)} className={inputCls} style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }} />
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="button"
            disabled={saveConfigMutation.isPending}
            onClick={() => saveConfigMutation.mutate()}
            className="btn-coral inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold"
          >
            <FloppyDisk weight="bold" size={15} />
            {lang === 'ar' ? 'حفظ بيانات التحويل للشركة' : 'Save Company Payment Channels'}
          </button>
        </div>
      </SpotlightCard>

      {/* Full Payments Ledger Table */}
      <SpotlightCard interactive={false} className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b p-4" style={{ borderColor: 'var(--border-hairline)' }}>
          <h3 className="font-display flex items-center gap-1.5 text-sm font-bold">
            <Bank weight="duotone" size={17} style={{ color: 'var(--brand-teal-ink)' }} />
            {lang === 'ar' ? `دفتر التحصيلات والمدفوعات المؤكدة (${filteredLedger.length})` : `Confirmed Collections Ledger (${filteredLedger.length})`}
          </h3>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={methodFilter}
              onChange={(e) => setMethodFilter(e.target.value)}
              className="rounded-xl border px-3 py-1.5 text-xs font-semibold outline-none"
              style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}
            >
              <option value="">{lang === 'ar' ? 'كل وسائل الدفع' : 'All Methods'}</option>
              <option value="InstaPay">InstaPay</option>
              <option value="Vodafone">Vodafone Cash</option>
              <option value="Bank">Bank Transfer</option>
              <option value="Card">Card</option>
              <option value="Admin">Admin Activation</option>
            </select>
            <input
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder={lang === 'ar' ? 'بحث بالمعمل أو المرجع...' : 'Filter lab or ref...'}
              className="rounded-xl border px-3 py-1.5 text-xs outline-none"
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
      </SpotlightCard>
    </div>
  )
}
