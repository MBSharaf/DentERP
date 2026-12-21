import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { AuthContext, type AuthContextValue } from '../context/useAuth'
import { makeStoredAuth } from '../test/fixtures'
import { mockApi } from '../test/mockApi'
import { jsonResponse, renderWithQuery } from '../test/render'
import { LabProfileView } from './LabProfileView'

const FIRST_LOAD_MS = 4000
const FIRST_LOAD = { timeout: FIRST_LOAD_MS }
const HTTP_BAD_REQUEST = 400
const ZIRCONIA_PRICE = 1500
const NEW_PRICE = 1800
const ZIRCONIA_DAYS = 3
const SHORT_PASSWORD = 'Aa1'
const GOOD_PASSWORD = 'Aa123456'

const profile = {
  id: 'lab-1',
  nameAr: 'معمل النيل',
  nameEn: 'Nile Lab',
  hasLogo: false,
  hasStamp: false,
  governorate: 'القاهرة',
  city: 'مدينة نصر',
  address: 'شارع عباس العقاد',
  phonePrimary: '0100',
  commercialRegister: 'CR-1',
  invoicePrefix: 'NL',
  casePrefix: 'NL',
  invoiceFooterAr: '',
  paymentInstructions: [{ method: 'InstaPay', details: 'nile@instapay' }],
  customInvoiceFields: [],
  displayOptions: { showPatientName: true, showTeethFdi: true, showShade: true, showStamp: true, showPaymentInstructions: true, showQrCode: false },
}

const zirconia = { id: 'svc-z', category: 'زيركون', nameAr: 'زيركون', nameEn: 'Zirconia', unitType: 0, defaultPrice: ZIRCONIA_PRICE, estimatedDays: ZIRCONIA_DAYS, defaultStagesCsv: 'Design', isMockupService: false, isActive: true, sortOrder: 1 }

const tech = {
  id: 'u-2',
  fullName: 'Kareem Tech',
  email: 'kareem@lab.test',
  phone: '0101',
  role: 'Technician',
  canViewPrices: false,
  isActive: true,
  specialtyLabel: '',
  allowedStagesCsv: 'Layering',
  allowedCategoriesCsv: '',
  permissions: { canViewAllCases: false, canCreateCases: false, canAssignTechnicians: false, canManageCatalog: false, canManageDoctors: false, canManageInvoices: false, canManageInventory: false, canViewFinance: false, canViewPrices: false, onlyAssignedCases: true },
}

function setupApi(extra: Record<string, unknown> = {}) {
  return mockApi({
    'GET /api/v1/lab/profile': profile,
    'GET /api/v1/lab/services': [zirconia],
    'GET /api/v1/lab/staff': { items: [tech] },
    'GET /api/v1/auth/reset-requests': [],
    ...extra,
  })
}

function renderSettings({ role = 'LabOwner', tab }: { role?: string; tab?: 'profile' | 'catalog' | 'staff' } = {}) {
  const refreshMe = vi.fn().mockResolvedValue(undefined)
  const auth = { user: makeStoredAuth({ role }).user, refreshMe } as unknown as AuthContextValue
  renderWithQuery(
    <AuthContext.Provider value={auth}>
      <LabProfileView lang="en" initialTab={tab} />
    </AuthContext.Provider>,
  )
  return refreshMe
}

const preview = () => screen.getByLabelText('Invoice preview')

