import {
  ArrowUpRight,
  CheckCircle,
  ClockCountdown,
  Database,
  FileXls,
  HardDrives,
  Plus,
  Pulse,
  Stack,
  TrendUp,
  Wallet,
} from '@phosphor-icons/react'
import { useQuery } from '@tanstack/react-query'
import { motion } from 'framer-motion'
import { API_BASE_URL, apiClient } from '../api/client'
import { KpiSparkline } from '../components/KpiSparkline'
import { RestorationMixChart } from '../components/RestorationMixChart'
import { RevenueAnalyticsChart } from '../components/RevenueAnalyticsChart'
import { SpotlightCard } from '../components/SpotlightCard'
import { translations, type Lang } from '../i18n/translations'

interface DashboardPreviewProps {
  lang: Lang
  financeLocked: boolean
  onOpenNewCase: () => void
}

const ACTIVE_DOCTORS = [
  { initials: 'AM', arInitials: 'أح', nameAr: 'د. أحمد محمود', nameEn: 'Dr. Ahmed Mahmoud', clinicAr: 'مدينة نصر', clinicEn: 'Nasr City', cases: 14, balance: 28400 },
  { initials: 'SA', arInitials: 'سع', nameAr: 'د. سارة عبد الرحمن', nameEn: 'Dr. Sara Abdelrahman', clinicAr: 'المعادي', clinicEn: 'Maadi', cases: 11, balance: 19200 },
  { initials: 'KH', arInitials: 'كح', nameAr: 'د. كريم حسن', nameEn: 'Dr. Karim Hassan', clinicAr: 'الشيخ زايد', clinicEn: 'Sheikh Zayed', cases: 9, balance: 12650 },
  { initials: 'NE', arInitials: 'نه', nameAr: 'د. نهى السيد', nameEn: 'Dr. Noha El-Sayed', clinicAr: 'مصر الجديدة', clinicEn: 'Heliopolis', cases: 7, balance: 8900 },
]

const UPCOMING_CASES = [
  { code: 'CASE-2026-0412', patientAr: 'محمد طارق', patientEn: 'Mohamed Tarek', doctorAr: 'د. أحمد محمود', doctorEn: 'Dr. Ahmed', typeAr: 'فينير إيماكس (6 أسنان)', typeEn: 'E.max Veneer (6u)', stageAr: 'الجليز', stageEn: 'Glazing', progress: 85, dueAr: 'تسليم اليوم', dueEn: 'Due Today', urgent: true },
  { code: 'CASE-2026-0415', patientAr: 'مريم عادل', patientEn: 'Mariam Adel', doctorAr: 'د. سارة عبد الرحمن', doctorEn: 'Dr. Sara', typeAr: 'زيركون لايرد (3 أسنان)', typeEn: 'Zirconia Layered (3u)', stageAr: 'التفريز', stageEn: 'Milling', progress: 55, dueAr: 'متبقي يومان', dueEn: '2 days left', urgent: false },
  { code: 'CASE-2026-0418', patientAr: 'يوسف شريف', patientEn: 'Youssef Sherif', doctorAr: 'د. كريم حسن', doctorEn: 'Dr. Karim', typeAr: 'دعامة زرعة + تاج', typeEn: 'Implant + Crown', stageAr: 'التصميم CAD', stageEn: 'CAD Design', progress: 30, dueAr: 'متأخر يوم', dueEn: '1d overdue', urgent: true },
]

