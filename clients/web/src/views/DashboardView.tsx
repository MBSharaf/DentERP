import {
  ArrowUpRight,
  ClockCountdown,
  Database,
  FileXls,
  Package,
  Plus,
  Pulse,
  Stack,
  TrendUp,
  UserCircle,
  UsersThree,
  Wallet,
  WarningCircle,
} from '../components/icons'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { API_BASE_URL, authedJson, downloadAuthedFile } from '../api/client'
import { fmtMoney, pickLang } from '../api/enums'
import { KpiSparkline } from '../components/KpiSparkline'
import { RestorationMixChart, type RestorationMixInput } from '../components/RestorationMixChart'
import { RevenueAnalyticsChart, type PeriodKey, type RevenuePoint } from '../components/RevenueAnalyticsChart'
import { LabLogo } from '../components/LabLogo'
import { DashboardSkeleton } from '../components/Skeleton'
import { Card } from '../components/ui/Card'
import { useAuth } from '../context/AuthContext'
import { translations, type Lang } from '../i18n/translations'
import { pressable } from '../lib/pressable'
import { FirstStepsCard } from '../components/dashboard/FirstStepsCard'

interface ExecutiveDashboardDto {
  monthlyRevenue: number
  previousMonthRevenue: number
  monthlyCollected: number
  monthlyExpenses: number
  netProfitThisMonth: number
  totalReceivables: number
  totalSupplierPayables: number
  totalMaterialsSpendThisMonth: number
  lowStockItemsCount: number
  activeCasesCount: number
  dueTodayOrOverdueCount: number
  urgentCasesCount: number
  completedThisMonthCount: number
  totalDoctorsCount: number
  totalUnitsThisMonth: number
  revenueSeries: RevenuePoint[]
  restorationMix: RestorationMixInput[]
  pipeline: { stage: string; count: number }[]
  urgentFeed: {
    id: string
    caseNumber: string
    patientName: string
    doctorNameAr: string
    doctorNameEn: string
    serviceAr: string
    serviceEn: string
    units: number
    currentStage: string
    progressPercent: number
    dueDateUtc: string
    isUrgent: boolean
    isOverdue: boolean
  }[]
  topDoctors: {
    doctorId: string
    nameAr: string
    nameEn: string
    clinicCity?: string | null
    activeCases: number
    uninvoicedCases: number
    balanceDue: number
  }[]
}

interface DashboardViewProps {
  lang: Lang
  financeLocked: boolean
  onOpenNewCase: () => void
  onOpenCase: (caseId: string) => void
  onOpenDoctor: (doctorId: string) => void
  onOpenInventory: () => void
  onOpenDispatch?: () => void
  onOpenDoctors?: () => void
  onOpenLabProfile?: () => void
}