describe('LabProfileView profile', () => {
  it('shows the edits live in the invoice preview and saves them', async () => {
    const api = setupApi({ 'PUT /api/v1/lab/profile': { ...profile, nameEn: 'Nile Digital Lab' } })
    const refreshMe = renderSettings()
    const user = userEvent.setup()

    const name = await screen.findByRole('textbox', { name: 'Lab Name (EN)' }, FIRST_LOAD)
    await user.clear(name)
    await user.type(name, 'Nile Digital Lab')
    expect(within(preview()).getByRole('heading', { name: 'Nile Digital Lab' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Save Profile' }))
    await waitFor(() => expect(api.callsTo('PUT', '/api/v1/lab/profile')).toHaveLength(1))
    expect(api.callsTo('PUT', '/api/v1/lab/profile')[0].body).toMatchObject({ nameEn: 'Nile Digital Lab', invoicePrefix: 'NL' })
    await waitFor(() => expect(refreshMe).toHaveBeenCalled())
    expect(await screen.findByText('Lab profile & invoice branding saved!')).toBeInTheDocument()
  })

  it('upper-cases the invoice prefix and shows it on the sample number', async () => {
    setupApi()
    renderSettings()
    const user = userEvent.setup()
    const prefix = await screen.findByRole('textbox', { name: 'Invoice Prefix' }, FIRST_LOAD)
    await user.clear(prefix)
    await user.type(prefix, 'abc')
    expect(prefix).toHaveValue('ABC')
    expect(within(preview()).getByText('ABC-2026-00001')).toBeInTheDocument()
  })

  it('adds and removes printed payment methods, and hides a preview column when it is switched off', async () => {
    setupApi()
    renderSettings()
    const user = userEvent.setup()
    await screen.findByRole('textbox', { name: 'Lab Name (EN)' }, FIRST_LOAD)

    await user.click(screen.getByRole('button', { name: 'Remove payment method 1' }))
    expect(within(preview()).queryByText('nile@instapay')).not.toBeInTheDocument()

    expect(within(preview()).getByRole('columnheader', { name: 'Patient' })).toBeInTheDocument()
    await user.click(screen.getByRole('checkbox', { name: 'Show Patient' }))
    expect(within(preview()).queryByRole('columnheader', { name: 'Patient' })).not.toBeInTheDocument()
  })

  it('reports a refused save and keeps the edits', async () => {
    setupApi({ 'PUT /api/v1/lab/profile': jsonResponse({ detail: 'Invoice prefix is too long.' }, HTTP_BAD_REQUEST) })
    renderSettings()
    const user = userEvent.setup()
    const prefix = await screen.findByRole('textbox', { name: 'Invoice Prefix' }, FIRST_LOAD)
    await user.type(prefix, 'XXXXXXXX')
    await user.click(screen.getByRole('button', { name: 'Save Profile' }))

    expect(await screen.findByText('Invoice prefix is too long.')).toBeInTheDocument()
    expect(prefix).toHaveValue('NLXXXXXXXX')
  })
})

describe('LabProfileView catalog', () => {
  it('adds a restoration type only with a name and a price above zero', async () => {
    const api = setupApi({ 'POST /api/v1/lab/services': {} })
    renderSettings({ tab: 'catalog' })
    const user = userEvent.setup()
    await screen.findByRole('button', { name: 'Edit زيركون' }, FIRST_LOAD)

    const add = screen.getByRole('button', { name: '+ Add Type' })
    await user.type(screen.getByRole('textbox', { name: 'Restoration Name *' }), 'E.max')
    expect(add).toBeDisabled()
    await user.type(screen.getByRole('spinbutton', { name: 'Price (EGP) *' }), String(NEW_PRICE))
    await user.click(screen.getByRole('button', { name: 'Quality QC' }))
    await user.click(add)

    await waitFor(() => expect(api.callsTo('POST', '/api/v1/lab/services')).toHaveLength(1))
    expect(api.callsTo('POST', '/api/v1/lab/services')[0].body).toMatchObject({
      nameAr: 'E.max',
      defaultPrice: NEW_PRICE,
      defaultStagesCsv: 'Design,Milling,Layering,Glazing',
      isMockupService: false,
    })
    await waitFor(() => expect(screen.getByRole('textbox', { name: 'Restoration Name *' })).toHaveValue(''))
  })

  it('removes a restoration type only after the confirmation', async () => {
    const api = setupApi({ 'DELETE /api/v1/lab/services/svc-z': {} })
    renderSettings({ tab: 'catalog' })
    const user = userEvent.setup()

    await user.click(await screen.findByRole('button', { name: 'Delete زيركون' }, FIRST_LOAD))
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByText('it is only hidden', { exact: false })).toBeInTheDocument()
    expect(api.callsTo('DELETE', '/api/v1/lab/services/svc-z')).toHaveLength(0)

    await user.click(within(dialog).getByRole('button', { name: 'Remove' }))
    await waitFor(() => expect(api.callsTo('DELETE', '/api/v1/lab/services/svc-z')).toHaveLength(1))
  })

  it('edits a price in the row and saves it', async () => {
    const api = setupApi({ 'PUT /api/v1/lab/services/svc-z': {} })
    renderSettings({ tab: 'catalog' })
    const user = userEvent.setup()

    await user.click(await screen.findByRole('button', { name: 'Edit زيركون' }, FIRST_LOAD))
    const price = screen.getByRole('spinbutton', { name: 'Price' })
    await user.clear(price)
    await user.type(price, String(NEW_PRICE))
    await user.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() => expect(api.callsTo('PUT', '/api/v1/lab/services/svc-z')).toHaveLength(1))
    expect(api.callsTo('PUT', '/api/v1/lab/services/svc-z')[0].body).toMatchObject({ defaultPrice: NEW_PRICE, nameAr: 'زيركون' })
  })
})

describe('LabProfileView staff', () => {
  it('shows the staff tab to the owner only', async () => {
    setupApi()
    renderSettings({ role: 'LabManager' })
    await screen.findByRole('button', { name: 'Restoration Types & Prices' }, FIRST_LOAD)
    expect(screen.queryByRole('button', { name: 'Technicians & Permissions' })).not.toBeInTheDocument()
  })

  it('creates an account only with an 8-character password, with the role default permissions', async () => {
    const api = setupApi({ 'POST /api/v1/lab/staff': {} })
    renderSettings({ tab: 'staff' })
    const user = userEvent.setup()
    await screen.findByText('Kareem Tech', {}, FIRST_LOAD)

    const create = screen.getByRole('button', { name: '+ Create Account' })
    await user.type(screen.getByRole('textbox', { name: 'Full Name *' }), 'Sara Accountant')
    await user.type(screen.getByRole('textbox', { name: 'Email *' }), 'sara@lab.test')
    await user.selectOptions(screen.getByRole('combobox', { name: 'Role' }), 'Accountant')
    const password = screen.getByLabelText('Password * (min 8)')
    await user.type(password, SHORT_PASSWORD)
    expect(create).toBeDisabled()

    await user.clear(password)
    await user.type(password, GOOD_PASSWORD)
    await user.click(create)

    await waitFor(() => expect(api.callsTo('POST', '/api/v1/lab/staff')).toHaveLength(1))
    expect(api.callsTo('POST', '/api/v1/lab/staff')[0].body).toMatchObject({
      fullName: 'Sara Accountant',
      role: 'Accountant',
      canViewPrices: true,
      permissions: { canViewFinance: true, canManageInvoices: true, canCreateCases: false },
    })
  })

  it('edits a user: a new role resets the permissions, and the save sends them', async () => {
    const api = setupApi({ 'PUT /api/v1/lab/staff/u-2': {} })
    renderSettings({ tab: 'staff' })
    const user = userEvent.setup()

    await user.click(await screen.findByRole('button', { name: 'Edit permissions of Kareem Tech' }, FIRST_LOAD))
    const dialog = screen.getByRole('dialog')
    await user.selectOptions(within(dialog).getByRole('combobox', { name: (n) => n.startsWith('Role') }), 'Supervisor')
    expect(within(dialog).getByRole('checkbox', { name: 'Assign Technicians' })).toBeChecked()
    expect(within(dialog).getByRole('checkbox', { name: 'Only Assigned Cases' })).not.toBeChecked()
    await user.click(within(dialog).getByRole('button', { name: 'Save permissions' }))

    await waitFor(() => expect(api.callsTo('PUT', '/api/v1/lab/staff/u-2')).toHaveLength(1))
    expect(api.callsTo('PUT', '/api/v1/lab/staff/u-2')[0].body).toMatchObject({ role: 'Supervisor', permissions: { canAssignTechnicians: true, onlyAssignedCases: false } })
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('resets a password only once it has 8 characters', async () => {
    const api = setupApi({ 'POST /api/v1/lab/staff/u-2/reset-password': {} })
    renderSettings({ tab: 'staff' })
    const user = userEvent.setup()

    await user.click(await screen.findByRole('button', { name: 'Edit permissions of Kareem Tech' }, FIRST_LOAD))
    const dialog = screen.getByRole('dialog')
    const reset = within(dialog).getByRole('button', { name: 'Reset password' })
    const password = within(dialog).getByLabelText('New password')
    await user.type(password, SHORT_PASSWORD)
    expect(reset).toBeDisabled()
    await user.clear(password)
    await user.type(password, GOOD_PASSWORD)
    await user.click(reset)

    await waitFor(() => expect(api.callsTo('POST', '/api/v1/lab/staff/u-2/reset-password')).toHaveLength(1))
    expect(api.callsTo('POST', '/api/v1/lab/staff/u-2/reset-password')[0].body).toEqual({ newPassword: GOOD_PASSWORD })
    await waitFor(() => expect(password).toHaveValue(''))
  })

  it('issues a reset code for a pending request and shows it to the owner', async () => {
    const request = { id: 'rr-1', userFullName: 'Kareem Tech', userRole: 'Technician', email: 'kareem@lab.test', requestedPhone: '0101', status: 'PendingApproval', createdAtUtc: '2030-01-01T00:00:00Z' }
    setupApi({
      'GET /api/v1/auth/reset-requests': [request],
      'POST /api/v1/auth/reset-requests/rr-1/issue-code': { email: 'kareem@lab.test', userFullName: 'Kareem Tech', oneTimeCode: '482913', instructionsAr: '' },
    })
    renderSettings({ tab: 'staff' })
    const user = userEvent.setup()

    await user.click(await screen.findByRole('button', { name: 'Issue a code for Kareem Tech' }, FIRST_LOAD))
    expect(await screen.findByText('482913')).toBeInTheDocument()
  })
})
