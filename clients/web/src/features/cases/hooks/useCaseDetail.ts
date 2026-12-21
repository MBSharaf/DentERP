import { useQuery } from '@tanstack/react-query'
import { authedJson } from '../../../api/client'
import type { CaseDetailDto, TechnicianSummaryDto } from '../types'

/** One case with everything the detail drawer shows; shared by the drawer and the dialogs on it. */
export function useCaseDetail(caseId: string | null) {
  return useQuery({
    queryKey: ['case-detail', caseId],
    queryFn: () => authedJson<CaseDetailDto>(`/api/v1/cases/${caseId}`),
    enabled: Boolean(caseId),
  })
}

/** The lab's technicians, for assigning stages and remakes; loaded only for staff who assign. */
export function useLabTechnicians(enabled: boolean) {
  return useQuery({
    queryKey: ['lab-technicians'],
    queryFn: () => authedJson<TechnicianSummaryDto[]>('/api/v1/lab/staff/technicians'),
    enabled,
  })
}
