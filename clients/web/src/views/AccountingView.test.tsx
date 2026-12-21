import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { ExpenseCategory, PaymentMethod } from '../api/enums'
import { mockApi } from '../test/mockApi'
import { renderWithQuery } from '../test/render'
import { AccountingView } from './AccountingView'

const FIRST_LOAD = { timeout: 4000 }

const pnl = {
  grossRevenue: 100000, salesDiscounts: 5000, netRevenue: 95000, collectedCash: 60000, materialsExpense: 20000,
  technicianWages: 30000, operatingExpenses: 10000, totalExpenses: 60000, netProfit: 35000,
}
const doctors = { items: [{ id: 'doc-1', fullNameAr: 'د. أحمد', fullNameEn: 'Dr. Ahmed' }, { id: 'doc-2', fullNameAr: 'د. سارة', fullNameEn: 'Dr. Sara' }] }
const payment = {
  id: 'pay-1', receiptNumber: 'RCPT-1', doctorNameAr: 'د. أحمد', doctorNameEn: 'Dr. Ahmed', paymentDateUtc: '2030-01-05T00:00:00Z',
  method: PaymentMethod.Cash, amount: 2500, unallocatedAmount: 0, referenceNumber: null, isReversed: false,
}

function setupApi(extra: Record<string, unknown> = {}) {
  return mockApi({
    'GET /api/v1/accounting/pnl': pnl,
    'GET /api/v1/doctors': doctors,
    'GET /api/v1/payments': { items: [payment] },
    'GET /api/v1/payments/cheques': { items: [], totalCount: 0 },
    'GET /api/v1/expenses': { items: [] },
    'GET /api/v1/accounting/cost-centers': [],
    ...extra,
  })
}

const renderAccounting = (financeLocked = false) => renderWithQuery(<AccountingView lang="en" financeLocked={financeLocked} isOwner />)

describe('AccountingView profit and loss', () => {
  it('shows a placeholder while the figures load', () => {
    setupApi({ 'GET /api/v1/accounting/pnl': () => new Promise(() => {}) })
    renderAccounting()
    expect(screen.getByRole('status', { name: 'Loading profit and loss' })).toBeInTheDocument()
  })

  it('shows the net profit of the lab', async () => {
    setupApi()
    renderAccounting()
    const netProfitLabels = await screen.findAllByText('Net Profit', {}, FIRST_LOAD)
    expect(netProfitLabels.length).toBeGreaterThan(0)
    expect(screen.getAllByText(/35,000/).length).toBeGreaterThan(0)
  })

  it('blurs the money while finance is locked', async () => {
    setupApi()
    const { container } = renderAccounting(true)
    await screen.findAllByText('Net Profit', {}, FIRST_LOAD)
    expect(container.querySelectorAll('.finance-blur').length).toBeGreaterThan(0)
  })
})

describe('AccountingView payments', () => {
  it('records a payment for the chosen doctor and spreads it over the oldest invoices', async () => {
    const api = setupApi({ 'POST /api/v1/payments': {} })
    renderAccounting()
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'Payments (FIFO)' }))

    const record = await screen.findByRole('button', { name: 'Record' }, FIRST_LOAD)
    expect(record).toBeDisabled()
    await waitFor(() => expect(screen.getByRole('option', { name: 'Dr. Sara' })).toBeInTheDocument())
    await user.selectOptions(screen.getByRole('combobox', { name: 'Doctor' }), 'doc-2')
    await user.type(screen.getByRole('spinbutton', { name: 'Amount (EGP)' }), '1200')
    await user.click(record)

    await waitFor(() => expect(api.callsTo('POST', '/api/v1/payments')).toHaveLength(1))
    expect(api.callsTo('POST', '/api/v1/payments')[0].body).toMatchObject({
      doctorId: 'doc-2', amount: 1200, method: PaymentMethod.Cash, autoAllocateFifo: true, chequeDueDate: null,
    })
    expect(await screen.findByText('Payment recorded & auto-allocated (FIFO).')).toBeInTheDocument()
  })

  it('asks for the cheque due date and sends it with a cheque payment', async () => {
    const api = setupApi({ 'POST /api/v1/payments': {} })
    renderAccounting()
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'Payments (FIFO)' }))
    await screen.findByRole('button', { name: 'Record' }, FIRST_LOAD)

    await user.selectOptions(screen.getByRole('combobox', { name: 'Payment method' }), String(PaymentMethod.Cheque))
    await user.type(screen.getByLabelText('Cheque due date'), '2030-02-01')
    await user.type(screen.getByRole('spinbutton', { name: 'Amount (EGP)' }), '5000')
    await user.click(screen.getByRole('button', { name: 'Record' }))

    await waitFor(() => expect(api.callsTo('POST', '/api/v1/payments')).toHaveLength(1))
    expect(api.callsTo('POST', '/api/v1/payments')[0].body).toMatchObject({ method: PaymentMethod.Cheque, chequeDueDate: '2030-02-01' })
  })

  it('reverses a payment only after confirming', async () => {
    const api = setupApi({ 'POST /api/v1/payments/pay-1/reverse': {} })
    renderAccounting()
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'Payments (FIFO)' }))

    await user.click(await screen.findByRole('button', { name: 'Reverse' }, FIRST_LOAD))
    const dialog = await screen.findByRole('dialog')
    expect(api.callsTo('POST', '/api/v1/payments/pay-1/reverse')).toHaveLength(0)
    await user.click(within(dialog).getByRole('button', { name: 'Reverse payment' }))

    await waitFor(() => expect(api.callsTo('POST', '/api/v1/payments/pay-1/reverse')).toHaveLength(1))
    expect(await screen.findByText('Payment reversed.')).toBeInTheDocument()
  })
})

describe('AccountingView expenses', () => {
  it('posts an expense once a vendor and amount are given', async () => {
    const api = setupApi({ 'POST /api/v1/expenses': {} })
    renderAccounting()
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'Lab Expenses' }))

    const add = await screen.findByRole('button', { name: 'Add' }, FIRST_LOAD)
    expect(add).toBeDisabled()
    await user.selectOptions(screen.getByRole('combobox', { name: 'Expense category' }), String(ExpenseCategory.Rent))
    await user.type(screen.getByRole('textbox', { name: 'Vendor' }), 'Landlord')
    await user.type(screen.getByRole('textbox', { name: 'Description' }), 'January rent')
    await user.type(screen.getByRole('spinbutton', { name: 'Amount' }), '8000')
    await user.click(add)

    await waitFor(() => expect(api.callsTo('POST', '/api/v1/expenses')).toHaveLength(1))
    expect(api.callsTo('POST', '/api/v1/expenses')[0].body).toMatchObject({
      category: ExpenseCategory.Rent, vendorName: 'Landlord', description: 'January rent', amount: 8000, costCenterId: null,
    })
    expect(await screen.findByText('Expense posted to general ledger.')).toBeInTheDocument()
  })
})
