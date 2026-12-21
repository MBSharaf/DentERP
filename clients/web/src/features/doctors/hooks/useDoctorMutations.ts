import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { authedJson } from '../../../api/client'
import { pickLang } from '../../../api/enums'
import { useOnValueChange } from '../../../hooks/useOnValueChange'
import type { Lang } from '../../../i18n/translations'
import type { DoctorClinicDto, DoctorDetailDto } from '../types'

// Writes on the doctors screen. Each reports its outcome through `notify`; failures keep what was typed.

export const DEFAULT_GOVERNORATE = 'القاهرة'

const errorText = (err: unknown, fallback: string) => (err instanceof Error && err.message ? err.message : fallback)

export interface NewDoctorInput {
  code: string
  nameAr: string
  phone: string
  clinicName: string
  governorate: string
  city: string
  address: string
}

export interface DoctorEditInput {
  code: string
  nameAr: string
  phone: string
  whatsApp: string
}

export function useDoctorProfileMutations(lang: Lang, notify: (message: string) => void) {
  const queryClient = useQueryClient()

  const addDoctor = useMutation({
    mutationFn: (input: NewDoctorInput) =>
      authedJson<DoctorDetailDto>('/api/v1/doctors', {
        method: 'POST',
        body: JSON.stringify({
          code: input.code.trim() || null,
          fullNameAr: input.nameAr.trim(),
          phone: input.phone.trim(),
          initialClinicName: input.clinicName.trim() || pickLang(lang, 'العيادة الرئيسية', 'Main Clinic'),
          initialClinicGovernorate: input.governorate.trim() || DEFAULT_GOVERNORATE,
          initialClinicCity: input.city.trim() || DEFAULT_GOVERNORATE,
          initialClinicAddress: input.address.trim(),
        }),
      }),
    onSuccess: (created) => {
      void queryClient.invalidateQueries({ queryKey: ['doctors'] })
      void queryClient.invalidateQueries({ queryKey: ['dashboard-executive'] })
      notify(pickLang(lang, `تم تسجيل الدكتور بكود ${created.code} بنجاح.`, `Doctor added (${created.code}).`))
    },
  })

  const updateDoctor = useMutation({
    mutationFn: ({ doctor, input }: { doctor: DoctorDetailDto; input: DoctorEditInput }) =>
      authedJson<DoctorDetailDto>(`/api/v1/doctors/${doctor.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          code: input.code.trim() || null,
          fullNameAr: input.nameAr.trim(),
          phone: input.phone.trim(),
          whatsApp: input.whatsApp.trim() || null,
          openingBalance: doctor.openingBalance,
        }),
      }),
    onSuccess: (updated) => {
      void queryClient.invalidateQueries({ queryKey: ['doctors'] })
      void queryClient.invalidateQueries({ queryKey: ['doctor-detail', updated.id] })
      notify(pickLang(lang, `تم تحديث بيانات الدكتور (${updated.code}) ✓`, `Doctor updated (${updated.code}) ✓`))
    },
  })

  return { addDoctor, updateDoctor }
}

export interface NewBranchInput {
  name: string
  phone: string
  governorate: string
  city: string
  address: string
}

export function useClinicBranches(doctorId: string, lang: Lang, notify: (message: string) => void) {
  const queryClient = useQueryClient()
  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ['doctor-detail', doctorId] })
    void queryClient.invalidateQueries({ queryKey: ['doctors'] })
  }

  const addBranch = useMutation({
    mutationFn: (input: NewBranchInput) =>
      authedJson<DoctorClinicDto>(`/api/v1/doctors/${doctorId}/clinics`, {
        method: 'POST',
        body: JSON.stringify({
          name: input.name.trim(),
          governorate: input.governorate.trim() || DEFAULT_GOVERNORATE,
          city: input.city.trim() || DEFAULT_GOVERNORATE,
          address: input.address.trim(),
          phone: input.phone.trim() || null,
          isDefault: false,
        }),
      }),
    onSuccess: () => {
      refresh()
      notify(pickLang(lang, 'تم إضافة فرع العيادة بنجاح.', 'Clinic branch added.'))
    },
    onError: (err) => notify(errorText(err, pickLang(lang, 'ما قدرناش نضيف الفرع.', 'The branch could not be added.'))),
  })

  const deleteBranch = useMutation({
    mutationFn: (clinicId: string) => authedJson(`/api/v1/doctors/${doctorId}/clinics/${clinicId}`, { method: 'DELETE' }),
    onSuccess: () => {
      refresh()
      notify(pickLang(lang, 'تم حذف فرع العيادة.', 'Clinic branch removed.'))
    },
    onError: (err) => notify(errorText(err, pickLang(lang, 'ما قدرناش نحذف الفرع.', 'The branch could not be removed.'))),
  })

  return { addBranch, deleteBranch }
}

/** Typed custom prices per service; a blank box means "use the lab's catalog price". */
export function useDoctorPriceDraft(detail: DoctorDetailDto | undefined, lang: Lang, notify: (message: string) => void) {
  const queryClient = useQueryClient()
  const [draft, setDraft] = useState<Record<string, string>>({})

  useOnValueChange(detail, (next) => {
    if (!next) return
    setDraft(Object.fromEntries(next.priceList.map((p) => [p.labServiceId, p.customPrice == null ? '' : String(p.customPrice)])))
  })

  const save = useMutation({
    mutationFn: (doctorId: string) =>
      authedJson(`/api/v1/doctors/${doctorId}/prices`, {
        method: 'PUT',
        body: JSON.stringify({
          prices: Object.entries(draft).map(([labServiceId, value]) => ({
            labServiceId,
            customPrice: value.trim() === '' ? null : Number(value),
          })),
        }),
      }),
    onSuccess: (_, doctorId) => {
      void queryClient.invalidateQueries({ queryKey: ['doctor-detail', doctorId] })
      void queryClient.invalidateQueries({ queryKey: ['doctor-prices', doctorId] })
      notify(pickLang(lang, 'تم حفظ قائمة الأسعار الخاصة بالدكتور.', 'Doctor custom price list saved.'))
    },
    // The typed prices stay in the boxes, so the user can correct them and save again.
    onError: (err) => notify(errorText(err, pickLang(lang, 'ما قدرناش نحفظ الأسعار.', 'The price list could not be saved.'))),
  })

  const setPrice = (serviceId: string, value: string) => setDraft((prev) => ({ ...prev, [serviceId]: value }))
  return { draft, setPrice, save }
}
