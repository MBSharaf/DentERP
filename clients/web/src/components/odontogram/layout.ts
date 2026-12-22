// Places the 32 teeth on two half-ellipse arches so that every tooth touches its neighbour.
import { connectablePairs, LOWER_ARCH, UPPER_ARCH, type ChartState } from './chart'
import { LOWER_TEETH, UPPER_TEETH, type Point, type ToothForm } from './toothArt'

const PX_PER_MM = 4.6
const HALF = 0.5
const TWICE = 2
/** Sizes of the arch in millimetres. */
const ARCH_HALF_WIDTH_MM = 31
const ARCH_DEPTH_MM = 50
/** Space between the upper and lower wisdom teeth. */
const JAW_GAP_MM = 5
const MARGIN_MM = 9
/** How far outside the arch the link dots sit. */
const CONNECTOR_OFFSET_MM = 7

const ARCH_HALF_WIDTH = ARCH_HALF_WIDTH_MM * PX_PER_MM
const ARCH_DEPTH = ARCH_DEPTH_MM * PX_PER_MM
const JAW_GAP = JAW_GAP_MM * PX_PER_MM
const MARGIN = MARGIN_MM * PX_PER_MM
const CONNECTOR_OFFSET = CONNECTOR_OFFSET_MM * PX_PER_MM

const CURVE_STEPS = 720
const QUARTER_TURN = Math.PI * HALF
const HALF_TURN_DEGREES = 180
const DEGREES = HALF_TURN_DEGREES / Math.PI
/** Teeth overlap a hair at the contact point, as they do in the mouth. */
const CONTACT_OVERLAP = 1.035
const DRAWING_SIZE = 100
/** Bezier handle length that makes a Catmull-Rom curve: a sixth. */
const SMOOTHING = 0.1667

export const CHART_WIDTH = TWICE * (ARCH_HALF_WIDTH + MARGIN)
export const CHART_HEIGHT = TWICE * (ARCH_DEPTH + MARGIN) + JAW_GAP

export interface PlacedTooth {
  fdi: string
  x: number
  y: number
  /** Turns the drawing's cheek side outwards. */
  rotation: number
  mirrored: boolean
  width: number
  depth: number
  outline: string
  grooves: string[]
  creases: string[]
  form: ToothForm
}

interface CurvePoint {
  t: number
  length: number
}

/** Quarter ellipse from the midline to the wisdom tooth, measured by walking along it. */
const CURVE: CurvePoint[] = Array.from({ length: CURVE_STEPS + 1 }, (_, i) => (i / CURVE_STEPS) * QUARTER_TURN).reduce<CurvePoint[]>((walked, t) => {
  const last = walked.at(-1)
  const step = last ? Math.hypot(ARCH_HALF_WIDTH * (Math.sin(t) - Math.sin(last.t)), ARCH_DEPTH * (Math.cos(t) - Math.cos(last.t))) : 0
  walked.push({ t, length: (last?.length ?? 0) + step })
  return walked
}, [])
const CURVE_LENGTH = CURVE[CURVE.length - 1].length

const curveAngleAt = (length: number) => (CURVE.find((p) => p.length >= length) ?? CURVE[CURVE.length - 1]).t

const round = (value: number) => value.toFixed(2)

function scaled(points: readonly Point[], width: number, depth: number): Point[] {
  return points.map(([x, y]) => [(x / DRAWING_SIZE) * width, (y / DRAWING_SIZE) * depth])
}

/** A smooth curve through every point. */
function smoothPath(points: readonly Point[], closed: boolean): string {
  const count = points.length
  const at = (i: number) => (closed ? points[(i + count) % count] : points[Math.min(Math.max(i, 0), count - 1)])
  const segments = Array.from({ length: closed ? count : count - 1 }, (_, i) => {
    const [before, from, to, after] = [at(i - 1), at(i), at(i + 1), at(i + TWICE)]
    const c1 = [from[0] + (to[0] - before[0]) * SMOOTHING, from[1] + (to[1] - before[1]) * SMOOTHING]
    const c2 = [to[0] - (after[0] - from[0]) * SMOOTHING, to[1] - (after[1] - from[1]) * SMOOTHING]
    return `C${[...c1, ...c2, ...to].map(round).join(' ')}`
  })
  return `M${points[0].map(round).join(' ')}${segments.join('')}${closed ? 'Z' : ''}`
}

