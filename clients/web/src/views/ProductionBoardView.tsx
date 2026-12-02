import { ArrowRight, CheckCircle, Lightning, Truck } from '@phosphor-icons/react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { authedJson } from '../api/client'
import { CaseStatus, ProductionStage, STAGE_META, StageStatus, fmtDate } from '../api/enums'
import { SpotlightCard } from '../components/SpotlightCard'
import type { Lang } from '../i18n/translations'

interface CaseSummaryDto {
  id: string
  caseNumber: string
  doctorNameAr: string
  doctorNameEn: string
  patientName: string
  primaryServiceAr: string
  primaryServiceEn: string
  toothNumbersSummary: string
  totalUnits: number
  primaryShade: string
  status: number
  currentStage?: number | null
  progressPercent: number
  isUrgent: boolean
  dueDateUtc: string
}

interface CaseDetailForAdvance {
  id: string
  stages: { id: string; stage: number; status: number }[]
}

interface ProductionBoardViewProps {
  lang: Lang
  onOpenCase: (caseId: string) => void
}

const COLUMNS = [
  { key: 'Design', stage: ProductionStage.Design, ar: 'التصميم CAD', en: 'CAD Design', color: '#76ABAE' },
  { key: 'Milling', stage: ProductionStage.Milling, ar: 'التفريز CAM', en: 'CAM Milling', color: '#4E8C90' },
  { key: 'Layering', stage: ProductionStage.Layering, ar: 'الطبقات', en: 'Layering', color: '#3A7578' },
  { key: 'Glazing', stage: ProductionStage.Glazing, ar: 'الجليز', en: 'Glazing', color: '#303841' },
  { key: 'QC', stage: ProductionStage.QC, ar: 'الجودة QC', en: 'Quality QC', color: '#FF5722' },
  { key: 'Ready', stage: 99, ar: 'جاهز للتسليم', en: 'Ready to Deliver', color: '#15803D' },
]

export function ProductionBoardView({ lang, onOpenCase }: ProductionBoardViewProps) {
  const queryClient = useQueryClient()

  const casesQuery = useQuery({
    queryKey: ['cases', 'kanban'],
    queryFn: () => authedJson<{ items: CaseSummaryDto[] }>('/api/v1/cases?pageSize=100'),
  })

  const advanceMutation = useMutation({
    mutationFn: async (c: CaseSummaryDto) => {
      if (c.status === CaseStatus.ReadyForDelivery) {
        return authedJson(`/api/v1/cases/${c.id}/delivery`, {
          method: 'PATCH',
          body: JSON.stringify({ note: 'Delivered from Kanban' }),
        })
      }
      const detail = await authedJson<CaseDetailForAdvance>(`/api/v1/cases/${c.id}`)
      const targetStage =
        detail.stages.find((s) => s.status === StageStatus.InProgress) ??
        detail.stages.find((s) => s.status === StageStatus.NotStarted)
      if (!targetStage) return null
      return authedJson(`/api/v1/cases/${c.id}/stages/${targetStage.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: StageStatus.Completed }),
      })
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['cases'] })
      void queryClient.invalidateQueries({ queryKey: ['dashboard-executive'] })
    },
  })

  const activeCases = (casesQuery.data?.items ?? []).filter(
    (c) => c.status === CaseStatus.Received || c.status === CaseStatus.InProduction || c.status === CaseStatus.ReadyForDelivery,
  )

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
        {COLUMNS.map((col) => {
          const items = activeCases.filter((c) => {
            if (col.stage === 99) return c.status === CaseStatus.ReadyForDelivery
            if (c.status === CaseStatus.ReadyForDelivery) return false
            return (c.currentStage ?? ProductionStage.Design) === col.stage
          })

          return (
            <SpotlightCard key={col.key} interactive={false} className="flex flex-col p-3.5">
              <div className="mb-3 flex items-center justify-between border-b pb-2.5" style={{ borderColor: 'var(--border-hairline)' }}>
                <span className="flex items-center gap-2 text-xs font-bold">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: col.color }} />
                  {lang === 'ar' ? col.ar : col.en}
                </span>
                <span className="font-num rounded-full px-2 py-0.5 text-[11px] font-bold" style={{ backgroundColor: 'var(--bg-surface-2)' }}>
                  {items.length}
                </span>
              </div>

              <div className="space-y-2.5">
                {items.length === 0 ? (
                  <p className="py-8 text-center text-[11px]" style={{ color: 'var(--ink-subtle)' }}>
                    {lang === 'ar' ? 'لا توجد حالات' : 'Empty'}
                  </p>
                ) : (
                  items.map((c) => (
                    <div
                      key={c.id}
                      onClick={() => onOpenCase(c.id)}
                      className="cursor-pointer rounded-2xl border p-3 transition-all duration-150 hover:-translate-y-0.5 hover:border-[var(--brand-teal)]"
                      style={{
                        backgroundColor: 'var(--bg-surface-2)',
                        borderColor: c.isUrgent ? 'var(--accent-coral)' : 'var(--border-hairline)',
                      }}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <bdi dir="ltr" className="font-mono-code text-[10px] font-bold" style={{ color: 'var(--brand-teal-ink)' }}>
                          {c.caseNumber}
                        </bdi>
                        {c.isUrgent && <Lightning weight="fill" size={13} style={{ color: 'var(--accent-coral)' }} />}
                      </div>
                      <p className="mt-1 text-xs font-bold">{c.patientName}</p>
                      <p className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                        {lang === 'ar' ? c.doctorNameAr : c.doctorNameEn}
                      </p>
                      <p className="mt-1 text-[10px] font-medium" style={{ color: 'var(--ink-secondary)' }}>
                        {lang === 'ar' ? c.primaryServiceAr : c.primaryServiceEn} · {c.totalUnits}u · {c.primaryShade}
                      </p>
                      <div className="mt-2.5 flex items-center justify-between text-[10px]">
                        <span className="font-num" style={{ color: 'var(--ink-muted)' }}>
                          {fmtDate(c.dueDateUtc)}
                        </span>
                        <button
                          type="button"
                          disabled={advanceMutation.isPending}
                          onClick={(e) => {
                            e.stopPropagation()
                            advanceMutation.mutate(c)
                          }}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1 font-bold text-white transition hover:opacity-90"
                          style={{ backgroundColor: col.stage === 99 ? '#15803D' : 'var(--brand-teal-solid)' }}
                        >
                          {col.stage === 99 ? (
                            <>
                              <Truck weight="fill" size={11} />
                              {lang === 'ar' ? 'تسليم' : 'Deliver'}
                            </>
                          ) : (
                            <>
                              <CheckCircle weight="fill" size={11} />
                              {lang === 'ar' ? `إنهاء ${STAGE_META[col.stage]?.code ?? ''}` : 'Next'}
                              <ArrowRight weight="bold" size={10} className="rtl:rotate-180" />
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </SpotlightCard>
          )
        })}
      </div>
    </div>
  )
}
