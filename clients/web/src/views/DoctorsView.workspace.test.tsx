import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { AuthContext, type AuthContextValue } from '../context/useAuth'
import { makeCaseSummary } from '../test/caseFixtures'
import { makeStoredAuth } from '../test/fixtures'
import { mockApi } from '../test/mockApi'
import { jsonResponse, renderWithQuery } from '../test/render'
import { DoctorsView } from './DoctorsView'

// Issuing an invoice opens its PDF in a new tab; that is not what these tests check.
vi.mock('../api/documents', () => ({ openInvoicePdf: vi.fn().mockResolvedValue(undefined) }))

const FIRST_LOAD_MS = 4000
const FIRST_LOAD = { timeout: FIRST_LOAD_MS }
const TOTAL_DOCTORS = 42
const OPENING_BALANCE = 500
const INVOICED = 3300
const PAID = 1000
const CLOSING = OPENING_BALANCE + INVOICED - PAID
const HTTP_BAD_REQUEST = 400
const CASE_PRICE = 1500
/** The first save is refused, the second goes through. */
const SAVE_ATTEMPTS = 2

const mainClinic = { id: 'clinic-1', name: 'عيادة المعادي', governorate: 'القاهرة', city: 'المعادي', address: 'شارع 9', isDefault: true }
const secondClinic = { id: 'clinic-2', name: 'فرع التجمع', governorate: 'القاهرة', city: 'التجمع', address: 'شارع 90', isDefault: false }

const summary = { id: '1', code: 'D1', fullNameAr: 'د. أحمد', fullNameEn: 'Ahmed', phone: '0100', defaultClinicName: mainClinic.name, clinics: [mainClinic], totalCasesCount: 1, activeCasesCount: 1, uninvoicedCasesCount: 1, balanceDue: 0 }
const detail = { id: '1', code: 'D1', fullNameAr: 'د. أحمد', fullNameEn: 'Ahmed', phone: '0100', whatsApp: null, openingBalance: OPENING_BALANCE, clinics: [mainClinic, secondClinic], priceList: [] }

function setupApi(extra: Record<string, unknown> = {}) {
  return mockApi({
    'GET /api/v1/doctors': ({ url }: { url: URL }) =>
      url.searchParams.get('search') === 'nobody' ? { items: [], totalCount: 0 } : { items: [summary], totalCount: TOTAL_DOCTORS },
    'GET /api/v1/doctors/1': detail,
    'GET /api/v1/cases': { items: [makeCaseSummary('1', { totalAmount: CASE_PRICE })] },
    'GET /api/v1/invoices': { items: [] },
    ...extra,
  })
}

function renderDoctors(role = 'LabOwner') {
  const auth = { user: makeStoredAuth({ role }).user } as AuthContextValue
  renderWithQuery(
    <AuthContext.Provider value={auth}>
      <DoctorsView lang="en" financeLocked={false} onOpenCase={vi.fn()} />
    </AuthContext.Provider>,
  )
}

const openTab = async (user: ReturnType<typeof userEvent.setup>, name: string) => {
  await user.click(await screen.findByRole('button', { name }, FIRST_LOAD))
}

