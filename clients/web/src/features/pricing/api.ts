import { API_BASE_URL } from '../../api/client'
import type { components } from '../../api/schema'

type PlanPricingResponse = components['schemas']['PlanPricingDto']

/** One plan's price for the visitor's country. */
export interface PlanPrice {
  planCode: string
  nameAr: string
  nameEn: string
  paidMonths: number
  freeMonths: number
  amount: number
  currency: string
  /** The country whose price row was used: the visitor's own, or DEFAULT. */
  pricedFor: string
}

export interface PlanPricing {
  detectedCountry: string
  detectionSource: string
  plans: PlanPrice[]
}

/** The public price list, priced by the server for the visitor's country (no sign-in needed). */
export async function fetchPlanPricing(signal?: AbortSignal): Promise<PlanPricing> {
  const res = await fetch(`${API_BASE_URL}/api/v1/pricing/plans`, { signal, headers: { Accept: 'application/json' } })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  const body = (await res.json()) as PlanPricingResponse
  return {
    detectedCountry: body.detectedCountry,
    detectionSource: body.detectionSource,
    plans: body.plans.map((p) => ({
      planCode: p.planCode,
      nameAr: p.nameAr,
      nameEn: p.nameEn,
      paidMonths: Number(p.paidMonths),
      freeMonths: Number(p.freeMonths),
      amount: Number(p.amount),
      currency: p.currency,
      pricedFor: p.pricedFor,
    })),
  }
}
