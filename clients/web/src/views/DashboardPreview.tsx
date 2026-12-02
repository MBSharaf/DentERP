import { useQuery } from '@tanstack/react-query'
import {
  Activity,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  Database,
  ExternalLink,
  FileSpreadsheet,
  Layers,
  Server,
  TrendingUp,
  Wallet,
} from 'lucide-react'
import { useState } from 'react'
import { API_BASE_URL, apiClient } from '../api/client'
import { translations, type Lang } from '../i18n/translations'

interface DashboardPreviewProps {
  lang: Lang
  financeLocked: boolean
  onOpenNewCase: () => void
}

const MONTHLY_SERIES = [
  { monthAr: 'يناير', monthEn: 'Jan', invoiced: 145, collected: 128, expenses: 62 },
  { monthAr: 'فبراير', monthEn: 'Feb', invoiced: 178, collected: 156, expenses: 68 },
  { monthAr: 'مارس', monthEn: 'Mar', invoiced: 162, collected: 149, expenses: 64 },
  { monthAr: 'أبريل', monthEn: 'Apr', invoiced: 214, collected: 196, expenses: 74, highlight: true },
  { monthAr: 'مايو', monthEn: 'May', invoiced: 188, collected: 171, expenses: 69 },
  { monthAr: 'يونيو', monthEn: 'Jun', invoiced: 204, collected: 182, expenses: 72 },
  { monthAr: 'يوليو', monthEn: 'Jul', invoiced: 238, collected: 215, expenses: 79 },
]

const RESTORATION_MIX = [
  { nameAr: 'زيركون مونوليثيك', nameEn: 'Zirconia Monolithic', units: 218, pct: 42, delta: '+8.4%', color: '#76ABAE' },
  { nameAr: 'إيماكس بريس / فينير', nameEn: 'E.max Crown / Veneer', units: 146, pct: 28, delta: '+5.1%', color: '#303841' },
  { nameAr: 'زرعات ودعامات', nameEn: 'Implant Abutment', units: 84, pct: 16, delta: '+12.2%', color: '#FF5722' },
  { nameAr: 'PFM وأطقم', nameEn: 'PFM & Removable', units: 72, pct: 14, delta: '-1.4%', color: '#9BA6B2' },
]

const ACTIVE_DOCTORS = [
  { initials: 'أح', nameAr: 'د. أحمد محمود', nameEn: 'Dr. Ahmed Mahmoud', clinic: 'مدينة نصر', cases: 14, balance: 28400 },
  { initials: 'سع', nameAr: 'د. سارة عبد الرحمن', nameEn: 'Dr. Sara Abdelrahman', clinic: 'المعادي', cases: 11, balance: 19200 },
  { initials: 'كح', nameAr: 'د. كريم حسن', nameEn: 'Dr. Karim Hassan', clinic: 'الشيخ زايد', cases: 9, balance: 12650 },
  { initials: 'نه', nameAr: 'د. نهى السيد', nameEn: 'Dr. Noha El-Sayed', clinic: 'مصر الجديدة', cases: 7, balance: 8900 },
]

const UPCOMING_CASES = [
  { code: 'CASE-2026-0412', patientAr: 'محمد طارق', patientEn: 'Mohamed Tarek', doctorAr: 'د. أحمد محمود', doctorEn: 'Dr. Ahmed', typeAr: 'فينير إيماكس (6 أسنان)', typeEn: 'E.max Veneer (6u)', stageAr: 'الجليز', stageEn: 'Glazing', progress: 85, dueAr: 'تسليم اليوم', dueEn: 'Due Today', urgent: true },
  { code: 'CASE-2026-0415', patientAr: 'مريم عادل', patientEn: 'Mariam Adel', doctorAr: 'د. سارة عبد الرحمن', doctorEn: 'Dr. Sara', typeAr: 'زيركون لايرد (3 أسنان)', typeEn: 'Zirconia Layered (3u)', stageAr: 'التفريز', stageEn: 'Milling', progress: 55, dueAr: 'متبقي يومان', dueEn: '2 days left', urgent: false },
  { code: 'CASE-2026-0418', patientAr: 'يوسف شريف', patientEn: 'Youssef Sherif', doctorAr: 'د. كريم حسن', doctorEn: 'Dr. Karim', typeAr: 'دعامة زرعة + تاج', typeEn: 'Implant + Crown', stageAr: 'التصميم CAD', stageEn: 'CAD Design', progress: 30, dueAr: 'متأخر يوم', dueEn: '1d overdue', urgent: true },
]

