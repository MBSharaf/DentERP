// Turns the tooth chart into the case's priced lines, and saved lines back into a chart.
import { billedTeeth, connectablePairs, connectedSpans, EMPTY_CHART, type ChartState, type ToothJob } from './chart'
import { ROLE_META, type ToothRole } from './roles'

/** What teeth without their own choice follow. */
export interface CaseDefaults {
  serviceId: string
  shade: string
}

export interface CaseLine {
  labServiceId: string
  toothNumbersCsv: string
  shade: string
  shadeNotes: string | null
  odontogramJson: string | null
  explicitUnits?: number
}

/** A line as the API returns it. */
export interface SavedLine {
  labServiceId?: string
  toothNumbersCsv: string
  shade: string
  shadeNotes?: string | null
  odontogramJson?: string | null
  unitCount?: number
}

interface SavedOdontogram {
  version?: number
  connectionMode?: string
  toothRoles?: Record<string, string>
  connectors?: string[]
  implants?: string[]
  /** Only in the oldest cases, which had no role per tooth. */
  suspendedTeeth?: string[]
}

const FORMAT_VERSION = 2
const NOTE_SEPARATOR = ' · '
// One tooth's own shade inside the shade notes. Matches "13: A3", rejects "19: A3".
// https://regex101.com/?regex=%5E%28%5B1-4%5D%5B1-8%5D%29%3A%20%28%5CS%2B%29%24&testString=13%3A%20A3%0A19%3A%20A3
const TOOTH_SHADE = /^([1-4][1-8]): (\S+)$/
// Between two teeth of a list: commas, semicolons or spaces. Matches the gap in "11, 21", rejects "11-21".
// https://regex101.com/?regex=%5B%5Cs%2C%3B%5D%2B&testString=11%2C%2021%0A11-21
const LIST_SEPARATOR = /[\s,;]+/

const parseTeeth = (csv: string) => csv.split(LIST_SEPARATOR).filter(Boolean)
const formatTeeth = (teeth: string[]) => teeth.join(', ')
const noteParts = (notes: string | null | undefined) => (notes ?? '').split(NOTE_SEPARATOR).filter(Boolean)

function mostCommon(values: string[]): string {
  const count = (value: string) => values.filter((v) => v === value).length
  return values.reduce((best, value) => (count(value) > count(best) ? value : best), values[0])
}

function shadeNotesFor(teeth: string[], shadeOf: (fdi: string) => string, lineShade: string, previousNotes?: string | null): string | null {
  const written = noteParts(previousNotes).filter((part) => !TOOTH_SHADE.test(part))
  const perTooth = teeth.filter((fdi) => shadeOf(fdi) !== lineShade).map((fdi) => `${fdi}: ${shadeOf(fdi)}`)
  return [...written, ...perTooth].join(NOTE_SEPARATOR) || null
}

/** The part of the chart one line owns: its teeth, the links touching them, and (first line only) the patient's own teeth. */
function odontogramFor(chart: ChartState, lineTeeth: string[], withReferenceTeeth: boolean): string {
  const owned = Object.entries(chart.teeth).filter(([fdi, job]) => lineTeeth.includes(fdi) || (withReferenceTeeth && !ROLE_META[job.role].billed))
  const connectors = connectablePairs(chart.teeth)
    .filter((p) => chart.connectors.includes(p.key) && (lineTeeth.includes(p.a) || lineTeeth.includes(p.b)))
    .map((p) => p.key)
  return JSON.stringify({
    version: FORMAT_VERSION,
    toothRoles: Object.fromEntries(owned.map(([fdi, job]) => [fdi, job.role])),
    connectors,
    implants: owned.filter(([, job]) => job.implant).map(([fdi]) => fdi),
  })
}

interface LineDraft {
  serviceId: string
  teeth: string[]
  original?: SavedLine
}

