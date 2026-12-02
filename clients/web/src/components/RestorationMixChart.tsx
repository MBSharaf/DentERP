import { useState } from 'react'
import { PolarAngleAxis, RadialBar, RadialBarChart, ResponsiveContainer } from 'recharts'
import type { Lang } from '../i18n/translations'

interface MixCategory {
  id: string
  nameAr: string
  nameEn: string
  units: number
  pct: number
  delta: string
  fill: string
}

const MIX_ITEMS: MixCategory[] = [
  { id: 'pfm', nameAr: 'PFM وأطقم متحركة', nameEn: 'PFM & Removable', units: 72, pct: 34, delta: '-1.4%', fill: '#8F9BA8' },
  { id: 'implant', nameAr: 'زرعات ودعامات', nameEn: 'Implant Abutments', units: 84, pct: 52, delta: '+12.2%', fill: '#FF5722' },
  { id: 'emax', nameAr: 'إيماكس بريس / فينير', nameEn: 'E.max Crown & Veneer', units: 146, pct: 72, delta: '+5.1%', fill: '#3E5060' },
  { id: 'zirconia', nameAr: 'زيركون مونوليثيك ولايرد', nameEn: 'Zirconia Crowns', units: 218, pct: 88, delta: '+8.4%', fill: '#76ABAE' },
]

interface RestorationMixChartProps {
  lang: Lang
  title: string
  subtitle: string
  unitsWord: string
}

export function RestorationMixChart({
  lang,
  title,
  subtitle,
  unitsWord,
}: RestorationMixChartProps) {
  const [hoveredId, setHoveredId] = useState<string | null>(null)
  const activeItem = MIX_ITEMS.find((i) => i.id === hoveredId)
  const totalUnits = MIX_ITEMS.reduce((acc, i) => acc + i.units, 0)

  return (
    <div className="flex h-full flex-col justify-between p-5 sm:p-6">
      <div>
        <h2 className="font-display text-base font-bold">{title}</h2>
        <p className="mt-0.5 text-xs" style={{ color: 'var(--ink-muted)' }}>
          {subtitle}
        </p>
      </div>

      {/* Concentric Multi-Ring Recharts RadialBarChart */}
      <div className="relative mx-auto my-2 h-[195px] w-full max-w-[230px]" dir="ltr">
        <ResponsiveContainer width="100%" height="100%">
          <RadialBarChart
            cx="50%"
            cy="50%"
            innerRadius="30%"
            outerRadius="98%"
            barSize={11}
            data={MIX_ITEMS.map((item) => ({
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
              backgroundColor:
                activeItem && activeItem.delta.startsWith('-')
                  ? 'var(--bg-coral-tint)'
                  : 'var(--semantic-success-bg)',
              color:
                activeItem && activeItem.delta.startsWith('-')
                  ? 'var(--accent-coral-ink)'
                  : 'var(--semantic-success)',
            }}
          >
            <bdi dir="ltr">{activeItem ? activeItem.delta : '+6.8%'}</bdi>
          </span>
        </div>
      </div>

      {/* Interactive Synchronized Legend Rows */}
      <div className="space-y-1.5">
        {[...MIX_ITEMS].reverse().map((item) => {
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
              <span className="flex items-center gap-2.5 font-medium">
                <span
                  className="h-2.5 w-2.5 rounded-full transition-transform duration-150"
                  style={{
                    backgroundColor: item.fill,
                    transform: isActive ? 'scale(1.3)' : 'scale(1)',
                  }}
                />
                <span>{lang === 'ar' ? item.nameAr : item.nameEn}</span>
              </span>
              <span className="flex items-center gap-2">
                <strong className="font-num text-xs font-bold">{item.units}</strong>
                <span
                  className="font-num rounded-full px-2 py-0.5 text-[10px] font-semibold"
                  style={{
                    backgroundColor: item.delta.startsWith('+')
                      ? 'var(--semantic-success-bg)'
                      : 'var(--bg-coral-tint)',
                    color: item.delta.startsWith('+')
                      ? 'var(--semantic-success)'
                      : 'var(--accent-coral-ink)',
                  }}
                >
                  <bdi dir="ltr">{item.delta}</bdi>
                </span>
              </span>
            </div>
          )
        })}
      </div>
    </div>
  )
}
