import { motion } from 'framer-motion'
import { useState } from 'react'
import {
  Area,
  Bar,
  CartesianGrid,
  Cell,
  ComposedChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import type { Lang } from '../i18n/translations'

type PeriodKey = 'weekly' | 'monthly' | 'yearly'

interface RevenuePoint {
  labelAr: string
  labelEn: string
  invoiced: number
  collected: number
  expenses: number
  profit: number
}

const DATA_BY_PERIOD: Record<PeriodKey, RevenuePoint[]> = {
  weekly: [
    { labelAr: 'السبت', labelEn: 'Sat', invoiced: 26, collected: 21, expenses: 9, profit: 12 },
    { labelAr: 'الأحد', labelEn: 'Sun', invoiced: 34, collected: 30, expenses: 11, profit: 19 },
    { labelAr: 'الاثنين', labelEn: 'Mon', invoiced: 42, collected: 36, expenses: 12, profit: 24 },
    { labelAr: 'الثلاثاء', labelEn: 'Tue', invoiced: 49, collected: 44, expenses: 14, profit: 30 },
    { labelAr: 'الأربعاء', labelEn: 'Wed', invoiced: 38, collected: 35, expenses: 11, profit: 24 },
    { labelAr: 'الخميس', labelEn: 'Thu', invoiced: 54, collected: 48, expenses: 15, profit: 33 },
  ],
  monthly: [
    { labelAr: 'يناير', labelEn: 'Jan', invoiced: 145, collected: 128, expenses: 62, profit: 66 },
    { labelAr: 'فبراير', labelEn: 'Feb', invoiced: 178, collected: 156, expenses: 68, profit: 88 },
    { labelAr: 'مارس', labelEn: 'Mar', invoiced: 162, collected: 149, expenses: 64, profit: 85 },
    { labelAr: 'أبريل', labelEn: 'Apr', invoiced: 214, collected: 196, expenses: 74, profit: 122 },
    { labelAr: 'مايو', labelEn: 'May', invoiced: 188, collected: 171, expenses: 69, profit: 102 },
    { labelAr: 'يونيو', labelEn: 'Jun', invoiced: 204, collected: 186, expenses: 72, profit: 114 },
    { labelAr: 'يوليو', labelEn: 'Jul', invoiced: 238, collected: 215, expenses: 79, profit: 136 },
  ],
  yearly: [
    { labelAr: '2022', labelEn: '2022', invoiced: 1180, collected: 1050, expenses: 540, profit: 510 },
    { labelAr: '2023', labelEn: '2023', invoiced: 1540, collected: 1410, expenses: 670, profit: 740 },
    { labelAr: '2024', labelEn: '2024', invoiced: 1920, collected: 1790, expenses: 780, profit: 1010 },
    { labelAr: '2025', labelEn: '2025', invoiced: 2360, collected: 2180, expenses: 890, profit: 1290 },
    { labelAr: '2026', labelEn: '2026', invoiced: 2840, collected: 2610, expenses: 980, profit: 1630 },
  ],
}

interface RevenueAnalyticsChartProps {
  lang: Lang
  financeLocked: boolean
  title: string
  subtitle: string
  labels: {
    invoiced: string
    collected: string
    expenses: string
    profit: string
    currency: string
  }
}

export function RevenueAnalyticsChart({
  lang,
  financeLocked,
  title,
  subtitle,
  labels,
}: RevenueAnalyticsChartProps) {
  const [period, setPeriod] = useState<PeriodKey>('monthly')
  const [activeIndex, setActiveIndex] = useState<number>(3)
  const [visible, setVisible] = useState({
    invoiced: true,
    collected: true,
    expenses: true,
  })

  const raw = DATA_BY_PERIOD[period]
  const data = raw.map((d) => ({
    ...d,
    name: lang === 'ar' ? d.labelAr : d.labelEn,
  }))

  const periods: { key: PeriodKey; ar: string; en: string }[] = [
    { key: 'weekly', ar: 'أسبوعي', en: 'Weekly' },
    { key: 'monthly', ar: 'شهري', en: 'Monthly' },
    { key: 'yearly', ar: 'سنوي', en: 'Yearly' },
  ]

  const toggleSeries = (key: keyof typeof visible) => {
    setVisible((prev) => {
      const next = { ...prev, [key]: !prev[key] }
      if (!next.invoiced && !next.collected && !next.expenses) return prev
      return next
    })
  }

  return (
    <div className="flex h-full flex-col justify-between p-5 sm:p-6">
      {/* Header Row */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="font-display text-base font-bold">{title}</h2>
          <p className="mt-0.5 text-xs" style={{ color: 'var(--ink-muted)' }}>
            {subtitle}
          </p>
        </div>

        {/* Period Switcher Pill (Apple Segmented Control) */}
        <div
          className="inline-flex rounded-2xl border p-1"
          style={{
            backgroundColor: 'var(--bg-surface-2)',
            borderColor: 'var(--border-hairline)',
          }}
        >
          {periods.map((p) => {
            const isSelected = period === p.key
            return (
              <button
                key={p.key}
                type="button"
                onClick={() => {
                  setPeriod(p.key)
                  setActiveIndex(DATA_BY_PERIOD[p.key].length - 1)
                }}
                className="relative cursor-pointer rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors"
                style={{
                  color: isSelected ? 'var(--nav-active-fg)' : 'var(--ink-muted)',
                }}
              >
                {isSelected && (
                  <motion.span
                    layoutId="revenuePeriodPill"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className="absolute inset-0 rounded-xl"
                    style={{
                      background: 'var(--nav-active-bg)',
                      boxShadow: 'var(--nav-active-shadow)',
                    }}
                  />
                )}
                <span className="relative z-10">{lang === 'ar' ? p.ar : p.en}</span>
              </button>
            )
          })}
        </div>
      </div>

      {/* Interactive Filter Legend Pills */}
      <div className="mt-4 flex flex-wrap items-center gap-2">
        {(
          [
            { key: 'invoiced', label: labels.invoiced, color: '#76ABAE' },
            { key: 'collected', label: labels.collected, color: '#4B5B6B' },
            { key: 'expenses', label: labels.expenses, color: '#FF5722' },
          ] as const
        ).map((s) => {
          const on = visible[s.key]
          return (
            <button
              key={s.key}
              type="button"
              onClick={() => toggleSeries(s.key)}
              className="inline-flex cursor-pointer items-center gap-2 rounded-full border px-3 py-1 text-xs font-medium transition-all duration-150 hover:-translate-y-0.5"
              style={{
                backgroundColor: on ? 'var(--bg-surface-2)' : 'transparent',
                borderColor: on ? 'var(--border-strong)' : 'var(--border-hairline)',
                color: on ? 'var(--ink-primary)' : 'var(--ink-subtle)',
                opacity: on ? 1 : 0.55,
              }}
            >
              <span
                className="h-2.5 w-2.5 rounded-full transition-transform"
                style={{ backgroundColor: s.color, transform: on ? 'scale(1)' : 'scale(0.75)' }}
              />
              {s.label}
            </button>
          )
        })}
      </div>

      {/* Real Studio Recharts Composed Chart */}
      <div className={`mt-4 h-[260px] w-full ${financeLocked ? 'finance-blur' : ''}`} dir="ltr">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart
            data={data}
            margin={{ top: 14, right: 8, left: -12, bottom: 2 }}
            barGap={5}
            onMouseMove={(state) => {
              if (typeof state?.activeTooltipIndex === 'number') {
                setActiveIndex(state.activeTooltipIndex)
              }
            }}
          >
            <defs>
              <linearGradient id="tealBarGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#8FC3C6" stopOpacity={1} />
                <stop offset="100%" stopColor="#5C9598" stopOpacity={0.85} />
              </linearGradient>
              <pattern
                id="tealStripeActive"
                width="8"
                height="8"
                patternUnits="userSpaceOnUse"
                patternTransform="rotate(40)"
              >
                <rect width="8" height="8" fill="#76ABAE" />
                <line x1="0" y1="0" x2="0" y2="8" stroke="rgba(255,255,255,0.34)" strokeWidth="3.5" />
              </pattern>
              <linearGradient id="slateBarGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#5B6978" stopOpacity={0.95} />
                <stop offset="100%" stopColor="#303841" stopOpacity={0.82} />
              </linearGradient>
              <linearGradient id="coralBarGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#FF7A4D" stopOpacity={1} />
                <stop offset="100%" stopColor="#FF5722" stopOpacity={0.82} />
              </linearGradient>
              <linearGradient id="profitAreaGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#76ABAE" stopOpacity={0.22} />
                <stop offset="100%" stopColor="#76ABAE" stopOpacity={0} />
              </linearGradient>
            </defs>

            <CartesianGrid
              vertical={false}
              stroke="var(--border-hairline)"
              strokeDasharray="4 4"
            />
            <XAxis
              dataKey="name"
              axisLine={false}
              tickLine={false}
              tick={{ fill: 'var(--ink-muted)', fontSize: 12, fontWeight: 500 }}
              dy={8}
            />
            <YAxis
              axisLine={false}
              tickLine={false}
              tick={{ fill: 'var(--ink-subtle)', fontSize: 11 }}
              tickFormatter={(v) => `${v}K`}
            />

            <Tooltip
              cursor={{ fill: 'var(--bg-teal-tint)', radius: 14 }}
              content={({ active, payload, label }) => {
                if (!active || !payload?.length) return null
                const row = payload[0]?.payload as RevenuePoint | undefined
                if (!row) return null
                const margin = Math.round((row.profit / Math.max(1, row.collected)) * 100)
                return (
                  <div
                    dir={lang === 'ar' ? 'rtl' : 'ltr'}
                    className="min-w-[190px] rounded-2xl border px-4 py-3 text-xs shadow-2xl backdrop-blur-xl"
                    style={{
                      backgroundColor: 'var(--tooltip-bg)',
                      color: 'var(--tooltip-fg)',
                      borderColor: 'rgba(118, 171, 174, 0.28)',
                    }}
                  >
                    <div className="mb-2 flex items-center justify-between border-b border-white/10 pb-1.5">
                      <span className="font-bold">{label}</span>
                      <span className="font-num rounded-full bg-[#76ABAE]/20 px-2 py-0.5 text-[10px] font-semibold text-[#9FD0D3]">
                        {labels.profit} {margin}%
                      </span>
                    </div>
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-4">
                        <span className="flex items-center gap-1.5 text-white/75">
                          <span className="h-2 w-2 rounded-full bg-[#76ABAE]" />
                          {labels.invoiced}
                        </span>
                        <span className="font-num font-semibold">
                          {row.invoiced.toLocaleString('en-US')}K {labels.currency}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-4">
                        <span className="flex items-center gap-1.5 text-white/75">
                          <span className="h-2 w-2 rounded-full bg-[#9BA6B2]" />
                          {labels.collected}
                        </span>
                        <span className="font-num font-semibold">
                          {row.collected.toLocaleString('en-US')}K {labels.currency}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-4">
                        <span className="flex items-center gap-1.5 text-white/75">
                          <span className="h-2 w-2 rounded-full bg-[#FF5722]" />
                          {labels.expenses}
                        </span>
                        <span className="font-num font-semibold text-[#FF8E6B]">
                          {row.expenses.toLocaleString('en-US')}K {labels.currency}
                        </span>
                      </div>
                    </div>
                  </div>
                )
              }}
            />

            <Area
              type="monotone"
              dataKey="profit"
              stroke="#76ABAE"
              strokeWidth={2}
              strokeDasharray="4 4"
              fill="url(#profitAreaGrad)"
              dot={false}
              activeDot={{ r: 5, fill: '#76ABAE', stroke: '#ffffff', strokeWidth: 2 }}
            />

            {visible.invoiced && (
              <Bar
                dataKey="invoiced"
                barSize={16}
                radius={[9, 9, 4, 4]}
                animationDuration={550}
              >
                {data.map((_, index) => (
                  <Cell
                    key={`inv-${index}`}
                    fill={index === activeIndex ? 'url(#tealStripeActive)' : 'url(#tealBarGrad)'}
                  />
                ))}
              </Bar>
            )}

            {visible.collected && (
              <Bar
                dataKey="collected"
                fill="url(#slateBarGrad)"
                barSize={16}
                radius={[9, 9, 4, 4]}
                animationDuration={620}
              />
            )}

            {visible.expenses && (
              <Bar
                dataKey="expenses"
                fill="url(#coralBarGrad)"
                barSize={11}
                radius={[8, 8, 4, 4]}
                animationDuration={680}
              />
            )}
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </div>
  )
}
