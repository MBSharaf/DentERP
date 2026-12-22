import { describe, expect, it } from 'vitest'
import { buildCaseLines, chartFromLines, mainLine, summarizeLine, unitsFor, type SavedLine } from './caseLines'
import { applyJob, billedTeeth, connectablePairs, EMPTY_CHART, removeTeeth, teethBetween, toggleConnector, type ChartState } from './chart'

const DEFAULTS = { serviceId: 'zircon', shade: 'A2' }
const ARCH_PRICED = 1
const FLAT_PRICED = 2
const TWO_UNITS = 2
/** Teeth 11, 12 and 41 priced per tooth, per arch and flat. */
const UNITS_BY_PRICING = [3, 2, 1]

/** The reference job: coping 44, reduced pontic 45, crown 46. */
function threeUnitBridge(): ChartState {
  const withCrown = applyJob(EMPTY_CHART, ['46'], { role: 'anatomic_crown' })
  const withCoping = applyJob(withCrown, ['44'], { role: 'reduced_crown' })
  return applyJob(withCoping, ['45'], { role: 'reduced_pontic' })
}

describe('tooth chart', () => {
  it('joins a suspended tooth to both its neighbours by itself', () => {
    expect(threeUnitBridge().connectors).toEqual(['46-45', '45-44'])
  })

  it('leaves crowns side by side separate until the user joins them', () => {
    const chart = applyJob(EMPTY_CHART, ['11', '21'], { role: 'anatomic_crown' })
    expect(chart.connectors).toEqual([])
    expect(toggleConnector(chart, '11-21').connectors).toEqual(['11-21'])
  })

  it('keeps a link the user switched off when another tooth changes', () => {
    const cut = toggleConnector(threeUnitBridge(), '46-45')
    expect(applyJob(cut, ['47'], { role: 'adjacent' }).connectors).toEqual(['45-44'])
  })

  it('passes a bridge over a missing tooth', () => {
    const crowns = applyJob(EMPTY_CHART, ['14', '16', '17'], { role: 'anatomic_crown' })
    expect(applyJob(crowns, ['15'], { role: 'missing' }).connectors).toEqual(['16-14'])
  })

  it('never links a veneer', () => {
    const chart = applyJob(EMPTY_CHART, ['11', '21'], { role: 'veneer' })
    expect(connectablePairs(chart.teeth)).toEqual([])
  })

  it('drops the links of a removed tooth', () => {
    const chart = removeTeeth(threeUnitBridge(), ['45'])
    expect(chart.connectors).toEqual([])
    expect(billedTeeth(chart)).toEqual(['44', '46'])
  })

  it('selects a range across the midline, but only inside one jaw', () => {
    expect(teethBetween('22', '12')).toEqual(['12', '11', '21', '22'])
    expect(teethBetween('11', '41')).toEqual(['41'])
  })
})

describe('case lines', () => {
  it('puts each restoration type on its own line', () => {
    const chart = applyJob(threeUnitBridge(), ['11', '21'], { role: 'veneer', serviceId: 'emax', shade: 'BL1' })
    const lines = buildCaseLines(chart, DEFAULTS)
    expect(lines.map((l) => [l.labServiceId, l.toothNumbersCsv, l.shade])).toEqual([
      ['zircon', '44, 45, 46', 'A2'],
      ['emax', '11, 21', 'BL1'],
    ])
  })

  it('does not bill the patient’s own teeth', () => {
    const chart = applyJob(threeUnitBridge(), ['16', '47'], { role: 'antagonist' })
    expect(buildCaseLines(chart, DEFAULTS)).toMatchObject([{ toothNumbersCsv: '44, 45, 46' }])
  })

  it('writes a different tooth shade in the shade notes', () => {
    const chart = applyJob(threeUnitBridge(), ['46'], { role: 'anatomic_crown', shade: 'A3' })
    expect(buildCaseLines(chart, DEFAULTS)).toMatchObject([{ shade: 'A2', shadeNotes: '46: A3' }])
  })

  it('reads back everything it saved', () => {
    const mixed = applyJob(threeUnitBridge(), ['36'], { role: 'inlay', serviceId: 'emax', shade: 'A3', implant: true })
    const chart = applyJob(mixed, ['16', '26'], { role: 'antagonist' })
    expect(chartFromLines(buildCaseLines(chart, DEFAULTS), DEFAULTS)).toEqual(chart)
  })

  it('keeps a link between two teeth of different types', () => {
    const chart = applyJob(threeUnitBridge(), ['44'], { role: 'reduced_crown', serviceId: 'emax' })
    expect(chartFromLines(buildCaseLines(chart, DEFAULTS), DEFAULTS).connectors).toEqual(['46-45', '45-44'])
  })
})

