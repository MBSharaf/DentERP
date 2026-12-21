import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { jsonResponse, renderWithQuery } from '../../test/render'
import { PricingPlanCards } from './PricingPlanCards'

const plan = (planCode: string, amount: number, currency = 'EGP', paidMonths = 12) => ({
  planCode,
  nameAr: planCode,
  nameEn: planCode,
  paidMonths,
  freeMonths: 0,
  amount,
  currency,
  pricedFor: 'DEFAULT',
})

const pricingBody = (plans: ReturnType<typeof plan>[]) => ({ detectedCountry: 'EG', detectionSource: 'unknown', plans })

describe('PricingPlanCards', () => {
  it('shows a loading skeleton first', () => {
    vi.spyOn(globalThis, 'fetch').mockReturnValue(new Promise(() => {}))
    renderWithQuery(<PricingPlanCards lang="en" />)
    expect(screen.getByRole('status', { name: 'Loading prices' })).toBeInTheDocument()
  })

  it('shows one card per plan with its own currency', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(jsonResponse(pricingBody([plan('QUARTERLY', 4700, 'EGP', 3), plan('ANNUAL', 2250, 'SAR')])))
    renderWithQuery(<PricingPlanCards lang="en" />)
    const cards = await screen.findAllByRole('article')
    expect(cards).toHaveLength(2)
    expect(cards[1]).toHaveTextContent(/SAR\s2,250/)
  })

  it('never strikes an EGP list price through next to a foreign-currency price', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(jsonResponse(pricingBody([plan('ANNUAL', 2250, 'SAR')])))
    const { container } = renderWithQuery(<PricingPlanCards lang="en" />)
    await screen.findByRole('article')
    expect(container.querySelector('.line-through')).toBeNull()
  })

  it('shows an empty state with a contact action when no plan is priced', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(jsonResponse(pricingBody([])))
    renderWithQuery(<PricingPlanCards lang="en" />)
    expect(await screen.findByText('No plans are available in your country yet.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Contact us' })).toBeInTheDocument()
  })

  it('shows an error with a retry that loads the prices', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(jsonResponse({}, 500))
      .mockResolvedValue(jsonResponse(pricingBody([plan('ANNUAL', 18750)])))
    renderWithQuery(<PricingPlanCards lang="en" />)

    await userEvent.click(await screen.findByRole('button', { name: 'Retry' }))

    await waitFor(() => expect(screen.getByRole('article')).toBeInTheDocument())
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })
})