const ROADMAP = [
  { phase: 'Phase 0', titleAr: 'الأساس + الهوية + Shell', titleEn: 'Foundation + Brand + Shell', status: 'done' as const },
  { phase: 'Phase 1', titleAr: 'Multi-Tenant + Auth + الصلاحيات', titleEn: 'Multi-Tenant + Auth + RBAC', status: 'next' as const },
  { phase: 'Phase 2', titleAr: 'ملف المعمل + الكتالوج + الدكاترة', titleEn: 'Lab Profile + Catalog + Doctors', status: 'planned' as const },
  { phase: 'Phase 3', titleAr: 'الحالات + FDI + الإنتاج + البحث', titleEn: 'Cases + FDI + Workflow + Search', status: 'planned' as const },
  { phase: 'Phase 4', titleAr: 'رفع وتحميل الملفات (STL/PDF/صور)', titleEn: 'Case Attachments Storage', status: 'planned' as const },
  { phase: 'Phase 5', titleAr: 'الفواتير المفردة والمجمّعة + Excel', titleEn: 'Single & Consolidated Billing + Excel', status: 'planned' as const },
  { phase: 'Phase 6', titleAr: 'المحاسبة المزدوجة + تقارير الدخل', titleEn: 'Double-Entry Accounting + P&L', status: 'planned' as const },
  { phase: 'Phase 7', titleAr: 'الفاتورة الإلكترونية ETA مصر', titleEn: 'Egypt ETA E-Invoicing v1.0', status: 'planned' as const },
  { phase: 'Phase 8', titleAr: 'ربط شاشات الويب الكاملة', titleEn: 'Full React Web Integration', status: 'planned' as const },
  { phase: 'Phase 9', titleAr: 'الديسكتوب WPF + الموبايل MAUI', titleEn: 'WPF Desktop + .NET MAUI Mobile', status: 'planned' as const },
]

const fadeUp = {
  hidden: { opacity: 0, y: 12 },
  show: (i: number) => ({
    opacity: 1,
    y: 0,
    transition: { delay: i * 0.045, duration: 0.34, ease: [0.22, 1, 0.36, 1] as const },
  }),
}

