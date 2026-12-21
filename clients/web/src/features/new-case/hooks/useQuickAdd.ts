import { useMutation, useQueryClient } from '@tanstack/react-query'
import { authedJson } from '../../../api/client'
import { DEFAULT_CITY, DEFAULT_SERVICE_CATEGORY } from '../intake'
import type { DoctorClinicDto, DoctorSummary, LabProductionStageDto, LabServiceDto } from '../types'

// Quick-add actions the intake form offers without leaving the screen.

const QUICK_SERVICE_ESTIMATED_DAYS = 3
const QUICK_SERVICE_DEFAULT_STAGES = 'Design,Milling,Layering,Glazing,QC'
const PER_UNIT = 0

export interface NewDoctorInput {
  code: string
  nameAr: string
  clinicName: string
  phone: string
  address: string
}

export function useCreateDoctor(onCreated: (doctor: DoctorSummary, input: NewDoctorInput) => void) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: NewDoctorInput) =>
      authedJson<DoctorSummary>('/api/v1/doctors', {
        method: 'POST',
        body: JSON.stringify({
          code: input.code.trim() || null,
          fullNameAr: input.nameAr.trim(),
          phone: input.phone.trim(),
          initialClinicName: input.clinicName.trim() || `عيادة ${input.nameAr.trim()}`,
          initialClinicGovernorate: DEFAULT_CITY,
          initialClinicCity: DEFAULT_CITY,
          initialClinicAddress: input.address.trim(),
        }),
      }),
    onSuccess: (created, input) => {
      void queryClient.invalidateQueries({ queryKey: ['doctors-select'] })
      void queryClient.invalidateQueries({ queryKey: ['doctors'] })
      onCreated(created, input)
    },
  })
}

export interface NewBranchInput {
  name: string
  city: string
  address: string
}

export function useAddBranch(doctorId: string, onCreated: (branch: DoctorClinicDto) => void) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: NewBranchInput) =>
      authedJson<DoctorClinicDto>(`/api/v1/doctors/${doctorId}/clinics`, {
        method: 'POST',
        body: JSON.stringify({
          name: input.name.trim(),
          governorate: DEFAULT_CITY,
          city: input.city.trim() || DEFAULT_CITY,
          address: input.address.trim(),
          isDefault: false,
        }),
      }),
    onSuccess: (branch) => {
      void queryClient.invalidateQueries({ queryKey: ['doctors-select'] })
      void queryClient.invalidateQueries({ queryKey: ['doctors'] })
      onCreated(branch)
    },
  })
}

export interface NewServiceInput {
  name: string
  category: string
  price: number
}

export function useAddService(onCreated: (service: LabServiceDto) => void) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: NewServiceInput) =>
      authedJson<LabServiceDto>('/api/v1/lab/services', {
        method: 'POST',
        body: JSON.stringify({
          category: input.category.trim() || DEFAULT_SERVICE_CATEGORY,
          nameAr: input.name.trim(),
          nameEn: input.name.trim(),
          unitType: PER_UNIT,
          defaultPrice: input.price,
          estimatedDays: QUICK_SERVICE_ESTIMATED_DAYS,
          defaultStagesCsv: QUICK_SERVICE_DEFAULT_STAGES,
          isMockupService: false,
          isActive: true,
        }),
      }),
    onSuccess: (created) => {
      void queryClient.invalidateQueries({ queryKey: ['lab-services'] })
      void queryClient.invalidateQueries({ queryKey: ['lab-services-all'] })
      onCreated(created)
    },
  })
}

export interface NewStageInput {
  nameAr: string
  nameEn: string
  colorHex: string
}

export function useAddStage(onCreated: (stage: LabProductionStageDto) => void) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: NewStageInput) =>
      authedJson<LabProductionStageDto>('/api/v1/cases/lab-stages', {
        method: 'POST',
        body: JSON.stringify({ nameAr: input.nameAr.trim(), nameEn: input.nameEn.trim() || null, colorHex: input.colorHex }),
      }),
    onSuccess: (created) => {
      void queryClient.invalidateQueries({ queryKey: ['lab-production-stages'] })
      onCreated(created)
    },
  })
}

export function useDeleteStage(onDeleted: (stageId: string) => void, onFailed: (message: string) => void) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (stageId: string) => authedJson(`/api/v1/cases/lab-stages/${stageId}`, { method: 'DELETE' }),
    onSuccess: (_, stageId) => {
      onDeleted(stageId)
      void queryClient.invalidateQueries({ queryKey: ['lab-production-stages'] })
    },
    onError: (err) => onFailed(err instanceof Error ? err.message : 'Failed to remove stage'),
  })
}
