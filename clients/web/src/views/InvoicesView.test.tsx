import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { InvoiceMode, InvoiceStatus } from '../api/enums'
import { makeCaseSummary } from '../test/caseFixtures'
import { mockApi } from '../test/mockApi'
import { renderWithQuery } from '../test/render'
import { InvoicesView } from './InvoicesView'

const FIRST_LOAD = { timeout: 4000 }

const invoice = (id: string, patch: Record<string, unknown> = {}) => ({
  id,
  invoiceNumber: `INV-${id}`,
  invoiceMode: InvoiceMode.Consolidated,
  documentType: 0,
  doctorId: 'doc-1',
  doctorNameAr: 'د. أحمد',
  doctorNameEn: 'Dr. Ahmed',
  issueDateUtc: '2030-01-01T00:00:00Z',
  dueDateUtc: '2030-01-31T00:00:00Z',
  status: InvoiceStatus.Issued,
  totalAmount: 3000,
  paidAmount: 0,
  balanceDue: 3000,
  lineCount: 2,
  ...patch,
})

const doctors = [
  { id: 'doc-0', code: 'D0', fullNameAr: 'د. بلا حالات', phone: '0100', uninvoicedCasesCount: 0 },
  { id: 'doc-1', code: 'D1', fullNameAr: 'د. أحمد', phone: '0101', uninvoicedCasesCount: 2 },
]

function setupApi(extra: Record<string, unknown> = {}) {
  return mockApi({
    'GET /api/v1/invoices': { items: [invoice('1'), invoice('2', { status: InvoiceStatus.Paid, paidAmount: 3000, balanceDue: 0 })], totalCount: 2 },
    'GET /api/v1/doctors': { items: doctors },
    'GET /api/v1/cases': ({ url }: { url: URL }) =>
      url.searchParams.get('doctorId') === 'doc-1'
        ? { items: [makeCaseSummary('1', { totalAmount: 1000 }), makeCaseSummary('2', { totalAmount: 1500 })] }
        : { items: [] },
    ...extra,
  })
}

const renderInvoices = () => renderWithQuery(<InvoicesView lang="en" financeLocked={false} />)

describe('InvoicesView registry', () => {
  it('offers payment only on invoices with a balance', async () => {
    setupApi()
    renderInvoices()
    await screen.findAllByText('INV-1', {}, FIRST_LOAD)
    // Each open invoice shows one Pay action per layout (phone card and desktop table).
    const payButtons = screen.getAllByRole('button', { name: /^Pay$/ })
    expect(payButtons.length).toBeGreaterThan(0)
    expect(payButtons.length).toBeLessThanOrEqual(2)
  })

  it('records a payment against the chosen invoice for its balance', async () => {
    const api = setupApi({ 'POST /api/v1/payments': {} })
    renderInvoices()
    await screen.findAllByText('INV-1', {}, FIRST_LOAD)

    await userEvent.click(screen.getAllByRole('button', { name: /^Pay$/ })[0])
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByLabelText(/Amount paid/)).toHaveValue(3000)
    await userEvent.click(within(dialog).getByRole('button', { name: 'Confirm payment' }))

    await waitFor(() => expect(api.callsTo('POST', '/api/v1/payments')).toHaveLength(1))
    expect(api.callsTo('POST', '/api/v1/payments')[0].body).toMatchObject({
      doctorId: 'doc-1',
      amount: 3000,
      autoAllocateFifo: false,
      manualAllocations: [{ invoiceId: '1', amount: 3000 }],
    })
    expect(await screen.findByText('Payment recorded and journal posted.')).toBeInTheDocument()
  })
})

describe('InvoicesView builder', () => {
  it('starts on the first doctor with unbilled cases and invoices only the ticked ones', async () => {
    const api = setupApi({ 'POST /api/v1/invoices/consolidated': { id: 'inv-9', invoiceNumber: 'INV-9' } })
    renderInvoices()
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'Select Cases & Issue Invoice' }))

    await screen.findByText('C-1', {}, FIRST_LOAD)
    expect(screen.getByRole('button', { name: 'Issue Invoice (0)' })).toBeDisabled()

    await user.click(screen.getByText('C-2'))
    await user.click(screen.getByRole('button', { name: 'Issue Invoice (1)' }))

    await waitFor(() => expect(api.callsTo('POST', '/api/v1/invoices/consolidated')).toHaveLength(1))
    expect(api.callsTo('POST', '/api/v1/invoices/consolidated')[0].body).toMatchObject({ doctorId: 'doc-1', caseIds: ['2'], discountAmount: 0 })
    expect(await screen.findByText(/Invoice INV-9 issued/)).toBeInTheDocument()
  })
  it('lets a keyboard user tick a case', async () => {
    setupApi()
    renderInvoices()
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'Select Cases & Issue Invoice' }))

    const row = await screen.findByRole('checkbox', { name: /C-1/ }, FIRST_LOAD)
    expect(row).toHaveAttribute('aria-checked', 'false')
    row.focus()
    await user.keyboard(' ')

    expect(row).toHaveAttribute('aria-checked', 'true')
    expect(screen.getByRole('button', { name: 'Issue Invoice (1)' })).toBeEnabled()
  })
})