/**
 * One line per restoration type, so each type is priced on its own. When editing, a tooth stays on the saved
 * line it came from while its type is unchanged, because that line carries the agreed price.
 */
export function buildCaseLines(chart: ChartState, defaults: CaseDefaults, saved: SavedLine[] = []): CaseLine[] {
  const shadeOf = (fdi: string) => chart.teeth[fdi].shade ?? defaults.shade
  const drafts: LineDraft[] = saved.map((line) => ({ serviceId: line.labServiceId ?? '', teeth: [], original: line }))
  // The case's own type leads: the first line is what the case is known by.
  drafts.push({ serviceId: defaults.serviceId, teeth: [] })

  billedTeeth(chart).forEach((fdi) => {
    const serviceId = chart.teeth[fdi].serviceId ?? defaults.serviceId
    const sameType = drafts.filter((d) => d.serviceId === serviceId)
    const home = sameType.find((d) => d.original && parseTeeth(d.original.toothNumbersCsv).includes(fdi)) ?? sameType[0]
    if (home) home.teeth.push(fdi)
    else drafts.push({ serviceId, teeth: [fdi] })
  })

  const withTeeth = drafts.filter((d) => d.teeth.length > 0)
  const chartLines = withTeeth.map((draft, index): CaseLine => {
    const { original, teeth } = draft
    const shade = mostCommon(teeth.map(shadeOf))
    const toothNumbersCsv = formatTeeth(teeth)
    const sameTeeth = original && formatTeeth(parseTeeth(original.toothNumbersCsv)) === toothNumbersCsv
    return {
      labServiceId: draft.serviceId,
      toothNumbersCsv,
      shade,
      shadeNotes: shadeNotesFor(teeth, shadeOf, shade, original?.shadeNotes),
      odontogramJson: odontogramFor(chart, teeth, index === 0),
      ...(sameTeeth && original.unitCount ? { explicitUnits: original.unitCount } : {}),
    }
  })
  return [...chartLines, ...toothlessLines(saved)]
}

/** Lines with no teeth (a flat fee, for example) are not on the chart, so they go back as they were. */
function toothlessLines(saved: SavedLine[]): CaseLine[] {
  return saved
    .filter((line) => parseTeeth(line.toothNumbersCsv).length === 0)
    .map((line) => ({
      labServiceId: line.labServiceId ?? '',
      toothNumbersCsv: '',
      shade: line.shade,
      shadeNotes: line.shadeNotes ?? null,
      odontogramJson: line.odontogramJson ?? null,
      explicitUnits: line.unitCount,
    }))
}

