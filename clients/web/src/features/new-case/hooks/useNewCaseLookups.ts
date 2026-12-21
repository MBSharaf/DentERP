import { useQuery } from '@tanstack/react-query'
import { authedJson } from '../../../api/client'
import { useLabTechnicians } from '../../cases/hooks/useCaseDetail'
import { DEFAULT_FALLBACK_STAGES } from '../intake'
import type { DoctorPriceDto, DoctorSummary, LabProductionStageDto, LabServiceDto } from '../types'

const DOCTOR_PICKER_PAGE_SIZE = 100
const LAB_STAGES_STALE_MS = 60_000
const NO_DOCTORS: DoctorSummary[] = []
const NO_SERVICES: LabServiceDto[] = []

/** The selected doctor's effective price per service (their own rate, or the lab's list price). */
export function useDoctorPrices(doctorId: string) {
  const query = useQuery({
    queryKey: ['doctor-prices', doctorId],
    queryFn: () => authedJson<DoctorPriceDto[]>(`/api/v1/doctors/${doctorId}/prices`),
    enabled: Boolean(doctorId),
  })
  return query.data
}

/** Everything the intake form picks from: doctors, services, technicians and lab stages. */
export function useNewCaseLookups(canAssignTech: boolean) {
  const doctorsQuery = useQuery({
    queryKey: ['doctors-select'],
    queryFn: () => authedJson<{ items: DoctorSummary[] }>(`/api/v1/doctors?pageSize=${DOCTOR_PICKER_PAGE_SIZE}`),
  })

  const servicesQuery = useQuery({
    queryKey: ['lab-services'],
    queryFn: () => authedJson<LabServiceDto[]>('/api/v1/lab/services'),
  })

  const techsQuery = useLabTechnicians(canAssignTech)

  const labStagesQuery = useQuery({
    queryKey: ['lab-production-stages'],
    queryFn: () => authedJson<LabProductionStageDto[]>('/api/v1/cases/lab-stages'),
    staleTime: LAB_STAGES_STALE_MS,
  })

  const loadedStages = labStagesQuery.data
  return {
    doctors: doctorsQuery.data?.items ?? NO_DOCTORS,
    services: servicesQuery.data ?? NO_SERVICES,
    technicians: techsQuery.data ?? [],
    /** The lab's own stages, or null until they arrive (or if the lab has none). */
    loadedStages: loadedStages && loadedStages.length > 0 ? loadedStages : null,
    labStages: loadedStages && loadedStages.length > 0 ? loadedStages : DEFAULT_FALLBACK_STAGES,
  }
}
