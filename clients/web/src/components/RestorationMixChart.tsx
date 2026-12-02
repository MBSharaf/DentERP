import { useState } from 'react'
import { PolarAngleAxis, RadialBar, RadialBarChart, ResponsiveContainer } from 'recharts'
import type { Lang } from '../i18n/translations'

export interface RestorationMixInput {
  nameAr: string
  nameEn: string
  units: number
  revenue: number
}

interface RestorationMixChartProps {
  lang: Lang
  title: string
  subtitle: string
  unitsWord: string
  items: RestorationMixInput[]
}

const RING_COLORS = ['#76ABAE', '#3E5060', '#FF5722', '#8F9BA8', '#528B8E']

export function RestorationMixChart({
  lang,
  title,
  subtitle,
  unitsWord,
  items,
}: RestorationMixChartProps) {
  const [hoveredId, setHoveredId] = useState<string | null>(null)
  const totalUnits = items.reduce((acc, i) => acc + i.units, 0)
  const maxUnits = Math.max(1, ...items.map((i) => i.units))

  const normalized = items.slice(0, 5).map((item, i) => {
    const share = totalUnits > 0 ? Math.round((item.units / totalUnits) * 100) : 0
    return {
      id: `${item.nameEn}-${i}`,
      nameAr: item.nameAr,
      nameEn: item.nameEn,
      units: item.units,
      share,
      pct: Math.max(18, Math.round((item.units / maxUnits) * 92)),
      fill: RING_COLORS[i % RING_COLORS.length],
    }
  })

  // RadialBarChart renders inner-to-outer; put largest outermost
  const chartData = [...normalized].reverse()
  const activeItem = normalized.find((i) => i.id === hoveredId)

  return (
    <div className="flex h-full flex-col justify-between p-5 sm:p-6">
      <div>
        <h2 className="font-display text-base font-bold">{title}</h2>
        <p className="mt-0.5 text-xs" style={{ color: 'var(--ink-muted)' }}>
          {subtitle}
        </p>
      </div>

      {normalized.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center py-12 text-center text-xs" style={{ color: 'var(--ink-muted)' }}>
          {lang === 'ar' ? 'لا توجد وحدات مسجلة بعد — أضف أول حالة لتظهر الإحصائيات هنا.' : 'No prosthetic units logged yet — register a case to see live analytics.'}
        </div>
      ) : (
        <>
          {/* Concentric Multi-Ring Recharts RadialBarChart */}
          <div className="relative mx-auto my-2 h-[195px] w-full max-w-[230px]" dir="ltr">
            <ResponsiveContainer width="100%" height="100%">
              <RadialBarChart
                cx="50%"
                cy="50%"
                innerRadius="30%"
                outerRadius="98%"
                barSize={11}
                data={chartData.map((item) => ({
                  ...item,
                  fillOpacity: hoveredId && hoveredId !== item.id ? 0.25 : 1,
                }))}
                startAngle={215}
                endAngle={-35}
              >
                <PolarAngleAxis type="number" domain={[0, 100]} angleAxisId={0} tick={false} />
                <RadialBar
                  background={{ fill: 'var(--bg-surface-subtle)' }}
                  dataKey="pct"
                  cornerRadius={12}
                  animationDuration={700}
                  onMouseEnter={(entry) => {
                    const id = (entry as unknown as { id?: string })?.id
                    if (id) setHoveredId(id)
                  }}
                  onMouseLeave={() => setHoveredId(null)}
                />
              </RadialBarChart>
            </ResponsiveContainer>

            {/* Center Live Readout */}
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
              <span className="font-num text-2xl font-bold tracking-tight transition-all">
                {activeItem ? activeItem.units : totalUnits}
              </span>
              <span className="max-w-[110px] truncate text-[11px] font-medium" style={{ color: 'var(--ink-muted)' }}>
                {activeItem ? (lang === 'ar' ? activeItem.nameAr : activeItem.nameEn) : unitsWord}
              </span>
              <span
                className="font-num mt-1 rounded-full px-2 py-0.5 text-[10px] font-semibold"
                style={{
                  backgroundColor: 'var(--bg-teal-tint)',
                  color: 'var(--brand-teal-ink)',
                }}
              >
                <bdi dir="ltr">{activeItem ? `${activeItem.share}%` : '100%'}</bdi>
              </span>
            </div>
          </div>

          {/* Interactive Synchronized Legend Rows */}
          <div className="space-y-1.5">
            {normalized.map((item) => {
              const isActive = hoveredId === item.id
              return (
                <div
                  key={item.id}
                  onMouseEnter={() => setHoveredId(item.id)}
                  onMouseLeave={() => setHoveredId(null)}
                  className="flex cursor-pointer items-center justify-between rounded-xl px-2.5 py-1.5 text-xs transition-all duration-150"
                  style={{
                    backgroundColor: isActive ? 'var(--bg-surface-hover)' : 'transparent',
                    transform: isActive ? 'translateX(-2px)' : 'none',
                  }}
                >
                  <span className="flex items-center gap-2.5 truncate font-medium">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full transition-transform duration-150"
                      style={{
                        backgroundColor: item.fill,
                        transform: isActive ? 'scale(1.3)' : 'scale(1)',
                      }}
                    />
                    <span className="truncate">{lang === 'ar' ? item.nameAr : item.nameEn}</span>
                  </span>
                  <span className="flex shrink-0 items-center gap-2">
                    <strong className="font-num text-xs font-bold">{item.units}</strong>
                    <span
                      className="font-num rounded-full px-2 py-0.5 text-[10px] font-semibold"
                      style={{
                        backgroundColor: 'var(--bg-teal-tint)',
                        color: 'var(--brand-teal-ink)',
                      }}
                    >
                      <bdi dir="ltr">{item.share}%</bdi>
                    </span>
                  </span>
                </div>
              )
            })}
          </div>
        </>
      )}
    </div>
  )
}