describe('saved cases', () => {
  const line = (patch: Partial<SavedLine>): SavedLine => ({ labServiceId: 'zircon', toothNumbersCsv: '', shade: 'A2', ...patch })

  it('opens a bridge from the old format, end pontic included', () => {
    const odontogramJson = JSON.stringify({ connectionMode: 'bridge', bridgeSubType: 'cantilever', toothRoles: { '14': 'cantilever', '15': 'anatomic_crown', '24': 'antagonist' } })
    const chart = chartFromLines([line({ toothNumbersCsv: '14, 15', odontogramJson })], DEFAULTS)
    expect(chart.teeth).toEqual({ '14': { role: 'pontic' }, '15': { role: 'anatomic_crown' }, '24': { role: 'antagonist' } })
    expect(chart.connectors).toEqual(['15-14'])
  })

  it('opens a case that only has a tooth list as crowns', () => {
    expect(chartFromLines([line({ toothNumbersCsv: '11,21', odontogramJson: 'broken' })], DEFAULTS).teeth).toEqual({
      '11': { role: 'anatomic_crown' },
      '21': { role: 'anatomic_crown' },
    })
  })

  it('keeps two saved lines of one type apart, and a line without teeth as it was', () => {
    const saved = [
      line({ toothNumbersCsv: '11, 12', unitCount: TWO_UNITS, shadeNotes: 'شفاف' }),
      line({ toothNumbersCsv: '36', unitCount: 1 }),
      line({ labServiceId: 'delivery', toothNumbersCsv: '', unitCount: 1 }),
    ]
    const chart = applyJob(chartFromLines(saved, DEFAULTS), ['13'], { role: 'anatomic_crown' })
    expect(buildCaseLines(chart, DEFAULTS, saved)).toMatchObject([
      { toothNumbersCsv: '11, 12, 13', shadeNotes: 'شفاف' },
      { toothNumbersCsv: '36' },
      { labServiceId: 'delivery', toothNumbersCsv: '' },
    ])
  })

  it('ignores teeth that a partial remake left behind in the saved chart', () => {
    const [saved] = buildCaseLines(threeUnitBridge(), DEFAULTS)
    expect(Object.keys(chartFromLines([{ ...saved, toothNumbersCsv: '46' }], DEFAULTS).teeth)).toEqual(['46'])
  })

  it('summarizes joined, suspended and implant teeth', () => {
    const chart = applyJob(threeUnitBridge(), ['46'], { role: 'anatomic_crown', implant: true })
    expect(summarizeLine(buildCaseLines(chart, DEFAULTS)[0])).toEqual({ spans: [['46', '45', '44']], suspended: ['45'], implants: ['46'] })
  })

  it('shows a bridge on both lines when it crosses two types', () => {
    const lines = buildCaseLines(applyJob(threeUnitBridge(), ['44'], { role: 'reduced_crown', serviceId: 'emax' }), DEFAULTS)
    expect(lines.map((l) => summarizeLine(l, lines).spans)).toEqual([[['46', '45', '44']], [['46', '45', '44']]])
    expect(lines.map((l) => summarizeLine(l, lines).suspended)).toEqual([['45'], []])
  })

  it('takes the line with the most teeth as the case’s own type', () => {
    const lines = [line({ labServiceId: 'emax', toothNumbersCsv: '38' }), line({ toothNumbersCsv: '44, 45' })]
    expect(mainLine(lines)?.labServiceId).toBe('zircon')
    expect(mainLine([])).toBeUndefined()
  })

  it('counts units like the server does', () => {
    const teeth = { toothNumbersCsv: '11, 12, 41' }
    expect([undefined, ARCH_PRICED, FLAT_PRICED].map((type) => unitsFor(type, teeth))).toEqual(UNITS_BY_PRICING)
  })
})