export function DashboardView({
  lang,
  financeLocked,
  onOpenNewCase,
  onOpenCase,
  onOpenDoctor,
  onOpenInventory,
  onOpenDispatch,
  onOpenDoctors,
  onOpenLabProfile,
}: DashboardViewProps) {
  const t = translations[lang]
  const { user } = useAuth()
  const [period, setPeriod] = useState<PeriodKey>('monthly')

  const canSeeTechWorkload =
    user?.role === 'LabOwner' ||
    user?.role === 'LabManager' ||
    user?.role === 'Supervisor' ||
    Boolean(user?.permissions?.canAssignTechnicians)

  const liveTechsQuery = useQuery({
    queryKey: ['dashboard-live-techs'],
    queryFn: () =>
      authedJson<
        {
          id: string
          fullName: string
          role: string
          specialtyLabel: string
          activeAssignedStagesCount: number
          completedStagesCount: number
          remakesAttributedCount: number
        }[]
      >('/api/v1/lab/staff/technicians'),
    enabled: canSeeTechWorkload,
  })

  const liveActiveCasesQuery = useQuery({
    queryKey: ['dashboard-live-cases'],
    queryFn: () =>
      authedJson<{
        items: {
          id: string
          caseNumber: string
          patientName: string
          primaryServiceAr: string
          status: number
          isRemake: boolean
          assignedTechnicianId?: string | null
          assignedTechnicianName?: string | null
        }[]
      }>('/api/v1/cases?pageSize=80'),
    enabled: canSeeTechWorkload,
  })

  const systemInfo = useQuery({
    queryKey: ['system-info'],
    queryFn: () => authedJson<{ databaseStatus: string; version: string }>('/api/v1/system/info'),
    refetchInterval: 60_000,
    retry: 1,
  })

  const dashboard = useQuery({
    queryKey: ['dashboard-executive', period],
    queryFn: () => authedJson<ExecutiveDashboardDto>(`/api/v1/dashboard/executive?period=${period}`),
  })

  const d = dashboard.data
  const labName =
    lang === 'ar'
      ? user?.labNameAr || t.labWorkspace
      : user?.labNameEn || t.labWorkspace

  // A change is only meaningful against a month that had revenue; a new lab has nothing to compare with.
  const revDeltaPct =
    d && d.previousMonthRevenue > 0 ? Math.round(((d.monthlyRevenue - d.previousMonthRevenue) / d.previousMonthRevenue) * 100) : null

  const collectionRate =
    d && d.monthlyRevenue > 0 ? Math.min(100, Math.round((d.monthlyCollected / d.monthlyRevenue) * 100)) : 0

  const revSpark = (d?.revenueSeries ?? []).map((p) => Math.max(1, p.invoiced))
  const colSpark = (d?.revenueSeries ?? []).map((p) => Math.max(1, p.collected))

  if (dashboard.isLoading && !d) {
    return <DashboardSkeleton />
  }

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Clean Executive Hero Banner (Zero decorative stage steps / Zero heavy WebGL lag) */}
      <div>
        <Card variant="hero" className="p-4 sm:p-6">
          <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center gap-2 text-[11px] sm:text-xs">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1 font-semibold text-white">
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{
                      backgroundColor: systemInfo.isSuccess
                        ? '#4ADE80'
                        : systemInfo.isError
                          ? '#F87171'
                          : '#76ABAE',
                    }}
                  />
                  {systemInfo.isLoading ? t.apiChecking : systemInfo.isSuccess ? t.apiConnected : t.apiOffline}
                </span>
                <span className="hidden sm:inline-flex items-center gap-1.5 rounded-full bg-white/8 px-3 py-1 text-white/80">
                  <Database size={14} className="text-[#8FC3C6]" />
                  SQL Server: <strong className="text-white">{systemInfo.data?.databaseStatus ?? '—'}</strong>
                </span>
              </div>

              <div className="flex items-center gap-3 sm:gap-4">
                <LabLogo size={64} className="rounded-2xl p-1.5" />
                <div className="min-w-0">
                <h2 className="font-display text-xl font-bold tracking-tight text-white sm:text-[26px]">
                  {labName}
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-white/75 sm:text-sm">
                  {pickLang(
                    lang,
                    `صافي ربح الشهر: ${financeLocked ? '••••••' : fmtMoney(d?.netProfitThisMonth ?? 0, lang)} · الدكاترة النشطين: ${d?.totalDoctorsCount ?? 0} · الحالات الجارية: ${d?.activeCasesCount ?? 0}`,
                    `Monthly net profit: ${financeLocked ? '••••••' : fmtMoney(d?.netProfitThisMonth ?? 0, lang)} · Active doctors: ${d?.totalDoctorsCount ?? 0} · Active cases: ${d?.activeCasesCount ?? 0}`,
                    `Bénéfice net mensuel : ${financeLocked ? '••••••' : fmtMoney(d?.netProfitThisMonth ?? 0, lang)} · Dentistes actifs : ${d?.totalDoctorsCount ?? 0} · Cas actifs : ${d?.activeCasesCount ?? 0}`,
                  )}
                </p>
              </div>
              </div>
            </div>

            {/* Action Row */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onOpenNewCase}
                className="btn-coral inline-flex flex-1 sm:flex-none justify-center cursor-pointer items-center gap-1.5 rounded-2xl px-4 py-2.5 text-xs font-bold"
              >
                <Plus size={14} />
                <span>{t.navNewCase}</span>
              </button>
              <button
                type="button"
                onClick={onOpenInventory}
                className="inline-flex flex-1 sm:flex-none justify-center cursor-pointer items-center gap-1.5 rounded-2xl border border-white/15 bg-white/8 px-4 py-2.5 text-xs font-semibold text-white transition-colors duration-150 hover:border-[#76ABAE] hover:bg-white/14"
              >
                <Package size={15} className="text-[#8FC3C6]" />
                <span>{t.navInventory}</span>
              </button>
              {import.meta.env.DEV && (
                <a
                  href={`${API_BASE_URL}/scalar`}
                  target="_blank"
                  rel="noreferrer"
                  className="hidden sm:inline-flex items-center gap-1.5 rounded-2xl border border-white/15 bg-white/8 px-4 py-2.5 text-xs font-semibold text-white transition-colors duration-150 hover:border-[#76ABAE] hover:bg-white/14"
                >
                  <span>{t.openScalar}</span>
                  <ArrowUpRight size={14} className="rtl:-scale-x-100" />
                </a>
              )}
            </div>
          </div>
        </Card>
      </div>

      {user?.role === 'LabOwner' && user.tenantId && d && onOpenDoctors && onOpenLabProfile && (
        <FirstStepsCard
          lang={lang}
          tenantId={user.tenantId}
          hasDoctors={(d.totalDoctorsCount ?? 0) > 0}
          hasCases={(d.activeCasesCount ?? 0) > 0}
          onAddDoctor={onOpenDoctors}
          onNewCase={onOpenNewCase}
          onLabProfile={onOpenLabProfile}
        />
      )}

      {/* Row 1: 4 Live Bento KPI Stat Cards (Crisp 2x2 Mobile Bento Grid -> 4-col Desktop!) */}
      <div className="grid grid-cols-2 gap-2.5 sm:gap-4 xl:grid-cols-4">
        <div>
          <Card variant="hero" className="h-full p-3.5 sm:p-5">
            <div className="flex items-start justify-between gap-1">
              <span className="icon-badge h-9 w-9 sm:h-11 sm:w-11 bg-white/12 text-[#8FC3C6]">
                <Wallet size={20} />
              </span>
              {revDeltaPct !== null && (
                <span
                  className={`font-num rounded-full px-2 py-0.5 text-[10px] sm:text-xs font-semibold ${revDeltaPct >= 0 ? 'bg-[#4ADE80]/18 text-[#4ADE80]' : 'bg-[#F87171]/18 text-[#F87171]'}`}
                  title={pickLang(lang, 'مقارنة بالشهر اللي فات', 'Compared with last month', 'Par rapport au mois dernier')}
                >
                  <bdi dir="ltr">{revDeltaPct >= 0 ? `+${revDeltaPct}%` : `${revDeltaPct}%`}</bdi>
                </span>
              )}
            </div>
            <div className="mt-3.5 sm:mt-5 flex items-end justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-[11px] sm:text-xs font-medium text-white/70">{t.kpiRevenueTitle}</p>
                <p className={`font-num mt-1.5 text-base sm:text-[24px] font-bold leading-tight tracking-tight ${financeLocked ? 'finance-blur' : ''}`}>
                  {fmtMoney(d?.monthlyRevenue ?? 0, lang)}
                </p>
                <p className="mt-1.5 truncate text-[10px] sm:text-[11px] text-white/55">
                  {pickLang(
                    lang,
                    `تحصيل: ${financeLocked ? '••••••' : fmtMoney(d?.monthlyCollected ?? 0, lang)}`,
                    `Paid: ${financeLocked ? '••••••' : fmtMoney(d?.monthlyCollected ?? 0, lang)}`,
                    `Encaissé : ${financeLocked ? '••••••' : fmtMoney(d?.monthlyCollected ?? 0, lang)}`,
                  )}
                </p>
              </div>
              <div className="hidden sm:block shrink-0">
                <KpiSparkline id="rev" color="#76ABAE" data={revSpark.length >= 2 ? revSpark : [10, 14, 18, 22]} />
              </div>
            </div>
          </Card>
        </div>

        <div>
          <Card className="h-full p-3.5 sm:p-5">
            <div className="flex items-start justify-between gap-1">
              <span className="icon-badge h-9 w-9 sm:h-11 sm:w-11" style={{ backgroundColor: 'var(--bg-teal-tint)', color: 'var(--brand-teal-ink)' }}>
                <Stack size={20} />
              </span>
              <span className="font-num rounded-full px-2 py-0.5 text-[10px] sm:text-xs font-semibold" style={{ backgroundColor: 'var(--semantic-success-bg)', color: 'var(--semantic-success)' }}>
                {d?.completedThisMonthCount ?? 0} {lang === 'ar' ? 'منتهية' : 'done'}
              </span>
            </div>
            <div className="mt-3.5 sm:mt-5 flex items-end justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-[11px] sm:text-xs font-medium" style={{ color: 'var(--ink-muted)' }}>{t.kpiActiveTitle}</p>
                <p className="font-num mt-1.5 text-2xl sm:text-[28px] font-bold leading-none">{d?.activeCasesCount ?? 0}</p>
                <p className="mt-1.5 truncate text-[10px] sm:text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                  {d?.totalUnitsThisMonth ?? 0} {t.unitsWord} · {d?.totalDoctorsCount ?? 0} {lang === 'ar' ? 'دكتور' : 'docs'}
                </p>
              </div>
              <div className="hidden sm:block shrink-0">
                <KpiSparkline id="cases" color="#3A7578" data={[3, 5, 4, 6, Math.max(2, d?.activeCasesCount ?? 4)]} />
              </div>
            </div>
          </Card>
        </div>

        <div>
          <Card className="h-full p-3.5 sm:p-5">
            <div className="flex items-start justify-between gap-1">
              <span className="icon-badge h-9 w-9 sm:h-11 sm:w-11" style={{ backgroundColor: 'var(--bg-coral-tint)', color: 'var(--accent-coral)' }}>
                <ClockCountdown size={20} />
              </span>
              <span className="rounded-full px-2 py-0.5 text-[10px] sm:text-xs font-semibold" style={{ backgroundColor: 'var(--bg-coral-tint)', color: 'var(--accent-coral-ink)' }}>
                {d?.urgentCasesCount ?? 0} {lang === 'ar' ? 'مستعجلة' : 'urgent'}
              </span>
            </div>
            <div className="mt-3.5 sm:mt-5 flex items-end justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-[11px] sm:text-xs font-medium" style={{ color: 'var(--ink-muted)' }}>{t.kpiDueTitle}</p>
                <p className="font-num mt-1.5 text-2xl sm:text-[28px] font-bold leading-none">{d?.dueTodayOrOverdueCount ?? 0}</p>
                <p className="mt-1.5 truncate text-[10px] sm:text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                  {lang === 'ar' ? 'أولوية تسليم فورية' : 'Priority delivery'}
                </p>
              </div>
              <div className="hidden sm:block shrink-0">
                <KpiSparkline id="due" color="#FF5722" data={[2, 3, 2, 4, Math.max(1, d?.dueTodayOrOverdueCount ?? 2)]} />
              </div>
            </div>
          </Card>
        </div>

        <div>
          <Card className="h-full p-3.5 sm:p-5">
            <div className="flex items-start justify-between gap-1">
              <span className="icon-badge h-9 w-9 sm:h-11 sm:w-11" style={{ backgroundColor: 'var(--bg-surface-subtle)', color: 'var(--ink-primary)' }}>
                <TrendUp size={20} />
              </span>
              {(d?.monthlyRevenue ?? 0) > 0 && (
                <span className="rounded-full px-2 py-0.5 text-[10px] sm:text-xs font-semibold" style={{ backgroundColor: 'var(--semantic-warning-bg)', color: 'var(--semantic-warning)' }}>
                  {`${collectionRate}%`}
                </span>
              )}
            </div>
            <div className="mt-3.5 sm:mt-5 flex items-end justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-[11px] sm:text-xs font-medium" style={{ color: 'var(--ink-muted)' }}>{t.kpiReceivablesTitle}</p>
                <p className={`font-num mt-1.5 text-base sm:text-[24px] font-bold leading-tight ${financeLocked ? 'finance-blur' : ''}`}>
                  {fmtMoney(d?.totalReceivables ?? 0, lang)}
                </p>
                <p className="mt-1.5 truncate text-[10px] sm:text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                  {lang === 'ar' ? `مصروفات: ${financeLocked ? '••••••' : fmtMoney(d?.monthlyExpenses ?? 0, lang)}` : `Exp: ${financeLocked ? '••••••' : fmtMoney(d?.monthlyExpenses ?? 0, lang)}`}
                </p>
              </div>
              <div className="hidden sm:block shrink-0">
                <KpiSparkline id="rec" color="#76ABAE" data={colSpark.length >= 2 ? colSpark : [8, 12, 10, 14]} />
              </div>
            </div>
          </Card>
        </div>
      </div>

      {/* Warehouse Materials Spend & Supplier Debts Bento Card — Clean Header + Symmetrical 2+1 / 3-Col Grid */}
      <Card className="p-4 sm:p-5 space-y-3.5">
        <div className="flex items-center justify-between gap-2 border-b pb-3" style={{ borderColor: 'var(--border-hairline)' }}>
          <div className="flex items-center gap-2 min-w-0">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl" style={{ backgroundColor: 'var(--bg-teal-tint)', color: 'var(--brand-teal-ink)' }}>
              <Package size={18} />
            </span>
            <div className="min-w-0">
              <h3 className="font-display truncate text-xs sm:text-sm font-bold">
                {lang === 'ar' ? 'ملخص المخزن والخامات والديون' : 'Warehouse, Materials & Payables'}
              </h3>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenInventory}
            className="btn-surface inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl px-3 py-1.5 text-[11px] sm:text-xs font-bold"
            style={{ color: 'var(--brand-teal-ink)' }}
          >
            <span>{lang === 'ar' ? 'إدارة المخزن' : 'Open Warehouse'}</span>
            <ArrowUpRight size={13} className="rtl:-scale-x-100" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3">
          <div className="flex flex-col justify-between gap-2 rounded-2xl border p-3.5" style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}>
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] font-medium leading-snug" style={{ color: 'var(--ink-muted)' }}>
                {lang === 'ar' ? 'مشتريات الخامات (الشهر)' : 'Materials Spend'}
              </p>
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl" style={{ backgroundColor: 'var(--bg-teal-tint)', color: 'var(--brand-teal-ink)' }}>
                <Package size={17} />
              </span>
            </div>
            <p className={`font-num text-base sm:text-lg font-extrabold ${financeLocked ? 'finance-blur' : ''}`}>
              {fmtMoney(d?.totalMaterialsSpendThisMonth ?? 0, lang)}
            </p>
          </div>

          <div className="flex flex-col justify-between gap-2 rounded-2xl border p-3.5" style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}>
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] font-medium leading-snug" style={{ color: 'var(--ink-muted)' }}>
                {t.kpiPayablesTitle}
              </p>
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl" style={{ backgroundColor: 'var(--bg-coral-tint)', color: 'var(--accent-coral-ink)' }}>
                <Wallet size={17} />
              </span>
            </div>
            <p
              className={`font-num text-base sm:text-lg font-extrabold ${financeLocked ? 'finance-blur' : ''}`}
              style={{ color: (d?.totalSupplierPayables ?? 0) > 0 ? 'var(--accent-coral-ink)' : 'var(--semantic-success)' }}
            >
              {fmtMoney(d?.totalSupplierPayables ?? 0, lang)}
            </p>
          </div>

          <div
            className="col-span-2 flex items-center justify-between gap-3 rounded-2xl border p-3.5 sm:col-span-1 sm:flex-col sm:items-stretch sm:justify-between sm:gap-2"
            style={{
              backgroundColor: (d?.lowStockItemsCount ?? 0) > 0 ? 'var(--bg-coral-tint)' : 'var(--bg-surface-2)',
              borderColor: (d?.lowStockItemsCount ?? 0) > 0 ? 'var(--accent-coral)' : 'var(--border-hairline)',
            }}
          >
            <div className="flex items-center gap-2.5 sm:flex-row-reverse sm:justify-between">
              <span
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl"
                style={{
                  backgroundColor: (d?.lowStockItemsCount ?? 0) > 0 ? 'rgba(255,87,34,0.16)' : 'var(--semantic-success-bg)',
                  color: (d?.lowStockItemsCount ?? 0) > 0 ? 'var(--accent-coral-ink)' : 'var(--semantic-success)',
                }}
              >
                <WarningCircle size={17} />
              </span>
              <p className="text-[11px] font-semibold" style={{ color: (d?.lowStockItemsCount ?? 0) > 0 ? 'var(--accent-coral-ink)' : 'var(--ink-muted)' }}>
                {lang === 'ar' ? 'تنبيهات نقص المخزون' : 'Low Stock Alerts'}
              </p>
            </div>
            <p className="font-num text-base sm:text-lg font-extrabold" style={{ color: (d?.lowStockItemsCount ?? 0) > 0 ? 'var(--accent-coral-ink)' : 'var(--ink-primary)' }}>
              {d?.lowStockItemsCount ?? 0}{' '}
              <span className="text-xs font-semibold opacity-80">
                {lang === 'ar' ? 'صنف' : 'items'}
              </span>
            </p>
          </div>
        </div>
      </Card>

      {/* Row 2: Live Recharts Analytics Bento */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <div className="xl:col-span-8">
          <Card className="h-full">
            <RevenueAnalyticsChart
              lang={lang}
              financeLocked={financeLocked}
              title={t.chartRevenueTitle}
              subtitle={t.chartRevenueSub}
              period={period}
              onPeriodChange={setPeriod}
              series={d?.revenueSeries ?? []}
              labels={{
                invoiced: t.legendInvoiced,
                collected: t.legendCollected,
                expenses: t.legendExpenses,
                profit: t.legendProfit,
                currency: t.currency,
              }}
            />
          </Card>
        </div>

        <div className="xl:col-span-4">
          <Card className="h-full">
            <RestorationMixChart
              lang={lang}
              title={t.chartMixTitle}
              subtitle={t.chartMixSub}
              unitsWord={t.unitsWord}
              items={d?.restorationMix ?? []}
            />
          </Card>
        </div>
      </div>

      {/* Row 3: Live Top Doctors (with 1-Click Excel!) + Live Upcoming / Urgent Cases */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <div className="xl:col-span-5">
          <Card className="h-full p-5 sm:p-6">
            <div className="flex items-start justify-between">
              <div>
                <h2 className="font-display text-base font-bold">{t.doctorsStripTitle}</h2>
                <p className="mt-0.5 text-xs" style={{ color: 'var(--ink-muted)' }}>
                  {t.doctorsStripSub}
                </p>
              </div>
              <ArrowUpRight size={18} className="rtl:-scale-x-100" style={{ color: 'var(--ink-muted)' }} />
            </div>

            <div className="mt-4 space-y-2.5">
              {(d?.topDoctors ?? []).length === 0 ? (
                <p className="py-8 text-center text-xs" style={{ color: 'var(--ink-muted)' }}>
                  {lang === 'ar' ? 'لا يوجد دكاترة مسجلين بعد.' : 'No doctors added yet.'}
                </p>
              ) : (
                (d?.topDoctors ?? []).map((doc) => (
                  <div
                    key={doc.doctorId}
                    {...pressable(() => onOpenDoctor(doc.doctorId))}
                    className="group/doc flex cursor-pointer items-center justify-between gap-3 rounded-2xl border p-3 transition-all duration-200 hover:-translate-y-0.5 hover:border-[var(--border-hover)]"
                    style={{
                      backgroundColor: 'var(--bg-surface-2)',
                      borderColor: 'var(--border-hairline)',
                    }}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl text-xs font-bold transition-transform duration-200 group-hover/doc:scale-105"
                        style={{
                          background: 'linear-gradient(135deg, var(--bg-teal-tint-strong), var(--bg-teal-tint))',
                          color: 'var(--brand-teal-ink)',
                        }}
                      >
                        {doc.nameAr.replace(/^(د\.|Dr\.)\s*/i, '').slice(0, 2)}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold transition-colors group-hover/doc:text-[var(--brand-teal-ink)]">
                          {doc.nameAr}
                        </p>
                        <p className="truncate text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                          {doc.clinicCity || (lang === 'ar' ? 'عيادة' : 'Clinic')} ·{' '}
                          <span className="font-num font-semibold">{doc.activeCases}</span> {t.activeCasesShort}
                          {doc.uninvoicedCases > 0 && (
                            <span style={{ color: 'var(--accent-coral-ink)' }}>
                              {' '}
                              · {doc.uninvoicedCases} {lang === 'ar' ? 'غير مفوترة' : 'unbilled'}
                            </span>
                          )}
                        </p>
                      </div>
                    </div>
                    <div className="shrink-0 text-end">
                      <p className={`font-num text-xs font-bold ${financeLocked ? 'finance-blur' : ''}`}>
                        {fmtMoney(doc.balanceDue, lang)}
                      </p>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          void downloadAuthedFile(
                            `/api/v1/doctors/${doc.doctorId}/cases/export-excel?lang=${lang}`,
                            `doctor_cases.xlsx`,
                          )
                        }}
                        className="mt-1 inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-0.5 text-[10px] font-semibold transition-all duration-150 hover:bg-[var(--bg-teal-tint-strong)] hover:text-[var(--brand-teal-ink)]"
                        style={{ backgroundColor: 'var(--bg-surface-subtle)', color: 'var(--ink-secondary)' }}
                      >
                        <FileXls size={13} />
                        {t.exportExcelShort}
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </Card>
        </div>

        <div className="xl:col-span-7">
          <Card className="h-full p-5 sm:p-6">
            <div className="flex items-start justify-between">
              <div>
                <h2 className="font-display text-base font-bold">{t.dueFeedTitle}</h2>
                <p className="mt-0.5 text-xs" style={{ color: 'var(--ink-muted)' }}>
                  {t.dueFeedSub}
                </p>
              </div>
              <Pulse size={20} style={{ color: 'var(--brand-teal)' }} />
            </div>

            {(d?.urgentFeed ?? []).length === 0 ? (
              <p className="py-12 text-center text-xs" style={{ color: 'var(--ink-muted)' }}>
                {lang === 'ar' ? 'مفيش حالات متأخرة أو مستحقة قريب.' : 'No cases overdue or due soon.'}
              </p>
            ) : (
              <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
                {(d?.urgentFeed ?? []).slice(0, 6).map((c) => (
                  <div
                    key={c.id}
                    {...pressable(() => onOpenCase(c.id))}
                    className="group/case flex cursor-pointer flex-col justify-between rounded-2xl border p-4 transition-all duration-200 hover:-translate-y-1 hover:border-[var(--border-hover)]"
                    style={{
                      backgroundColor: 'var(--bg-surface-2)',
                      borderColor: 'var(--border-hairline)',
                    }}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <bdi dir="ltr" className="font-mono-code text-[11px] font-semibold" style={{ color: 'var(--brand-teal-ink)' }}>
                          {c.caseNumber}
                        </bdi>
                        <span
                          className="rounded-full px-2.5 py-0.5 text-[10px] font-semibold"
                          style={{
                            backgroundColor: c.isOverdue || c.isUrgent ? 'var(--bg-coral-tint)' : 'var(--bg-teal-tint)',
                            color: c.isOverdue || c.isUrgent ? 'var(--accent-coral-ink)' : 'var(--brand-teal-ink)',
                          }}
                        >
                          {c.isOverdue
                            ? lang === 'ar'
                              ? 'متأخرة'
                              : 'Overdue'
                            : c.isUrgent
                              ? lang === 'ar'
                                ? 'مستعجلة'
                                : 'Urgent'
                              : c.dueDateUtc.slice(0, 10)}
                        </span>
                      </div>
                      <p className="mt-2.5 text-sm font-bold">{c.patientName}</p>
                      <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>
                        {c.doctorNameAr}
                      </p>
                      <p className="mt-1.5 text-[11px] font-medium" style={{ color: 'var(--ink-secondary)' }}>
                        {lang === 'ar' ? c.serviceAr : c.serviceEn} ({c.units} {t.unitsWord})
                      </p>
                    </div>

                    <div className="mt-4">
                      <div className="mb-1.5 flex items-center justify-between text-[11px]">
                        <span style={{ color: 'var(--ink-muted)' }}>{c.currentStage}</span>
                        <span className="font-num font-bold">{c.progressPercent}%</span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full" style={{ backgroundColor: 'var(--bg-surface-subtle)' }}>
                        <div
                          className="h-full rounded-full transition-[width] duration-300"
                          style={{
                            width: `${c.progressPercent}%`,
                            background:
                              c.isUrgent || c.isOverdue
                                ? 'linear-gradient(90deg, #FF5722, #FF8A65)'
                                : 'linear-gradient(90deg, #3A7578, #76ABAE)',
                          }}
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      </div>

      {/* Live Technicians Workload & Assigned Cases Board (Visible to Supervisor, LabOwner & LabManager!) */}
      {canSeeTechWorkload && (liveTechsQuery.data?.length ?? 0) > 0 && (
        <div>
          <Card className="p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <UsersThree size={20} style={{ color: 'var(--brand-teal-ink)' }} />
                <div>
                  <h3 className="font-display text-sm font-bold">
                    {lang === 'ar' ? 'الفنيين الشغالين وحالاتهم الجارية الآن' : 'Active Technicians & Live Assigned Cases'}
                  </h3>
                  <p className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                    {lang === 'ar'
                      ? 'متابعة فورية لكل فني والحالات المعيّنة له حالياً مع انتقال سريع للوحة السحب والإفلات'
                      : 'Real-time view of every technician and the exact cases they are working on right now'}
                  </p>
                </div>
              </div>
              {onOpenDispatch && (
                <button
                  type="button"
                  onClick={onOpenDispatch}
                  className="btn-coral inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold"
                >
                  <UsersThree size={14} />
                  {lang === 'ar' ? 'توزيع الحالات على الفنيين (Drag & Drop)' : 'Open Dispatch (Drag & Drop)'}
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
              {(liveTechsQuery.data ?? []).map((tech) => {
                const assignedCases = (liveActiveCasesQuery.data?.items ?? []).filter(
                  (c) => c.assignedTechnicianId === tech.id && c.status !== 3 && c.status !== 4 && c.status !== 7,
                )
                return (
                  <div
                    key={tech.id}
                    className="rounded-2xl border p-3.5 space-y-2.5 text-xs"
                    style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <UserCircle size={22} style={{ color: 'var(--brand-teal-ink)' }} className="shrink-0" />
                        <div className="min-w-0">
                          <p className="font-bold truncate">{tech.fullName}</p>
                          <p className="text-[10px] truncate" style={{ color: 'var(--ink-muted)' }}>
                            {tech.specialtyLabel || tech.role}
                          </p>
                        </div>
                      </div>
                      <span
                        className="font-num shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold"
                        style={{
                          backgroundColor: assignedCases.length > 0 ? 'var(--bg-teal-tint)' : 'var(--bg-surface-solid)',
                          color: assignedCases.length > 0 ? 'var(--brand-teal-ink)' : 'var(--ink-muted)',
                        }}
                      >
                        {assignedCases.length} {lang === 'ar' ? 'حالة جارية' : 'active'}
                      </span>
                    </div>

                    {assignedCases.length === 0 ? (
                      <p className="rounded-xl border border-dashed py-3 text-center text-[10px]" style={{ borderColor: 'var(--border-hairline)', color: 'var(--ink-subtle)' }}>
                        {lang === 'ar' ? 'متاح — لا توجد حالات نشطة معيّنة حالياً' : 'Available — no active cases'}
                      </p>
                    ) : (
                      <div className="space-y-1.5">
                        {assignedCases.slice(0, 4).map((c) => (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() => onOpenCase(c.id)}
                            className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl border px-2.5 py-1.5 text-start transition hover:border-[var(--brand-teal)]"
                            style={{
                              backgroundColor: 'var(--bg-surface-solid)',
                              borderColor: c.isRemake ? 'var(--accent-coral)' : 'var(--border-hairline)',
                            }}
                          >
                            <span className="min-w-0 truncate">
                              <bdi dir="ltr" className="font-mono-code text-[10px] font-bold me-1.5" style={{ color: 'var(--brand-teal-ink)' }}>
                                {c.caseNumber}
                              </bdi>
                              <strong className="text-[11px]">{c.patientName}</strong>
                            </span>
                            {c.isRemake && (
                              <span className="shrink-0 rounded-full px-1.5 py-0.5 text-[9px] font-bold" style={{ backgroundColor: 'var(--bg-coral-tint)', color: 'var(--accent-coral-ink)' }}>
                                Remake
                              </span>
                            )}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          </Card>
        </div>
      )}
    </div>
  )
}