function placeArch(arch: string[], isUpper: boolean): PlacedTooth[] {
  const specs = isUpper ? UPPER_TEETH : LOWER_TEETH
  const quadrantWidth = specs.reduce((sum, s) => sum + s.width, 0)
  const pxPerMm = CURVE_LENGTH / quadrantWidth

  return arch.map((fdi) => {
    const position = Number(fdi[1]) - 1
    const spec = specs[position]
    // On screen the patient faces the viewer: quadrants 1 and 4 are on the left.
    const side = fdi[0] === '1' || fdi[0] === '4' ? -1 : 1
    const vertical = isUpper ? -1 : 1
    const before = specs.slice(0, position).reduce((sum, s) => sum + s.width, 0)
    const t = curveAngleAt((before + spec.width * HALF) * pxPerMm)

    const offsetX = side * ARCH_HALF_WIDTH * Math.sin(t)
    const offsetY = vertical * ARCH_DEPTH * Math.cos(t)
    const outward = Math.atan2(offsetY / ARCH_DEPTH ** TWICE, offsetX / ARCH_HALF_WIDTH ** TWICE)
    const width = spec.width * pxPerMm * CONTACT_OVERLAP
    const depth = spec.depth * PX_PER_MM
    const lines = (group: readonly (readonly Point[])[]) => group.map((line) => smoothPath(scaled(line, width, depth), false))
    return {
      fdi,
      x: CHART_WIDTH * HALF + offsetX,
      y: CHART_HEIGHT * HALF + offsetY + vertical * JAW_GAP * HALF,
      rotation: (outward + QUARTER_TURN) * DEGREES,
      mirrored: side === (isUpper ? 1 : -1),
      width,
      depth,
      outline: smoothPath(scaled(spec.form.outline, width, depth), true),
      grooves: lines(spec.form.grooves),
      creases: lines(spec.form.creases),
      form: spec.form,
    }
  })
}

export const PLACED_TEETH: PlacedTooth[] = [...placeArch(UPPER_ARCH, true), ...placeArch(LOWER_ARCH, false)]
const TOOTH_AT = new Map(PLACED_TEETH.map((tooth) => [tooth.fdi, tooth]))

export interface PlacedConnector {
  key: string
  a: string
  b: string
  x: number
  y: number
}

/** The link dots, just outside the arch between each pair of teeth that can be joined. */
export function placedConnectors(teeth: ChartState['teeth']): PlacedConnector[] {
  return connectablePairs(teeth).flatMap(({ key, a, b }) => {
    const from = TOOTH_AT.get(a)
    const to = TOOTH_AT.get(b)
    if (!from || !to) return []
    // Average the two outward directions, so the dot stays outside the curve.
    const angles = [from, to].map((tooth) => tooth.rotation / DEGREES - QUARTER_TURN)
    const dx = angles.reduce((sum, angle) => sum + Math.cos(angle), 0)
    const dy = angles.reduce((sum, angle) => sum + Math.sin(angle), 0)
    const length = Math.hypot(dx, dy) || 1
    return [{ key, a, b, x: (from.x + to.x) * HALF + (dx / length) * CONNECTOR_OFFSET, y: (from.y + to.y) * HALF + (dy / length) * CONNECTOR_OFFSET }]
  })
}

const POSITION_NAMES = [
  { ar: 'قاطع مركزي', en: 'central incisor', fr: 'incisive centrale' },
  { ar: 'قاطع جانبي', en: 'lateral incisor', fr: 'incisive latérale' },
  { ar: 'ناب', en: 'canine', fr: 'canine' },
  { ar: 'ضاحك أول', en: 'first premolar', fr: 'première prémolaire' },
  { ar: 'ضاحك ثاني', en: 'second premolar', fr: 'deuxième prémolaire' },
  { ar: 'ضرس أول', en: 'first molar', fr: 'première molaire' },
  { ar: 'ضرس ثاني', en: 'second molar', fr: 'deuxième molaire' },
  { ar: 'ضرس العقل', en: 'wisdom tooth', fr: 'dent de sagesse' },
] as const
const QUADRANT_NAMES = [
  { ar: 'علوي يمين', en: 'Upper right', fr: 'supérieure droite' },
  { ar: 'علوي شمال', en: 'Upper left', fr: 'supérieure gauche' },
  { ar: 'سفلي شمال', en: 'Lower left', fr: 'inférieure gauche' },
  { ar: 'سفلي يمين', en: 'Lower right', fr: 'inférieure droite' },
] as const

export function toothName(fdi: string, lang: 'ar' | 'en' | 'fr'): string {
  const quadrant = QUADRANT_NAMES[Number(fdi[0]) - 1][lang]
  const position = POSITION_NAMES[Number(fdi[1]) - 1][lang]
  return lang === 'en' ? `${quadrant} ${position}` : `${position} ${quadrant}`
}