export function DashboardPreview({ lang, financeLocked, onOpenNewCase }: DashboardPreviewProps) {
  const t = translations[lang]

  const systemInfo = useQuery({
    queryKey: ['system-info'],
    queryFn: async () => {
      const { data, error } = await apiClient.GET('/api/v1/system/info')
      if (error || !data) throw new Error('API unreachable')
      return data
    },
    refetchInterval: 30_000,
    retry: 1,
  })

  const fmtMoney = (n: number) => `${n.toLocaleString('en-US')} ${t.currency}`

  return (
    <div className="space-y-5">
      {/* Live Backend API Connection Status Strip */}
      <motion.div initial="hidden" animate="show" custom={0} variants={fadeUp}>
        <SpotlightCard interactive={false} className="px-5 py-3.5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3.5">
              <span
                className="icon-badge h-11 w-11"
                style={{
                  backgroundColor: systemInfo.isSuccess
                    ? 'var(--semantic-success-bg)'
                    : systemInfo.isError
                      ? 'var(--semantic-danger-bg)'
                      : 'var(--bg-teal-tint)',
                  color: systemInfo.isSuccess
                    ? 'var(--semantic-success)'
                    : systemInfo.isError
                      ? 'var(--semantic-danger)'
                      : 'var(--brand-teal-ink)',
                }}
              >
                <HardDrives weight="duotone" size={23} />
              </span>
              <div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="text-sm font-semibold">{t.apiStatusTitle}</span>
                  <span
                    className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold"
                    style={{
                      backgroundColor: systemInfo.isSuccess
                        ? 'var(--semantic-success-bg)'
                        : systemInfo.isError
                          ? 'var(--semantic-danger-bg)'
                          : 'var(--bg-surface-subtle)',
                      color: systemInfo.isSuccess
                        ? 'var(--semantic-success)'
                        : systemInfo.isError
                          ? 'var(--semantic-danger)'
                          : 'var(--ink-muted)',
                    }}
                  >
                    <span
                      className="h-2 w-2 animate-pulse rounded-full"
                      style={{
                        backgroundColor: systemInfo.isSuccess
                          ? 'var(--semantic-success)'
                          : systemInfo.isError
                            ? 'var(--semantic-danger)'
                            : 'var(--brand-teal)',
                      }}
                    />
                    {systemInfo.isLoading
                      ? t.apiChecking
                      : systemInfo.isSuccess
                        ? t.apiConnected
                        : t.apiOffline}
                  </span>
                </div>
                <div
                  className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs"
                  style={{ color: 'var(--ink-muted)' }}
                >
                  <span className="inline-flex items-center gap-1.5">
                    <Database weight="duotone" size={15} style={{ color: 'var(--brand-teal-ink)' }} />
                    {t.dbLabel}:{' '}
                    <strong style={{ color: 'var(--ink-primary)' }}>
                      {systemInfo.data?.databaseStatus ?? '—'}
                    </strong>
                  </span>
                  <span>
                    {t.versionLabel}:{' '}
                    <bdi dir="ltr" className="font-mono-code font-medium">
                      v{systemInfo.data?.version ?? '1.0.0'}
                    </bdi>
                  </span>
                  <bdi dir="ltr" className="font-mono-code text-[11px]">
                    {API_BASE_URL}
                  </bdi>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              <a
                href={`${API_BASE_URL}/scalar`}
                target="_blank"
                rel="noreferrer"
                className="btn-surface inline-flex items-center gap-1.5 rounded-2xl px-4 py-2.5 text-xs font-semibold"
              >
                <span>{t.openScalar}</span>
                <ArrowUpRight weight="bold" size={14} className="rtl:-scale-x-100" />
              </a>
              <button
                type="button"
                onClick={onOpenNewCase}
                className="btn-coral inline-flex cursor-pointer items-center gap-1.5 rounded-2xl px-4 py-2.5 text-xs font-bold"
              >
                <Plus weight="bold" size={14} />
                <span>{t.navNewCase}</span>
              </button>
            </div>
          </div>
        </SpotlightCard>
      </motion.div>

      {/* Row 1: 4 Luxury Bento KPI Stat Cards with Sparklines & Hover Elevation */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {/* Hero Revenue Card */}
        <motion.div initial="hidden" animate="show" custom={1} variants={fadeUp}>
          <SpotlightCard variant="hero" className="h-full p-5">
            <div className="flex items-start justify-between">
              <span className="icon-badge h-11 w-11 bg-white/12 text-[#8FC3C6]">
                <Wallet weight="duotone" size={23} />
              </span>
              <span className="font-num rounded-full bg-[#4ADE80]/18 px-2.5 py-1 text-xs font-semibold text-[#4ADE80]">
                <bdi dir="ltr">+14.8%</bdi>
              </span>
            </div>
            <div className="mt-5 flex items-end justify-between gap-2">
              <div>
                <p className="text-xs font-medium text-white/70">{t.kpiRevenueTitle}</p>
                <p
                  className={`font-num mt-1.5 text-[26px] font-bold leading-none tracking-tight ${
                    financeLocked ? 'finance-blur' : ''
                  }`}
                >
                  {fmtMoney(238450)}
                </p>
                <p className="mt-2 text-[11px] text-white/55">{t.kpiRevenueSub}</p>
              </div>
              <KpiSparkline id="rev" color="#76ABAE" data={[145, 168, 160, 198, 188, 212, 238]} />
            </div>
          </SpotlightCard>
        </motion.div>

        {/* Active Cases Card */}
        <motion.div initial="hidden" animate="show" custom={2} variants={fadeUp}>
          <SpotlightCard className="h-full p-5">
            <div className="flex items-start justify-between">
              <span
                className="icon-badge h-11 w-11"
                style={{ backgroundColor: 'var(--bg-teal-tint)', color: 'var(--brand-teal-ink)' }}
              >
                <Stack weight="duotone" size={23} />
              </span>
              <span
                className="font-num rounded-full px-2.5 py-1 text-xs font-semibold"
                style={{ backgroundColor: 'var(--semantic-success-bg)', color: 'var(--semantic-success)' }}
              >
                <bdi dir="ltr">+9.2%</bdi>
              </span>
            </div>
            <div className="mt-5 flex items-end justify-between gap-2">
              <div>
                <p className="text-xs font-medium" style={{ color: 'var(--ink-muted)' }}>
                  {t.kpiActiveTitle}
                </p>
                <p className="font-num mt-1.5 text-[28px] font-bold leading-none">34</p>
                <p className="mt-2 text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                  {t.kpiActiveSub}
                </p>
              </div>
              <KpiSparkline id="cases" color="#3A7578" data={[22, 27, 25, 31, 29, 32, 34]} />
            </div>
          </SpotlightCard>
        </motion.div>

        {/* Ready / Due Today Card */}
        <motion.div initial="hidden" animate="show" custom={3} variants={fadeUp}>
          <SpotlightCard className="h-full p-5">
            <div className="flex items-start justify-between">
              <span
                className="icon-badge h-11 w-11"
                style={{ backgroundColor: 'var(--bg-coral-tint)', color: 'var(--accent-coral)' }}
              >
                <ClockCountdown weight="duotone" size={23} />
              </span>
              <span
                className="rounded-full px-2.5 py-1 text-xs font-semibold"
                style={{ backgroundColor: 'var(--bg-coral-tint)', color: 'var(--accent-coral-ink)' }}
              >
                {t.kpiDueBadge}
              </span>
            </div>
            <div className="mt-5 flex items-end justify-between gap-2">
              <div>
                <p className="text-xs font-medium" style={{ color: 'var(--ink-muted)' }}>
                  {t.kpiDueTitle}
                </p>
                <p className="font-num mt-1.5 text-[28px] font-bold leading-none">11</p>
                <p className="mt-2 text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                  {t.kpiDueSub}
                </p>
              </div>
              <KpiSparkline id="due" color="#FF5722" data={[6, 8, 7, 12, 9, 10, 11]} />
            </div>
          </SpotlightCard>
        </motion.div>

        {/* Doctor Receivables Card */}
        <motion.div initial="hidden" animate="show" custom={4} variants={fadeUp}>
          <SpotlightCard className="h-full p-5">
            <div className="flex items-start justify-between">
              <span
                className="icon-badge h-11 w-11"
                style={{ backgroundColor: 'var(--bg-surface-subtle)', color: 'var(--ink-primary)' }}
              >
                <TrendUp weight="duotone" size={23} />
              </span>
              <span
                className="rounded-full px-2.5 py-1 text-xs font-semibold"
                style={{ backgroundColor: 'var(--semantic-warning-bg)', color: 'var(--semantic-warning)' }}
              >
                {t.kpiPaidBadge}
              </span>
            </div>
            <div className="mt-5 flex items-end justify-between gap-2">
              <div>
                <p className="text-xs font-medium" style={{ color: 'var(--ink-muted)' }}>
                  {t.kpiReceivablesTitle}
                </p>
                <p
                  className={`font-num mt-1.5 text-[26px] font-bold leading-none ${
                    financeLocked ? 'finance-blur' : ''
                  }`}
                >
                  {fmtMoney(69150)}
                </p>
                <p className="mt-2 text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                  {t.kpiReceivablesSub}
                </p>
              </div>
              <KpiSparkline id="rec" color="#76ABAE" data={[82, 79, 75, 77, 72, 71, 69]} />
            </div>
          </SpotlightCard>
        </motion.div>
      </div>

      {/* Row 2: Studio-Grade Recharts Analytics Bento */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <motion.div initial="hidden" animate="show" custom={5} variants={fadeUp} className="xl:col-span-8">
          <SpotlightCard className="h-full">
            <RevenueAnalyticsChart
              lang={lang}
              financeLocked={financeLocked}
              title={t.chartRevenueTitle}
              subtitle={t.chartRevenueSub}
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
            />
          </SpotlightCard>
        </motion.div>
      </div>

      {/* Row 3: Active Doctors + Upcoming Deadlines & Roadmap */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        {/* Active Doctors Interactive List */}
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
              {ACTIVE_DOCTORS.map((doc) => (
                <div
                  key={doc.nameEn}
                  className="group/doc flex cursor-pointer items-center justify-between gap-3 rounded-2xl border p-3 transition-all duration-200 hover:-translate-y-0.5 hover:border-[var(--border-hover)]"
                  style={{
                    backgroundColor: 'var(--bg-surface-2)',
                    borderColor: 'var(--border-hairline)',
                  }}
                >
                  <div className="flex items-center gap-3">
                    <span
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl text-xs font-bold transition-transform duration-200 group-hover/doc:scale-105"
                      style={{
                        background: 'linear-gradient(135deg, var(--bg-teal-tint-strong), var(--bg-teal-tint))',
                        color: 'var(--brand-teal-ink)',
                      }}
                    >
                      {lang === 'ar' ? doc.arInitials : doc.initials}
                    </span>
                    <div>
                      <p className="text-sm font-semibold transition-colors group-hover/doc:text-[var(--brand-teal-ink)]">
                        {lang === 'ar' ? doc.nameAr : doc.nameEn}
                      </p>
                      <p className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                        {lang === 'ar' ? doc.clinicAr : doc.clinicEn} ·{' '}
                        <span className="font-num font-semibold">{doc.cases}</span> {t.activeCasesShort}
                      </p>
                    </div>
                  </div>
                  <div className="text-end">
                    <p className={`font-num text-xs font-bold ${financeLocked ? 'finance-blur' : ''}`}>
                      {fmtMoney(doc.balance)}
                    </p>
                    <span
                      className="mt-1 inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[10px] font-semibold transition-all duration-150 group-hover/doc:bg-[var(--bg-teal-tint-strong)] group-hover/doc:text-[var(--brand-teal-ink)]"
                      style={{ backgroundColor: 'var(--bg-surface-subtle)', color: 'var(--ink-secondary)' }}
                    >
                      <FileXls weight="duotone" size={13} />
                      {t.exportExcelShort}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </SpotlightCard>
        </motion.div>

        {/* Upcoming Deadlines + Interactive Phased Roadmap */}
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

            <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3">
              {UPCOMING_CASES.map((c) => (
                <div
                  key={c.code}
                  className="group/case flex cursor-pointer flex-col justify-between rounded-2xl border p-4 transition-all duration-200 hover:-translate-y-1 hover:border-[var(--border-hover)]"
                  style={{
                    backgroundColor: 'var(--bg-surface-2)',
                    borderColor: 'var(--border-hairline)',
                  }}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <bdi dir="ltr" className="font-mono-code text-[11px] font-semibold" style={{ color: 'var(--brand-teal-ink)' }}>
                        {c.code}
                      </bdi>
                      <span
                        className="rounded-full px-2.5 py-0.5 text-[10px] font-semibold"
                        style={{
                          backgroundColor: c.urgent ? 'var(--bg-coral-tint)' : 'var(--bg-teal-tint)',
                          color: c.urgent ? 'var(--accent-coral-ink)' : 'var(--brand-teal-ink)',
                        }}
                      >
                        {lang === 'ar' ? c.dueAr : c.dueEn}
                      </span>
                    </div>
                    <p className="mt-2.5 text-sm font-bold">{lang === 'ar' ? c.patientAr : c.patientEn}</p>
                    <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>
                      {lang === 'ar' ? c.doctorAr : c.doctorEn}
                    </p>
                    <p className="mt-1.5 text-[11px] font-medium" style={{ color: 'var(--ink-secondary)' }}>
                      {lang === 'ar' ? c.typeAr : c.typeEn}
                    </p>
                  </div>

                  <div className="mt-4">
                    <div className="mb-1.5 flex items-center justify-between text-[11px]">
                      <span style={{ color: 'var(--ink-muted)' }}>
                        {lang === 'ar' ? c.stageAr : c.stageEn}
                      </span>
                      <span className="font-num font-bold">{c.progress}%</span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full" style={{ backgroundColor: 'var(--bg-surface-subtle)' }}>
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{ width: `${c.progress}%` }}
                        transition={{ duration: 0.75, ease: [0.22, 1, 0.36, 1] }}
                        className="h-full rounded-full"
                        style={{
                          background: c.urgent
                            ? 'linear-gradient(90deg, #FF5722, #FF8A65)'
                            : 'linear-gradient(90deg, #3A7578, #76ABAE)',
                        }}
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Phased Execution Roadmap */}
            <div className="mt-5 border-t pt-4" style={{ borderColor: 'var(--border-hairline)' }}>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs font-bold">{t.roadmapTitle}</h3>
                <span className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                  {t.roadmapSub}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                {ROADMAP.map((item) => (
                  <div
                    key={item.phase}
                    className="rounded-xl border px-2.5 py-2 text-[11px] transition-all duration-150 hover:-translate-y-0.5 hover:border-[var(--brand-teal)]"
                    style={{
                      backgroundColor:
                        item.status === 'done'
                          ? 'var(--bg-teal-tint)'
                          : item.status === 'next'
                            ? 'var(--bg-coral-tint)'
                            : 'var(--bg-surface-2)',
                      borderColor:
                        item.status === 'done'
                          ? 'var(--brand-teal)'
                          : item.status === 'next'
                            ? 'var(--accent-coral)'
                            : 'var(--border-hairline)',
                    }}
                  >
                    <div className="flex items-center justify-between font-semibold">
                      <bdi dir="ltr" className="font-mono-code text-[10px]">
                        {item.phase}
                      </bdi>
                      {item.status === 'done' && (
                        <CheckCircle weight="fill" size={14} style={{ color: 'var(--brand-teal-ink)' }} />
                      )}
                    </div>
                    <p className="mt-1 line-clamp-2 font-medium leading-snug">
                      {lang === 'ar' ? item.titleAr : item.titleEn}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </SpotlightCard>
        </motion.div>
      </div>
    </div>
  )
}
