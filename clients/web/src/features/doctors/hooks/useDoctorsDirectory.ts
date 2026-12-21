import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { authedJson } from '../../../api/client'
import { useDebounce } from '../../../hooks/useDebounce'
import { useResettablePage } from '../../../hooks/useResettablePage'
import type { DoctorSummaryDto } from '../types'

export const DOCTORS_PAGE_SIZE = 30
const SEARCH_DEBOUNCE_MS = 280
const NO_DOCTORS: DoctorSummaryDto[] = []

/** One page of the lab's doctors, searched on the server; a new search starts again from page 1. */
export function useDoctorsDirectory() {
  const [search, setSearch] = useState('')
  const debouncedSearch = useDebounce(search, SEARCH_DEBOUNCE_MS).trim()
  const [page, setPage] = useResettablePage(debouncedSearch)

  const query = useQuery({
    queryKey: ['doctors', page, debouncedSearch],
    queryFn: () => {
      const params = new URLSearchParams({ page: String(page), pageSize: String(DOCTORS_PAGE_SIZE) })
      if (debouncedSearch) params.set('search', debouncedSearch)
      return authedJson<{ items: DoctorSummaryDto[]; totalCount: number }>(`/api/v1/doctors?${params.toString()}`)
    },
    placeholderData: (prev) => prev,
  })

  const doctors = query.data?.items ?? NO_DOCTORS
  return {
    search,
    setSearch,
    isSearching: debouncedSearch.length > 0,
    page,
    setPage,
    doctors,
    totalCount: query.data?.totalCount ?? doctors.length,
    isLoading: query.isLoading,
    isFetching: query.isFetching,
  }
}
