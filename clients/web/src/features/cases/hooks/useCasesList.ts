import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { authedJson } from '../../../api/client'
import { useDebounce } from '../../../hooks/useDebounce'
import { useResettablePage } from '../../../hooks/useResettablePage'
import type { CaseSummaryDto } from '../types'

export const CASES_PAGE_SIZE = 25
const SEARCH_DEBOUNCE_MS = 280

export type BillingFilter = 'all' | 'uninvoiced' | 'invoiced'

export interface CaseListFilters {
  search: string
  status: string
  billing: BillingFilter
  urgentOnly: boolean
  remakeOnly: boolean
}

const INITIAL_FILTERS: CaseListFilters = { search: '', status: '', billing: 'all', urgentOnly: false, remakeOnly: false }

/** The paged, filtered case list: filters live here, the server does the searching and paging. */
export function useCasesList() {
  const [filters, setFilters] = useState<CaseListFilters>(INITIAL_FILTERS)
  const debouncedSearch = useDebounce(filters.search, SEARCH_DEBOUNCE_MS).trim()

  // Any server-side filter change starts again from the first page.
  const [page, setPage] = useResettablePage(JSON.stringify([debouncedSearch, filters.status, filters.billing, filters.urgentOnly]))

  const params = new URLSearchParams({ page: String(page), pageSize: String(CASES_PAGE_SIZE) })
  if (debouncedSearch) params.set('q', debouncedSearch)
  if (filters.status !== '') params.set('status', filters.status)
  if (filters.billing !== 'all') params.set('billingState', filters.billing)
  if (filters.urgentOnly) params.set('urgentOnly', 'true')

  const casesQuery = useQuery({
    queryKey: ['cases', page, debouncedSearch, filters.status, filters.billing, filters.urgentOnly],
    queryFn: () => authedJson<{ items: CaseSummaryDto[]; totalCount: number }>(`/api/v1/cases?${params.toString()}`),
    placeholderData: (prev) => prev,
  })

  const updateFilters = (patch: Partial<CaseListFilters>) => setFilters((prev) => ({ ...prev, ...patch }))

  const allCases = casesQuery.data?.items ?? []
  // "Remakes only" filters the page already loaded.
  const cases = filters.remakeOnly ? allCases.filter((c) => c.isRemake) : allCases

  return {
    filters,
    updateFilters,
    page,
    setPage,
    cases,
    remakeCount: allCases.filter((c) => c.isRemake).length,
    totalCount: casesQuery.data?.totalCount ?? cases.length,
    isLoading: casesQuery.isLoading,
    isFetching: casesQuery.isFetching,
  }
}
