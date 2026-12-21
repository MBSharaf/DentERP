import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { mockApi } from '../../test/mockApi'
import { jsonResponse, renderWithQuery } from '../../test/render'
import { TreasuryPanel } from './TreasuryPanel'

const FIRST_LOAD_MS = 4000
const FIRST_LOAD = { timeout: FIRST_LOAD_MS }
const CASH = 5000
const WALLETS = 1200
const BANK = 20000
const TRANSFER_AMOUNT = 3000
const OPENING = 4000
const CASH_IN = 1500
const CASH_OUT = 500
const EXPECTED = OPENING + CASH_IN - CASH_OUT
const SHORTAGE = 50
const COUNTED_SHORT = EXPECTED - SHORTAGE
const DOCTORS_LISTED = 2
const HTTP_CONFLICT = 409
const DOCTOR_OLD_DEBT = 750
const TODAY = '2030-01-10'

/** Mirrors the server's TreasuryAccount enum. */
const Account = { Cash: 0, Wallets: 1, Bank: 2 } as const

function overview(cash = CASH) {
  return {
    accounts: [
      { account: Account.Cash, code: '1010', nameAr: 'الخزنة', nameEn: 'Cash', balance: cash },
      { account: Account.Wallets, code: '1020', nameAr: 'المحافظ', nameEn: 'Wallets', balance: WALLETS },
      { account: Account.Bank, code: '1030', nameAr: 'البنك', nameEn: 'Bank', balance: BANK },
    ],
    total: cash + WALLETS + BANK,
    today: TODAY,
    todayClosed: false,
    lastClosedDate: null,
  }
}

const cashDay = (close: unknown = null) => ({
  date: TODAY,
  openingBalance: OPENING,
  cashIn: CASH_IN,
  cashOut: CASH_OUT,
  expectedBalance: EXPECTED,
  movements: [],
  close,
})

function setupApi(extra: Record<string, unknown> = {}) {
  return mockApi({
    'GET /api/v1/treasury': overview(),
    'GET /api/v1/treasury/movements': { items: [], page: 1, totalPages: 1, totalCount: 0 },
    'GET /api/v1/treasury/cash-closes': { items: [], page: 1, totalPages: 1, totalCount: 0 },
    'GET /api/v1/treasury/cash-day': cashDay(),
    ...extra,
  })
}

function renderTreasury(isOwner = true) {
  const onToast = vi.fn()
  renderWithQuery(<TreasuryPanel lang="en" isOwner={isOwner} onToast={onToast} />)
  return onToast
}

const loaded = () => screen.findByText('Total available', {}, FIRST_LOAD)

