import {
  ArrowCounterClockwise,
  CheckCircle,
  DotsSixVertical,
  Kanban,
  Lightning,
  Truck,
  UserCircle,
  UsersThree,
  Warning,
} from '@phosphor-icons/react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { authedJson } from '../api/client'
import { CaseStatus, ProductionStage, STAGE_META, StageStatus, fmtDate } from '../api/enums'
import { SpotlightCard } from '../components/SpotlightCard'
import { useAuth } from '../context/AuthContext'
import type { Lang } from '../i18n/translations'

interface CaseSummaryDto {
  id: string
  caseNumber: string
  doctorNameAr: string
  doctorNameEn: string
  clinicName?: string | null
  patientName: string
  primaryCategory: string
  primaryServiceAr: string
  primaryServiceEn: string
  toothNumbersSummary: string
  totalUnits: number
  primaryShade: string
  status: number
  currentStage?: number | null
  currentStageId?: string | null
  assignedTechnicianId?: string | null
  assignedTechnicianName?: string | null
  progressPercent: number
  isUrgent: boolean
  isRemake: boolean
  originalResponsibleTechnicianName?: string | null
  dueDateUtc: string
}

interface TechnicianSummaryDto {
  id: string
  fullName: string
  role: string
  specialtyLabel: string
  allowedStagesCsv: string
  allowedCategoriesCsv: string
  activeAssignedStagesCount: number
  completedStagesCount: number
  remakesAttributedCount: number
}

interface ProductionBoardViewProps {
  lang: Lang
  initialMode?: 'stages' | 'dispatch'
  onOpenCase: (caseId: string) => void
}

const STAGE_COLUMNS = [
  { key: 'Design', stage: ProductionStage.Design, ar: 'التصميم CAD', en: 'CAD Design', color: '#76ABAE' },
  { key: 'Milling', stage: ProductionStage.Milling, ar: 'التفريز CAM', en: 'CAM Milling', color: '#4E8C90' },
  { key: 'Layering', stage: ProductionStage.Layering, ar: 'الطبقات / البورسلين', en: 'Layering / Porcelain', color: '#3A7578' },
  { key: 'Glazing', stage: ProductionStage.Glazing, ar: 'الجليز', en: 'Glazing', color: '#303841' },
  { key: 'QC', stage: ProductionStage.QC, ar: 'الجودة QC', en: 'Quality QC', color: '#FF5722' },
  { key: 'Ready', stage: 99, ar: 'جاهز للتسليم', en: 'Ready to Deliver', color: '#15803D' },
]