function parseSaved(json: string | null | undefined): SavedOdontogram {
  if (!json) return {}
  try {
    const parsed: unknown = JSON.parse(json)
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}

/** Reads a saved role. Cases from before the per-tooth chart called an end pontic "cantilever". */
function readRole(value: string | undefined): ToothRole | null {
  if (value === 'cantilever') return 'pontic'
  return value && value in ROLE_META ? (value as ToothRole) : null
}

function teethOfLine(line: SavedLine, saved: SavedOdontogram, defaults: CaseDefaults): [string, ToothJob][] {
  const roles = saved.toothRoles ?? {}
  const ownShades = new Map(noteParts(line.shadeNotes).flatMap((part) => {
    const match = TOOTH_SHADE.exec(part)
    return match ? [[match[1], match[2]] as const] : []
  }))
  // The line's tooth list is what was priced, so it decides which teeth are restored.
  const restored = parseTeeth(line.toothNumbersCsv).map((fdi): [string, ToothJob] => {
    const role = readRole(roles[fdi])
    const shade = ownShades.get(fdi) ?? line.shade
    const fallback: ToothRole = saved.suspendedTeeth?.includes(fdi) ? 'pontic' : 'anatomic_crown'
    const job: ToothJob = { role: role && ROLE_META[role].billed ? role : fallback }
    if (line.labServiceId && line.labServiceId !== defaults.serviceId) job.serviceId = line.labServiceId
    if (shade !== defaults.shade) job.shade = shade
    if (saved.implants?.includes(fdi)) job.implant = true
    return [fdi, job]
  })
  const reference = Object.entries(roles).flatMap(([fdi, value]): [string, ToothJob][] => {
    const role = readRole(value)
    return role && !ROLE_META[role].billed ? [[fdi, { role }]] : []
  })
  return [...reference, ...restored]
}

/** Rebuilds the chart from a case's saved lines, old format included. */
export function chartFromLines(lines: SavedLine[], defaults: CaseDefaults): ChartState {
  if (lines.length === 0) return EMPTY_CHART
  const parsed = lines.map((line) => ({ line, saved: parseSaved(line.odontogramJson) }))
  const entries = parsed.map(({ line, saved }) => teethOfLine(line, saved, defaults))
  const isBilled = ([, job]: [string, ToothJob]) => ROLE_META[job.role].billed
  // Restored teeth last, so one line's reference tooth never hides another line's crown.
  const teeth = Object.fromEntries([...entries.flat().filter((e) => !isBilled(e)), ...entries.flat().filter(isBilled)])

  const isJoined = (key: string, a: string) =>
    parsed.some(({ line, saved }) =>
      saved.connectors
        ? saved.connectors.includes(key)
        : (saved.connectionMode === 'connected' || saved.connectionMode === 'bridge') && parseTeeth(line.toothNumbersCsv).includes(a),
    )
  const connectors = connectablePairs(teeth)
    .filter((pair) => isJoined(pair.key, pair.a))
    .map((pair) => pair.key)
  return { teeth, connectors }
}

/** The same chart with every tooth on the case's one type, for a mockup. */
export function withoutOwnServices(chart: ChartState): ChartState {
  const teeth = Object.fromEntries(Object.entries(chart.teeth).map(([fdi, job]) => [fdi, { ...job, serviceId: undefined }]))
  return { ...chart, teeth }
}

export interface LineSummary {
  spans: string[][]
  suspended: string[]
  implants: string[]
}

/** How a saved line's teeth are joined, hung and supported. The whole case is needed: a bridge can cross two lines. */
export function summarizeLine(line: SavedLine, caseLines: SavedLine[] = [line]): LineSummary {
  const chart = chartFromLines(caseLines, { serviceId: line.labServiceId ?? '', shade: line.shade })
  const own = parseTeeth(line.toothNumbersCsv)
  const made = billedTeeth(chart).filter((fdi) => own.includes(fdi))
  return {
    spans: connectedSpans(chart).filter((span) => span.some((fdi) => own.includes(fdi))),
    suspended: made.filter((fdi) => ROLE_META[chart.teeth[fdi].role].suspended),
    implants: made.filter((fdi) => chart.teeth[fdi].implant),
  }
}

/** The line that stands for the case: the one with the most teeth. The API returns lines in no set order. */
export function mainLine(lines: SavedLine[]): SavedLine | undefined {
  return lines.reduce<SavedLine | undefined>(
    (best, line) => (best && parseTeeth(best.toothNumbersCsv).length >= parseTeeth(line.toothNumbersCsv).length ? best : line),
    undefined,
  )
}

const PRICED_PER_ARCH = 1
const PRICED_FLAT = 2
const LAST_UPPER_TOOTH = 28

/** Units billed for a line, by the same rule as the server: per tooth, per arch, or one flat fee. */
export function unitsFor(unitType: number | undefined, line: Pick<CaseLine, 'toothNumbersCsv' | 'explicitUnits'>): number {
  const teeth = parseTeeth(line.toothNumbersCsv).map(Number)
  if (unitType === PRICED_FLAT) return 1
  if (unitType === PRICED_PER_ARCH) return line.explicitUnits ?? Math.max(1, new Set(teeth.map((fdi) => fdi <= LAST_UPPER_TOOTH)).size)
  return teeth.length
}