describe('TreasuryPanel', () => {
  it('shows each account and the total money available', async () => {
    setupApi()
    renderTreasury()
    await loaded()
    expect(await screen.findByText('26,200', { exact: false })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Enter opening balances' })).not.toBeInTheDocument()
  })

  it('points the owner to the opening balances when an account is below zero', async () => {
    setupApi({ 'GET /api/v1/treasury': overview(-CASH) })
    renderTreasury()
    expect(await screen.findByRole('button', { name: 'Enter opening balances' }, FIRST_LOAD)).toBeInTheDocument()
  })

  it('tells a non-owner to ask the owner instead', async () => {
    setupApi({ 'GET /api/v1/treasury': overview(-CASH) })
    renderTreasury(false)
    expect(await screen.findByText('Ask the lab owner to enter the opening balances.', { exact: false }, FIRST_LOAD)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Opening balances' })).not.toBeInTheDocument()
  })

  it('filters the movements by account', async () => {
    const api = setupApi()
    renderTreasury()
    await loaded()
    const user = userEvent.setup()

    await user.click(within(screen.getByRole('group', { name: 'Account' })).getByRole('button', { name: 'Bank' }))
    expect(within(screen.getByRole('group', { name: 'Account' })).getByRole('button', { name: 'Bank' })).toHaveAttribute('aria-pressed', 'true')
    await waitFor(() =>
      expect(api.fetchMock.mock.calls.some(([input]) => String(input).includes(`/treasury/movements?page=1&pageSize=15&account=${Account.Bank}`))).toBe(true),
    )
  })

  it('refuses a transfer to the same account or above the balance, then sends a valid one', async () => {
    const api = setupApi({ 'POST /api/v1/treasury/transfers': {} })
    const onToast = renderTreasury()
    await loaded()
    const user = userEvent.setup()

    await user.click(screen.getByRole('button', { name: 'Transfer' }))
    const dialog = screen.getByRole('dialog')
    const amount = within(dialog).getByRole('textbox', { name: (n) => n.startsWith('Amount') })
    const send = within(dialog).getByRole('button', { name: 'Transfer' })

    await user.selectOptions(within(dialog).getByRole('combobox', { name: 'To' }), String(Account.Cash))
    expect(within(dialog).getByText('Choose two different accounts.')).toBeInTheDocument()

    await user.selectOptions(within(dialog).getByRole('combobox', { name: 'To' }), String(Account.Bank))
    await user.type(amount, String(CASH + 1))
    expect(within(dialog).getByText('The account holds', { exact: false })).toBeInTheDocument()
    expect(send).toBeDisabled()

    await user.clear(amount)
    await user.type(amount, String(TRANSFER_AMOUNT))
    await user.click(send)

    await waitFor(() => expect(api.callsTo('POST', '/api/v1/treasury/transfers')).toHaveLength(1))
    expect(api.callsTo('POST', '/api/v1/treasury/transfers')[0].body).toEqual({ from: Account.Cash, to: Account.Bank, amount: TRANSFER_AMOUNT, notes: null })
    await waitFor(() => expect(onToast).toHaveBeenCalledWith('Transfer saved.'))
  })

  it('keeps the transfer dialog open with the reason when the server refuses it', async () => {
    setupApi({ 'POST /api/v1/treasury/transfers': jsonResponse({ detail: 'The period is locked.' }, HTTP_CONFLICT) })
    renderTreasury()
    await loaded()
    const user = userEvent.setup()

    await user.click(screen.getByRole('button', { name: 'Transfer' }))
    const dialog = screen.getByRole('dialog')
    await user.type(within(dialog).getByRole('textbox', { name: (n) => n.startsWith('Amount') }), String(TRANSFER_AMOUNT))
    await user.click(within(dialog).getByRole('button', { name: 'Transfer' }))

    expect(await within(dialog).findByText('The period is locked.')).toBeInTheDocument()
  })

  it('works out the expected cash, shows a shortage, and closes the day with the counted amount', async () => {
    const api = setupApi({ 'POST /api/v1/treasury/cash-closes': {} })
    const onToast = renderTreasury()
    await loaded()
    const user = userEvent.setup()

    await user.click(screen.getByRole('button', { name: 'Close the cash' }))
    const dialog = screen.getByRole('dialog')
    expect(await within(dialog).findByText('Expected in the drawer')).toBeInTheDocument()

    await user.type(within(dialog).getByRole('textbox', { name: (n) => n.startsWith('Cash counted') }), String(COUNTED_SHORT))
    expect(within(dialog).getByText('Short by', { exact: false })).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Close the day' }))

    await waitFor(() => expect(api.callsTo('POST', '/api/v1/treasury/cash-closes')).toHaveLength(1))
    expect(api.callsTo('POST', '/api/v1/treasury/cash-closes')[0].body).toEqual({ date: TODAY, countedBalance: COUNTED_SHORT, notes: null })
    await waitFor(() => expect(onToast).toHaveBeenCalledWith('Cash closed.'))
  })

  it('shows a day that is already closed without offering to close it again', async () => {
    const close = {
      id: 'close-1', date: TODAY, openingBalance: OPENING, cashIn: CASH_IN, cashOut: CASH_OUT, expectedBalance: EXPECTED,
      countedBalance: EXPECTED, difference: 0, notes: null, closedByName: 'Owner', closedAtUtc: `${TODAY}T20:00:00Z`,
    }
    setupApi({ 'GET /api/v1/treasury/cash-day': cashDay(close) })
    renderTreasury()
    await loaded()
    const user = userEvent.setup()

    await user.click(screen.getByRole('button', { name: 'Close the cash' }))
    const dialog = screen.getByRole('dialog')
    expect(await within(dialog).findByText('This day is closed')).toBeInTheDocument()
    expect(within(dialog).queryByRole('button', { name: 'Close the day' })).not.toBeInTheDocument()
  })

  it("saves opening balances, sending only the doctors whose old debt was changed", async () => {
    const api = setupApi({
      'GET /api/v1/treasury/opening-balances': { cash: 0, wallets: 0, bank: 0, startDate: null, suggestedStartDate: '2030-01-01' },
      'GET /api/v1/doctors': {
        items: [
          { id: 'doc-1', code: 'D1', fullNameAr: 'د. أحمد', fullNameEn: 'Ahmed', openingBalance: 0 },
          { id: 'doc-2', code: 'D2', fullNameAr: 'د. سارة', fullNameEn: 'Sara', openingBalance: 0 },
        ],
        page: 1,
        totalPages: 1,
        totalCount: DOCTORS_LISTED,
      },
      'PUT /api/v1/treasury/opening-balances': {},
    })
    renderTreasury()
    await loaded()
    const user = userEvent.setup()

    await user.click(screen.getByRole('button', { name: 'Opening balances' }))
    const dialog = screen.getByRole('dialog')
    const cash = await within(dialog).findByRole('textbox', { name: 'Cash drawer' })
    await user.clear(cash)
    await user.type(cash, String(CASH))
    const sara = await within(dialog).findByRole('textbox', { name: 'Opening balance — د. سارة' })
    await user.clear(sara)
    await user.type(sara, String(DOCTOR_OLD_DEBT))
    await user.click(within(dialog).getByRole('button', { name: 'Save balances' }))

    await waitFor(() => expect(api.callsTo('PUT', '/api/v1/treasury/opening-balances')).toHaveLength(1))
    expect(api.callsTo('PUT', '/api/v1/treasury/opening-balances')[0].body).toEqual({
      cash: CASH,
      wallets: 0,
      bank: 0,
      startDate: '2030-01-01',
      doctors: [{ doctorId: 'doc-2', balance: DOCTOR_OLD_DEBT }],
    })
  })

  it('blocks a negative opening balance for the lab money', async () => {
    setupApi({ 'GET /api/v1/treasury/opening-balances': { cash: 0, wallets: 0, bank: 0, startDate: null, suggestedStartDate: '2030-01-01' }, 'GET /api/v1/doctors': { items: [], page: 1, totalPages: 1, totalCount: 0 } })
    renderTreasury()
    await loaded()
    const user = userEvent.setup()

    await user.click(screen.getByRole('button', { name: 'Opening balances' }))
    const dialog = screen.getByRole('dialog')
    const bank = await within(dialog).findByRole('textbox', { name: 'Bank' })
    await user.clear(bank)
    await user.type(bank, '-100')
    expect(within(dialog).getByRole('button', { name: 'Save balances' })).toBeDisabled()
  })
})
