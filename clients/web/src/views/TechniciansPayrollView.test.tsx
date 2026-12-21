import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { AuthContext, type AuthContextValue } from '../context/useAuth'
import { makeStoredAuth } from '../test/fixtures'
import { mockApi } from '../test/mockApi'
import { renderWithQuery } from '../test/render'
import { TechniciansPayrollView } from './TechniciansPayrollView'

const FIRST_LOAD_MS = 4000
const FIRST_LOAD = { timeout: FIRST_LOAD_MS }
const FULL_QUALITY = 100
const HTTP_CONFLICT = 409
const PER_UNIT = 0
const PER_SERVICE = 1
const FIXED_MONTHLY = 3
const KAREEM_NET = 2450
const KAREEM_UNITS = 70
const KAREEM_RATE = 35
const SARA_SALARY = 6000
const ZIRCONIA_RATE = 50

const baseRow = {
  specialtyLabel: '',
  baseMonthlySalary: 0,
  weeklySalary: 0,
  defaultRatePerUnit: 0,
  remakePenaltyModel: 0,
  remakePenaltyValue: 0,
  completedStagesCount: 0,
  completedCasesCount: 0,
  totalUnitsProduced: 0,
  remakesCausedCount: 0,
  qualityRatePercent: FULL_QUALITY,
  grossCommissionAmount: 0,
  remakeDeductionAmount: 0,
  isSettledForPeriod: false,
  serviceBreakdown: [],
  isActive: true,
}

const kareem = {
  ...baseRow,
  technicianUserId: 'tech-1',
  technicianName: 'Kareem Tech',
  role: 'Technician',
  payModel: PER_UNIT,
  defaultRatePerUnit: KAREEM_RATE,
  totalUnitsProduced: KAREEM_UNITS,
  grossCommissionAmount: KAREEM_NET,
  netPayoutAmount: KAREEM_NET,
}
const sara = {
  ...baseRow,
  technicianUserId: 'staff-1',
  technicianName: 'Sara Reception',
  role: 'Receptionist',
  payModel: FIXED_MONTHLY,
  baseMonthlySalary: SARA_SALARY,
  netPayoutAmount: SARA_SALARY,
  isSettledForPeriod: true,
}
const omar = { ...baseRow, technicianUserId: 'tech-2', technicianName: 'Omar Paused', role: 'Technician', payModel: PER_UNIT, netPayoutAmount: 0, isActive: false }

function report(rows = [kareem, sara, omar]) {
  return {
    periodStartUtc: '2026-12-01T00:00:00Z',
    periodEndUtc: '2026-12-21T23:59:59Z',
    totalTechnicians: rows.length,
    totalCasesCompleted: 0,
    totalUnitsProduced: KAREEM_UNITS,
    totalRemakesCaused: 0,
    overallQualityRatePercent: FULL_QUALITY,
    totalNetPayoutEgp: KAREEM_NET + SARA_SALARY,
    rows,
    recentSettlements: [],
  }
}

function setupApi(extra: Record<string, unknown> = {}) {
  return mockApi({
    'GET /api/v1/lab/technician-commissions/report': report(),
    'GET /api/v1/lab/technician-commissions/configs': [],
    'GET /api/v1/lab/services': [{ id: 'svc-z', nameAr: 'زركون', category: 'x' }],
    ...extra,
  })
}

function renderPayroll({ role = 'LabOwner', financeLocked = false } = {}) {
  const auth = { user: makeStoredAuth({ role }).user } as AuthContextValue
  renderWithQuery(
    <AuthContext.Provider value={auth}>
      <TechniciansPayrollView lang="en" financeLocked={financeLocked} />
    </AuthContext.Provider>,
  )
}

const rowOf = async (name: string) => {
  const cell = await screen.findByText(name, {}, FIRST_LOAD)
  const row = cell.closest('tr')
  if (!row) throw new Error(`${name} is not in the team table`)
  return within(row)
}