const ROADMAP = [
  { phase: 'Phase 0', titleAr: 'الأساس + الهوية + Shell', titleEn: 'Foundation + Brand + Shell', status: 'done' as const },
  { phase: 'Phase 1', titleAr: 'Multi-Tenant + تسجيل الدخول + الصلاحيات', titleEn: 'Multi-Tenant + Auth + RBAC', status: 'next' as const },
  { phase: 'Phase 2', titleAr: 'ملف المعمل + الكتالوج + الدكاترة', titleEn: 'Lab Profile + Catalog + Doctors', status: 'planned' as const },
  { phase: 'Phase 3', titleAr: 'الحالات + FDI + الإنتاج + البحث', titleEn: 'Cases + FDI + Workflow + Search', status: 'planned' as const },
  { phase: 'Phase 4', titleAr: 'رفع وتحميل الملفات (STL/PDF/صور)', titleEn: 'Case Attachments Storage', status: 'planned' as const },
  { phase: 'Phase 5', titleAr: 'الفواتير المفردة والمجمّعة + PDF/Excel', titleEn: 'Single & Consolidated Billing + Excel', status: 'planned' as const },
  { phase: 'Phase 6', titleAr: 'المحاسبة المزدوجة + تقارير الدخل', titleEn: 'Double-Entry Accounting + P&L', status: 'planned' as const },
  { phase: 'Phase 7', titleAr: 'الفاتورة الإلكترونية ETA مصر', titleEn: 'Egypt ETA E-Invoicing v1.0', status: 'planned' as const },
  { phase: 'Phase 8', titleAr: 'ربط شاشات الويب الكاملة', titleEn: 'Full React Web Integration', status: 'planned' as const },
  { phase: 'Phase 9', titleAr: 'تطبيق الديسكتوب WPF + الموبايل MAUI', titleEn: 'WPF Desktop + .NET MAUI Mobile', status: 'planned' as const },
]

