import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { CaseStatus, StageStatus } from '../api/enums'
import { AuthContext, type AuthContextValue } from '../context/useAuth'
import { LAB_STAGES, TECHNICIANS, makeCaseSummary } from '../test/caseFixtures'
import { makeStoredAuth } from '../test/fixtures'
import { mockApi } from '../test/mockApi'
import { jsonResponse, renderWithQuery } from '../test/render'
import { ProductionBoardView } from './ProductionBoardView'

const designCase = makeCaseSummary('1')
const readyCase = makeCaseSummary('2', { status: CaseStatus.ReadyForDelivery })

function setupApi(extra: Record<string, unknown> = {}) {
  return mockApi({
    'GET /api/v1/cases': { items: [designCase, readyCase] },
    'GET /api/v1/lab/staff/technicians': TECHNICIANS,
    'GET /api/v1/cases/lab-stages': LAB_STAGES,
    ...extra,
  })
}

function renderBoard(role = 'LabOwner', initialMode: 'stages' | 'dispatch' = 'stages') {
  const auth = { user: makeStoredAuth({ role }).user } as AuthContextValue
  renderWithQuery(
    <AuthContext.Provider value={auth}>
      <ProductionBoardView lang="en" initialMode={initialMode} onOpenCase={vi.fn()} />
    </AuthContext.Provider>,
  )
}

// The stage pills above the board are drop targets too; the column is the last match.
const column = (code: string) => {
  const matches = document.querySelectorAll<HTMLElement>(`[data-drop-stage="${code}"]`)
  const el = matches[matches.length - 1]
  if (!el) throw new Error(`No column ${code}`)
  return within(el)
}

// The board is a large screen; its first render in jsdom can pass the default one second.
const FIRST_LOAD = { timeout: 4000 }

describe('ProductionBoardView stages', () => {
  it('puts each case in the column of its stage', async () => {
    setupApi()
    renderBoard()
    await screen.findByText('C-1', {}, FIRST_LOAD)
    await waitFor(() => expect(column('design').getByText('C-1')).toBeInTheDocument(), FIRST_LOAD)
    expect(column('ready').getByText('C-2')).toBeInTheDocument()
    expect(column('milling').queryByText('C-1')).toBeNull()
  })

  it('moves a case to the chosen stage and saves it', async () => {
    const api = setupApi({ 'PATCH /api/v1/cases/1/move-stage': {} })
    renderBoard()
    await waitFor(() => expect(column('design').getByText('C-1')).toBeInTheDocument(), FIRST_LOAD)

    await userEvent.selectOptions(column('design').getByRole('combobox', { name: 'Move stage' }), 'milling')

    await waitFor(() => expect(api.callsTo('PATCH', '/api/v1/cases/1/move-stage')).toHaveLength(1))
    expect(api.callsTo('PATCH', '/api/v1/cases/1/move-stage')[0].body).toEqual({ targetStage: 2, targetStageCode: 'milling' })
    expect(await screen.findByText('Moved case to Milling ✓')).toBeInTheDocument()
  })

  it('puts the card back and shows the reason when the move is refused', async () => {
    setupApi({ 'PATCH /api/v1/cases/1/move-stage': jsonResponse({ detail: 'Stage locked' }, 409) })
    renderBoard()
    await waitFor(() => expect(column('design').getByText('C-1')).toBeInTheDocument(), FIRST_LOAD)

    await userEvent.selectOptions(column('design').getByRole('combobox', { name: 'Move stage' }), 'milling')

    expect(await screen.findByText('Stage locked')).toBeInTheDocument()
    await waitFor(() => expect(column('design').getByText('C-1')).toBeInTheDocument(), FIRST_LOAD)
  })

  it('completes the current stage with "Done" and delivers a ready case', async () => {
    const api = setupApi({ 'PATCH /api/v1/cases/1/stages/stage-1': {}, 'PATCH /api/v1/cases/2/delivery': {} })
    renderBoard()
    await waitFor(() => expect(column('design').getByText('C-1')).toBeInTheDocument(), FIRST_LOAD)

    await userEvent.click(column('design').getByRole('button', { name: 'Done' }))
    await userEvent.click(column('ready').getByRole('button', { name: 'Deliver' }))

    await waitFor(() => expect(api.callsTo('PATCH', '/api/v1/cases/2/delivery')).toHaveLength(1))
    expect(api.callsTo('PATCH', '/api/v1/cases/1/stages/stage-1')[0].body).toEqual({ status: StageStatus.Completed })
  })

  it('does not let a technician move cases', async () => {
    setupApi()
    renderBoard('Technician')
    await screen.findByText('C-1', {}, FIRST_LOAD)
    expect(screen.queryByRole('combobox', { name: 'Move stage' })).toBeNull()
  })
})

