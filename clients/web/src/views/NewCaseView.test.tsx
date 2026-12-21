import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext, type AuthContextValue } from '../context/useAuth'
import { makeStoredAuth } from '../test/fixtures'
import { mockApi } from '../test/mockApi'
import { renderWithQuery } from '../test/render'
import { NewCaseView } from './NewCaseView'

// The freehand shade sketch draws on a canvas, which jsdom does not have.
vi.mock('../components/ToothShadeDiagramCanvas', () => ({ ToothShadeDiagramCanvas: () => null }))

const doctor = {
  id: 'doc-1',
  code: 'D1',
  fullNameAr: 'د. أحمد',
  phone: '01011111111',
  defaultClinicName: 'عيادة المعادي',
  defaultClinicAddress: 'المعادي',
  clinics: [{ id: 'clinic-1', name: 'عيادة المعادي', city: 'القاهرة', address: 'المعادي', isDefault: true }],
}
const services = [
  { id: 'svc-mock', nameAr: 'موك أب', nameEn: 'Mockup', category: 'x', defaultPrice: 100, isMockupService: true, isActive: true },
  { id: 'svc-zircon', nameAr: 'زركون', nameEn: 'Zirconia', category: 'x', defaultPrice: 1500, isMockupService: false, isActive: true },
]
const labStages = [
  { id: 's1', code: 'design', nameAr: 'تصميم', nameEn: 'Design', nameFr: 'Design', colorHex: '#000', sortOrder: 1, mappedLegacyStage: 1, isBuiltIn: true, isActive: true },
  { id: 's2', code: 'milling', nameAr: 'تفريز', nameEn: 'Milling', nameFr: 'Usinage', colorHex: '#111', sortOrder: 2, mappedLegacyStage: 2, isBuiltIn: true, isActive: true },
]

function setupApi() {
  return mockApi({
    'GET /api/v1/doctors': { items: [doctor] },
    'GET /api/v1/lab/services': services,
    'GET /api/v1/doctors/doc-1/prices': [{ labServiceId: 'svc-zircon', effectivePrice: 1200, customPrice: 1200 }],
    'GET /api/v1/lab/staff/technicians': [],
    'GET /api/v1/cases/lab-stages': labStages,
    'POST /api/v1/cases': { id: 'case-9', caseNumber: 'C-0009' },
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

describe('NewCaseView', () => {
  beforeEach(() => {
    vi.spyOn(window, 'open').mockReturnValue(null)
  })

  it('registers the case for the first doctor and real service, with the picked teeth and all lab stages', async () => {
    const api = setupApi()
    renderNewCase()
    const user = userEvent.setup()

    await waitFor(() => expect(screen.getAllByText(/د. أحمد/).length).toBeGreaterThan(0))
    await user.type(screen.getByPlaceholderText(/patient/i), 'Mona Ali')
    await user.click(screen.getByRole('button', { name: /^Tooth 11\b/ }))
    await user.click(screen.getByRole('button', { name: /^Tooth 21\b/ }))
    await waitFor(() => expect(api.callsTo('GET', '/api/v1/cases/lab-stages')).toHaveLength(1))
    await user.click(submitButton())

    await waitFor(() => expect(api.callsTo('POST', '/api/v1/cases')).toHaveLength(1))
    const body = api.callsTo('POST', '/api/v1/cases')[0].body as Record<string, unknown>
    expect(body).toMatchObject({ doctorId: 'doc-1', clinicId: 'clinic-1', patientName: 'Mona Ali', stageCodes: ['design', 'milling'] })
    expect((body.items as Record<string, unknown>[])[0]).toMatchObject({ labServiceId: 'svc-zircon', toothNumbersCsv: '11, 21' })
    expect(await screen.findByText(/Case C-0009 saved/)).toBeInTheDocument()
  })

  it('refuses to save without a tooth and says why', async () => {
    const api = setupApi()
    renderNewCase()
    const user = userEvent.setup()

    await waitFor(() => expect(screen.getAllByText(/د. أحمد/).length).toBeGreaterThan(0))
    await user.type(screen.getByPlaceholderText(/patient/i), 'Mona Ali')
    await user.click(submitButton())

    expect(await screen.findByText('Select at least one tooth')).toBeInTheDocument()
    expect(api.callsTo('POST', '/api/v1/cases')).toHaveLength(0)
  })
})
