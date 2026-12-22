import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { CaseStatus } from '../api/enums'
import { AuthContext, type AuthContextValue } from '../context/useAuth'
import { makeCaseSummary } from '../test/caseFixtures'
import { makeStoredAuth } from '../test/fixtures'
import { mockApi } from '../test/mockApi'
import { renderWithQuery } from '../test/render'
import { CasesView } from './CasesView'

// Panels with their own data and tests elsewhere; here they would only add network noise.
vi.mock('../components/DynamicCaseStagesPanel', () => ({ DynamicCaseStagesPanel: () => null }))
vi.mock('../components/CaseDesignsPanel', () => ({ CaseDesignsPanel: () => null }))
vi.mock('../components/CaseMessagesPanel', () => ({ CaseMessagesPanel: () => null }))
vi.mock('../components/CaseOutsourcingPanel', () => ({ CaseOutsourcingPanel: () => null }))
vi.mock('../components/ToothShadeDiagramCanvas', () => ({ ToothShadeDiagramCanvas: () => null }))
vi.mock('../api/documents', () => ({
  openInvoicePdf: vi.fn().mockResolvedValue(undefined),
  openCaseTicket: vi.fn().mockResolvedValue(undefined),
  openCaseReceipt: vi.fn().mockResolvedValue(undefined),
}))

const FIRST_LOAD = { timeout: 4000 }

function makeDetail(patch: Record<string, unknown> = {}) {
  return {
    id: '1', caseNumber: 'C-1', doctorId: 'doc-1', doctorNameAr: 'د. أحمد', doctorNameEn: 'Dr. Ahmed', doctorPhone: '0101',
    clinicName: 'Maadi', patientName: 'Mona Ali', pickupAddress: 'Street 9', dueDateUtc: '2030-01-10T12:00:00Z',
    isUrgent: false, isMockup: false, notes: '', status: CaseStatus.InProduction, invoiceId: null, invoiceNumber: null,
    createdAtUtc: '2030-01-01T00:00:00Z',
    items: [{ id: 'item-1', serviceNameAr: 'زركون', serviceNameEn: 'Zirconia', toothNumbersCsv: '11, 12, 13', unitCount: 3, shade: 'A2', lineTotal: 3000,
      odontogramJson: JSON.stringify({ connectionMode: 'bridge', bridgeSubType: 'pontic', toothRoles: { '11': 'anatomic_crown', '12': 'pontic', '13': 'anatomic_crown' }, suspendedTeeth: ['12'] }) }],
    stages: [], attachments: [], history: [{ id: 'h1', actorName: 'Owner', action: 'Created', createdAtUtc: '2030-01-01T00:00:00Z' }],
    hasTryIn: false, tryInStatus: 0, tryInLogs: [],
    ...patch,
  }
}

function setupApi(detail = makeDetail(), extra: Record<string, unknown> = {}) {
  return mockApi({
    'GET /api/v1/cases': { items: [makeCaseSummary('1')], totalCount: 1 },
    'GET /api/v1/cases/1': detail,
    'GET /api/v1/lab/staff/technicians': [],
    ...extra,
  })
}

function renderCases(role = 'LabOwner') {
  const auth = { user: makeStoredAuth({ role, canViewPrices: role !== 'Technician' }).user } as AuthContextValue
  renderWithQuery(
    <AuthContext.Provider value={auth}>
      <CasesView lang="en" financeLocked={false} onOpenNewCase={vi.fn()} />
    </AuthContext.Provider>,
  )
}

async function openCase() {
  const [openButton] = await screen.findAllByRole('button', { name: 'Open' }, FIRST_LOAD)
  await userEvent.click(openButton)
  return screen.findByRole('dialog', { name: 'C-1 · Mona Ali' }, FIRST_LOAD)
}

