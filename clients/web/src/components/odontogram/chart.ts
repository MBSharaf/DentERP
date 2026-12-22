// The tooth chart's state: what each tooth is, and which neighbours are joined.
import { ROLE_META, type ToothRole } from './roles'

export const UPPER_ARCH = ['18', '17', '16', '15', '14', '13', '12', '11', '21', '22', '23', '24', '25', '26', '27', '28']
export const LOWER_ARCH = ['48', '47', '46', '45', '44', '43', '42', '41', '31', '32', '33', '34', '35', '36', '37', '38']
const ARCHES = [UPPER_ARCH, LOWER_ARCH]

export interface ToothJob {
  role: ToothRole
  /** The tooth's own restoration type; left out when it follows the case. */
  serviceId?: string
  /** The tooth's own shade; left out when it follows the case. */
  shade?: string
  implant?: boolean
}

export interface ChartState {
  teeth: Record<string, ToothJob>
  /** Joined neighbours, as "46-45" in arch order. */
  connectors: string[]
}

export const EMPTY_CHART: ChartState = { teeth: {}, connectors: [] }

export interface ToothPair {
  key: string
  a: string
  b: string
}

const byNumber = (a: string, b: string) => Number(a) - Number(b)

export const archOf = (fdi: string): string[] => (UPPER_ARCH.includes(fdi) ? UPPER_ARCH : LOWER_ARCH)

/** Neighbouring teeth that could be joined. A missing tooth is skipped, so a bridge can pass over the gap. */
export function connectablePairs(teeth: ChartState['teeth']): ToothPair[] {
  return ARCHES.flatMap((arch) => {
    const present = arch.filter((fdi) => teeth[fdi]?.role !== 'missing')
    return present.slice(1).flatMap((b, i) => {
      const a = present[i]
      const canJoin = [a, b].every((fdi) => teeth[fdi] && ROLE_META[teeth[fdi].role].connectable)
      return canJoin ? [{ key: `${a}-${b}`, a, b }] : []
    })
  })
}

const isSuspended = (job: ToothJob | undefined) => Boolean(job && ROLE_META[job.role].suspended)

/**
 * Applies the same job to several teeth. Links next to a new suspended tooth, or across a newly missing one,
 * are switched on; links the user already set elsewhere are left alone.
 */
export function applyJob(chart: ChartState, fdis: string[], job: ToothJob): ChartState {
  const teeth = { ...chart.teeth, ...Object.fromEntries(fdis.map((fdi) => [fdi, { ...job }])) }
  return withConnectors(chart, teeth, new Set(fdis))
}

export function removeTeeth(chart: ChartState, fdis: string[]): ChartState {
  const teeth = Object.fromEntries(Object.entries(chart.teeth).filter(([fdi]) => !fdis.includes(fdi)))
  return withConnectors(chart, teeth, new Set())
}

function withConnectors(before: ChartState, teeth: ChartState['teeth'], changed: Set<string>): ChartState {
  const previousPairs = new Set(connectablePairs(before.teeth).map((p) => p.key))
  const connectors = connectablePairs(teeth)
    .filter(({ key, a, b }) => {
      if (before.connectors.includes(key)) return true
      const touchesChange = changed.has(a) || changed.has(b)
      const spansGap = !archNeighbours(a, b)
      const isNew = !previousPairs.has(key)
      const becameSuspended = [a, b].some((fdi) => changed.has(fdi) && isSuspended(teeth[fdi]) && !isSuspended(before.teeth[fdi]))
      if (becameSuspended) return true
      return isNew && (spansGap || (touchesChange && (isSuspended(teeth[a]) || isSuspended(teeth[b]))))
    })
    .map((p) => p.key)
  return { teeth, connectors }
}

function archNeighbours(a: string, b: string): boolean {
  const arch = archOf(a)
  return arch.indexOf(b) - arch.indexOf(a) === 1
}

export function toggleConnector(chart: ChartState, key: string): ChartState {
  const connectors = chart.connectors.includes(key) ? chart.connectors.filter((k) => k !== key) : [...chart.connectors, key]
  return { ...chart, connectors }
}

/** Every tooth between two teeth of the same arch, both included; just the last one when the arches differ. */
export function teethBetween(from: string, to: string): string[] {
  const arch = archOf(to)
  if (!arch.includes(from)) return [to]
  const [start, end] = [arch.indexOf(from), arch.indexOf(to)].sort((x, y) => x - y)
  return arch.slice(start, end + 1)
}

/** Teeth the lab makes, in FDI order. */
export function billedTeeth(chart: ChartState): string[] {
  return Object.keys(chart.teeth)
    .filter((fdi) => ROLE_META[chart.teeth[fdi].role].billed)
    .sort(byNumber)
}

/** Groups of joined teeth, in arch order. */
export function connectedSpans(chart: ChartState): string[][] {
  const spans: string[][] = []
  connectablePairs(chart.teeth)
    .filter((pair) => chart.connectors.includes(pair.key))
    .forEach(({ a, b }) => {
      const last = spans.at(-1)
      if (last?.at(-1) === a) last.push(b)
      else spans.push([a, b])
    })
  return spans
}
