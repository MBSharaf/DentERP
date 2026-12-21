import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { CaseStatus } from '../api/enums'
import { AuthContext, type AuthContextValue } from '../context/useAuth'
import { makeCaseSummary } from '../test/caseFixtures'
import { makeStoredAuth } from '../test/fixtures'
import { mockApi } from '../test/mockApi'
import { renderWithQuery } from '../test/render'
import { CasesView } from './CasesView'

const FIRST_LOAD = { timeout: 4000 }

function setupApi(items = [makeCaseSummary('1'), makeCaseSummary('2', { isUrgent: true })]) {
  return mockApi({
    'GET /api/v1/cases': ({ url }: { url: URL }) => ({ items: url.searchParams.get('q') === 'nobody' ? [] : items, totalCount: items.length }),
    'GET /api/v1/lab/staff/technicians': [],
  })
}

function renderCases(role = 'LabOwner', canViewPrices = true) {
  const auth = { user: makeStoredAuth({ role, canViewPrices }).user } as AuthContextValue
  renderWithQuery(
    <AuthContext.Provider value={auth}>
      <CasesView lang="en" financeLocked={false} onOpenNewCase={vi.fn()} />
    </AuthContext.Provider>,
  )
}

const listCalls = (api: ReturnType<typeof setupApi>) =>
  api.calls.filter((c) => c.method === 'GET' && c.path === '/api/v1/cases')

describe('CasesView', () => {
  it('lists the cases of the lab', async () => {
    setupApi()
    renderCases()
    expect((await screen.findAllByText('C-1', {}, FIRST_LOAD)).length).toBeGreaterThan(0)
    expect(screen.getAllByText('C-2').length).toBeGreaterThan(0)
  })

  it('searches on the server once the user stops typing', async () => {
    const api = mockApi({
      'GET /api/v1/cases': { items: [makeCaseSummary('1')], totalCount: 1 },
      'GET /api/v1/lab/staff/technicians': [],
    })
    const fetchSpy = api.fetchMock
    renderCases()
    await screen.findAllByText('C-1', {}, FIRST_LOAD)

    await userEvent.type(screen.getByRole('textbox', { name: 'Search cases' }), 'Mona')

    await waitFor(() => {
      const urls = fetchSpy.mock.calls.map(([input]) => String(input))
      expect(urls.some((u) => u.includes('q=Mona'))).toBe(true)
    })
    const urls = fetchSpy.mock.calls.map(([input]) => String(input))
    // Debounced: no request for the half-typed "M", "Mo", "Mon".
    expect(urls.some((u) => /q=Mo(&|$)/.test(u))).toBe(false)
  })

  it('filters by status on the server', async () => {
    const api = setupApi()
    renderCases()
    await screen.findAllByText('C-1', {}, FIRST_LOAD)

    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Case status' }), String(CaseStatus.ReadyForDelivery))

    await waitFor(() =>
      expect(api.fetchMock.mock.calls.some(([input]) => String(input).includes(`status=${CaseStatus.ReadyForDelivery}`))).toBe(true),
    )
    expect(listCalls(api).length).toBeGreaterThan(1)
  })

  it('says so when nothing matches the search', async () => {
    setupApi()
    renderCases()
    await screen.findAllByText('C-1', {}, FIRST_LOAD)

    await userEvent.type(screen.getByRole('textbox', { name: 'Search cases' }), 'nobody')

    expect((await screen.findAllByText('No cases match the current filters.', {}, FIRST_LOAD)).length).toBeGreaterThan(0)
  })

  it('hides the billing filter from staff who cannot see prices', async () => {
    setupApi()
    renderCases('Technician', false)
    await screen.findAllByText('C-1', {}, FIRST_LOAD)
    expect(screen.queryByRole('combobox', { name: 'Billing' })).toBeNull()
  })
})
