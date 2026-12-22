import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { mockApi } from '../test/mockApi'
import { renderWithQuery } from '../test/render'
import { EditCaseModal, type EditableCaseDetail } from './EditCaseModal'

const services = [
  { id: 'zircon', nameAr: 'زركون', nameEn: 'Zirconia', defaultPrice: 1, isMockupService: false },
  { id: 'emax', nameAr: 'إيماكس', nameEn: 'E.max', defaultPrice: 1, isMockupService: false },
]

// Saved before the per-tooth chart: one connection mode for the whole case.
const oldBridge = JSON.stringify({ connectionMode: 'bridge', bridgeSubType: 'pontic', toothRoles: { '14': 'anatomic_crown', '15': 'pontic', '16': 'anatomic_crown' } })

const detail: EditableCaseDetail = {
  id: 'c1', caseNumber: 'C-1', doctorId: 'd1', patientName: 'Mona', pickupAddress: '', dueDateUtc: '2030-01-05T12:00:00Z',
  isUrgent: false, isMockup: false, notes: '', discountAmount: 0, advanceDepositAmount: 0,
  items: [{ id: 'i1', labServiceId: 'zircon', serviceNameAr: 'زركون', serviceNameEn: 'Zirconia', toothNumbersCsv: '14, 15, 16', unitCount: 3, shade: 'A2', odontogramJson: oldBridge }],
}

async function setup() {
  const api = mockApi({ 'GET /api/v1/doctors': { items: [] }, 'GET /api/v1/lab/services': services, 'PUT /api/v1/cases/c1': {} })
  const onClose = vi.fn()
  const onSaved = vi.fn()
  renderWithQuery(<EditCaseModal lang="en" detail={detail} onClose={onClose} onSaved={onSaved} />)
  await waitFor(() => expect(screen.getByRole('combobox', { name: 'Restoration Service' })).toHaveValue('zircon'))
  const save = async (user: ReturnType<typeof userEvent.setup>) => {
    await user.click(screen.getByRole('button', { name: 'Save Changes' }))
    await waitFor(() => expect(onSaved).toHaveBeenCalled())
    return api.callsTo('PUT', '/api/v1/cases/c1')[0].body as { items: unknown }
  }
  return { user: userEvent.setup(), save, onClose }
}

const button = (start: string) => screen.getByRole('button', { name: (name) => name.startsWith(start) })
const toothWindow = () => within(screen.getByRole('dialog', { name: (name) => name.startsWith('Tooth') }))

describe('EditCaseModal restorations', () => {
  it('opens an old bridge with its links, and sends no restorations when only details changed', async () => {
    const { user, save } = await setup()
    expect(button('Link 16-15')).toHaveAccessibleName('Link 16-15: joined')
    expect(button('Tooth 15 ')).toHaveAccessibleName('Tooth 15 - Upper right second premolar, Anatomic pontic')
    await user.type(screen.getByRole('textbox', { name: 'Technical Notes' }), 'x')
    expect(await save(user)).toMatchObject({ items: null, notes: 'x' })
  })

  it('adds a tooth of another type as its own line', async () => {
    const { user, save } = await setup()
    await user.click(button('Tooth 21 '))
    await user.click(toothWindow().getByRole('radio', { name: (name) => name.startsWith('Veneer') }))
    await user.selectOptions(toothWindow().getByRole('combobox', { name: 'Material / restoration type' }), 'emax')
    await user.click(toothWindow().getByRole('button', { name: 'OK' }))
    expect(await save(user)).toMatchObject({
      items: [
        { labServiceId: 'zircon', toothNumbersCsv: '14, 15, 16' },
        { labServiceId: 'emax', toothNumbersCsv: '21' },
      ],
    })
  })

  it('closes only the tooth window on Escape', async () => {
    const { user, onClose } = await setup()
    await user.click(button('Tooth 11 '))
    await user.keyboard('{Escape}')
    expect(screen.getAllByRole('dialog')).toHaveLength(1)
    expect(onClose).not.toHaveBeenCalled()
  })
})
