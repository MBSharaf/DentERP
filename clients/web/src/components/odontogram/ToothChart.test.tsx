import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { applyJob, EMPTY_CHART, type ChartState } from './chart'
import { ToothChart } from './ToothChart'

const SERVICES = [
  { id: 'zircon', nameAr: 'زركون', nameEn: 'Zirconia' },
  { id: 'emax', nameAr: 'إيماكس', nameEn: 'E.max' },
]

function setup(initial: ChartState = EMPTY_CHART) {
  const onChange = vi.fn<(next: ChartState) => void>()
  function Host() {
    const [chart, setChart] = useState(initial)
    const handleChange = (next: ChartState) => {
      onChange(next)
      setChart(next)
    }
    return <ToothChart lang="en" chart={chart} onChange={handleChange} services={SERVICES} defaults={{ serviceId: 'zircon', shade: 'A2' }} />
  }
  render(<Host />)
  const latest = () => onChange.mock.lastCall?.[0] ?? initial
  return { user: userEvent.setup(), latest, onChange }
}

const tooth = (fdi: string) => screen.getByRole('button', { name: (name) => name.startsWith(`Tooth ${fdi} `) })
const link = (key: string) => screen.getByRole('button', { name: (name) => name.startsWith(`Link ${key}`) })
const dialog = () => within(screen.getByRole('dialog'))

describe('ToothChart', () => {
  it('asks what the tooth is, then shows it on the chart and in the legend', async () => {
    const { user, latest } = setup()
    await user.click(tooth('46'))
    await user.click(dialog().getByRole('radio', { name: (name) => name.startsWith('Coping') }))
    await user.selectOptions(dialog().getByRole('combobox', { name: 'Material / restoration type' }), 'emax')
    await user.selectOptions(dialog().getByRole('combobox', { name: 'Tooth shade' }), 'A3')
    await user.click(dialog().getByRole('checkbox', { name: 'On an implant' }))
    await user.click(dialog().getByRole('button', { name: 'OK' }))

    expect(latest().teeth).toEqual({ '46': { role: 'reduced_crown', serviceId: 'emax', shade: 'A3', implant: true } })
    expect(tooth('46')).toHaveAccessibleName('Tooth 46 - Lower right first molar, Coping, on implant')
    expect(within(screen.getByRole('list')).getByText('Coping')).toBeInTheDocument()
  })

  it('changes nothing when the window is closed without OK', async () => {
    const { user, onChange } = setup()
    await user.click(tooth('11'))
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(onChange).not.toHaveBeenCalled()
  })

  it('repeats the last settings with Ctrl on one tooth and Shift on a range', async () => {
    const { user, latest } = setup()
    await user.click(tooth('13'))
    await user.click(dialog().getByRole('radio', { name: (name) => name.startsWith('Veneer') }))
    await user.click(dialog().getByRole('button', { name: 'OK' }))
    await user.keyboard('{Shift>}')
    await user.click(tooth('21'))
    await user.keyboard('{/Shift}{Control>}')
    await user.click(tooth('23'))
    await user.keyboard('{/Control}')

    expect(Object.keys(latest().teeth).sort()).toEqual(['11', '12', '13', '21', '23'])
    expect(latest().teeth['11']).toEqual({ role: 'veneer' })
  })

  it('repeats by tapping, and a second tap takes the tooth off', async () => {
    const { user, latest } = setup()
    await user.click(tooth('11'))
    await user.click(dialog().getByRole('button', { name: 'OK and repeat' }))
    await user.click(tooth('21'))
    await user.click(tooth('22'))
    await user.click(tooth('22'))
    expect(Object.keys(latest().teeth)).toEqual(['11', '21'])
  })

  it('fills a jaw without touching teeth that are already set', async () => {
    const { user, latest } = setup(applyJob(EMPTY_CHART, ['16'], { role: 'pontic' }))
    await user.click(tooth('26'))
    await user.click(dialog().getByRole('radio', { name: (name) => name.startsWith('Antagonist') }))
    expect(dialog().getByRole('combobox', { name: 'Tooth shade' })).toBeDisabled()
    await user.click(dialog().getByRole('button', { name: 'OK' }))
    await user.click(screen.getByRole('button', { name: 'Upper jaw' }))

    const jawWithoutWisdomTeeth = 14
    expect(Object.keys(latest().teeth)).toHaveLength(jawWithoutWisdomTeeth)
    expect(latest().teeth['16']).toEqual({ role: 'pontic' })
  })

  it('joins and separates neighbours, and warns when their types differ', async () => {
    const crowns = applyJob(EMPTY_CHART, ['11'], { role: 'anatomic_crown' })
    const { user, latest } = setup(applyJob(crowns, ['21'], { role: 'anatomic_crown', serviceId: 'emax' }))
    expect(link('11-21')).toHaveAccessibleName('Link 11-21: apart')
    await user.click(link('11-21'))
    expect(link('11-21')).toHaveAccessibleName('Link 11-21: joined, but the two types differ')
    link('11-21').focus()
    await user.keyboard('{Enter}')
    expect(latest().connectors).toEqual([])
  })
})
