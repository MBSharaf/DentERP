import {
  ArrowUpRight,
  ClockCountdown,
  CubeTransparent,
  Database,
  FileXls,
  HandGrabbing,
  Package,
  Plus,
  Pulse,
  Stack,
  TrendUp,
  UserCircle,
  UsersThree,
  Wallet,
  WarningCircle,
} from '@phosphor-icons/react'
import { useQuery } from '@tanstack/react-query'
import { motion } from 'framer-motion'
import { lazy, Suspense, useEffect, useState } from 'react'
import { API_BASE_URL, authedJson, downloadAuthedFile } from '../api/client'
import { fmtMoney } from '../api/enums'
import type { CrownStageIndex } from '../components/DentalCrown3D'
import { KpiSparkline } from '../components/KpiSparkline'
import { RestorationMixChart, type RestorationMixInput } from '../components/RestorationMixChart'
import { RevenueAnalyticsChart, type PeriodKey, type RevenuePoint } from '../components/RevenueAnalyticsChart'
import { SpotlightCard } from '../components/SpotlightCard'
import { useAuth } from '../context/AuthContext'
import { translations, type Lang } from '../i18n/translations'

const DentalCrown3D = lazy(() => import('../components/DentalCrown3D').then((m) => ({ default: m.DentalCrown3D })))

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
}

const CROWN_STAGES: { idx: CrownStageIndex; code: string; ar: string; en: string; descAr: string; descEn: string }[] = [
  { idx: 0, code: '01', ar: 'التصميم CAD', en: 'CAD Design', descAr: 'شبكة ثلاثية الأبعاد + مسح ليزر رقمي', descEn: '3D wireframe mesh + laser scan' },
  { idx: 1, code: '02', ar: 'التفريز CAM', en: 'CAM Milling', descAr: 'تفريز قرص الزيركون بمسارات CNC', descEn: '5-axis zirconia CNC toolpaths' },
  { idx: 2, code: '03', ar: 'الطبقات', en: 'Layering', descAr: 'بناء طبقات البورسلين والشفافية', descEn: 'Porcelain dentin & translucency' },
  { idx: 3, code: '04', ar: 'الجليز', en: 'Final Glaze', descAr: 'لمعة السيراميك النهائية جاهزة للتسليم', descEn: 'Mirror-gloss ceramic finish' },
]

const fadeUp = {
  hidden: { opacity: 0, y: 12 },
  show: (i: number) => ({
    opacity: 1,
    y: 0,
    transition: { delay: i * 0.045, duration: 0.34, ease: [0.22, 1, 0.36, 1] as const },
  }),
}

