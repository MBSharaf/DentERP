import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { jsonResponse, renderWithQuery } from '../../test/render'
import { SignInPlanTiles } from './SignInPlanTiles'

const plan = (planCode: string, amount: number, currency: string, paidMonths: number, freeMonths: number) => ({
  planCode, nameAr: planCode, nameEn: planCode, paidMonths, freeMonths, amount, currency, pricedFor: 'DEFAULT',
})
const body = (plans: ReturnType<typeof plan>[]) => ({ detectedCountry: 'EG', detectionSource: 'unknown', plans })

const EGP_PLANS = [plan('QUARTERLY', 4700, 'EGP', 3, 1), plan('SEMIANNUAL', 9000, 'EGP', 6, 2), plan('ANNUAL', 18750, 'EGP', 12, 3)]

describe('SignInPlanTiles', () => {
  it('shows the server prices with the 25% offer for EGP plans', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(jsonResponse(body(EGP_PLANS)))
    renderWithQuery(<SignInPlanTiles lang="en" />)
    const tiles = await screen.findAllByRole('listitem')
    expect(tiles).toHaveLength(3)
    expect(tiles[2]).toHaveTextContent(/EGP\s18,750/)
    expect(tiles[2]).toHaveTextContent('Best value')
    expect(screen.getByText('25% off every plan')).toBeInTheDocument()
    expect(tiles[0]).toHaveTextContent('+ 1 month free')
  })

  it('shows a foreign price in its own currency, without the EGP list price or offer', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(jsonResponse(body([plan('ANNUAL', 2250, 'SAR', 12, 3)])))
    const { container } = renderWithQuery(<SignInPlanTiles lang="en" />)
    const [tile] = await screen.findAllByRole('listitem')
    expect(tile).toHaveTextContent(/SAR\s2,250/)
    expect(container.querySelector('.line-through')).toBeNull()
    expect(screen.queryByText('25% off every plan')).toBeNull()
  })

  it('shows placeholders while the prices load', () => {
    vi.spyOn(globalThis, 'fetch').mockReturnValue(new Promise(() => {}))
    renderWithQuery(<SignInPlanTiles lang="en" />)
    expect(screen.getByRole('status', { name: 'Loading prices' })).toBeInTheDocument()
  })

  it('offers a retry when the prices fail to load', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(jsonResponse({}, 500)).mockResolvedValue(jsonResponse(body(EGP_PLANS)))
    renderWithQuery(<SignInPlanTiles lang="en" />)
    await userEvent.click(await screen.findByRole('button', { name: 'Retry' }))
    expect(await screen.findAllByRole('listitem')).toHaveLength(3)
  })

  it('says so when no plan is priced', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(jsonResponse(body([])))
    renderWithQuery(<SignInPlanTiles lang="en" />)
    expect(await screen.findByText('No plans are available in your country yet.')).toBeInTheDocument()
  })
})
