import { describe, expect, it } from 'vitest'
import {
  EMPTY_ODONTOGRAM_STATE,
  getBilledTeethFromState,
  parseOdontogramState,
  serializeOdontogramState,
  type OdontogramState,
} from './odontogramState'

const bridge: OdontogramState = {
  connectionMode: 'bridge',
  bridgeSubType: 'pontic',
  toothRoles: { '13': 'anatomic_crown', '12': 'pontic', '11': 'reduced_crown', '21': 'antagonist' },
}

describe('odontogram state', () => {
  it('bills only restorative teeth, in FDI order', () => {
    expect(getBilledTeethFromState(bridge)).toEqual(['11', '12', '13'])
  })

  it('saves nothing for an empty chart', () => {
    expect(serializeOdontogramState(EMPTY_ODONTOGRAM_STATE)).toBeNull()
  })

  it('reads back what it saved', () => {
    const json = serializeOdontogramState(bridge)
    expect(parseOdontogramState(json)).toEqual(bridge)
  })

  it('records abutment and suspended teeth for the lab', () => {
    const saved = JSON.parse(serializeOdontogramState(bridge) ?? '{}') as Record<string, unknown>
    expect(saved.abutmentTeeth).toEqual(['11', '13'])
    expect(saved.suspendedTeeth).toEqual(['12'])
  })

  it('falls back to the old comma-separated teeth list as crowns', () => {
    const state = parseOdontogramState('not json', '11, 21;22')
    expect(state.connectionMode).toBe('separate')
    expect(state.toothRoles).toEqual({ '11': 'anatomic_crown', '21': 'anatomic_crown', '22': 'anatomic_crown' })
  })

  it('ignores an unknown connection mode', () => {
    const state = parseOdontogramState(JSON.stringify({ connectionMode: 'weird', toothRoles: { '11': 'pontic' } }))
    expect(state.connectionMode).toBe('separate')
  })
})
