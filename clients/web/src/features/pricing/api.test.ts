import { describe, expect, it, vi } from 'vitest'
import { fetchPlanPricing } from './api'

const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

describe('fetchPlanPricing', () => {
  it('turns string numbers from the API into numbers', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      jsonResponse({
        detectedCountry: 'SA',
        detectionSource: 'cdn-header',
        plans: [{ planCode: 'ANNUAL', nameAr: 'سنوي', nameEn: 'Annual', paidMonths: '10', freeMonths: '2', amount: '2250.00000', currency: 'SAR', pricedFor: 'SA' }],
      }),
    )
    const pricing = await fetchPlanPricing()
    expect(pricing.detectedCountry).toBe('SA')
    expect(pricing.plans[0]).toMatchObject({ amount: 2250, paidMonths: 10, freeMonths: 2, currency: 'SAR' })
  })

  it('throws on a failed response so the UI can show its error state', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(jsonResponse({}, 503))
    await expect(fetchPlanPricing()).rejects.toThrow('HTTP 503')
  })
})
