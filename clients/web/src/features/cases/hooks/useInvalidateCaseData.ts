import { useQueryClient } from '@tanstack/react-query'
import { useCallback } from 'react'

// Everything a change to a case can show up in.
const CASE_DEPENDENT_KEYS = [
  ['cases'],
  ['production-cases'],
  ['lab-technicians'],
  ['case-detail'],
  ['dashboard-executive'],
  ['invoices'],
  ['doctors'],
  ['try-ins'],
] as const

/** Refreshes every list and panel that shows case data; only the ones on screen refetch. */
export function useInvalidateCaseData(): () => void {
  const queryClient = useQueryClient()
  return useCallback(() => {
    CASE_DEPENDENT_KEYS.forEach((queryKey) => void queryClient.invalidateQueries({ queryKey }))
  }, [queryClient])
}