export function ProductionBoardView({ lang, initialMode = 'stages', onOpenCase }: ProductionBoardViewProps) {
  const queryClient = useQueryClient()
  const { user } = useAuth()
  const canAssign =
    user?.role === 'LabOwner' ||
    user?.role === 'LabManager' ||
    user?.role === 'Supervisor' ||
    Boolean(user?.permissions?.canAssignTechnicians)

  const [mode, setMode] = useState<'stages' | 'dispatch'>(canAssign ? initialMode : 'stages')

  useEffect(() => {
    setMode(canAssign ? initialMode : 'stages')
  }, [initialMode, canAssign])
  const [draggedCase, setDraggedCase] = useState<CaseSummaryDto | null>(null)
  const [hoverTarget, setHoverTarget] = useState<string | null>(null)
  const [toast, setToast] = useState<string | null>(null)

  const showToast = (msg: string) => {
    setToast(msg)
    setTimeout(() => setToast(null), 3200)
  }

  const casesQuery = useQuery({
    queryKey: ['cases', 'kanban'],
    queryFn: () => authedJson<{ items: CaseSummaryDto[] }>('/api/v1/cases?pageSize=100'),
  })

  const techsQuery = useQuery({
    queryKey: ['technicians'],
    queryFn: () => authedJson<TechnicianSummaryDto[]>('/api/v1/lab/staff/technicians'),
    enabled: canAssign,
  })

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['cases'] })
    void queryClient.invalidateQueries({ queryKey: ['technicians'] })
    void queryClient.invalidateQueries({ queryKey: ['dashboard-executive'] })
  }

  // Drag-and-Drop Stage Move (Forward OR Backward, persisted in SQL Server!)
  const moveStageMutation = useMutation({
    mutationFn: ({ caseId, targetStage }: { caseId: string; targetStage: number }) =>
      authedJson(`/api/v1/cases/${caseId}/move-stage`, {
        method: 'PATCH',
        body: JSON.stringify({ targetStage }),
      }),
    onSuccess: (_, vars) => {
      invalidate()
      const col = STAGE_COLUMNS.find((c) => c.stage === vars.targetStage)
      showToast(
        lang === 'ar'
          ? `تم نقل الحالة إلى مرحلة «${col?.ar ?? vars.targetStage}» وحفظها في السيرفر.`
          : `Moved case to ${col?.en ?? vars.targetStage} and synced to server.`,
      )
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Move failed'),
  })

  // Drag-and-Drop Technician Assignment / Reassignment
  const assignTechMutation = useMutation({
    mutationFn: ({ caseId, stageId, technicianId }: { caseId: string; stageId: string; technicianId: string | null }) =>
      authedJson(`/api/v1/cases/${caseId}/stages/${stageId}/assign`, {
        method: 'PATCH',
        body: JSON.stringify({ technicianId }),
      }),
    onSuccess: (_, vars) => {
      invalidate()
      const tech = (techsQuery.data ?? []).find((t) => t.id === vars.technicianId)
      showToast(
        lang === 'ar'
          ? `تم تعيين الحالة بنجاح للفني: ${tech?.fullName ?? 'غير معيّن'}`
          : `Assigned case to ${tech?.fullName ?? 'Unassigned'}`,
      )
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Assignment failed'),
  })

  // Technician 1-Click Complete Own Stage
  const completeStageMutation = useMutation({
    mutationFn: async (c: CaseSummaryDto) => {
      if (c.status === CaseStatus.ReadyForDelivery) {
        return authedJson(`/api/v1/cases/${c.id}/delivery`, {
          method: 'PATCH',
          body: JSON.stringify({ note: 'Delivered from Kanban' }),
        })
      }
      if (!c.currentStageId) return null
      return authedJson(`/api/v1/cases/${c.id}/stages/${c.currentStageId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: StageStatus.Completed }),
      })
    },
    onSuccess: () => {
      invalidate()
      showToast(lang === 'ar' ? 'تم تسجيل إنهاء المرحلة بنجاح!' : 'Stage marked completed!')
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Action failed'),
  })

  const activeCases = (casesQuery.data?.items ?? []).filter(
    (c) =>
      c.status === CaseStatus.Received ||
      c.status === CaseStatus.InProduction ||
      c.status === CaseStatus.ReadyForDelivery ||
      c.status === CaseStatus.Remake,
  )

  const technicians = techsQuery.data ?? []

  return (
    <div className="space-y-4">
      {toast && (
        <div
          className="rounded-2xl border px-4 py-2.5 text-xs font-semibold"
          style={{ backgroundColor: 'var(--bg-teal-tint)', borderColor: 'var(--brand-teal)', color: 'var(--brand-teal-ink)' }}
        >
          {toast}
        </div>
      )}

      {/* Mode Switcher + Drag-and-Drop Hint */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setMode('stages')}
            className="inline-flex cursor-pointer items-center gap-2 rounded-2xl px-4 py-2.5 text-xs font-bold transition"
            style={{
              background: mode === 'stages' ? 'var(--nav-active-bg)' : 'var(--bg-surface-1)',
              color: mode === 'stages' ? 'var(--nav-active-fg)' : 'var(--ink-secondary)',
            }}
          >
            <Kanban weight="duotone" size={16} />
            {lang === 'ar' ? 'خط المراحل (سحب وإفلات أمام/خلف)' : 'Production Stages (Drag & Drop)'}
          </button>

          {canAssign && (
            <button
              type="button"
              onClick={() => setMode('dispatch')}
              className="inline-flex cursor-pointer items-center gap-2 rounded-2xl px-4 py-2.5 text-xs font-bold transition"
              style={{
                background: mode === 'dispatch' ? 'var(--nav-active-bg)' : 'var(--bg-surface-1)',
                color: mode === 'dispatch' ? 'var(--nav-active-fg)' : 'var(--ink-secondary)',
              }}
            >
              <UsersThree weight="duotone" size={16} />
              {lang === 'ar' ? 'توزيع الحالات والـ Remake على الفنيين (Drag & Drop)' : 'Technician Dispatch & Remakes (Drag & Drop)'}
            </button>
          )}
        </div>

        <span className="text-xs font-medium" style={{ color: 'var(--ink-muted)' }}>
          {mode === 'stages'
            ? lang === 'ar'
              ? 'اسحب أي بطاقة حالة وأفلتها في المرحلة التالية أو السابقة لتحديثها مباشرة في قاعدة البيانات'
              : 'Drag any case card forward or backward into any stage column to persist instantly'
            : lang === 'ar'
              ? 'اسحب أي حالة (أو حالة Remake) وأفلتها فوق عمود الفني لتعيينها أو تحويلها لفني آخر'
              : 'Drag any case or Remake card onto a technician column to assign or reassign immediately'}
        </span>
      </div>

      {/* MODE 1: Stage-to-Stage Drag & Drop Kanban (Snap Swipe on Mobile/Tablet + Full Grid on Desktop!) */}
      {mode === 'stages' ? (
        <div className="flex gap-3 overflow-x-auto snap-x snap-mandatory pb-2 xl:grid xl:grid-cols-3 2xl:grid-cols-6 xl:overflow-visible xl:pb-0">
          {STAGE_COLUMNS.map((col) => {
            const items = activeCases.filter((c) => {
              if (col.stage === 99) return c.status === CaseStatus.ReadyForDelivery
              if (c.status === CaseStatus.ReadyForDelivery) return false
              return (c.currentStage ?? ProductionStage.Design) === col.stage
            })
            const isOver = hoverTarget === col.key

            return (
              <div
                key={col.key}
                className="w-[84vw] max-w-[330px] shrink-0 snap-center sm:w-[300px] xl:w-auto xl:max-w-none"
                onDragOver={(e) => {
                  if (!canAssign) return
                  e.preventDefault()
                  setHoverTarget(col.key)
                }}
                onDragLeave={() => setHoverTarget(null)}
                onDrop={(e) => {
                  e.preventDefault()
                  setHoverTarget(null)
                  if (!canAssign || !draggedCase) return
                  moveStageMutation.mutate({ caseId: draggedCase.id, targetStage: col.stage })
                  setDraggedCase(null)
                }}
              >
                <SpotlightCard
                  interactive={false}
                  className="flex min-h-[380px] flex-col p-3.5 transition-all"
                  style={{
                    borderColor: isOver ? col.color : undefined,
                    boxShadow: isOver ? `0 0 0 2px ${col.color}55` : undefined,
                  }}
                >
                  <div className="mb-3 flex items-center justify-between border-b pb-2.5" style={{ borderColor: 'var(--border-hairline)' }}>
                    <span className="flex items-center gap-2 text-xs font-bold">
                      <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: col.color }} />
                      {lang === 'ar' ? col.ar : col.en}
                    </span>
                    <span className="font-num rounded-full px-2 py-0.5 text-[11px] font-bold" style={{ backgroundColor: 'var(--bg-surface-2)' }}>
                      {items.length}
                    </span>
                  </div>

                  <div className="flex-1 space-y-2.5">
                    {items.length === 0 ? (
                      <div
                        className="flex h-28 items-center justify-center rounded-2xl border border-dashed text-[11px]"
                        style={{ borderColor: isOver ? col.color : 'var(--border-hairline)', color: 'var(--ink-subtle)' }}
                      >
                        {isOver ? (lang === 'ar' ? 'أفلت الحالة هنا' : 'Drop here') : lang === 'ar' ? 'اسحب حالة هنا' : 'Drop case here'}
                      </div>
                    ) : (
                      items.map((c) => (
                        <div
                          key={c.id}
                          draggable={canAssign}
                          onDragStart={() => setDraggedCase(c)}
                          onDragEnd={() => {
                            setDraggedCase(null)
                            setHoverTarget(null)
                          }}
                          onClick={() => onOpenCase(c.id)}
                          className="group cursor-grab rounded-2xl border p-3 transition-all duration-150 hover:-translate-y-0.5 hover:border-[var(--brand-teal)] active:cursor-grabbing"
                          style={{
                            backgroundColor: 'var(--bg-surface-2)',
                            borderColor: c.isRemake || c.isUrgent ? 'var(--accent-coral)' : 'var(--border-hairline)',
                          }}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="inline-flex items-center gap-1">
                              {canAssign && <DotsSixVertical size={13} style={{ color: 'var(--ink-subtle)' }} />}
                              <bdi dir="ltr" className="font-mono-code text-[10px] font-bold" style={{ color: 'var(--brand-teal-ink)' }}>
                                {c.caseNumber}
                              </bdi>
                            </span>
                            <span className="flex items-center gap-1">
                              {c.isRemake && (
                                <span className="inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[9px] font-bold" style={{ backgroundColor: 'var(--bg-coral-tint)', color: 'var(--accent-coral-ink)' }}>
                                  <ArrowCounterClockwise size={10} /> Remake
                                </span>
                              )}
                              {c.isUrgent && <Lightning weight="fill" size={13} style={{ color: 'var(--accent-coral)' }} />}
                            </span>
                          </div>

                          <p className="mt-1 text-xs font-bold">{c.patientName}</p>
                          <p className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                            {c.doctorNameAr}
                          </p>
                          <p className="mt-1 text-[10px] font-medium" style={{ color: 'var(--ink-secondary)' }}>
                            {c.primaryServiceAr} · {c.totalUnits}u · {c.primaryShade}
                          </p>

                          {c.assignedTechnicianName && (
                            <p className="mt-1.5 inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[10px] font-semibold" style={{ backgroundColor: 'var(--bg-teal-tint)', color: 'var(--brand-teal-ink)' }}>
                              <UserCircle weight="duotone" size={12} />
                              {c.assignedTechnicianName}
                            </p>
                          )}

                          {c.isRemake && c.originalResponsibleTechnicianName && (
                            <p className="mt-1 flex items-center gap-1 text-[10px] font-semibold" style={{ color: 'var(--accent-coral-ink)' }}>
                              <Warning size={11} />
                              {lang === 'ar' ? `تنفيذ أصلي: ${c.originalResponsibleTechnicianName}` : `Original: ${c.originalResponsibleTechnicianName}`}
                            </p>
                          )}

                          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-1.5 text-[10px]">
                            <span className="font-num" style={{ color: 'var(--ink-muted)' }}>
                              {fmtDate(c.dueDateUtc)}
                            </span>
                            <div className="flex items-center gap-1">
                              {canAssign && (
                                <select
                                  aria-label={lang === 'ar' ? 'نقل المرحلة' : 'Move stage'}
                                  value={col.stage}
                                  onClick={(e) => e.stopPropagation()}
                                  onChange={(e) => {
                                    e.stopPropagation()
                                    moveStageMutation.mutate({ caseId: c.id, targetStage: Number(e.target.value) })
                                  }}
                                  className="rounded-lg border px-1.5 py-1 text-[10px] font-semibold outline-none xl:hidden"
                                  style={{ backgroundColor: 'var(--bg-surface-solid)', borderColor: 'var(--border-hairline)', color: 'var(--ink-primary)' }}
                                >
                                  {STAGE_COLUMNS.map((sc) => (
                                    <option key={sc.key} value={sc.stage}>
                                      {lang === 'ar' ? sc.ar : sc.en}
                                    </option>
                                  ))}
                                </select>
                              )}
                              <button
                                type="button"
                                disabled={completeStageMutation.isPending}
                                onClick={(e) => {
                                  e.stopPropagation()
                                  completeStageMutation.mutate(c)
                                }}
                                className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1 font-bold text-white transition hover:opacity-90"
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
                                    {lang === 'ar' ? 'إنهاء المرحلة' : 'Complete'}
                                  </>
                                )}
                              </button>
                            </div>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </SpotlightCard>
              </div>
            )
          })}
        </div>
      ) : (
        /* MODE 2: Technician Dispatch & Remake Tracking Drag-and-Drop Board */
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
          {/* Unassigned Queue Column */}
          {(() => {
            const unassigned = activeCases.filter((c) => !c.assignedTechnicianId && c.currentStageId)
            const isOver = hoverTarget === 'unassigned'
            return (
              <div
                onDragOver={(e) => {
                  e.preventDefault()
                  setHoverTarget('unassigned')
                }}
                onDragLeave={() => setHoverTarget(null)}
                onDrop={(e) => {
                  e.preventDefault()
                  setHoverTarget(null)
                  if (!draggedCase?.currentStageId) return
                  assignTechMutation.mutate({ caseId: draggedCase.id, stageId: draggedCase.currentStageId, technicianId: null })
                  setDraggedCase(null)
                }}
              >
                <SpotlightCard
                  interactive={false}
                  className="flex min-h-[420px] flex-col p-4"
                  style={{ borderColor: isOver ? '#FF5722' : undefined }}
                >
                  <div className="mb-3 flex items-center justify-between border-b pb-2.5" style={{ borderColor: 'var(--border-hairline)' }}>
                    <span className="text-xs font-bold">{lang === 'ar' ? 'حالات غير معيّنة لفني' : 'Unassigned Queue'}</span>
                    <span className="font-num rounded-full px-2 py-0.5 text-[11px] font-bold" style={{ backgroundColor: 'var(--bg-coral-tint)', color: 'var(--accent-coral-ink)' }}>
                      {unassigned.length}
                    </span>
                  </div>
                  <div className="space-y-2.5">
                    {unassigned.map((c) => (
                      <DispatchCaseCard
                        key={c.id}
                        c={c}
                        lang={lang}
                        technicians={technicians}
                        onQuickAssign={(techId) =>
                          c.currentStageId &&
                          assignTechMutation.mutate({ caseId: c.id, stageId: c.currentStageId, technicianId: techId })
                        }
                        onDragStart={() => setDraggedCase(c)}
                        onOpen={() => onOpenCase(c.id)}
                      />
                    ))}
                    {unassigned.length === 0 && (
                      <p className="py-10 text-center text-[11px]" style={{ color: 'var(--ink-subtle)' }}>
                        {lang === 'ar' ? 'كل الحالات النشطة معيّنة للفنيين.' : 'All active cases are assigned.'}
                      </p>
                    )}
                  </div>
                </SpotlightCard>
              </div>
            )
          })()}

          {/* Technician Columns (Drop Target per Technician!) */}
          {technicians.map((tech) => {
            const techCases = activeCases.filter((c) => c.assignedTechnicianId === tech.id)
            const isOver = hoverTarget === tech.id
            return (
              <div
                key={tech.id}
                onDragOver={(e) => {
                  e.preventDefault()
                  setHoverTarget(tech.id)
                }}
                onDragLeave={() => setHoverTarget(null)}
                onDrop={(e) => {
                  e.preventDefault()
                  setHoverTarget(null)
                  if (!draggedCase?.currentStageId) return
                  assignTechMutation.mutate({
                    caseId: draggedCase.id,
                    stageId: draggedCase.currentStageId,
                    technicianId: tech.id,
                  })
                  setDraggedCase(null)
                }}
              >
                <SpotlightCard
                  interactive={false}
                  className="flex min-h-[420px] flex-col p-4 transition-all"
                  style={{
                    borderColor: isOver ? '#76ABAE' : undefined,
                    boxShadow: isOver ? '0 0 0 2px rgba(118,171,174,0.45)' : undefined,
                  }}
                >
                  <div className="mb-3 space-y-1 border-b pb-3" style={{ borderColor: 'var(--border-hairline)' }}>
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate text-xs font-bold">{tech.fullName}</p>
                      <span className="font-num shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold" style={{ backgroundColor: 'var(--bg-teal-tint)', color: 'var(--brand-teal-ink)' }}>
                        {techCases.length} {lang === 'ar' ? 'نشط' : 'active'}
                      </span>
                    </div>
                    <p className="text-[10px]" style={{ color: 'var(--ink-muted)' }}>
                      {tech.specialtyLabel || tech.role}
                      {tech.allowedStagesCsv ? ` · ${tech.allowedStagesCsv}` : ''}
                    </p>
                    <div className="flex flex-wrap gap-1.5 text-[10px]">
                      <span className="rounded-md px-1.5 py-0.5 font-semibold" style={{ backgroundColor: 'var(--semantic-success-bg)', color: 'var(--semantic-success)' }}>
                        ✓ {tech.completedStagesCount} {lang === 'ar' ? 'مكتمل' : 'done'}
                      </span>
                      <span
                        className="rounded-md px-1.5 py-0.5 font-semibold"
                        style={{
                          backgroundColor: tech.remakesAttributedCount > 0 ? 'var(--bg-coral-tint)' : 'var(--bg-surface-2)',
                          color: tech.remakesAttributedCount > 0 ? 'var(--accent-coral-ink)' : 'var(--ink-muted)',
                        }}
                      >
                        Remakes: {tech.remakesAttributedCount}
                      </span>
                    </div>
                  </div>

                  <div className="flex-1 space-y-2.5">
                    {techCases.map((c) => (
                      <DispatchCaseCard
                        key={c.id}
                        c={c}
                        lang={lang}
                        technicians={technicians}
                        onQuickAssign={(techId) =>
                          c.currentStageId &&
                          assignTechMutation.mutate({ caseId: c.id, stageId: c.currentStageId, technicianId: techId })
                        }
                        onDragStart={() => setDraggedCase(c)}
                        onOpen={() => onOpenCase(c.id)}
                      />
                    ))}
                    <div
                      className="rounded-xl border border-dashed p-3 text-center text-[10px]"
                      style={{
                        borderColor: isOver ? '#76ABAE' : 'var(--border-hairline)',
                        color: isOver ? 'var(--brand-teal-ink)' : 'var(--ink-subtle)',
                      }}
                    >
                      {lang === 'ar' ? 'أفلت حالة هنا لتعيينها لهذا الفني' : 'Drop case here to assign'}
                    </div>
                  </div>
                </SpotlightCard>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

function DispatchCaseCard({
  c,
  lang,
  technicians,
  onQuickAssign,
  onDragStart,
  onOpen,
}: {
  c: CaseSummaryDto
  lang: Lang
  technicians: TechnicianSummaryDto[]
  onQuickAssign: (techId: string | null) => void
  onDragStart: () => void
  onOpen: () => void
}) {
  return (
    <div
      draggable
      onDragStart={onDragStart}
      onClick={onOpen}
      className="cursor-grab rounded-2xl border p-3 transition hover:-translate-y-0.5 hover:border-[var(--brand-teal)] active:cursor-grabbing"
      style={{
        backgroundColor: 'var(--bg-surface-2)',
        borderColor: c.isRemake ? 'var(--accent-coral)' : 'var(--border-hairline)',
      }}
    >
      <div className="flex items-center justify-between gap-1">
        <span className="inline-flex items-center gap-1">
          <DotsSixVertical size={13} style={{ color: 'var(--ink-subtle)' }} />
          <bdi dir="ltr" className="font-mono-code text-[10px] font-bold" style={{ color: 'var(--brand-teal-ink)' }}>
            {c.caseNumber}
          </bdi>
        </span>
        <span className="rounded-md px-1.5 py-0.5 text-[9px] font-bold" style={{ backgroundColor: 'var(--bg-surface-solid)' }}>
          {c.currentStage ? (lang === 'ar' ? STAGE_META[c.currentStage]?.ar : STAGE_META[c.currentStage]?.en) : '—'}
        </span>
      </div>
      <p className="mt-1 text-xs font-bold">{c.patientName}</p>
      <p className="text-[10px]" style={{ color: 'var(--ink-muted)' }}>
        {c.primaryServiceAr} ({c.totalUnits}u · {c.primaryShade})
      </p>
      {c.isRemake && (
        <p className="mt-1 text-[10px] font-bold" style={{ color: 'var(--accent-coral-ink)' }}>
          {lang === 'ar'
            ? `⚡ Remake — الفني الأصلي: ${c.originalResponsibleTechnicianName ?? 'غير محدد'}`
            : `⚡ Remake — Original: ${c.originalResponsibleTechnicianName ?? 'N/A'}`}
        </p>
      )}
      {technicians.length > 0 && (
        <div className="mt-2 pt-2 border-t" style={{ borderColor: 'var(--border-hairline)' }} onClick={(e) => e.stopPropagation()}>
          <select
            aria-label={lang === 'ar' ? 'توجيه سريع لفني' : 'Quick assign technician'}
            value={c.assignedTechnicianId ?? ''}
            onChange={(e) => onQuickAssign(e.target.value || null)}
            className="w-full rounded-lg border px-2 py-1 text-[10px] font-bold outline-none"
            style={{ backgroundColor: 'var(--bg-surface-solid)', borderColor: 'var(--border-hairline)' }}
          >
            <option value="">{lang === 'ar' ? '— غير معيّن (قائمة الانتظار) —' : '— Unassigned —'}</option>
            {technicians.map((t) => (
              <option key={t.id} value={t.id}>
                {t.fullName}
              </option>
            ))}
          </select>
        </div>
      )}
    </div>
  )
}
