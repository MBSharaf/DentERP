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

const FIRST_LOAD = { timeout: 4000 }

const clinic = { id: 'clinic-1', name: 'عيادة المعادي', governorate: 'القاهرة', city: 'المعادي', address: 'شارع 9', isDefault: true }
const summary = (id: string, name: string) => ({
  id, code: `D${id}`, fullNameAr: name, fullNameEn: name, phone: '0100', defaultClinicName: clinic.name,
  clinics: [clinic], totalCasesCount: 2, activeCasesCount: 1, uninvoicedCasesCount: 2, balanceDue: 0,
})
const detail = (id: string, name: string) => ({
  id, code: `D${id}`, fullNameAr: name, fullNameEn: name, phone: '0100', whatsApp: null, openingBalance: 0, clinics: [clinic],
  priceList: [
    { labServiceId: 'svc-zircon', serviceNameAr: 'زركون', serviceNameEn: 'Zirconia', labDefaultPrice: 1500, customPrice: null, effectivePrice: 1500 },
    { labServiceId: 'svc-emax', serviceNameAr: 'إي ماكس', serviceNameEn: 'E.max', labDefaultPrice: 2000, customPrice: 1800, effectivePrice: 1800 },
  ],
})

function setupApi(extra: Record<string, unknown> = {}) {
  return mockApi({
    'GET /api/v1/doctors': ({ url }: { url: URL }) => ({
      items: url.searchParams.get('search') === 'none' ? [] : [summary('1', 'د. أحمد'), summary('2', 'د. سارة')],
      totalCount: 2,
    }),
    'GET /api/v1/doctors/1': detail('1', 'د. أحمد'),
    'GET /api/v1/doctors/2': detail('2', 'د. سارة'),
    'GET /api/v1/cases': { items: [makeCaseSummary('1', { totalAmount: 1500 }), makeCaseSummary('2', { totalAmount: 1800 })] },
    'GET /api/v1/invoices': { items: [] },
    ...extra,
  })
}

function renderDoctors() {
  const auth = { user: makeStoredAuth().user } as AuthContextValue
  renderWithQuery(
    <AuthContext.Provider value={auth}>
      <DoctorsView lang="en" financeLocked={false} onOpenCase={vi.fn()} />
    </AuthContext.Provider>,
  )
}

describe('DoctorsView', () => {
  it('opens the first doctor of the list', async () => {
    const api = setupApi()
    renderDoctors()
    await waitFor(() => expect(api.callsTo('GET', '/api/v1/doctors/1')).toHaveLength(1), FIRST_LOAD)
    expect(api.callsTo('GET', '/api/v1/doctors/2')).toHaveLength(0)
  })

  it('searches doctors on the server', async () => {
    const api = setupApi()
    renderDoctors()
    await waitFor(() => expect(api.callsTo('GET', '/api/v1/doctors/1')).toHaveLength(1), FIRST_LOAD)

    const [searchBox] = screen.getAllByRole('searchbox', { name: 'Search doctors' })
    await userEvent.type(searchBox, 'Sara')

    await waitFor(() => expect(api.fetchMock.mock.calls.some(([input]) => String(input).includes('search=Sara'))).toBe(true))
  })

  it('adds a doctor only once a name and phone are given', async () => {
    const api = setupApi({ 'POST /api/v1/doctors': { ...detail('3', 'د. منى'), code: 'D-0100' } })
    renderDoctors()
    const user = userEvent.setup()
    await waitFor(() => expect(api.callsTo('GET', '/api/v1/doctors/1')).toHaveLength(1), FIRST_LOAD)

    await user.click(screen.getAllByRole('button', { name: /^Add/ })[0])
    const dialog = await screen.findByRole('dialog')
    const save = within(dialog).getByRole('button', { name: 'Save doctor and clinic' })
    expect(save).toBeDisabled()

    await user.type(within(dialog).getByRole('textbox', { name: (name) => name.startsWith('Doctor Name') }), 'د. منى')
    await user.type(within(dialog).getByRole('textbox', { name: (name) => name.startsWith('Phone') }), '01099999999')
    await user.click(save)

    await waitFor(() => expect(api.callsTo('POST', '/api/v1/doctors')).toHaveLength(1))
    expect(api.callsTo('POST', '/api/v1/doctors')[0].body).toMatchObject({ fullNameAr: 'د. منى', phone: '01099999999', code: null })
    expect(await screen.findByText('Doctor added (D-0100).')).toBeInTheDocument()
  })

  it('saves custom prices, sending an empty box as "use the lab price"', async () => {
    const api = setupApi({ 'PUT /api/v1/doctors/1/prices': {} })
    renderDoctors()
    const user = userEvent.setup()
    await screen.findByRole('button', { name: 'Custom Prices' }, FIRST_LOAD)

    await user.click(screen.getByRole('button', { name: 'Custom Prices' }))
    const zircon = screen.getByRole('spinbutton', { name: 'Custom price for Zirconia' })
    const emax = screen.getByRole('spinbutton', { name: 'Custom price for E.max' })
    expect(emax).toHaveValue(1800)
    await user.type(zircon, '1400')
    await user.clear(emax)
    await user.click(screen.getByRole('button', { name: 'Save Price List' }))

    await waitFor(() => expect(api.callsTo('PUT', '/api/v1/doctors/1/prices')).toHaveLength(1))
    expect(api.callsTo('PUT', '/api/v1/doctors/1/prices')[0].body).toEqual({
      prices: [
        { labServiceId: 'svc-zircon', customPrice: 1400 },
        { labServiceId: 'svc-emax', customPrice: null },
      ],
    })
  })

  it('says why when the price list cannot be saved, and keeps what was typed', async () => {
    setupApi({ 'PUT /api/v1/doctors/1/prices': jsonResponse({ detail: 'Price must be zero or more.' }, 400) })
    renderDoctors()
    const user = userEvent.setup()
    await screen.findByRole('button', { name: 'Custom Prices' }, FIRST_LOAD)

    await user.click(screen.getByRole('button', { name: 'Custom Prices' }))
    const zircon = screen.getByRole('spinbutton', { name: 'Custom price for Zirconia' })
    await user.type(zircon, '1400')
    await user.click(screen.getByRole('button', { name: 'Save Price List' }))

    expect(await screen.findByText('Price must be zero or more.')).toBeInTheDocument()
    expect(zircon).toHaveValue(1400)
  })

  it('bills only the ticked cases in one consolidated invoice', async () => {
    const api = setupApi({ 'POST /api/v1/invoices/consolidated': { id: 'inv-1', invoiceNumber: 'INV-1' } })
    renderDoctors()
    const user = userEvent.setup()

    await user.click(await screen.findByRole('checkbox', { name: 'Select case C-2 for invoicing' }, FIRST_LOAD))
    expect(screen.getByRole('checkbox', { name: 'Select case C-2 for invoicing' })).toHaveAttribute('aria-checked', 'true')
    await user.click(screen.getByRole('button', { name: 'Consolidated Invoice (1)' }))
    expect(api.callsTo('POST', '/api/v1/invoices/consolidated')).toHaveLength(0)
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Issue invoice' }))

    await waitFor(() => expect(api.callsTo('POST', '/api/v1/invoices/consolidated')).toHaveLength(1))
    expect(api.callsTo('POST', '/api/v1/invoices/consolidated')[0].body).toEqual({ doctorId: '1', caseIds: ['2'] })
    expect(await screen.findByText(/Consolidated Invoice INV-1 issued/)).toBeInTheDocument()
  })
})
