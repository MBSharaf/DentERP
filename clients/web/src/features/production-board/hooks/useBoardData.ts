import { useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'
import { authedJson } from '../../../api/client'
import { buildStageColumns, type BoardCase, type BoardTechnician, type LabStageDto } from '../board'

/** The server's page cap; a lab with more open cases sees a notice instead of a silently short board. */
export const BOARD_PAGE_SIZE = 100
const LAB_STAGES_STALE_MS = 60_000
const NO_CASES: BoardCase[] = []
const NO_TECHNICIANS: BoardTechnician[] = []

export const BOARD_QUERY_KEY = ['cases', 'kanban'] as const

/** Cases still in the lab, the technicians they can go to, and the lab's stage columns. */
export function useBoardData(canAssign: boolean) {
  // The server filters to open cases, so delivered ones never push open work off the page.
  const casesQuery = useQuery({
    queryKey: BOARD_QUERY_KEY,
    queryFn: () => authedJson<{ items: BoardCase[]; totalCount?: number }>(`/api/v1/cases?pageSize=${BOARD_PAGE_SIZE}&activeOnly=true`),
  })

  const techsQuery = useQuery({
    queryKey: ['technicians'],
    queryFn: () => authedJson<BoardTechnician[]>('/api/v1/lab/staff/technicians'),
    enabled: canAssign,
  })

  const stagesQuery = useQuery({
    queryKey: ['lab-production-stages'],
    queryFn: () => authedJson<LabStageDto[]>('/api/v1/cases/lab-stages'),
    staleTime: LAB_STAGES_STALE_MS,
  })

  const stageColumns = useMemo(() => buildStageColumns(stagesQuery.data), [stagesQuery.data])
  const cases = casesQuery.data?.items ?? NO_CASES

  return {
    cases,
    /** Open cases beyond the first page, which the board cannot show. */
    hiddenCount: Math.max(0, (casesQuery.data?.totalCount ?? cases.length) - cases.length),
    isLoading: casesQuery.isLoading,
    technicians: techsQuery.data ?? NO_TECHNICIANS,
    stageColumns,
  }
}