describe('DoctorsView workspace', () => {
  it('counts every doctor of the lab, not just the page on screen', async () => {
    setupApi()
    renderDoctors()
    expect(await screen.findByRole('heading', { name: `Doctors (${TOTAL_DOCTORS})` }, FIRST_LOAD)).toBeInTheDocument()
  })

  it('says so when a search finds no doctor', async () => {
    setupApi()
    renderDoctors()
    const user = userEvent.setup()
    await screen.findByRole('heading', { name: `Doctors (${TOTAL_DOCTORS})` }, FIRST_LOAD)

    await user.type(screen.getAllByRole('searchbox', { name: 'Search doctors' })[0], 'nobody')
    expect((await screen.findAllByText('No doctor matches this search.', {}, FIRST_LOAD)).length).toBeGreaterThan(0)
  })

  it('deletes a branch only after the confirmation', async () => {
    const api = setupApi({ 'DELETE /api/v1/doctors/1/clinics/clinic-2': {} })
    renderDoctors()
    const user = userEvent.setup()
    await openTab(user, 'Clinic Branches (2)')

    await user.click(screen.getByRole('button', { name: 'Delete branch فرع التجمع' }))
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByText('Cases already registered on it keep its name.', { exact: false })).toBeInTheDocument()
    expect(api.callsTo('DELETE', '/api/v1/doctors/1/clinics/clinic-2')).toHaveLength(0)

    await user.click(within(dialog).getByRole('button', { name: 'Delete branch' }))
    await waitFor(() => expect(api.callsTo('DELETE', '/api/v1/doctors/1/clinics/clinic-2')).toHaveLength(1))
    expect(await screen.findByText('Clinic branch removed.')).toBeInTheDocument()
  })

  it('keeps a typed branch when saving it fails, and clears it once saved', async () => {
    let attempts = 0
    const api = setupApi({
      'POST /api/v1/doctors/1/clinics': () => {
        attempts += 1
        return attempts === 1 ? jsonResponse({ detail: 'Branch name already used.' }, HTTP_BAD_REQUEST) : { ...secondClinic, id: 'clinic-3' }
      },
    })
    renderDoctors()
    const user = userEvent.setup()
    await openTab(user, 'Clinic Branches (2)')

    const name = screen.getByRole('textbox', { name: 'Branch Name *' })
    await user.type(name, 'فرع زايد')
    await user.click(screen.getByRole('button', { name: 'Add Branch' }))
    expect(await screen.findByText('Branch name already used.')).toBeInTheDocument()
    expect(name).toHaveValue('فرع زايد')

    await user.click(screen.getByRole('button', { name: 'Add Branch' }))
    await waitFor(() => expect(api.callsTo('POST', '/api/v1/doctors/1/clinics')).toHaveLength(SAVE_ATTEMPTS))
    await waitFor(() => expect(name).toHaveValue(''))
  })

  it('edits a doctor without touching their opening balance', async () => {
    const api = setupApi({ 'PUT /api/v1/doctors/1': { ...detail, code: 'D1', whatsApp: '0111' } })
    renderDoctors()
    const user = userEvent.setup()

    await user.click(await screen.findByRole('button', { name: 'Edit' }, FIRST_LOAD))
    const dialog = screen.getByRole('dialog')
    await user.type(within(dialog).getByRole('textbox', { name: 'WhatsApp' }), '0111')
    await user.click(within(dialog).getByRole('button', { name: 'Save Changes' }))

    await waitFor(() => expect(api.callsTo('PUT', '/api/v1/doctors/1')).toHaveLength(1))
    expect(api.callsTo('PUT', '/api/v1/doctors/1')[0].body).toMatchObject({ whatsApp: '0111', openingBalance: OPENING_BALANCE, fullNameAr: 'د. أحمد' })
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('hides editing from a technician', async () => {
    setupApi()
    renderDoctors('Technician')
    await screen.findByRole('button', { name: 'Statement' }, FIRST_LOAD)
    expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument()
  })

  it('keeps the add-doctor dialog open and explains a refused save', async () => {
    setupApi({ 'POST /api/v1/doctors': jsonResponse({ detail: 'This phone is already registered.' }, HTTP_BAD_REQUEST) })
    renderDoctors()
    const user = userEvent.setup()
    await screen.findByRole('heading', { name: `Doctors (${TOTAL_DOCTORS})` }, FIRST_LOAD)

    await user.click(screen.getAllByRole('button', { name: 'Add' })[0])
    const dialog = screen.getByRole('dialog')
    await user.type(within(dialog).getByRole('textbox', { name: (n) => n.startsWith('Doctor Name') }), 'د. منى')
    await user.type(within(dialog).getByRole('textbox', { name: (n) => n.startsWith('Phone') }), '0100')
    await user.click(within(dialog).getByRole('button', { name: 'Save doctor and clinic' }))

    expect(await within(dialog).findByRole('alert')).toHaveTextContent('This phone is already registered.')
    expect(within(dialog).getByRole('textbox', { name: (n) => n.startsWith('Doctor Name') })).toHaveValue('د. منى')
  })

  it('issues a single-case invoice from the cases tab', async () => {
    const api = setupApi({ 'POST /api/v1/invoices/single-case': { id: 'inv-9', invoiceNumber: 'INV-9' } })
    renderDoctors()
    const user = userEvent.setup()

    await user.click(await screen.findByRole('button', { name: 'Single invoice for C-1' }, FIRST_LOAD))
    await waitFor(() => expect(api.callsTo('POST', '/api/v1/invoices/single-case')).toHaveLength(1))
    expect(api.callsTo('POST', '/api/v1/invoices/single-case')[0].body).toEqual({ caseId: '1' })
    expect(await screen.findByText('Issued INV-9')).toBeInTheDocument()
  })

  it('says so when the doctor has no cases in the period', async () => {
    setupApi({ 'GET /api/v1/cases': { items: [] } })
    renderDoctors()
    expect(await screen.findByText('No cases for this doctor in this period.', {}, FIRST_LOAD)).toBeInTheDocument()
  })

  it('shows the statement totals and an empty statement plainly', async () => {
    setupApi({
      'GET /api/v1/doctors/1/statement': { openingBalance: OPENING_BALANCE, totalInvoiced: INVOICED, totalPaid: PAID, closingBalance: CLOSING, entries: [] },
    })
    renderDoctors()
    const user = userEvent.setup()
    await openTab(user, 'Statement')

    expect(await screen.findByText('No entries on this account yet.')).toBeInTheDocument()
    const closing = screen.getByText('Closing Balance').closest('div')
    if (!closing) throw new Error('closing balance tile missing')
    expect(within(closing).getByText('2,800', { exact: false })).toBeInTheDocument()
  })
})