export function DashboardPreview({ lang, financeLocked, onOpenNewCase }: DashboardPreviewProps) {
  const t = translations[lang]
  const [hoveredIdx, setHoveredIdx] = useState<number>(3)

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

  const fmtMoney = (n: number) =>
    `${new Intl.NumberFormat(lang === 'ar' ? 'ar-EG' : 'en-EG').format(n)} ${t.currency}`

  return (
    <div className="space-y-5">
      {/* Live Backend Connection Status Strip */}
      <div className="bento-card flex flex-wrap items-center justify-between gap-4 px-5 py-3.5">
        <div className="flex flex-wrap items-center gap-3">
          <span
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl"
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
            <Server className="h-5 w-5" />
          </span>
          <div>
            <div className="flex items-center gap-2">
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
                  className="h-1.5 w-1.5 rounded-full"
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
            <div className="mt-0.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs" style={{ color: 'var(--ink-muted)' }}>
              <span className="inline-flex items-center gap-1">
                <Database className="h-3.5 w-3.5" />
                {t.dbLabel}:{' '}
                <strong style={{ color: 'var(--ink-primary)' }}>
                  {systemInfo.data?.databaseStatus ?? '—'}
                </strong>
              </span>
              <span>
                {t.versionLabel}:{' '}
                <bdi dir="ltr" className="font-mono-num">
                  {systemInfo.data?.version ?? '1.0.0'}
                </bdi>
              </span>
              <bdi dir="ltr" className="font-mono-num">
                {API_BASE_URL}
              </bdi>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <a
            href={`${API_BASE_URL}/scalar`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition hover:border-[var(--brand-teal)]"
            style={{
              backgroundColor: 'var(--bg-surface-2)',
              borderColor: 'var(--border-hairline)',
              color: 'var(--ink-primary)',
            }}
          >
            {t.openScalar}
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
          <button
            type="button"
            onClick={onOpenNewCase}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold text-white transition"
            style={{ backgroundColor: 'var(--accent-coral)' }}
          >
            + {t.navNewCase}
          </button>
        </div>
      </div>

      {/* Row 1: 4 Bento KPI Stat Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {/* Hero Slate Card */}
        <div className="bento-hero relative overflow-hidden p-5">
          <div className="flex items-start justify-between">
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-white/10 text-[#76ABAE]">
              <Wallet className="h-5 w-5" />
            </span>
            <span className="font-mono-num rounded-full bg-[#22C55E]/20 px-2.5 py-0.5 text-xs font-semibold text-[#4ADE80]">
              <bdi dir="ltr">+14.8%</bdi>
            </span>
          </div>
          <p className="mt-4 text-xs text-white/70">{t.kpiRevenueTitle}</p>
          <p className={`font-display font-mono-num mt-1 text-2xl font-bold tracking-tight ${financeLocked ? 'finance-blur' : ''}`}>
            {fmtMoney(238450)}
          </p>
          <p className="mt-1.5 text-[11px] text-white/60">{t.kpiRevenueSub}</p>
        </div>

        {/* Active Cases */}
        <div className="bento-card p-5">
          <div className="flex items-start justify-between">
            <span
              className="inline-flex h-10 w-10 items-center justify-center rounded-xl"
              style={{ backgroundColor: 'var(--bg-teal-tint)', color: 'var(--brand-teal-ink)' }}
            >
              <Layers className="h-5 w-5" />
            </span>
            <span
              className="font-mono-num rounded-full px-2.5 py-0.5 text-xs font-semibold"
              style={{ backgroundColor: 'var(--semantic-success-bg)', color: 'var(--semantic-success)' }}
            >
              <bdi dir="ltr">+9.2%</bdi>
            </span>
          </div>
          <p className="mt-4 text-xs" style={{ color: 'var(--ink-muted)' }}>
            {t.kpiActiveTitle}
          </p>
          <p className="font-display font-mono-num mt-1 text-2xl font-bold">34</p>
          <p className="mt-1.5 text-[11px]" style={{ color: 'var(--ink-muted)' }}>
            {t.kpiActiveSub}
          </p>
        </div>

        {/* Due / Ready Today */}
        <div className="bento-card p-5">
          <div className="flex items-start justify-between">
            <span
              className="inline-flex h-10 w-10 items-center justify-center rounded-xl"
              style={{ backgroundColor: 'var(--bg-coral-tint)', color: 'var(--accent-coral)' }}
            >
              <Clock className="h-5 w-5" />
            </span>
            <span
              className="rounded-full px-2.5 py-0.5 text-xs font-semibold"
              style={{ backgroundColor: 'var(--bg-coral-tint)', color: 'var(--accent-coral-ink)' }}
            >
              {t.kpiDueBadge}
            </span>
          </div>
          <p className="mt-4 text-xs" style={{ color: 'var(--ink-muted)' }}>
            {t.kpiDueTitle}
          </p>
          <p className="font-display font-mono-num mt-1 text-2xl font-bold">11</p>
          <p className="mt-1.5 text-[11px]" style={{ color: 'var(--ink-muted)' }}>
            {t.kpiDueSub}
          </p>
        </div>

        {/* Doctor Receivables */}
        <div className="bento-card p-5">
          <div className="flex items-start justify-between">
            <span
              className="inline-flex h-10 w-10 items-center justify-center rounded-xl"
              style={{ backgroundColor: 'var(--bg-surface-subtle)', color: 'var(--ink-primary)' }}
            >
              <TrendingUp className="h-5 w-5" />
            </span>
            <span
              className="rounded-full px-2.5 py-0.5 text-xs font-semibold"
              style={{ backgroundColor: 'var(--semantic-warning-bg)', color: 'var(--semantic-warning)' }}
            >
              {t.kpiPaidBadge}
            </span>
          </div>
          <p className="mt-4 text-xs" style={{ color: 'var(--ink-muted)' }}>
            {t.kpiReceivablesTitle}
          </p>
          <p className={`font-display font-mono-num mt-1 text-2xl font-bold ${financeLocked ? 'finance-blur' : ''}`}>
            {fmtMoney(69150)}
          </p>
          <p className="mt-1.5 text-[11px]" style={{ color: 'var(--ink-muted)' }}>
            {t.kpiReceivablesSub}
          </p>
        </div>
      </div>

      {/* Row 2: Analytics Bento (Revenue Bar Chart + Restoration Mix) */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <div className="bento-card p-5 xl:col-span-8">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-bold">{t.chartRevenueTitle}</h2>
              <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>
                {t.chartRevenueSub}
              </p>
            </div>
            <div className="flex items-center gap-3 text-xs">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: 'var(--brand-teal)' }} />
                {t.legendInvoiced}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: 'var(--ink-primary)' }} />
                {t.legendCollected}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: 'var(--accent-coral)' }} />
                {t.legendExpenses}
              </span>
            </div>
          </div>

          {/* Interactive Grouped Rounded Bar Chart */}
          <div className="relative mt-6">
            {/* Dark Slate Pill Tooltip (Reference 1 & 2 signature detail) */}
            <div
              className="mb-4 inline-flex flex-wrap items-center gap-4 rounded-2xl px-4 py-2 text-xs font-medium shadow-md"
              style={{ backgroundColor: 'var(--tooltip-bg)', color: 'var(--tooltip-fg)' }}
            >
              <span className="font-semibold">
                {lang === 'ar'
                  ? MONTHLY_SERIES[hoveredIdx].monthAr
                  : MONTHLY_SERIES[hoveredIdx].monthEn}
              </span>
              <span className={financeLocked ? 'finance-blur' : 'font-mono-num'}>
                {t.legendInvoiced}: {MONTHLY_SERIES[hoveredIdx].invoiced}K
              </span>
              <span className={`text-[#76ABAE] ${financeLocked ? 'finance-blur' : 'font-mono-num'}`}>
                {t.legendCollected}: {MONTHLY_SERIES[hoveredIdx].collected}K
              </span>
              <span className={`text-[#FF8A65] ${financeLocked ? 'finance-blur' : 'font-mono-num'}`}>
                {t.legendExpenses}: {MONTHLY_SERIES[hoveredIdx].expenses}K
              </span>
            </div>

            <div className="grid h-48 grid-cols-7 items-end gap-3 pt-2">
              {MONTHLY_SERIES.map((item, idx) => {
                const isActive = idx === hoveredIdx
                return (
                  <button
                    key={item.monthEn}
                    type="button"
                    onMouseEnter={() => setHoveredIdx(idx)}
                    onClick={() => setHoveredIdx(idx)}
                    className="group flex h-full cursor-pointer flex-col items-center justify-end gap-2 focus:outline-none"
                  >
                    <div className="flex h-36 w-full items-end justify-center gap-1.5">
                      <span
                        className={`w-3.5 rounded-t-full transition-all duration-200 ${isActive ? 'bar-striped' : ''}`}
                        style={{
                          height: `${(item.invoiced / 250) * 100}%`,
                          backgroundColor: isActive ? undefined : 'var(--brand-teal)',
                          opacity: isActive ? 1 : 0.72,
                        }}
                      />
                      <span
                        className="w-3.5 rounded-t-full transition-all duration-200"
                        style={{
                          height: `${(item.collected / 250) * 100}%`,
                          backgroundColor: 'var(--ink-primary)',
                          opacity: isActive ? 0.95 : 0.4,
                        }}
                      />
                      <span
                        className="w-2.5 rounded-t-full transition-all duration-200"
                        style={{
                          height: `${(item.expenses / 250) * 100}%`,
                          backgroundColor: 'var(--accent-coral)',
                          opacity: isActive ? 0.95 : 0.55,
                        }}
                      />
                    </div>
                    <span
                      className="rounded-full px-2 py-0.5 text-[11px] font-medium transition"
                      style={{
                        backgroundColor: isActive ? 'var(--bg-teal-tint)' : 'transparent',
                        color: isActive ? 'var(--brand-teal-ink)' : 'var(--ink-muted)',
                      }}
                    >
                      {lang === 'ar' ? item.monthAr : item.monthEn}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>
        </div>

        {/* Restoration Mix Radial Bento */}
        <div className="bento-card flex flex-col justify-between p-5 xl:col-span-4">
          <div>
            <h2 className="font-display text-base font-bold">{t.chartMixTitle}</h2>
            <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>
              {t.chartMixSub}
            </p>
          </div>

          <div className="my-4 flex items-center justify-center gap-5">
            <svg viewBox="0 0 140 140" className="h-32 w-32 shrink-0 -rotate-90">
              <circle cx="70" cy="70" r="54" fill="none" stroke="var(--bg-surface-subtle)" strokeWidth="12" />
              <circle cx="70" cy="70" r="54" fill="none" stroke="#76ABAE" strokeWidth="12" strokeDasharray="142 339" strokeLinecap="round" />
              <circle cx="70" cy="70" r="38" fill="none" stroke="var(--bg-surface-subtle)" strokeWidth="10" />
              <circle cx="70" cy="70" r="38" fill="none" stroke="#303841" strokeWidth="10" strokeDasharray="108 238" strokeLinecap="round" />
              <circle cx="70" cy="70" r="24" fill="none" stroke="var(--bg-surface-subtle)" strokeWidth="8" />
              <circle cx="70" cy="70" r="24" fill="none" stroke="#FF5722" strokeWidth="8" strokeDasharray="62 150" strokeLinecap="round" />
            </svg>
            <div>
              <p className="font-display font-mono-num text-3xl font-bold">520</p>
              <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>
                {t.unitsWord}
              </p>
              <span
                className="font-mono-num mt-2 inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold"
                style={{ backgroundColor: 'var(--semantic-success-bg)', color: 'var(--semantic-success)' }}
              >
                +6.8%
              </span>
            </div>
          </div>

          <div className="space-y-2">
            {RESTORATION_MIX.map((row) => (
              <div key={row.nameEn} className="flex items-center justify-between text-xs">
                <span className="flex items-center gap-2 font-medium">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: row.color }} />
                  {lang === 'ar' ? row.nameAr : row.nameEn}
                </span>
                <span className="flex items-center gap-2">
                  <strong className="font-mono-num">{row.units}</strong>
                  <span
                    className="font-mono-num rounded-full px-1.5 py-0.5 text-[10px] font-semibold"
                    style={{
                      backgroundColor: row.delta.startsWith('+')
                        ? 'var(--semantic-success-bg)'
                        : 'var(--bg-coral-tint)',
                      color: row.delta.startsWith('+')
                        ? 'var(--semantic-success)'
                        : 'var(--accent-coral-ink)',
                    }}
                  >
                    {row.delta}
                  </span>
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Row 3: Active Doctors + Upcoming Cases + Phased Roadmap */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        {/* Active Doctors Strip */}
        <div className="bento-card p-5 xl:col-span-5">
          <div className="flex items-start justify-between">
            <div>
              <h2 className="font-display text-base font-bold">{t.doctorsStripTitle}</h2>
              <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>
                {t.doctorsStripSub}
              </p>
            </div>
            <ArrowUpRight className="h-4 w-4 rtl:-scale-x-100" style={{ color: 'var(--ink-muted)' }} />
          </div>

          <div className="mt-4 space-y-2.5">
            {ACTIVE_DOCTORS.map((doc) => (
              <div
                key={doc.nameEn}
                className="flex items-center justify-between gap-3 rounded-2xl border p-3 transition hover:border-[var(--brand-teal)]"
                style={{
                  backgroundColor: 'var(--bg-surface-2)',
                  borderColor: 'var(--border-hairline)',
                }}
              >
                <div className="flex items-center gap-3">
                  <span
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-xs font-bold"
                    style={{ backgroundColor: 'var(--bg-teal-tint)', color: 'var(--brand-teal-ink)' }}
                  >
                    {doc.initials}
                  </span>
                  <div>
                    <p className="text-sm font-semibold">{lang === 'ar' ? doc.nameAr : doc.nameEn}</p>
                    <p className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                      {doc.clinic} · <span className="font-mono-num">{doc.cases}</span> {t.activeCasesShort}
                    </p>
                  </div>
                </div>
                <div className="text-end">
                  <p className={`font-mono-num text-xs font-bold ${financeLocked ? 'finance-blur' : ''}`}>
                    {fmtMoney(doc.balance)}
                  </p>
                  <span
                    className="mt-0.5 inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[10px] font-semibold"
                    style={{ backgroundColor: 'var(--bg-surface-subtle)', color: 'var(--ink-secondary)' }}
                  >
                    <FileSpreadsheet className="h-3 w-3" />
                    {t.exportExcelShort}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Upcoming Deadlines Progress */}
        <div className="bento-card p-5 xl:col-span-7">
          <div className="flex items-start justify-between">
            <div>
              <h2 className="font-display text-base font-bold">{t.dueFeedTitle}</h2>
              <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>
                {t.dueFeedSub}
              </p>
            </div>
            <Activity className="h-4 w-4" style={{ color: 'var(--brand-teal)' }} />
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3">
            {UPCOMING_CASES.map((c) => (
              <div
                key={c.code}
                className="flex flex-col justify-between rounded-2xl border p-3.5"
                style={{
                  backgroundColor: 'var(--bg-surface-2)',
                  borderColor: 'var(--border-hairline)',
                }}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <bdi dir="ltr" className="font-mono-num text-[11px] font-semibold" style={{ color: 'var(--brand-teal-ink)' }}>
                      {c.code}
                    </bdi>
                    <span
                      className="rounded-full px-2 py-0.5 text-[10px] font-semibold"
                      style={{
                        backgroundColor: c.urgent ? 'var(--bg-coral-tint)' : 'var(--bg-teal-tint)',
                        color: c.urgent ? 'var(--accent-coral-ink)' : 'var(--brand-teal-ink)',
                      }}
                    >
                      {lang === 'ar' ? c.dueAr : c.dueEn}
                    </span>
                  </div>
                  <p className="mt-2 text-sm font-bold">{lang === 'ar' ? c.patientAr : c.patientEn}</p>
                  <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>
                    {lang === 'ar' ? c.doctorAr : c.doctorEn}
                  </p>
                  <p className="mt-1 text-[11px] font-medium" style={{ color: 'var(--ink-secondary)' }}>
                    {lang === 'ar' ? c.typeAr : c.typeEn}
                  </p>
                </div>

                <div className="mt-3">
                  <div className="mb-1 flex items-center justify-between text-[11px]">
                    <span style={{ color: 'var(--ink-muted)' }}>
                      {lang === 'ar' ? c.stageAr : c.stageEn}
                    </span>
                    <span className="font-mono-num font-semibold">{c.progress}%</span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full" style={{ backgroundColor: 'var(--bg-surface-subtle)' }}>
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${c.progress}%`,
                        backgroundColor: c.urgent ? 'var(--accent-coral)' : 'var(--brand-teal)',
                      }}
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Phased Execution Roadmap Strip */}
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
                  className="rounded-xl border px-2.5 py-2 text-[11px]"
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
                    <bdi dir="ltr" className="font-mono-num text-[10px]">
                      {item.phase}
                    </bdi>
                    {item.status === 'done' && (
                      <CheckCircle2 className="h-3.5 w-3.5" style={{ color: 'var(--brand-teal-ink)' }} />
                    )}
                  </div>
                  <p className="mt-1 line-clamp-2 font-medium leading-snug">
                    {lang === 'ar' ? item.titleAr : item.titleEn}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
