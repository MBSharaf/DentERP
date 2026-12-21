import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { authedJson } from '../../../api/client'
import { pickLang } from '../../../api/enums'
import type { Lang } from '../../../i18n/translations'
import { ALL_STAGES_CSV } from '../staffRules'
import type { LabServiceDto } from '../types'

const PER_UNIT = 0
const DEFAULT_DAYS = 3
const DEFAULT_CATEGORY = 'عام'
const NO_SERVICES: LabServiceDto[] = []

const errorText = (err: unknown, fallback: string) => (err instanceof Error && err.message ? err.message : fallback)
const days = (value: number | string) => Math.max(1, Number(value) || DEFAULT_DAYS)

export interface NewServiceInput {
  category: string
  name: string
  price: string
  days: string
  stagesCsv: string
}

/** The lab's restoration types, hidden ones included, with add, edit and remove. */
export function useLabCatalog(enabled: boolean, lang: Lang, notify: (message: string) => void) {
  const queryClient = useQueryClient()

  const query = useQuery({
    queryKey: ['lab-services-all'],
    queryFn: () => authedJson<LabServiceDto[]>('/api/v1/lab/services?includeInactive=true'),
    enabled,
  })

  // The new-case screen reads the active list; both refresh together.
  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ['lab-services-all'] })
    void queryClient.invalidateQueries({ queryKey: ['lab-services'] })
  }
  const failed = (err: unknown) => notify(errorText(err, pickLang(lang, 'حصلت مشكلة، جرّب تاني.', 'Something went wrong. Try again.')))

  const add = useMutation({
    mutationFn: (input: NewServiceInput) =>
      authedJson('/api/v1/lab/services', {
        method: 'POST',
        body: JSON.stringify({
          category: input.category.trim() || DEFAULT_CATEGORY,
          nameAr: input.name.trim(),
          nameEn: input.name.trim(),
          unitType: PER_UNIT,
          defaultPrice: Number(input.price),
          estimatedDays: days(input.days),
          defaultStagesCsv: input.stagesCsv.trim() || ALL_STAGES_CSV,
          isMockupService: input.category.toLowerCase().includes('mockup'),
          isActive: true,
        }),
      }),
    onSuccess: () => {
      refresh()
      notify(pickLang(lang, 'تم إضافة نوع التركيبة للمعمل وسيظهر فوراً في حالة جديدة.', 'Restoration type added to your lab catalog.'))
    },
    onError: failed,
  })

  const update = useMutation({
    mutationFn: (svc: LabServiceDto) =>
      authedJson(`/api/v1/lab/services/${svc.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          category: svc.category,
          nameAr: svc.nameAr,
          nameEn: svc.nameAr,
          unitType: svc.unitType,
          defaultPrice: Number(svc.defaultPrice),
          estimatedDays: days(svc.estimatedDays),
          defaultStagesCsv: svc.defaultStagesCsv,
          isMockupService: svc.isMockupService,
          isActive: svc.isActive,
          sortOrder: svc.sortOrder,
        }),
      }),
    onSuccess: () => {
      refresh()
      notify(pickLang(lang, 'تم تعديل نوع التركيبة بنجاح.', 'Restoration type updated.'))
    },
    onError: failed,
  })

  const remove = useMutation({
    mutationFn: (id: string) => authedJson(`/api/v1/lab/services/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      refresh()
      notify(pickLang(lang, 'تم حذف / تعطيل نوع التركيبة.', 'Restoration type deleted/deactivated.'))
    },
    onError: failed,
  })

  return { services: query.data ?? NO_SERVICES, isLoading: query.isLoading, add, update, remove }
}