describe('TechniciansPayrollView', () => {
  it('lists the team with each net payout, and hides the money when finance is locked', async () => {
    setupApi()
    renderPayroll()
    const kareemRow = await rowOf('Kareem Tech')
    expect(kareemRow.getAllByText('2,450', { exact: false }).length).toBeGreaterThan(0)

    setupApi()
    renderPayroll({ financeLocked: true })
    await waitFor(() => expect(screen.getAllByText('••••••').length).toBeGreaterThan(0), FIRST_LOAD)
  })

  it('shows a loading row, not an empty team, while the report loads', () => {
    setupApi({ 'GET /api/v1/lab/technician-commissions/report': () => new Promise(() => undefined) })
    renderPayroll()
    expect(screen.getByRole('status')).toHaveTextContent('Loading the lab team')
    expect(screen.queryByText('No team members match this filter.')).not.toBeInTheDocument()
  })

  it('filters to inactive members', async () => {
    setupApi()
    renderPayroll()
    await rowOf('Kareem Tech')
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'Inactive (1)' }))
    expect(screen.getByRole('button', { name: 'Inactive (1)' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.queryByText('Kareem Tech')).not.toBeInTheDocument()
    expect(screen.getByText('Omar Paused')).toBeInTheDocument()
  })

  it('posts a salary to P&L only after the confirmation, for the chosen period', async () => {
    const api = setupApi({ 'POST /api/v1/lab/technician-commissions/post-expense': { id: 'set-1' } })
    renderPayroll()
    const kareemRow = await rowOf('Kareem Tech')
    const user = userEvent.setup()

    await user.click(kareemRow.getByRole('button', { name: "Post Kareem Tech's pay to P&L" }))
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByText('Kareem Tech')).toBeInTheDocument()
    expect(api.callsTo('POST', '/api/v1/lab/technician-commissions/post-expense')).toHaveLength(0)

    await user.click(within(dialog).getByRole('button', { name: 'Post salary' }))
    await waitFor(() => expect(api.callsTo('POST', '/api/v1/lab/technician-commissions/post-expense')).toHaveLength(1))
    const body = api.callsTo('POST', '/api/v1/lab/technician-commissions/post-expense')[0].body as Record<string, string>
    expect(body.technicianUserId).toBe('tech-1')
    expect(body.periodStartUtc.endsWith('T00:00:00Z')).toBe(true)
    expect(body.periodEndUtc.endsWith('T23:59:59Z')).toBe(true)
    expect(await screen.findByText('Salary posted to Expenses & P&L ✓')).toBeInTheDocument()
  })

  it('shows an already-posted member as in P&L and blocks posting a zero payout', async () => {
    setupApi()
    renderPayroll()
    const saraRow = await rowOf('Sara Reception')
    expect(saraRow.getByText('In P&L')).toBeInTheDocument()
    expect(saraRow.queryByRole('button', { name: "Post Sara Reception's pay to P&L" })).not.toBeInTheDocument()

    const omarRow = await rowOf('Omar Paused')
    expect(omarRow.getByRole('button', { name: "Post Omar Paused's pay to P&L" })).toBeDisabled()
  })

  it('reports the server refusing a duplicate posting', async () => {
    const conflict = new Response(JSON.stringify({ title: 'Already settled for this period' }), {
      status: HTTP_CONFLICT,
      headers: { 'Content-Type': 'application/problem+json' },
    })
    setupApi({ 'POST /api/v1/lab/technician-commissions/post-expense': conflict })
    renderPayroll()
    const kareemRow = await rowOf('Kareem Tech')
    const user = userEvent.setup()

    await user.click(kareemRow.getByRole('button', { name: "Post Kareem Tech's pay to P&L" }))
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Post salary' }))
    expect(await screen.findByRole('alert')).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('saves a per-service pay plan, sending only the rates that were filled in', async () => {
    const api = setupApi({ 'PUT /api/v1/lab/technician-commissions/configs/tech-1': {} })
    renderPayroll()
    const kareemRow = await rowOf('Kareem Tech')
    const user = userEvent.setup()

    await user.click(kareemRow.getByRole('button', { name: 'Pay plan for Kareem Tech' }))
    const dialog = screen.getByRole('dialog')
    await user.selectOptions(within(dialog).getByRole('combobox', { name: 'Pay Mode' }), String(PER_SERVICE))
    await user.type(await within(dialog).findByRole('spinbutton', { name: 'Rate per unit for زركون' }), String(ZIRCONIA_RATE))
    await user.click(within(dialog).getByRole('button', { name: 'Save Pay Plan' }))

    await waitFor(() => expect(api.callsTo('PUT', '/api/v1/lab/technician-commissions/configs/tech-1')).toHaveLength(1))
    expect(api.callsTo('PUT', '/api/v1/lab/technician-commissions/configs/tech-1')[0].body).toMatchObject({
      payModel: PER_SERVICE,
      defaultRatePerUnit: KAREEM_RATE,
      serviceRates: { 'svc-z': ZIRCONIA_RATE },
    })
  })

  it('refuses a period that ends before it starts, without asking the server', async () => {
    const api = setupApi()
    renderPayroll()
    await rowOf('Kareem Tech')
    const before = api.callsTo('GET', '/api/v1/lab/technician-commissions/report').length

    fireEvent.change(screen.getByLabelText('From date'), { target: { value: '2030-01-10' } })
    fireEvent.change(screen.getByLabelText('To date'), { target: { value: '2030-01-01' } })

    expect(screen.getByRole('alert')).toHaveTextContent('The start date must be on or before the end date.')
    expect(api.callsTo('GET', '/api/v1/lab/technician-commissions/report')).toHaveLength(before)
  })

  it('lets only the owner add staff, and needs an 8-character password', async () => {
    const api = setupApi({ 'POST /api/v1/lab/staff': { id: 'new' } })
    renderPayroll()
    await rowOf('Kareem Tech')
    const user = userEvent.setup()

    await user.click(screen.getByRole('button', { name: 'Add Staff' }))
    const dialog = screen.getByRole('dialog')
    await user.type(within(dialog).getByRole('textbox', { name: (n) => n.startsWith('Full Name') }), 'Mona New')
    await user.type(within(dialog).getByRole('textbox', { name: (n) => n.startsWith('Email') }), 'mona@lab.test')
    const password = within(dialog).getByLabelText((content) => content.startsWith('Password'))
    await user.type(password, 'short')
    const add = within(dialog).getByRole('button', { name: 'Add Employee' })
    expect(add).toBeDisabled()

    await user.type(password, 'enough1')
    await user.click(add)
    await waitFor(() => expect(api.callsTo('POST', '/api/v1/lab/staff')).toHaveLength(1))
    expect(api.callsTo('POST', '/api/v1/lab/staff')[0].body).toMatchObject({ fullName: 'Mona New', email: 'mona@lab.test', role: 'Receptionist' })
  })

  it('hides add-staff and pause from a manager', async () => {
    setupApi()
    renderPayroll({ role: 'LabManager' })
    const kareemRow = await rowOf('Kareem Tech')
    expect(screen.queryByRole('button', { name: 'Add Staff' })).not.toBeInTheDocument()
    expect(kareemRow.queryByRole('button', { name: 'Pause Kareem Tech' })).not.toBeInTheDocument()
    expect(kareemRow.getByRole('button', { name: 'Pay plan for Kareem Tech' })).toBeInTheDocument()
  })
})
