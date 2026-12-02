import { Area, AreaChart, ResponsiveContainer } from 'recharts'

interface KpiSparklineProps {
  data: number[]
  color: string
  id: string
}

export function KpiSparkline({ data, color, id }: KpiSparklineProps) {
  const points = data.map((v, idx) => ({ idx, v }))

  return (
    <div className="h-11 w-24 shrink-0" dir="ltr" aria-hidden="true">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={points} margin={{ top: 4, right: 2, left: 2, bottom: 2 }}>
          <defs>
            <linearGradient id={`spark-${id}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity={0.35} />
              <stop offset="100%" stopColor={color} stopOpacity={0} />
            </linearGradient>
          </defs>
          <Area
            type="monotone"
            dataKey="v"
            stroke={color}
            strokeWidth={2.2}
            fill={`url(#spark-${id})`}
            dot={false}
            isAnimationActive
            animationDuration={750}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  )
}
