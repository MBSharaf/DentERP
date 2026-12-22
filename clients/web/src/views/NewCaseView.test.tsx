import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { MAX_UPLOAD_BYTES, ProductionStage } from '../api/enums'
import { AuthContext, type AuthContextValue } from '../context/useAuth'
import { makeStoredAuth } from '../test/fixtures'
import { mockApi } from '../test/mockApi'
import { renderWithQuery } from '../test/render'
import { NewCaseView } from './NewCaseView'

// The freehand shade sketch draws on a canvas, which jsdom does not have.
vi.mock('../components/ToothShadeDiagramCanvas', () => ({ ToothShadeDiagramCanvas: () => null }))

const MOCKUP_PRICE = 100
const ZIRCONIA_PRICE = 1500
const DOCTOR_RATE = 1200
const HTTP_CONFLICT = 409
const OVERSIZED_BYTES = MAX_UPLOAD_BYTES + 1

const DOCTOR_NAME = 'د. أحمد'
const doctor = {
  id: 'doc-1',
  code: 'D1',
  fullNameAr: DOCTOR_NAME,
  phone: '01011111111',
  defaultClinicName: 'عيادة المعادي',
  defaultClinicAddress: 'المعادي',
  clinics: [{ id: 'clinic-1', name: 'عيادة المعادي', city: 'القاهرة', address: 'المعادي', isDefault: true }],
}
const services = [
  { id: 'svc-mock', nameAr: 'موك أب', nameEn: 'Mockup', category: 'x', defaultPrice: MOCKUP_PRICE, isMockupService: true, isActive: true },
  { id: 'svc-zircon', nameAr: 'زركون', nameEn: 'Zirconia', category: 'x', defaultPrice: ZIRCONIA_PRICE, isMockupService: false, isActive: true },
]
const labStages = [
  { id: 's1', code: 'design', nameAr: 'تصميم', nameEn: 'Design', nameFr: 'Design', colorHex: '#000', sortOrder: ProductionStage.Design, mappedLegacyStage: ProductionStage.Design, isBuiltIn: true, isActive: true },
  { id: 's2', code: 'milling', nameAr: 'تفريز', nameEn: 'Milling', nameFr: 'Usinage', colorHex: '#111', sortOrder: ProductionStage.Milling, mappedLegacyStage: ProductionStage.Milling, isBuiltIn: true, isActive: true },
]

function setupApi(extra: Record<string, unknown> = {}) {
  return mockApi({
    'GET /api/v1/doctors': { items: [doctor] },
    'GET /api/v1/lab/services': services,
    'GET /api/v1/doctors/doc-1/prices': [{ labServiceId: 'svc-zircon', effectivePrice: DOCTOR_RATE, customPrice: DOCTOR_RATE }],
    'GET /api/v1/lab/staff/technicians': [],
    'GET /api/v1/cases/lab-stages': labStages,
    'POST /api/v1/cases': { id: 'case-9', caseNumber: 'C-0009' },
    ...extra,
  })
}

function renderNewCase(onCaseCreated = vi.fn()) {
  const auth = { user: makeStoredAuth().user } as AuthContextValue
  renderWithQuery(
    <AuthContext.Provider value={auth}>
      <NewCaseView lang="en" onCaseCreated={onCaseCreated} />
    </AuthContext.Provider>,
  )
  return onCaseCreated
}

const submitButton = () => screen.getByRole('button', { name: 'Save & Register Case' })
const patientInput = () => screen.getByRole('textbox', { name: 'Patient Name *' })
/** Odontogram buttons are named "Tooth 11 - Upper right central incisor"; match on the number only. */
const toothButton = (fdi: number) => {
  const found = screen.getAllByRole('button').find((b) => (b.getAttribute('aria-label') ?? '').startsWith(`Tooth ${fdi}`))
  if (!found) throw new Error(`Tooth ${fdi} not on the chart`)
  return found
}
const doctorLoaded = () => waitFor(() => expect(screen.getAllByText(DOCTOR_NAME, { exact: false }).length).toBeGreaterThan(0))
const postedCase = (api: ReturnType<typeof mockApi>) => api.callsTo('POST', '/api/v1/cases')[0].body as Record<string, unknown>

const UPPER_RIGHT_CENTRAL = 11
const UPPER_LEFT_CENTRAL = 21