export function DashboardView({
  lang,
  financeLocked,
  onOpenNewCase,
  onOpenCase,
  onOpenDoctor,
  onOpenInventory,
  onOpenDispatch,
}: DashboardViewProps) {
  const t = translations[lang]
  const { user } = useAuth()
  const [crownStage, setCrownStage] = useState<CrownStageIndex>(0)
  const [autoCycle, setAutoCycle] = useState(true)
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

  useEffect(() => {
    if (!autoCycle) return
    const timer = window.setInterval(() => {
      setCrownStage((prev) => ((prev + 1) % 4) as CrownStageIndex)
    }, 4200)
    return () => window.clearInterval(timer)
  }, [autoCycle])

  const systemInfo = useQuery({
    queryKey: ['system-info'],
    queryFn: () => authedJson<{ databaseStatus: string; version: string }>('/api/v1/system/info'),
    refetchInterval: 45_000,
    retry: 1,
  })

  const dashboard = useQuery({
    queryKey: ['dashboard-executive', period],
    queryFn: () => authedJson<ExecutiveDashboardDto>(`/api/v1/dashboard/executive?period=${period}`),
  })

  const d = dashboard.data
  const activeStageMeta = CROWN_STAGES[crownStage]
  const labName =
    lang === 'ar'
      ? user?.labNameAr || t.labWorkspace
      : user?.labNameEn || t.labWorkspace

  const revDeltaPct = d
    ? d.previousMonthRevenue > 0
      ? Math.round(((d.monthlyRevenue - d.previousMonthRevenue) / d.previousMonthRevenue) * 100)
      : d.monthlyRevenue > 0
        ? 100
        : 0
    : 0

  const collectionRate =
    d && d.monthlyRevenue > 0 ? Math.min(100, Math.round((d.monthlyCollected / d.monthlyRevenue) * 100)) : 0

  const revSpark = (d?.revenueSeries ?? []).map((p) => Math.max(1, p.invoiced))
  const colSpark = (d?.revenueSeries ?? []).map((p) => Math.max(1, p.collected))

  return (
    <div className="space-y-5">
      {/* Executive 3D CAD/CAM Studio Hero Banner */}
      <motion.div initial="hidden" animate="show" custom={0} variants={fadeUp}>
        <SpotlightCard variant="hero" className="p-4 sm:p-6">
          <div className="grid grid-cols-1 items-center gap-4 sm:gap-5 lg:grid-cols-12">
            <div className="space-y-3 sm:space-y-4 lg:col-span-7 xl:col-span-8">
              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2.5 text-[11px] sm:text-xs">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1 font-semibold text-white backdrop-blur-sm">
                  <span
                    className="h-2 w-2 animate-pulse rounded-full"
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
                  <Database weight="duotone" size={14} className="text-[#8FC3C6]" />
                  SQL Server: <strong className="text-white">{systemInfo.data?.databaseStatus ?? '—'}</strong>
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#76ABAE]/20 px-2.5 py-1 text-[#9FD0D3]">
                  <CubeTransparent weight="duotone" size={14} />
                  {lang === 'ar' ? '3D Studio' : '3D Studio'}
                </span>
              </div>

              <div>
                <h2 className="font-display text-xl font-bold tracking-tight text-white sm:text-[28px]">
                  {labName}
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-white/75 sm:text-sm">
                  {lang === 'ar'
                    ? `${activeStageMeta.ar} — ${activeStageMeta.descAr}. صافي ربح الشهر: ${financeLocked ? '••••' : fmtMoney(d?.netProfitThisMonth ?? 0, lang)} · الدكاترة: ${d?.totalDoctorsCount ?? 0}`
                    : `${activeStageMeta.en} — ${activeStageMeta.descEn}. Monthly net profit: ${financeLocked ? '••••' : fmtMoney(d?.netProfitThisMonth ?? 0, lang)} · Active doctors: ${d?.totalDoctorsCount ?? 0}`}
                </p>
              </div>

              {/* 4-Stage Interactive 3D Material Morph Controls (2x2 on mobile, inline flex on tablet/desktop) */}
              <div className="grid grid-cols-2 gap-1.5 sm:flex sm:flex-wrap sm:gap-2">
                {CROWN_STAGES.map((st) => {
                  const isActive = crownStage === st.idx
                  return (
                    <button
                      key={st.code}
                      type="button"
                      onClick={() => {
                        setAutoCycle(false)
                        setCrownStage(st.idx)
                      }}
                      className="relative cursor-pointer rounded-xl px-2.5 sm:px-3 py-1.5 text-[11px] sm:text-xs font-semibold transition-all duration-200 hover:-translate-y-0.5 text-center sm:text-start"
                      style={{
                        backgroundColor: isActive ? '#76ABAE' : 'rgba(255,255,255,0.08)',
                        color: isActive ? '#0E1316' : 'rgba(245,245,245,0.82)',
                        boxShadow: isActive ? '0 8px 20px -6px rgba(118,171,174,0.65)' : 'none',
                      }}
                    >
                      <bdi dir="ltr" className="font-mono-code me-1 opacity-75">
                        {st.code}
                      </bdi>
                      {lang === 'ar' ? st.ar : st.en}
                    </button>
                  )
                })}
              </div>

              {/* Action Row */}
              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={onOpenNewCase}
                  className="btn-coral inline-flex flex-1 sm:flex-none justify-center cursor-pointer items-center gap-1.5 rounded-2xl px-4 py-2.5 text-xs font-bold"
                >
                  <Plus weight="bold" size={14} />
                  <span>{t.navNewCase}</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenInventory}
                  className="inline-flex flex-1 sm:flex-none justify-center cursor-pointer items-center gap-1.5 rounded-2xl border border-white/15 bg-white/8 px-4 py-2.5 text-xs font-semibold text-white transition-all duration-150 hover:-translate-y-0.5 hover:border-[#76ABAE] hover:bg-white/14"
                >
                  <Package weight="duotone" size={15} className="text-[#8FC3C6]" />
                  <span>{t.navInventory}</span>
                </button>
                {import.meta.env.DEV && (
                  <a
                    href={`${API_BASE_URL}/scalar`}
                    target="_blank"
                    rel="noreferrer"
                    className="hidden sm:inline-flex items-center gap-1.5 rounded-2xl border border-white/15 bg-white/8 px-4 py-2.5 text-xs font-semibold text-white transition-all duration-150 hover:-translate-y-0.5 hover:border-[#76ABAE] hover:bg-white/14"
                  >
                    <span>{t.openScalar}</span>
                    <ArrowUpRight weight="bold" size={14} className="rtl:-scale-x-100" />
                  </a>
                )}
              </div>
            </div>

            {/* Live WebGL 3D Morphing Dental Crown Stage */}
            <div className="relative flex flex-col items-center justify-center lg:col-span-5 xl:col-span-4">
              <div
                className="relative h-[165px] sm:h-[205px] w-full overflow-hidden rounded-2xl border border-white/10"
                style={{
                  background:
                    'radial-gradient(65% 65% at 50% 48%, rgba(118, 171, 174, 0.22) 0%, rgba(14, 17, 21, 0.45) 100%)',
                }}
              >
                <Suspense fallback={<div className="flex h-full items-center justify-center text-xs text-white/60">3D CAD</div>}>
                  <DentalCrown3D stage={crownStage} className="h-full w-full" />
                </Suspense>
                <div className="pointer-events-none absolute bottom-2.5 inset-x-3 flex items-center justify-between text-[10px] text-white/65">
                  <span className="inline-flex items-center gap-1 rounded-full bg-black/35 px-2.5 py-0.5 backdrop-blur-md">
                    <HandGrabbing weight="duotone" size={12} className="text-[#8FC3C6]" />
                    {lang === 'ar' ? 'اسحب لتدوير 360°' : 'Drag to orbit 360°'}
                  </span>
                  <span className="font-mono-code rounded-full bg-black/35 px-2 py-0.5 text-[#FF8E6B] backdrop-blur-md">
                    WebGL 3D
                  </span>
                </div>
              </div>
            </div>
          </div>
        </SpotlightCard>
      </motion.div>

      {/* Row 1: 4 Live Bento KPI Stat Cards (Crisp 2x2 Mobile Bento Grid -> 4-col Desktop!) */}
      <div className="grid grid-cols-2 gap-2.5 sm:gap-4 xl:grid-cols-4">
        <motion.div initial="hidden" animate="show" custom={1} variants={fadeUp}>
          <SpotlightCard variant="hero" tilt3d className="h-full p-3.5 sm:p-5">
            <div className="flex items-start justify-between gap-1">
              <span className="icon-badge h-9 w-9 sm:h-11 sm:w-11 bg-white/12 text-[#8FC3C6]">
                <Wallet weight="duotone" size={20} />
              </span>
              <span className="font-num rounded-full bg-[#4ADE80]/18 px-2 py-0.5 text-[10px] sm:text-xs font-semibold text-[#4ADE80]">
                <bdi dir="ltr">{revDeltaPct >= 0 ? `+${revDeltaPct}%` : `${revDeltaPct}%`}</bdi>
              </span>
            </div>
            <div className="mt-3.5 sm:mt-5 flex items-end justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-[11px] sm:text-xs font-medium text-white/70">{t.kpiRevenueTitle}</p>
                <p className={`font-num mt-1.5 text-base sm:text-[24px] font-bold leading-tight tracking-tight ${financeLocked ? 'finance-blur' : ''}`}>
                  {fmtMoney(d?.monthlyRevenue ?? 0, lang)}
                </p>
                <p className="mt-1.5 truncate text-[10px] sm:text-[11px] text-white/55">
                  {lang === 'ar' ? `تحصيل: ${financeLocked ? '•••' : fmtMoney(d?.monthlyCollected ?? 0, lang)}` : `Paid: ${financeLocked ? '•••' : fmtMoney(d?.monthlyCollected ?? 0, lang)}`}
                </p>
              </div>
              <div className="hidden sm:block shrink-0">
                <KpiSparkline id="rev" color="#76ABAE" data={revSpark.length >= 2 ? revSpark : [10, 14, 18, 22]} />
              </div>
            </div>
          </SpotlightCard>
        </motion.div>

        <motion.div initial="hidden" animate="show" custom={2} variants={fadeUp}>
          <SpotlightCard tilt3d className="h-full p-3.5 sm:p-5">
            <div className="flex items-start justify-between gap-1">
              <span className="icon-badge h-9 w-9 sm:h-11 sm:w-11" style={{ backgroundColor: 'var(--bg-teal-tint)', color: 'var(--brand-teal-ink)' }}>
                <Stack weight="duotone" size={20} />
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
          </SpotlightCard>
        </motion.div>

        <motion.div initial="hidden" animate="show" custom={3} variants={fadeUp}>
          <SpotlightCard tilt3d className="h-full p-3.5 sm:p-5">
            <div className="flex items-start justify-between gap-1">
              <span className="icon-badge h-9 w-9 sm:h-11 sm:w-11" style={{ backgroundColor: 'var(--bg-coral-tint)', color: 'var(--accent-coral)' }}>
                <ClockCountdown weight="duotone" size={20} />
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
          </SpotlightCard>
        </motion.div>

        <motion.div initial="hidden" animate="show" custom={4} variants={fadeUp}>
          <SpotlightCard tilt3d className="h-full p-3.5 sm:p-5">
            <div className="flex items-start justify-between gap-1">
              <span className="icon-badge h-9 w-9 sm:h-11 sm:w-11" style={{ backgroundColor: 'var(--bg-surface-subtle)', color: 'var(--ink-primary)' }}>
                <TrendUp weight="duotone" size={20} />
              </span>
              <span className="rounded-full px-2 py-0.5 text-[10px] sm:text-xs font-semibold" style={{ backgroundColor: 'var(--semantic-warning-bg)', color: 'var(--semantic-warning)' }}>
                {lang === 'ar' ? `${collectionRate}%` : `${collectionRate}%`}
              </span>
            </div>
            <div className="mt-3.5 sm:mt-5 flex items-end justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-[11px] sm:text-xs font-medium" style={{ color: 'var(--ink-muted)' }}>{t.kpiReceivablesTitle}</p>
                <p className={`font-num mt-1.5 text-base sm:text-[24px] font-bold leading-tight ${financeLocked ? 'finance-blur' : ''}`}>
                  {fmtMoney(d?.totalReceivables ?? 0, lang)}
                </p>
                <p className="mt-1.5 truncate text-[10px] sm:text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                  {lang === 'ar' ? `مصروفات: ${financeLocked ? '•••' : fmtMoney(d?.monthlyExpenses ?? 0, lang)}` : `Exp: ${financeLocked ? '•••' : fmtMoney(d?.monthlyExpenses ?? 0, lang)}`}
                </p>
              </div>
              <div className="hidden sm:block shrink-0">
                <KpiSparkline id="rec" color="#76ABAE" data={colSpark.length >= 2 ? colSpark : [8, 12, 10, 14]} />
              </div>
            </div>
          </SpotlightCard>
        </motion.div>
      </div>

      {/* Warehouse Materials Spend & Supplier Debts Strip */}
      <motion.div initial="hidden" animate="show" custom={4.5} variants={fadeUp}>
        <SpotlightCard interactive={false} className="p-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="grid flex-1 grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="flex items-center gap-3 rounded-2xl border px-3.5 py-2.5" style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}>
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl" style={{ backgroundColor: 'var(--bg-teal-tint)', color: 'var(--brand-teal-ink)' }}>
                  <Package weight="duotone" size={19} />
                </span>
                <div>
                  <p className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                    {lang === 'ar' ? 'مشتريات الخامات هذا الشهر' : 'Materials Spend (This Month)'}
                  </p>
                  <p className={`font-num text-sm font-bold ${financeLocked ? 'finance-blur' : ''}`}>
                    {fmtMoney(d?.totalMaterialsSpendThisMonth ?? 0, lang)}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3 rounded-2xl border px-3.5 py-2.5" style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}>
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl" style={{ backgroundColor: 'var(--bg-coral-tint)', color: 'var(--accent-coral-ink)' }}>
                  <Wallet weight="duotone" size={19} />
                </span>
                <div>
                  <p className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                    {t.kpiPayablesTitle}
                  </p>
                  <p className={`font-num text-sm font-bold ${financeLocked ? 'finance-blur' : ''}`} style={{ color: (d?.totalSupplierPayables ?? 0) > 0 ? 'var(--accent-coral-ink)' : 'var(--semantic-success)' }}>
                    {fmtMoney(d?.totalSupplierPayables ?? 0, lang)}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3 rounded-2xl border px-3.5 py-2.5" style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}>
                <span
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
                  style={{
                    backgroundColor: (d?.lowStockItemsCount ?? 0) > 0 ? 'var(--bg-coral-tint)' : 'var(--semantic-success-bg)',
                    color: (d?.lowStockItemsCount ?? 0) > 0 ? 'var(--accent-coral-ink)' : 'var(--semantic-success)',
                  }}
                >
                  <WarningCircle weight="duotone" size={19} />
                </span>
                <div>
                  <p className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                    {lang === 'ar' ? 'تنبيهات نقص المخزون' : 'Low Stock Alerts'}
                  </p>
                  <p className="font-num text-sm font-bold">
                    {d?.lowStockItemsCount ?? 0}{' '}
                    <span className="text-xs font-normal" style={{ color: 'var(--ink-muted)' }}>
                      {lang === 'ar' ? 'صنف' : 'items'}
                    </span>
                  </p>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={onOpenInventory}
              className="btn-surface inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-bold"
              style={{ color: 'var(--brand-teal-ink)' }}
            >
              <Package weight="duotone" size={16} />
              {lang === 'ar' ? 'إدارة المخزن والديون' : 'Open Warehouse'}
              <ArrowUpRight weight="bold" size={14} className="rtl:-scale-x-100" />
            </button>
          </div>
        </SpotlightCard>
      </motion.div>

      {/* Row 2: Live Recharts Analytics Bento */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <motion.div initial="hidden" animate="show" custom={5} variants={fadeUp} className="xl:col-span-8">
          <SpotlightCard className="h-full">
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
          </SpotlightCard>
        </motion.div>

        <motion.div initial="hidden" animate="show" custom={6} variants={fadeUp} className="xl:col-span-4">
          <SpotlightCard className="h-full">
            <RestorationMixChart
              lang={lang}
              title={t.chartMixTitle}
              subtitle={t.chartMixSub}
              unitsWord={t.unitsWord}
              items={d?.restorationMix ?? []}
            />
          </SpotlightCard>
        </motion.div>
      </div>

      {/* Row 3: Live Top Doctors (with 1-Click Excel!) + Live Upcoming / Urgent Cases */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <motion.div initial="hidden" animate="show" custom={7} variants={fadeUp} className="xl:col-span-5">
          <SpotlightCard className="h-full p-5 sm:p-6">
            <div className="flex items-start justify-between">
              <div>
                <h2 className="font-display text-base font-bold">{t.doctorsStripTitle}</h2>
                <p className="mt-0.5 text-xs" style={{ color: 'var(--ink-muted)' }}>
                  {t.doctorsStripSub}
                </p>
              </div>
              <ArrowUpRight weight="bold" size={18} className="rtl:-scale-x-100" style={{ color: 'var(--ink-muted)' }} />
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
                    onClick={() => onOpenDoctor(doc.doctorId)}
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
                        <FileXls weight="duotone" size={13} />
                        {t.exportExcelShort}
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </SpotlightCard>
        </motion.div>

        <motion.div initial="hidden" animate="show" custom={8} variants={fadeUp} className="xl:col-span-7">
          <SpotlightCard className="h-full p-5 sm:p-6">
            <div className="flex items-start justify-between">
              <div>
                <h2 className="font-display text-base font-bold">{t.dueFeedTitle}</h2>
                <p className="mt-0.5 text-xs" style={{ color: 'var(--ink-muted)' }}>
                  {t.dueFeedSub}
                </p>
              </div>
              <Pulse weight="duotone" size={20} style={{ color: 'var(--brand-teal)' }} />
            </div>

            {(d?.urgentFeed ?? []).length === 0 ? (
              <p className="py-12 text-center text-xs" style={{ color: 'var(--ink-muted)' }}>
                {lang === 'ar' ? 'كل الحالات مكتملة — أضف حالة جديدة للبدء.' : 'All caught up — register a new case to start tracking.'}
              </p>
            ) : (
              <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
                {(d?.urgentFeed ?? []).slice(0, 6).map((c) => (
                  <div
                    key={c.id}
                    onClick={() => onOpenCase(c.id)}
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
                        <motion.div
                          initial={{ width: 0 }}
                          animate={{ width: `${c.progressPercent}%` }}
                          transition={{ duration: 0.75, ease: [0.22, 1, 0.36, 1] }}
                          className="h-full rounded-full"
                          style={{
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
          </SpotlightCard>
        </motion.div>
      </div>

      {/* Live Technicians Workload & Assigned Cases Board (Visible to Supervisor, LabOwner & LabManager!) */}
      {canSeeTechWorkload && (liveTechsQuery.data?.length ?? 0) > 0 && (
        <motion.div initial="hidden" animate="show" custom={8} variants={fadeUp}>
          <SpotlightCard interactive={false} className="p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <UsersThree weight="duotone" size={20} style={{ color: 'var(--brand-teal-ink)' }} />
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
                  <UsersThree weight="bold" size={14} />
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
                        <UserCircle weight="duotone" size={22} style={{ color: 'var(--brand-teal-ink)' }} className="shrink-0" />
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
          </SpotlightCard>
        </motion.div>
      )}
    </div>
  )
}
