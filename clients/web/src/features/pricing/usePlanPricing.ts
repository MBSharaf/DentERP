import { useQuery } from '@tanstack/react-query'
import { fetchPlanPricing } from './api'

/** Prices change rarely; five minutes in memory matches the server's private cache header. */
const PRICING_STALE_MS = 5 * 60_000

export function usePlanPricing() {
  return useQuery({
    queryKey: ['plan-pricing'],
    queryFn: ({ signal }) => fetchPlanPricing(signal),
    staleTime: PRICING_STALE_MS,
  })
}