describe('NewCaseView', () => {
  beforeEach(() => {
    vi.spyOn(window, 'open').mockReturnValue(null)
  })

  it('registers the case for the first doctor and real service, with the picked teeth and all lab stages', async () => {
    const api = setupApi()
    renderNewCase()
    const user = userEvent.setup()

    await doctorLoaded()
    await user.type(patientInput(), 'Mona Ali')
    await user.click(toothButton(UPPER_RIGHT_CENTRAL))
    await user.click(screen.getByRole('button', { name: 'OK and repeat' }))
    await user.click(toothButton(UPPER_LEFT_CENTRAL))
    await waitFor(() => expect(api.callsTo('GET', '/api/v1/cases/lab-stages')).toHaveLength(1))
    await user.click(submitButton())

    await waitFor(() => expect(api.callsTo('POST', '/api/v1/cases')).toHaveLength(1))
    const body = postedCase(api)
    expect(body).toMatchObject({ doctorId: 'doc-1', clinicId: 'clinic-1', patientName: 'Mona Ali', stageCodes: ['design', 'milling'] })
    expect((body.items as Record<string, unknown>[])[0]).toMatchObject({ labServiceId: 'svc-zircon', toothNumbersCsv: '11, 21' })
    expect(await screen.findByText('Case C-0009 saved', { exact: false })).toBeInTheDocument()
  })

  it('sends a mockup as a design-only case on the mockup service', async () => {
    const api = setupApi()
    renderNewCase()
    const user = userEvent.setup()

    await doctorLoaded()
    await user.type(patientInput(), 'Mona Ali')
    await user.click(screen.getByRole('checkbox', { name: (name) => name.startsWith('Mockup — Design Only') }))
    await user.click(toothButton(UPPER_RIGHT_CENTRAL))
    await user.click(screen.getByRole('button', { name: 'OK' }))
    await user.click(submitButton())

    await waitFor(() => expect(api.callsTo('POST', '/api/v1/cases')).toHaveLength(1))
    const body = postedCase(api)
    expect(body).toMatchObject({ isMockup: true, stages: [ProductionStage.Design], stageCodes: null })
    expect((body.items as Record<string, unknown>[])[0]).toMatchObject({ labServiceId: 'svc-mock' })
  })

  it('adds a doctor from the form and selects them', async () => {
    const created = { ...doctor, id: 'doc-2', code: 'D2', fullNameAr: 'د. سارة', clinics: [{ ...doctor.clinics[0], id: 'clinic-2' }] }
    const api = setupApi({ 'POST /api/v1/doctors': created, 'GET /api/v1/doctors/doc-2/prices': [] })
    renderNewCase()
    const user = userEvent.setup()

    await doctorLoaded()
    await user.click(screen.getByRole('button', { name: '+ Add Doctor' }))
    await user.type(screen.getByRole('textbox', { name: (name) => name.startsWith('Doctor name') }), 'د. سارة')
    await user.type(screen.getByRole('textbox', { name: (name) => name.startsWith('Mobile') }), '01022222222')
    await user.click(screen.getByRole('button', { name: 'Save and select' }))

    await waitFor(() => expect(api.callsTo('POST', '/api/v1/doctors')).toHaveLength(1))
    expect(api.callsTo('POST', '/api/v1/doctors')[0].body).toMatchObject({ fullNameAr: 'د. سارة', phone: '01022222222' })
    await waitFor(() => expect(api.callsTo('GET', '/api/v1/doctors/doc-2/prices')).toHaveLength(1))
  })

  it('keeps the quick-add doctor dialog open with the typed values when saving fails', async () => {
    const conflict = new Response(JSON.stringify({ title: 'Phone already used' }), { status: HTTP_CONFLICT, headers: { 'Content-Type': 'application/problem+json' } })
    setupApi({ 'POST /api/v1/doctors': conflict })
    renderNewCase()
    const user = userEvent.setup()

    await doctorLoaded()
    await user.click(screen.getByRole('button', { name: '+ Add Doctor' }))
    await user.type(screen.getByRole('textbox', { name: (name) => name.startsWith('Doctor name') }), 'د. سارة')
    await user.type(screen.getByRole('textbox', { name: (name) => name.startsWith('Mobile') }), '01011111111')
    await user.click(screen.getByRole('button', { name: 'Save and select' }))

    expect(await screen.findByRole('alert')).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: (name) => name.startsWith('Doctor name') })).toHaveValue('د. سارة')
  })

  it('rejects a file over the upload limit before anything is sent', async () => {
    setupApi()
    renderNewCase()
    const user = userEvent.setup({ applyAccept: false })

    await doctorLoaded()
    const huge = new File(['x'], 'scan.stl')
    Object.defineProperty(huge, 'size', { value: OVERSIZED_BYTES })
    await user.upload(screen.getByLabelText('Attach Scans or Photos'), huge)

    expect(await screen.findByText('exceeds the 50 MB', { exact: false })).toBeInTheDocument()
    expect(screen.queryByText('scan.stl')).not.toBeInTheDocument()
  })

  it('refuses to save without a tooth and says why', async () => {
    const api = setupApi()
    renderNewCase()
    const user = userEvent.setup()

    await doctorLoaded()
    await user.type(patientInput(), 'Mona Ali')
    await user.click(submitButton())

    expect(await screen.findByText('Select at least one tooth')).toBeInTheDocument()
    expect(api.callsTo('POST', '/api/v1/cases')).toHaveLength(0)
  })
})
