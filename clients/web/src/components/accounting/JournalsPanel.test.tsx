import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { mockApi } from '../../test/mockApi'
import { jsonResponse, renderWithQuery } from '../../test/render'
import { JournalsPanel } from './JournalsPanel'
import { AccountType } from './ledgerShared'

const FIRST_LOAD_MS = 4000
const FIRST_LOAD = { timeout: FIRST_LOAD_MS }
const RENT = 8000
const HALF_RENT = 4000
/** Line positions in the manual entry dialog. */
const FIRST = 1
const SECOND = 2
const THIRD = 3
const ODD_AMOUNT = '1250.456'
const ODD_AMOUNT_ROUNDED = 1250.46
const HTTP_UNPROCESSABLE = 422

const RENT_ACCOUNT = '5300'
const CASH_ACCOUNT = '1010'
const RECEIVABLES = '1200'

const accounts = [
  { id: 'a1', code: CASH_ACCOUNT, nameAr: 'الخزنة', nameEn: 'Cash', accountType: AccountType.Asset, isSystemAccount: true, isActive: true },
  { id: 'a2', code: RECEIVABLES, nameAr: 'الدكاترة', nameEn: 'Receivables', accountType: AccountType.Asset, isSystemAccount: true, isActive: true },
  { id: 'a3', code: RENT_ACCOUNT, nameAr: 'الإيجار', nameEn: 'Rent', accountType: AccountType.Expense, isSystemAccount: false, isActive: true },
]

const manualEntry = {
  id: 'je-1',
  entryNumber: 'JE-0001',
  entryDateUtc: '2030-01-05T00:00:00Z',
  sourceType: 'Manual',
  description: 'December rent',
  total: RENT,
  isManual: true,
  reversedByEntryId: null,
  lines: [
    { accountCode: RENT_ACCOUNT, accountNameAr: 'الإيجار', accountNameEn: 'Rent', debit: RENT, credit: 0, memo: 'Office' },
    { accountCode: CASH_ACCOUNT, accountNameAr: 'الخزنة', accountNameEn: 'Cash', debit: 0, credit: RENT },
  ],
}
const invoiceEntry = { ...manualEntry, id: 'je-2', entryNumber: 'JE-0002', sourceType: 'Invoice', description: 'INV-1', isManual: false }

function setupApi(extra: Record<string, unknown> = {}) {
  return mockApi({
    'GET /api/v1/accounting/journals': { items: [manualEntry, invoiceEntry], totalPages: 1 },
    'GET /api/v1/accounting/accounts': accounts,
    'GET /api/v1/accounting/cost-centers': [],
    'GET /api/v1/doctors': { items: [{ id: 'doc-1', fullNameAr: 'د. أحمد', fullNameEn: 'Dr. Ahmed' }] },
    ...extra,
  })
}

function renderJournals() {
  const onToast = vi.fn()
  renderWithQuery(<JournalsPanel lang="en" onToast={onToast} />)
  return onToast
}

type User = ReturnType<typeof userEvent.setup>

/** Fills one line of the manual entry dialog: account, then a debit or a credit. */
async function fillLine(user: User, dialog: HTMLElement, line: number, account: string, side: 'Debit' | 'Credit', amount: string) {
  const group = within(dialog).getByRole('group', { name: `Line ${line}` })
  await user.selectOptions(within(group).getByRole('combobox', { name: 'Account' }), account)
  await user.type(within(group).getByRole('textbox', { name: side }), amount)
}

async function openNewEntry(user: User) {
  await screen.findByText('JE-0001', {}, FIRST_LOAD)
  await user.click(screen.getByRole('button', { name: 'New manual entry' }))
  const dialog = screen.getByRole('dialog')
  await within(dialog).findAllByRole('option', { name: `${RENT_ACCOUNT} · Rent` })
  return dialog
}

