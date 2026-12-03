import {
  ArrowUpRight,
  Buildings,
  ChartLineUp,
  Coins,
  Database,
  FileXls,
  Headset,
  Receipt,
  ShieldWarning,
  TrendUp,
  WarningCircle,
} from '@phosphor-icons/react'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { authedJson, downloadAuthedFile, type CeoDashboardData } from '../api/client'
import { fmtBytes, fmtDate, fmtMoney } from '../api/enums'
import { SpotlightCard } from '../components/SpotlightCard'
import { TenantProfile360Drawer } from '../components/TenantProfile360Drawer'
import { useAuth } from '../context/AuthContext'
import type { Lang, NavKey } from '../i18n/translations'

interface CeoDashboardViewProps {
  lang: Lang
  financeLocked?: boolean
  onNavigate: (nav: NavKey) => void
}

export function CeoDashboardView({ lang, financeLocked = false, onNavigate }: CeoDashboardViewProps) {
  const { user } = useAuth()
  const [selectedTenantId, setSelectedTenantId] = useState<string | null>(null)
  const [exporting, setExporting] = useState(false)

  const perms = user?.platformPermissions
  const canManageTenants = Boolean(perms?.canManageTenants || user?.role === 'PlatformAdmin')
  const canExport = Boolean(perms?.canExportReports || user?.role === 'PlatformAdmin')

  const dashQuery = useQuery({
    queryKey: ['ceo-dashboard'],
    queryFn: () => authedJson<CeoDashboardData>('/api/v1/platform/ceo-dashboard'),
    refetchInterval: 60_000,
  })

  const handleExportExcel = async () => {
    setExporting(true)
    try {
      await downloadAuthedFile('/api/v1/platform/reports/collections-excel', `DentERP-Collections-${new Date().toISOString().slice(0, 10)}.xlsx`)
    } finally {
      setExporting(false)
    }
  }

  const d = dashQuery.data

  if (dashQuery.isLoading) {
    return (
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {[1, 2, 3, 4, 5, 6].map((n) => (
          <div key={n} className="bento-card h-28 animate-pulse p-4" />
        ))}
      </div>
    )
  }

  if (dashQuery.isError || !d) {
    return (
      <SpotlightCard interactive={false} className="p-6 text-center text-xs" >
        <p style={{ color: 'var(--accent-coral-ink)' }}>
          {lang === 'ar' ? 'تعذر تحميل لوحة الـ CEO — تأكد من صلاحية الوصول.' : 'Unable to load CEO Dashboard.'}
        </p>
      </SpotlightCard>
    )
  }

  const chartData = d.monthlySeries.map((m) => ({
    name: lang === 'ar' ? m.labelAr : m.labelEn,
    cash: m.cashCollectedEgp,
    labs: m.newLabsCount,
    payments: m.paymentsCount,
  }))

  return (
    <div className="space-y-4">
      {/* Executive Header Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-bold sm:text-xl">
            {lang === 'ar' ? 'مركز قيادة صاحب المشروع (CEO Control Center)' : 'CEO Executive Control Center'}
          </h2>
          <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>
            {lang === 'ar'
              ? 'ملخص مباشر للإيرادات المتكررة (MRR)، التحصيل النقدي، المعامل المعرضة للخطر، والرقابة الأمنية'
              : 'Live MRR, cash collections, conversion & churn metrics, at-risk labs radar, and audit alerts'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {d.pendingReceiptsCount > 0 && (
            <button
              type="button"
              onClick={() => onNavigate('platform-receipts')}
              className="btn-coral inline-flex cursor-pointer items-center gap-1.5 rounded-2xl px-3.5 py-2 text-xs font-bold"
            >
              <Receipt weight="bold" size={15} />
              {lang === 'ar'
                ? `${d.pendingReceiptsCount} إيصال بانتظار المراجعة`
                : `${d.pendingReceiptsCount} Pending Receipt(s)`}
            </button>
          )}
          {d.pendingGraceRequestsCount > 0 && (
            <button
              type="button"
              onClick={() => onNavigate('platform-grace')}
              className="btn-surface inline-flex cursor-pointer items-center gap-1.5 rounded-2xl px-3.5 py-2 text-xs font-bold"
              style={{ color: 'var(--semantic-warning)' }}
            >
              <Headset weight="duotone" size={15} />
              {lang === 'ar' ? `${d.pendingGraceRequestsCount} طلب مهلة` : `${d.pendingGraceRequestsCount} Grace`}
            </button>
          )}
          {canExport && (
            <button
              type="button"
              disabled={exporting}
              onClick={() => void handleExportExcel()}
              className="btn-surface inline-flex cursor-pointer items-center gap-1.5 rounded-2xl px-3.5 py-2 text-xs font-bold"
              style={{ color: 'var(--semantic-success)' }}
            >
              <FileXls weight="duotone" size={16} />
              {exporting
                ? lang === 'ar'
                  ? 'جاري التصدير...'
                  : 'Exporting...'
                : lang === 'ar'
                  ? 'تصدير التحصيلات Excel'
                  : 'Export Collections Excel'}
            </button>
          )}
        </div>
      </div>

      {/* 6 Executive KPI Bento Cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {/* 1. MRR Hero */}
        <SpotlightCard variant="hero" className="p-5">
          <div className="flex items-center justify-between text-white/75 text-xs">
            <span>{lang === 'ar' ? 'الإيراد الشهري المتكرر (MRR)' : 'Monthly Recurring Revenue (MRR)'}</span>
            <ChartLineUp weight="duotone" size={20} className="text-[#9FD0D3]" />
          </div>
          <p className="font-num mt-2 text-2xl sm:text-3xl font-bold text-white">{fmtMoney(d.mrrEgp, lang)}</p>
          <div className="mt-2.5 flex flex-wrap items-center gap-2 text-[11px] text-white/80">
            <span className="rounded-full bg-white/15 px-2.5 py-0.5 font-bold text-[#9FD0D3]">
              {d.activePaidLabsCount} {lang === 'ar' ? 'معمل مدفوع نشط' : 'Paid Labs'}
            </span>
            <span>· {d.activeTrialLabsCount} {lang === 'ar' ? 'تجريبي' : 'Trial'}</span>
          </div>
        </SpotlightCard>

        {/* 2. Cash Collected This Month */}
        <SpotlightCard className="p-5">
          <div className="flex items-center justify-between text-xs" style={{ color: 'var(--ink-muted)' }}>
            <span>{lang === 'ar' ? 'التحصيل النقدي هذا الشهر' : 'Cash Collected (This Month)'}</span>
            <Coins weight="duotone" size={20} style={{ color: 'var(--semantic-success)' }} />
          </div>
          <p className="font-num mt-2 text-2xl sm:text-3xl font-bold" style={{ color: 'var(--semantic-success)' }}>
            {fmtMoney(d.cashCollectedThisMonthEgp, lang)}
          </p>
          <p className="mt-2 text-[11px]" style={{ color: 'var(--ink-muted)' }}>
            {lang === 'ar' ? 'الإجمالي منذ الإطلاق:' : 'All-Time Collected:'}{' '}
            <strong className="font-num" style={{ color: 'var(--ink-primary)' }}>{fmtMoney(d.cashCollectedTotalEgp, lang)}</strong>
          </p>
        </SpotlightCard>

        {/* 3. Pending Payment Receipts Queue */}
        <SpotlightCard
          className="cursor-pointer p-5"
          onClick={() => onNavigate('platform-receipts')}
        >
          <div className="flex items-center justify-between text-xs" style={{ color: 'var(--ink-muted)' }}>
            <span>{lang === 'ar' ? 'تحويلات بانتظار المراجعة' : 'Pending Payment Approvals'}</span>
            <Receipt weight="duotone" size={20} style={{ color: d.pendingReceiptsCount > 0 ? 'var(--accent-coral)' : 'var(--brand-teal-ink)' }} />
          </div>
          <p className="font-num mt-2 text-2xl sm:text-3xl font-bold" style={{ color: d.pendingReceiptsCount > 0 ? 'var(--accent-coral)' : 'var(--ink-primary)' }}>
            {fmtMoney(d.pendingReceiptsAmountEgp, lang)}
          </p>
          <p className="mt-2 inline-flex items-center gap-1 text-[11px] font-bold" style={{ color: 'var(--brand-teal-ink)' }}>
            {d.pendingReceiptsCount} {lang === 'ar' ? 'إيصال معلّق — اضغط للمراجعة' : 'pending receipts — Review'}
            <ArrowUpRight size={13} />
          </p>
        </SpotlightCard>

        {/* 4. Conversion & Churn */}
        <SpotlightCard className="p-5">
          <div className="flex items-center justify-between text-xs" style={{ color: 'var(--ink-muted)' }}>
            <span>{lang === 'ar' ? 'التحويل (Trial→Paid) والتسرب' : 'Conversion & Churn'}</span>
            <TrendUp weight="duotone" size={20} style={{ color: 'var(--brand-teal-ink)' }} />
          </div>
          <div className="mt-2 flex items-baseline gap-4">
            <div>
              <p className="font-num text-2xl font-bold" style={{ color: 'var(--brand-teal-ink)' }}>
                {d.trialToPaidConversionPct}%
              </p>
              <p className="text-[10px]" style={{ color: 'var(--ink-muted)' }}>{lang === 'ar' ? 'تحويل لمدفوع' : 'Conversion'}</p>
            </div>
            <div className="border-s ps-4" style={{ borderColor: 'var(--border-hairline)' }}>
              <p className="font-num text-2xl font-bold" style={{ color: d.churnRatePct > 15 ? 'var(--accent-coral)' : 'var(--ink-primary)' }}>
                {d.churnRatePct}%
              </p>
              <p className="text-[10px]" style={{ color: 'var(--ink-muted)' }}>{lang === 'ar' ? 'تسرب / إيقاف' : 'Churn Rate'}</p>
            </div>
          </div>
        </SpotlightCard>

        {/* 5. Labs Breakdown */}
        <SpotlightCard className="cursor-pointer p-5" onClick={() => onNavigate('admin-tenants')}>
          <div className="flex items-center justify-between text-xs" style={{ color: 'var(--ink-muted)' }}>
            <span>{lang === 'ar' ? 'إجمالي المعامل المسجّلة' : 'Total Registered Labs'}</span>
            <Buildings weight="duotone" size={20} style={{ color: 'var(--brand-teal-ink)' }} />
          </div>
          <p className="font-num mt-2 text-2xl sm:text-3xl font-bold">{d.totalLabsCount}</p>
          <div className="mt-2 flex flex-wrap gap-1.5 text-[10px] font-bold">
            <span className="rounded-full px-2 py-0.5" style={{ backgroundColor: 'var(--semantic-success-bg)', color: 'var(--semantic-success)' }}>
              {d.activePaidLabsCount} {lang === 'ar' ? 'مدفوع' : 'Paid'}
            </span>
            <span className="rounded-full px-2 py-0.5" style={{ backgroundColor: 'var(--bg-teal-tint)', color: 'var(--brand-teal-ink)' }}>
              {d.activeTrialLabsCount} {lang === 'ar' ? 'تجربة' : 'Trial'}
            </span>
            {d.inGracePeriodCount > 0 && (
              <span className="rounded-full px-2 py-0.5" style={{ backgroundColor: 'var(--semantic-warning-bg)', color: 'var(--semantic-warning)' }}>
                {d.inGracePeriodCount} {lang === 'ar' ? 'مهلة' : 'Grace'}
              </span>
            )}
            {d.expiredOrSuspendedCount > 0 && (
              <span className="rounded-full px-2 py-0.5" style={{ backgroundColor: 'var(--bg-coral-tint)', color: 'var(--accent-coral-ink)' }}>
                {d.expiredOrSuspendedCount} {lang === 'ar' ? 'مقفول' : 'Locked'}
              </span>
            )}
          </div>
        </SpotlightCard>

        {/* 6. Platform Health, Cases & Storage */}
        <SpotlightCard className="p-5">
          <div className="flex items-center justify-between text-xs" style={{ color: 'var(--ink-muted)' }}>
            <span>{lang === 'ar' ? 'التشغيل ومساحة التخزين' : 'Platform Activity & Storage'}</span>
            <Database weight="duotone" size={20} style={{ color: 'var(--brand-teal-ink)' }} />
          </div>
          <p className="font-num mt-2 text-2xl sm:text-3xl font-bold">
            <bdi dir="ltr">{fmtBytes(d.totalStorageBytes)}</bdi>
          </p>
          <p className="mt-2 text-[11px]" style={{ color: 'var(--ink-muted)' }}>
            <strong className="font-num" style={{ color: 'var(--ink-primary)' }}>{d.totalCasesPlatform}</strong> {lang === 'ar' ? 'حالة إجمالاً' : 'cases'}
            {' · '}
            <strong className="font-num" style={{ color: 'var(--brand-teal-ink)' }}>{d.casesThisMonthPlatform}</strong> {lang === 'ar' ? 'هذا الشهر' : 'this mo'}
            {' · '}
            <strong className="font-num" style={{ color: 'var(--ink-primary)' }}>{d.platformStaffCount}</strong> {lang === 'ar' ? 'فريق الإدارة' : 'staff'}
          </p>
        </SpotlightCard>
      </div>

      {/* Charts + Package Breakdown Row */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <SpotlightCard interactive={false} className="p-4 sm:p-5 lg:col-span-8">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-sm font-bold">
                {lang === 'ar' ? 'منحنى التحصيل النقدي (آخر 6 شهور)' : 'Platform Cash Collections (Last 6 Months)'}
              </h3>
              <p className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                {lang === 'ar' ? 'مجموع الاشتراكات المحصّلة شهرياً بالجنيه المصري' : 'Confirmed subscription revenue per month (EGP)'}
              </p>
            </div>
          </div>

          <div className={`h-[240px] w-full ${financeLocked ? 'finance-blur' : ''}`} dir="ltr">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData} margin={{ top: 14, right: 22, left: 6, bottom: 0 }}>
                <defs>
                  <linearGradient id="ceoCashFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#76ABAE" stopOpacity={0.42} />
                    <stop offset="95%" stopColor="#76ABAE" stopOpacity={0.03} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(118,171,174,0.16)" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: 'var(--ink-muted)' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: 'var(--ink-muted)' }} axisLine={false} tickLine={false} width={54} hide={financeLocked} />
                {!financeLocked && (
                  <Tooltip
                    contentStyle={{
                      borderRadius: '14px',
                      border: '1px solid var(--border-hairline)',
                      backgroundColor: 'var(--bg-surface-solid)',
                      fontSize: '12px',
                    }}
                  />
                )}
                <Area
                  type="monotone"
                  dataKey="cash"
                  name={lang === 'ar' ? 'التحصيل (ج.م)' : 'Cash (EGP)'}
                  stroke="#3A7578"
                  strokeWidth={2.6}
                  fill="url(#ceoCashFill)"
                  dot={{ r: 4, fill: '#3A7578', stroke: '#FFFFFF', strokeWidth: 2 }}
                  activeDot={{ r: 6, fill: '#FF5722', stroke: '#FFFFFF', strokeWidth: 2 }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </SpotlightCard>

        {/* Plan Distribution Card */}
        <SpotlightCard interactive={false} className="p-4 sm:p-5 lg:col-span-4 space-y-3">
          <div>
            <h3 className="font-display text-sm font-bold">
              {lang === 'ar' ? 'توزيع الباقات النشطة' : 'Active Plan Distribution'}
            </h3>
            <p className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
              {lang === 'ar' ? 'عدد المعامل والقيمة الشهرية لكل باقة' : 'Labs and value per plan tier'}
            </p>
          </div>
          <div className="space-y-2.5">
            {d.planBreakdown.map((plan) => {
              const pct = d.totalLabsCount > 0 ? Math.round((plan.labsCount / d.totalLabsCount) * 100) : 0
              return (
                <div key={plan.planCode} className="rounded-xl border p-3 space-y-1.5" style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}>
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold">{plan.planNameAr}</span>
                    <span className="font-num font-bold" style={{ color: 'var(--brand-teal-ink)' }}>
                      {plan.labsCount} {lang === 'ar' ? 'معمل' : 'labs'}
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-black/10">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${Math.max(4, pct)}%`,
                        backgroundColor: plan.planCode === 'ANNUAL' ? '#FF5722' : plan.planCode === 'SEMIANNUAL' ? '#3A7578' : '#76ABAE',
                      }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[10px]" style={{ color: 'var(--ink-muted)' }}>
                    <span>{pct}%</span>
                    {plan.revenueEgp > 0 && <span className="font-num font-semibold">{fmtMoney(plan.revenueEgp, lang)}</span>}
                  </div>
                </div>
              )
            })}
          </div>
        </SpotlightCard>
      </div>

      {/* Bottom Row: At-Risk Labs Radar + High-Severity Security/Audit Alerts */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* At-Risk Labs Radar */}
        <SpotlightCard interactive={false} className="p-4 sm:p-5 lg:col-span-6 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <WarningCircle weight="duotone" size={20} style={{ color: 'var(--accent-coral)' }} />
              <div>
                <h3 className="font-display text-sm font-bold">
                  {lang === 'ar' ? 'رادار المعامل التي تحتاج متابعة' : 'At-Risk Labs Radar'}
                </h3>
                <p className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                  {lang === 'ar' ? 'معامل قريبة من الانتهاء (≤7 أيام) أو في مهلة أو تجربة بلا نشاط' : 'Expiring ≤7d, in grace period, or inactive trials'}
                </p>
              </div>
            </div>
            <span className="font-num rounded-full px-2.5 py-0.5 text-xs font-bold" style={{ backgroundColor: 'var(--bg-coral-tint)', color: 'var(--accent-coral-ink)' }}>
              {d.atRiskLabs.length}
            </span>
          </div>

          {d.atRiskLabs.length === 0 ? (
            <p className="py-6 text-center text-xs" style={{ color: 'var(--ink-muted)' }}>
              {lang === 'ar' ? 'ممتاز! جميع المعامل في حالة صحية ونشطة.' : 'Great! All laboratories are healthy and active.'}
            </p>
          ) : (
            <div className="space-y-2 max-h-[290px] overflow-y-auto pe-1">
              {d.atRiskLabs.map((lab) => (
                <div
                  key={`${lab.tenantId}-${lab.riskType}`}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border p-3 text-xs"
                  style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}
                >
                  <div className="min-w-0">
                    <p className="font-bold truncate">{lab.labNameAr}</p>
                    <p className="text-[11px] font-semibold" style={{ color: 'var(--accent-coral-ink)' }}>{lab.riskReasonAr}</p>
                    <p className="text-[10px]" style={{ color: 'var(--ink-muted)' }}>
                      {lab.governorate} · <span dir="ltr" className="font-mono-code">{lab.phonePrimary}</span> · {lab.casesCount} {lang === 'ar' ? 'حالة' : 'cases'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedTenantId(lab.tenantId)}
                    className="btn-surface shrink-0 cursor-pointer rounded-xl px-3 py-1.5 text-[11px] font-bold"
                    style={{ color: 'var(--brand-teal-ink)' }}
                  >
                    {lang === 'ar' ? 'ملف 360°' : '360° Profile'}
                  </button>
                </div>
              ))}
            </div>
          )}
        </SpotlightCard>

        {/* CEO Security & Audit Alerts */}
        <SpotlightCard interactive={false} className="p-4 sm:p-5 lg:col-span-6 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ShieldWarning weight="duotone" size={20} style={{ color: 'var(--brand-teal-ink)' }} />
              <div>
                <h3 className="font-display text-sm font-bold">
                  {lang === 'ar' ? 'تنبيهات الرقابة والأمان الحساسة (Audit)' : 'CEO Security & Audit Alerts'}
                </h3>
                <p className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                  {lang === 'ar' ? 'التعديلات اليدوية، طرد الموظفين، رفض الإيصالات، ومنح المهل' : 'Manual overrides, revocations, rejections & grace grants'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('platform-audit')}
              className="btn-surface cursor-pointer rounded-xl px-3 py-1 text-[11px] font-bold"
              style={{ color: 'var(--brand-teal-ink)' }}
            >
              {lang === 'ar' ? 'السجل الكامل' : 'Full Log'}
            </button>
          </div>

          {d.securityAlerts.length === 0 ? (
            <p className="py-6 text-center text-xs" style={{ color: 'var(--ink-muted)' }}>
              {lang === 'ar' ? 'لا توجد تنبيهات حساسة مسجّلة مؤخراً.' : 'No recent high-severity security alerts.'}
            </p>
          ) : (
            <div className="space-y-2 max-h-[290px] overflow-y-auto pe-1">
              {d.securityAlerts.map((a) => (
                <div
                  key={a.id}
                  className="rounded-2xl border p-3 text-xs space-y-1"
                  style={{
                    backgroundColor: a.severity === 'High' ? 'var(--bg-coral-tint)' : 'var(--bg-surface-2)',
                    borderColor: a.severity === 'High' ? 'var(--accent-coral)' : 'var(--border-hairline)',
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold">{a.titleAr}</span>
                    <span className="font-num text-[10px]" style={{ color: 'var(--ink-muted)' }}>{fmtDate(a.createdAtUtc)}</span>
                  </div>
                  <p className="text-[11px] opacity-90">{a.detailsAr}</p>
                  <p className="text-[10px]" style={{ color: 'var(--ink-muted)' }}>
                    {lang === 'ar' ? 'المنفّذ:' : 'By:'} <strong>{a.actorName}</strong> ({a.actorRole})
                  </p>
                </div>
              ))}
            </div>
          )}
        </SpotlightCard>
      </div>

      {/* Reusable Tenant 360° Slide-Over Drawer */}
      <TenantProfile360Drawer
        tenantId={selectedTenantId}
        lang={lang}
        canManageTenants={canManageTenants}
        onClose={() => setSelectedTenantId(null)}
        onChanged={() => void dashQuery.refetch()}
      />
    </div>
  )
}
