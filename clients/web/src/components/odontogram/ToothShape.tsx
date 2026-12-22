import { memo } from 'react'
import type { PlacedTooth } from './layout'
import type { Mound } from './toothArt'

const DRAWING_SIZE = 100
/** The wet highlight, as fractions of the tooth: up and to the left of its centre. */
const GLOSS_X = -0.17
const GLOSS_Y = -0.2
const GLOSS_RX = 0.19
const GLOSS_RY = 0.11

const TOOTH_PAINT = {
  body: 'tooth-body-light',
  rim: 'tooth-rim-shade',
  mound: 'tooth-mound-light',
  hollow: 'tooth-hollow-shade',
  gloss: 'tooth-gloss',
  shadow: 'tooth-shadow',
} as const

const url = (id: string) => `url(#${id})`

/** Light and shade shared by all teeth: they sit on top of the job's flat colour, so any colour gets the same relief. */
export function ToothPaintDefs() {
  return (
    <defs>
      <radialGradient id={TOOTH_PAINT.body} cx="0.5" cy="0.44" r="0.62">
        <stop offset="0" stopColor="#fff" stopOpacity="0.2" />
        <stop offset="0.6" stopColor="#fff" stopOpacity="0.04" />
        <stop offset="1" stopColor="#fff" stopOpacity="0" />
      </radialGradient>
      <radialGradient id={TOOTH_PAINT.rim} cx="0.5" cy="0.5" r="0.56">
        <stop offset="0.6" stopColor="#0b0f14" stopOpacity="0" />
        <stop offset="0.84" stopColor="#0b0f14" stopOpacity="0.2" />
        <stop offset="1" stopColor="#0b0f14" stopOpacity="0.52" />
      </radialGradient>
      <radialGradient id={TOOTH_PAINT.mound}>
        <stop offset="0" stopColor="#fff" stopOpacity="0.5" />
        <stop offset="0.45" stopColor="#fff" stopOpacity="0.24" />
        <stop offset="1" stopColor="#fff" stopOpacity="0" />
      </radialGradient>
      <radialGradient id={TOOTH_PAINT.hollow}>
        <stop offset="0" stopColor="#0b0f14" stopOpacity="0.4" />
        <stop offset="0.6" stopColor="#0b0f14" stopOpacity="0.17" />
        <stop offset="1" stopColor="#0b0f14" stopOpacity="0" />
      </radialGradient>
      <radialGradient id={TOOTH_PAINT.gloss}>
        <stop offset="0" stopColor="#fff" stopOpacity="0.62" />
        <stop offset="0.5" stopColor="#fff" stopOpacity="0.2" />
        <stop offset="1" stopColor="#fff" stopOpacity="0" />
      </radialGradient>
      <filter id={TOOTH_PAINT.shadow} x="-20%" y="-20%" width="140%" height="150%">
        <feGaussianBlur stdDeviation="1.6" />
      </filter>
    </defs>
  )
}

function Mounds({ tooth, mounds, fill }: { tooth: PlacedTooth; mounds: readonly Mound[]; fill: string }) {
  return mounds.map(([x, y, rx, ry, tilt]) => {
    const cx = (x / DRAWING_SIZE) * tooth.width
    const cy = (y / DRAWING_SIZE) * tooth.depth
    return (
      <ellipse
        key={`${x},${y}`}
        cx={cx}
        cy={cy}
        rx={(rx / DRAWING_SIZE) * tooth.width}
        ry={(ry / DRAWING_SIZE) * tooth.depth}
        transform={`rotate(${tilt} ${cx} ${cy})`}
        fill={url(fill)}
      />
    )
  })
}

/** One tooth seen from the biting surface, coloured by its job. Decorative: the chart gives it its name and behaviour. */
export const ToothShape = memo(function ToothShape({ tooth, color, ghost = false }: { tooth: PlacedTooth; color: string; ghost?: boolean }) {
  const orient = `rotate(${tooth.rotation}) scale(${tooth.mirrored ? -1 : 1} 1)`

  if (ghost) {
    return (
      <g transform={orient}>
        <path d={tooth.outline} fill={color} fillOpacity="0.1" stroke={color} strokeWidth="1.3" strokeDasharray="3.5 3" strokeOpacity="0.8" />
      </g>
    )
  }

  return (
    <>
      <g transform="translate(0 2)">
        <path d={tooth.outline} transform={orient} fill="#0b0f14" fillOpacity="0.3" filter={url(TOOTH_PAINT.shadow)} />
      </g>
      <g transform={orient}>
        <path d={tooth.outline} fill={color} className="tooth-fill" />
        <path d={tooth.outline} fill={url(TOOTH_PAINT.body)} />
        <Mounds tooth={tooth} mounds={tooth.form.hollows} fill={TOOTH_PAINT.hollow} />
        <Mounds tooth={tooth} mounds={tooth.form.mounds} fill={TOOTH_PAINT.mound} />
        <g fill="none" stroke="#0b0f14" strokeLinecap="round" strokeLinejoin="round">
          {tooth.creases.map((d) => (
            <path key={d} d={d} strokeWidth="0.7" strokeOpacity="0.28" />
          ))}
          {tooth.grooves.map((d) => (
            <path key={`soft-${d}`} d={d} strokeWidth="3" strokeOpacity="0.13" />
          ))}
          {tooth.grooves.map((d) => (
            <path key={d} d={d} strokeWidth="1.05" strokeOpacity="0.5" />
          ))}
        </g>
        <path d={tooth.outline} fill={url(TOOTH_PAINT.rim)} />
        <path d={tooth.outline} fill="none" stroke="#0b0f14" strokeOpacity="0.55" strokeWidth="0.9" className="tooth-edge" />
      </g>
      {/* Drawn upright, so the light comes from the same corner on every tooth. */}
      <ellipse cx={GLOSS_X * tooth.width} cy={GLOSS_Y * tooth.depth} rx={GLOSS_RX * tooth.width} ry={GLOSS_RY * tooth.depth} fill={url(TOOTH_PAINT.gloss)} />
    </>
  )
})