describe('Case detail drawer', () => {
  it('shows the case with how its teeth are joined, and closes with Escape', async () => {
    setupApi()
    renderCases()
    const drawer = await openCase()

    expect(within(drawer).getByText('Bridge: 13-12-11')).toBeInTheDocument()
    expect(within(drawer).getByText('Suspended: 12')).toBeInTheDocument()
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'C-1 · Mona Ali' })).toBeNull())
  })

  it('issues an invoice for an uninvoiced case', async () => {
    const api = setupApi(makeDetail(), { 'POST /api/v1/invoices/single-case': { id: 'inv-1', invoiceNumber: 'INV-1' } })
    renderCases()
    const drawer = await openCase()

    await userEvent.click(within(drawer).getByRole('button', { name: 'Issue invoice' }))

    await waitFor(() => expect(api.callsTo('POST', '/api/v1/invoices/single-case')).toHaveLength(1))
    expect(api.callsTo('POST', '/api/v1/invoices/single-case')[0].body).toEqual({ caseId: '1' })
    expect(await screen.findByText(/Invoice INV-1 issued/)).toBeInTheDocument()
  })

  it('marks the case delivered', async () => {
    const api = setupApi(makeDetail(), { 'PATCH /api/v1/cases/1/delivery': makeDetail({ status: CaseStatus.Delivered }) })
    renderCases()
    const drawer = await openCase()

    await userEvent.click(within(drawer).getByRole('button', { name: 'Mark Delivered' }))

    await waitFor(() => expect(api.callsTo('PATCH', '/api/v1/cases/1/delivery')).toHaveLength(1))
    expect(await screen.findByText('Case marked as delivered.')).toBeInTheDocument()
  })

  it('deletes the case only after confirming, then closes the drawer', async () => {
    const api = setupApi(makeDetail(), { 'DELETE /api/v1/cases/1': {} })
    renderCases()
    const drawer = await openCase()

    await userEvent.click(within(drawer).getByRole('button', { name: 'Delete Case' }))
    const confirm = await screen.findByRole('button', { name: 'Yes, Delete Case' })
    expect(api.callsTo('DELETE', '/api/v1/cases/1')).toHaveLength(0)
    await userEvent.click(confirm)

    await waitFor(() => expect(api.callsTo('DELETE', '/api/v1/cases/1')).toHaveLength(1))
    expect(await screen.findByText('Case C-1 deleted ✓')).toBeInTheDocument()
    expect(screen.queryByRole('dialog', { name: 'C-1 · Mona Ali' })).toBeNull()
  })

  it('saves the technical notes', async () => {
    const api = setupApi(makeDetail(), { 'PATCH /api/v1/cases/1/shade-diagram': makeDetail({ notes: 'Match the neighbours' }) })
    renderCases()
    const drawer = await openCase()

    await userEvent.click(within(drawer).getByRole('button', { name: '+ Add Shade Diagram & Notes' }))
    await userEvent.type(within(drawer).getByRole('textbox', { name: 'Technical notes' }), 'Match the neighbours')
    await userEvent.click(within(drawer).getByRole('button', { name: 'Save Changes' }))

    await waitFor(() => expect(api.callsTo('PATCH', '/api/v1/cases/1/shade-diagram')).toHaveLength(1))
    expect(api.callsTo('PATCH', '/api/v1/cases/1/shade-diagram')[0].body).toMatchObject({ notes: 'Match the neighbours', shadeDiagramNotesJson: null })
    expect(await screen.findByText('Shade diagram & notes saved ✓')).toBeInTheDocument()
  })
})

describe('Case detail try-in', () => {
  it('sends the case for a try-in with its notes', async () => {
    const api = setupApi(makeDetail(), { 'POST /api/v1/cases/1/try-in/send': {} })
    renderCases()
    const drawer = await openCase()

    await userEvent.click(within(drawer).getByRole('button', { name: 'Send for Try-In' }))
    await userEvent.type(within(drawer).getByRole('textbox', { name: 'Notes' }), 'Biscuit')
    await userEvent.click(within(drawer).getByRole('button', { name: 'Confirm Send' }))

    await waitFor(() => expect(api.callsTo('POST', '/api/v1/cases/1/try-in/send')).toHaveLength(1))
    expect(api.callsTo('POST', '/api/v1/cases/1/try-in/send')[0].body).toMatchObject({ notes: 'Biscuit' })
    expect(await screen.findByText('Case sent for Try-In ✓')).toBeInTheDocument()
  })

  it('records a return the doctor did not approve', async () => {
    const out = makeDetail({ hasTryIn: true, tryInStatus: 1, tryInCount: 1, tryInSentAtUtc: '2030-01-03T12:00:00Z' })
    const api = setupApi(out, { 'POST /api/v1/cases/1/try-in/return': {} })
    renderCases()
    const drawer = await openCase()

    expect(within(drawer).getByText('Try-In #1 — Out at clinic')).toBeInTheDocument()
    await userEvent.click(within(drawer).getByRole('button', { name: 'Record Return' }))
    await userEvent.click(within(drawer).getByRole('checkbox', { name: 'Approved by doctor after Try-In' }))
    await userEvent.type(within(drawer).getByRole('textbox', { name: 'Doctor Feedback' }), 'Adjust occlusion')
    await userEvent.click(within(drawer).getByRole('button', { name: 'Save Return' }))

    await waitFor(() => expect(api.callsTo('POST', '/api/v1/cases/1/try-in/return')).toHaveLength(1))
    expect(api.callsTo('POST', '/api/v1/cases/1/try-in/return')[0].body).toMatchObject({ approvedAfterTryIn: false, doctorFeedback: 'Adjust occlusion' })
  })
})

describe('Case detail files and roles', () => {
  it('refuses a file over 50 MB before uploading it', async () => {
    const api = setupApi()
    renderCases()
    const drawer = await openCase()

    const bigScan = new File(['x'], 'scan.stl')
    Object.defineProperty(bigScan, 'size', { value: 51 * 1024 * 1024 })
    fireEvent.change(within(drawer).getByLabelText(/Upload File/), { target: { files: [bigScan] } })

    expect(await screen.findByText('File "scan.stl" exceeds the strict 50 MB upload limit.')).toBeInTheDocument()
    expect(api.callsTo('POST', '/api/v1/cases/1/attachments')).toHaveLength(0)
  })

  it('gives a technician no invoice, delivery, delete or file removal buttons', async () => {
    const withFile = makeDetail({
      attachments: [{ id: 'att-1', originalFileName: 'scan.stl', contentType: 'model/stl', extension: '.stl', sizeBytes: 1000, uploadedByName: 'Owner', uploadedAtUtc: '2030-01-01T00:00:00Z' }],
    })
    setupApi(withFile)
    renderCases('Technician')
    const drawer = await openCase()

    expect(within(drawer).getByText('scan.stl')).toBeInTheDocument()
    for (const name of ['Issue invoice', 'Mark Delivered', 'Delete Case', /Delete attachment/]) {
      expect(within(drawer).queryByRole('button', { name })).toBeNull()
    }
    expect(within(drawer).getByRole('button', { name: /Download attachment/ })).toBeInTheDocument()
  })
})
