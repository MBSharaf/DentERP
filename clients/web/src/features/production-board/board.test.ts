import { describe, expect, it } from 'vitest'
import { CaseStatus, ProductionStage } from '../../api/enums'
import { makeCaseSummary } from '../../test/caseFixtures'
import { buildStageColumns, caseColumnCode, movedCase, READY_CODE, type BoardCase } from './board'

const boardCase = (patch: Record<string, unknown> = {}) => makeCaseSummary('1', patch) as unknown as BoardCase
const BUILT_IN_STAGES = 5

describe('production board columns', () => {
  it('uses the built-in stages until the lab has its own, and always ends with "ready"', () => {
    const builtIn = buildStageColumns(undefined)
    expect(builtIn).toHaveLength(BUILT_IN_STAGES + 1)
    expect(builtIn.at(-1)?.code).toBe(READY_CODE)

    const custom = buildStageColumns([
      { id: 's1', code: 'Sintering', nameAr: 'تلبيد', nameEn: 'Sintering', colorHex: '', sortOrder: 1, mappedLegacyStage: ProductionStage.Milling, isBuiltIn: false, isActive: true },
    ])
    expect(custom.map((c) => c.code)).toEqual(['sintering', READY_CODE])
    expect(custom[0].color).not.toBe('')
  })

  it('places a case by its stage code, a finished case in "ready", and an old case by its stage number', () => {
    expect(caseColumnCode(boardCase({ currentStageCode: ' Milling ' }))).toBe('milling')
    expect(caseColumnCode(boardCase({ status: CaseStatus.ReadyForDelivery }))).toBe(READY_CODE)
    expect(caseColumnCode(boardCase({ currentStageCode: null, currentStage: ProductionStage.Glazing }))).toBe('glazing')
  })

  it('moves a card to a stage or to "ready" without losing its current stage', () => {
    const [design, milling] = buildStageColumns(undefined)
    const moved = movedCase(boardCase(), milling)
    expect(moved).toMatchObject({ currentStageCode: 'milling', status: CaseStatus.InProduction })

    const ready = movedCase(boardCase(), buildStageColumns(undefined).at(-1)!)
    expect(ready).toMatchObject({ status: CaseStatus.ReadyForDelivery, currentStageCode: design.code })
  })
})
