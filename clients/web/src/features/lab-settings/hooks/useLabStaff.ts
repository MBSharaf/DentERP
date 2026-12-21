import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { authedJson, type UserPermissions } from '../../../api/client'
import { pickLang } from '../../../api/enums'
import type { Lang } from '../../../i18n/translations'
import type { IssuedResetCode, ResetRequestDto, StaffMemberDto } from '../types'

const STAFF_PAGE_SIZE = 100
const NO_STAFF: StaffMemberDto[] = []
const NO_REQUESTS: ResetRequestDto[] = []

const errorText = (err: unknown, fallback: string) => (err instanceof Error && err.message ? err.message : fallback)

export interface NewStaffInput {
  fullName: string
  email: string
  phone: string
  password: string
  role: string
  specialty: string
  allowedStagesCsv: string
  allowedCategoriesCsv: string
  permissions: UserPermissions
}

/** The lab's user accounts and their password-reset requests. Owner only. */
export function useLabStaff(enabled: boolean, lang: Lang, notify: (message: string) => void) {
  const queryClient = useQueryClient()
  const [issuedCode, setIssuedCode] = useState<IssuedResetCode | null>(null)
  const failed = (err: unknown) => notify(errorText(err, pickLang(lang, 'حصلت مشكلة، جرّب تاني.', 'Something went wrong. Try again.')))

  const staffQuery = useQuery({
    queryKey: ['lab-staff'],
    queryFn: () => authedJson<{ items: StaffMemberDto[] }>(`/api/v1/lab/staff?pageSize=${STAFF_PAGE_SIZE}`),
    enabled,
  })

  const requestsQuery = useQuery({
    queryKey: ['lab-reset-requests'],
    queryFn: () => authedJson<ResetRequestDto[]>('/api/v1/auth/reset-requests'),
    enabled,
  })

  const refreshStaff = () => {
    void queryClient.invalidateQueries({ queryKey: ['lab-staff'] })
    void queryClient.invalidateQueries({ queryKey: ['lab-technicians'] })
  }

  const add = useMutation({
    mutationFn: (input: NewStaffInput) =>
      authedJson('/api/v1/lab/staff', {
        method: 'POST',
        body: JSON.stringify({
          fullName: input.fullName.trim(),
          email: input.email.trim(),
          phone: input.phone.trim(),
          password: input.password,
          role: input.role,
          canViewPrices: input.permissions.canViewPrices,
          specialtyLabel: input.specialty.trim(),
          allowedStagesCsv: input.allowedStagesCsv,
          allowedCategoriesCsv: input.allowedCategoriesCsv.trim(),
          permissions: input.permissions,
        }),
      }),
    onSuccess: () => {
      refreshStaff()
      notify(pickLang(lang, 'تم إنشاء حساب المستخدم وتطبيق الصلاحيات بنجاح.', 'User account & permissions created.'))
    },
    onError: failed,
  })

  const update = useMutation({
    mutationFn: (u: StaffMemberDto) =>
      authedJson(`/api/v1/lab/staff/${u.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          fullName: u.fullName,
          phone: u.phone,
          role: u.role,
          canViewPrices: u.permissions.canViewPrices,
          isActive: u.isActive,
          specialtyLabel: u.specialtyLabel,
          allowedStagesCsv: u.allowedStagesCsv,
          allowedCategoriesCsv: u.allowedCategoriesCsv,
          permissions: u.permissions,
        }),
      }),
    onSuccess: () => {
      refreshStaff()
      notify(pickLang(lang, 'تم تحديث صلاحيات وتخصص المستخدم بنجاح.', 'Staff permissions & specialty updated.'))
    },
    onError: failed,
  })

  const resetPassword = useMutation({
    mutationFn: ({ id, newPassword }: { id: string; newPassword: string }) =>
      authedJson(`/api/v1/lab/staff/${id}/reset-password`, { method: 'POST', body: JSON.stringify({ newPassword }) }),
    onSuccess: () => notify(pickLang(lang, 'تم تغيير كلمة المرور وتسجيل خروج المستخدم من كل الأجهزة.', 'Password changed and all sessions signed out.')),
    onError: failed,
  })

  const issueCode = useMutation({
    mutationFn: (requestId: string) => authedJson<IssuedResetCode>(`/api/v1/auth/reset-requests/${requestId}/issue-code`, { method: 'POST' }),
    onSuccess: (res) => {
      setIssuedCode(res)
      void queryClient.invalidateQueries({ queryKey: ['lab-reset-requests'] })
      notify(pickLang(lang, 'تم إصدار كود الاستعادة. ابعته للموظف بنفسك.', 'Reset code issued. Pass it to the employee yourself.'))
    },
    onError: failed,
  })

  return {
    staff: staffQuery.data?.items ?? NO_STAFF,
    isStaffLoading: staffQuery.isLoading,
    requests: requestsQuery.data ?? NO_REQUESTS,
    issuedCode,
    add,
    update,
    resetPassword,
    issueCode,
  }
}