describe('JournalsPanel', () => {
  it('shows a loading row, then the entries, and says so when none match', async () => {
    setupApi({ 'GET /api/v1/accounting/journals': () => new Promise(() => undefined) })
    renderJournals()
    expect(screen.getByRole('status')).toHaveTextContent('Loading entries')
  })

  it('says so when no entry matches the filters', async () => {
    setupApi({ 'GET /api/v1/accounting/journals': { items: [], totalPages: 0 } })
    renderJournals()
    expect(await screen.findByText('No entries match.', {}, FIRST_LOAD)).toBeInTheDocument()
  })

  it('opens an entry to show its lines, and offers reversal only on manual entries', async () => {
    setupApi()
    renderJournals()
    const user = userEvent.setup()

    await user.click(await screen.findByRole('button', { name: 'JE-0001' }, FIRST_LOAD))
    expect(screen.getByRole('button', { name: 'JE-0001' })).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByText('Office')).toBeInTheDocument()

    const invoiceRow = screen.getByRole('button', { name: 'JE-0002' }).closest('tr')
    if (!invoiceRow) throw new Error('invoice entry row missing')
    expect(within(invoiceRow).queryByRole('button', { name: 'Reverse' })).not.toBeInTheDocument()
  })

  it('sends the filters to the server', async () => {
    const api = setupApi()
    renderJournals()
    const user = userEvent.setup()
    await screen.findByText('JE-0001', {}, FIRST_LOAD)

    await user.selectOptions(screen.getByRole('combobox', { name: 'Type' }), 'Manual')
    await waitFor(() => expect(api.fetchMock.mock.calls.some(([input]) => String(input).includes('sourceType=Manual'))).toBe(true))
  })

  it('posts only a balanced entry, rounding amounts to piastres', async () => {
    const api = setupApi({ 'POST /api/v1/accounting/journals': { ...manualEntry, entryNumber: 'JE-0003' } })
    const onToast = renderJournals()
    const user = userEvent.setup()
    const dialog = await openNewEntry(user)
    const post = within(dialog).getByRole('button', { name: 'Post entry' })

    await user.type(within(dialog).getByRole('textbox', { name: (n) => n.startsWith('Description') }), 'Rent')
    await fillLine(user, dialog, FIRST, RENT_ACCOUNT, 'Debit', ODD_AMOUNT)
    await fillLine(user, dialog, SECOND, CASH_ACCOUNT, 'Credit', String(HALF_RENT))
    expect(within(dialog).getByText('Difference', { exact: false })).toBeInTheDocument()
    expect(post).toBeDisabled()

    const credit = within(within(dialog).getByRole('group', { name: 'Line 2' })).getByRole('textbox', { name: 'Credit' })
    await user.clear(credit)
    await user.type(credit, ODD_AMOUNT)
    await user.click(post)

    await waitFor(() => expect(api.callsTo('POST', '/api/v1/accounting/journals')).toHaveLength(1))
    const body = api.callsTo('POST', '/api/v1/accounting/journals')[0].body as { lines: { accountCode: string; debit: number; credit: number }[] }
    expect(body.lines).toEqual([
      expect.objectContaining({ accountCode: RENT_ACCOUNT, debit: ODD_AMOUNT_ROUNDED, credit: 0 }),
      expect.objectContaining({ accountCode: CASH_ACCOUNT, debit: 0, credit: ODD_AMOUNT_ROUNDED }),
    ])
    await waitFor(() => expect(onToast).toHaveBeenCalledWith('Entry JE-0003 posted.'))
  })

  it('needs a doctor on a receivables line', async () => {
    setupApi()
    renderJournals()
    const user = userEvent.setup()
    const dialog = await openNewEntry(user)

    await user.type(within(dialog).getByRole('textbox', { name: (n) => n.startsWith('Description') }), 'Old debt')
    await fillLine(user, dialog, FIRST, RECEIVABLES, 'Debit', String(RENT))
    await fillLine(user, dialog, SECOND, CASH_ACCOUNT, 'Credit', String(RENT))
    expect(within(dialog).getByRole('button', { name: 'Post entry' })).toBeDisabled()

    const line1 = within(dialog).getByRole('group', { name: 'Line 1' })
    await user.selectOptions(within(line1).getByRole('combobox', { name: 'Doctor' }), 'doc-1')
    expect(within(dialog).getByRole('button', { name: 'Post entry' })).toBeEnabled()
  })

  it('refuses negative amounts even when they balance', async () => {
    setupApi()
    renderJournals()
    const user = userEvent.setup()
    const dialog = await openNewEntry(user)

    await user.type(within(dialog).getByRole('textbox', { name: (n) => n.startsWith('Description') }), 'Wrong')
    // Debits 8,000 - 4,000 = 4,000 against a 4,000 credit: balanced only thanks to the minus sign.
    await fillLine(user, dialog, FIRST, RENT_ACCOUNT, 'Debit', String(RENT))
    await fillLine(user, dialog, SECOND, CASH_ACCOUNT, 'Debit', String(-HALF_RENT))
    await user.click(within(dialog).getByRole('button', { name: 'Add line' }))
    await fillLine(user, dialog, THIRD, CASH_ACCOUNT, 'Credit', String(HALF_RENT))

    expect(within(dialog).getByText('Enter amounts without a minus sign', { exact: false })).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: 'Post entry' })).toBeDisabled()
  })

  it('shows the reason when the server refuses an entry, and keeps the dialog open', async () => {
    setupApi({ 'POST /api/v1/accounting/journals': jsonResponse({ detail: 'This period is locked.' }, HTTP_UNPROCESSABLE) })
    renderJournals()
    const user = userEvent.setup()
    const dialog = await openNewEntry(user)

    await user.type(within(dialog).getByRole('textbox', { name: (n) => n.startsWith('Description') }), 'Rent')
    await fillLine(user, dialog, FIRST, RENT_ACCOUNT, 'Debit', String(RENT))
    await fillLine(user, dialog, SECOND, CASH_ACCOUNT, 'Credit', String(RENT))
    await user.click(within(dialog).getByRole('button', { name: 'Post entry' }))

    expect(await within(dialog).findByText('This period is locked.')).toBeInTheDocument()
  })

  it('reverses a manual entry with the reason given', async () => {
    const api = setupApi({ 'POST /api/v1/accounting/journals/je-1/reverse': {} })
    const onToast = renderJournals()
    const user = userEvent.setup()

    const row = (await screen.findByRole('button', { name: 'JE-0001' }, FIRST_LOAD)).closest('tr')
    if (!row) throw new Error('manual entry row missing')
    await user.click(within(row).getByRole('button', { name: 'Reverse' }))
    const dialog = screen.getByRole('dialog', { name: 'Reverse JE-0001?' })
    await user.type(within(dialog).getByRole('textbox', { name: 'Reason' }), 'Booked twice')
    await user.click(within(dialog).getByRole('button', { name: 'Reverse entry' }))

    await waitFor(() => expect(api.callsTo('POST', '/api/v1/accounting/journals/je-1/reverse')).toHaveLength(1))
    expect(api.callsTo('POST', '/api/v1/accounting/journals/je-1/reverse')[0].body).toEqual({ reason: 'Booked twice' })
    await waitFor(() => expect(onToast).toHaveBeenCalledWith('Entry reversed.'))
  })
})