describe('ProductionBoardView dispatch', () => {
  it('assigns a case to a technician from the quick menu', async () => {
    const api = setupApi({ 'PATCH /api/v1/cases/1/stages/stage-1/assign': {} })
    renderBoard('LabOwner', 'dispatch')
    const [firstMenu] = await screen.findAllByRole('combobox', { name: 'Quick assign technician' }, FIRST_LOAD)

    await userEvent.selectOptions(firstMenu, 'tech-1')

    await waitFor(() => expect(api.callsTo('PATCH', '/api/v1/cases/1/stages/stage-1/assign')).toHaveLength(1))
    expect(api.callsTo('PATCH', '/api/v1/cases/1/stages/stage-1/assign')[0].body).toEqual({ technicianId: 'tech-1' })
    expect(await screen.findByText('Assigned case to Karim ✓')).toBeInTheDocument()
  })
})

describe('ProductionBoardView open cases', () => {
  it('asks the server for open cases only, so delivered ones never crowd them out', async () => {
    const api = setupApi()
    renderBoard()
    await screen.findByText('C-1', {}, FIRST_LOAD)
    expect(api.fetchMock.mock.calls.some(([input]) => String(input).includes('activeOnly=true'))).toBe(true)
  })

  it('says how many open cases did not fit on the board', async () => {
    setupApi({ 'GET /api/v1/cases': { items: [designCase, readyCase], totalCount: 7 } })
    renderBoard()
    expect(await screen.findByText(/5 more are open/, {}, FIRST_LOAD)).toBeInTheDocument()
  })

  it('offers "Done" only when the case has an open stage', async () => {
    setupApi({ 'GET /api/v1/cases': { items: [makeCaseSummary('3', { currentStageId: null })] } })
    renderBoard()
    await waitFor(() => expect(column('design').getByText('C-3')).toBeInTheDocument(), FIRST_LOAD)
    expect(column('design').getByRole('button', { name: 'Done' })).toBeDisabled()
  })

  it('deletes a case only after the confirmation', async () => {
    const api = setupApi({ 'DELETE /api/v1/cases/1': {} })
    renderBoard()
    await waitFor(() => expect(column('design').getByText('C-1')).toBeInTheDocument(), FIRST_LOAD)

    await userEvent.click(column('design').getByRole('button', { name: 'Delete case C-1' }))
    expect(api.callsTo('DELETE', '/api/v1/cases/1')).toHaveLength(0)
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Yes, Delete' }))

    await waitFor(() => expect(api.callsTo('DELETE', '/api/v1/cases/1')).toHaveLength(1))
    expect(await screen.findByText('Case C-1 deleted ✓')).toBeInTheDocument()
  })

  it('says a delivered case was delivered, not that a stage was finished', async () => {
    setupApi({ 'PATCH /api/v1/cases/2/delivery': {} })
    renderBoard()
    await waitFor(() => expect(column('ready').getByText('C-2')).toBeInTheDocument(), FIRST_LOAD)
    await userEvent.click(column('ready').getByRole('button', { name: 'Deliver' }))
    expect(await screen.findByText('Case C-2 delivered ✓')).toBeInTheDocument()
  })

  it('gives a technician the stages view only, with no drag handles', async () => {
    setupApi()
    renderBoard('Technician', 'dispatch')
    await screen.findByText('C-1', {}, FIRST_LOAD)
    expect(screen.queryByRole('button', { name: 'Technician Dispatch & Remakes' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Drag case' })).toBeNull()
  })
})

describe('ProductionBoardView dispatch queue', () => {
  it('sends a case back to the unassigned queue', async () => {
    const assigned = makeCaseSummary('1', { assignedTechnicianId: 'tech-1', assignedTechnicianName: 'Karim' })
    const api = setupApi({ 'GET /api/v1/cases': { items: [assigned] }, 'PATCH /api/v1/cases/1/stages/stage-1/assign': {} })
    renderBoard('LabOwner', 'dispatch')
    const [menu] = await screen.findAllByRole('combobox', { name: 'Quick assign technician' }, FIRST_LOAD)

    await userEvent.selectOptions(menu, '')

    await waitFor(() => expect(api.callsTo('PATCH', '/api/v1/cases/1/stages/stage-1/assign')).toHaveLength(1))
    expect(api.callsTo('PATCH', '/api/v1/cases/1/stages/stage-1/assign')[0].body).toEqual({ technicianId: null })
  })

  it('points to the staff settings when the lab has no technicians', async () => {
    setupApi({ 'GET /api/v1/lab/staff/technicians': [] })
    renderBoard('LabOwner', 'dispatch')
    expect(await screen.findByText(/No technicians yet/, {}, FIRST_LOAD)).toBeInTheDocument()
  })
})
