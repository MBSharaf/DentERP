import {
  ArrowCounterClockwise,
  CheckCircle,
  DotsSixVertical,
  HandGrabbing,
  Kanban,
  Lightning,
  PencilSimple,
  Trash,
  Truck,
  UserCircle,
  UsersThree,
  Warning,
} from '../components/icons'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { authedJson } from '../api/client'
import { CaseStatus, ProductionStage, STAGE_META, StageStatus, fmtDate, pickLang } from '../api/enums'
import { CardGridSkeleton } from '../components/Skeleton'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { Modal } from '../components/ui/Modal'
import { useAuth } from '../context/useAuth'
import type { Lang } from '../i18n/translations'
import { pressable } from '../lib/pressable'
import { useOnValueChange } from '../hooks/useOnValueChange'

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
  currentStageCode?: string | null
  currentStageNameAr?: string | null
  currentStageNameEn?: string | null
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
  onEditCase?: (caseId: string) => void
}

interface LabProductionStageDto {
  id: string
  code: string
  nameAr: string
  nameEn: string
  nameFr?: string | null
  colorHex: string
  sortOrder: number
  mappedLegacyStage: number
  isBuiltIn: boolean
  isActive: boolean
}

interface StageColumnDef {
  key: string
  code: string
  stage: number
  ar: string
  en: string
  fr?: string | null
  color: string
}

const DEFAULT_STAGE_COLUMNS: StageColumnDef[] = [
  { key: 'design', code: 'design', stage: ProductionStage.Design, ar: 'التصميم CAD', en: 'CAD Design', color: '#76ABAE' },
  { key: 'milling', code: 'milling', stage: ProductionStage.Milling, ar: 'التفريز CAM', en: 'CAM Milling', color: '#4E8C90' },
  { key: 'layering', code: 'layering', stage: ProductionStage.Layering, ar: 'الطبقات / البورسلين', en: 'Layering', color: '#3A7578' },
  { key: 'glazing', code: 'glazing', stage: ProductionStage.Glazing, ar: 'الجليز', en: 'Glazing', color: '#303841' },
  { key: 'qc', code: 'qc', stage: ProductionStage.QC, ar: 'الجودة QC', en: 'Quality QC', color: '#FF5722' },
]

const READY_COLUMN: StageColumnDef = {
  key: 'ready',
  code: 'ready',
  stage: 99,
  ar: 'جاهز للتسليم',
  en: 'Ready',
  fr: 'Prêt',
  color: '#15803D',
}

function resolveCaseStageCode(c: CaseSummaryDto): string {
  if (c.status === CaseStatus.ReadyForDelivery) return 'ready'
  if (c.currentStageCode && c.currentStageCode.trim()) return c.currentStageCode.trim().toLowerCase()
  const legacy = c.currentStage ?? ProductionStage.Design
  return STAGE_META[legacy]?.code?.toLowerCase() ?? 'design'
}

interface PointerDragState {
  caseItem: CaseSummaryDto
  kind: 'stages' | 'dispatch'
  x: number
  y: number
  activeTarget: string | null
}

/** Stops text from being selected while a card is dragged with the pointer. */
function setPageTextSelection(enabled: boolean) {
  document.body.style.userSelect = enabled ? '' : 'none'
}

export function ProductionBoardView({ lang, initialMode = 'stages', onOpenCase, onEditCase }: ProductionBoardViewProps) {
  const queryClient = useQueryClient()
  const { user } = useAuth()
  const isOwnerOrManager = user?.role === 'LabOwner' || user?.role === 'LabManager'
  const canAssign =
    isOwnerOrManager ||
    user?.role === 'Supervisor' ||
    Boolean(user?.permissions?.canAssignTechnicians)
  const canEditCase = isOwnerOrManager || Boolean(user?.permissions?.canEditCases)
  const canDeleteCase = isOwnerOrManager || Boolean(user?.permissions?.canDeleteCases)
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; caseNumber: string; patientName: string } | null>(null)

  const [mode, setMode] = useState<'stages' | 'dispatch'>(canAssign ? initialMode : 'stages')
  const [mobileFilterCol, setMobileFilterCol] = useState<string>('all')
  const [draggedCase, setDraggedCase] = useState<CaseSummaryDto | null>(null)
  const [hoverTarget, setHoverTarget] = useState<string | null>(null)
  const [pointerDrag, setPointerDrag] = useState<PointerDragState | null>(null)
  const pointerDragRef = useRef<PointerDragState | null>(null)
  const [toast, setToast] = useState<string | null>(null)

  useOnValueChange(`${initialMode}|${canAssign}`, () => {
    setMode(canAssign ? initialMode : 'stages')
    setMobileFilterCol('all')
  })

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

  const labStagesQuery = useQuery({
    queryKey: ['lab-production-stages'],
    queryFn: () => authedJson<LabProductionStageDto[]>('/api/v1/cases/lab-stages'),
    staleTime: 60_000,
  })

  const stageColumns = useMemo<StageColumnDef[]>(() => {
    const base =
      labStagesQuery.data && labStagesQuery.data.length > 0
        ? labStagesQuery.data.map((s) => ({
            key: s.code.toLowerCase(),
            code: s.code.toLowerCase(),
            stage: s.mappedLegacyStage,
            ar: s.nameAr,
            en: s.nameEn,
            fr: s.nameFr,
            color: s.colorHex || '#3A7578',
          }))
        : DEFAULT_STAGE_COLUMNS
    return [...base, READY_COLUMN]
  }, [labStagesQuery.data])

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['cases'] })
    void queryClient.invalidateQueries({ queryKey: ['technicians'] })
    void queryClient.invalidateQueries({ queryKey: ['dashboard-executive'] })
    void queryClient.invalidateQueries({ queryKey: ['dashboard-live-techs'] })
    void queryClient.invalidateQueries({ queryKey: ['dashboard-live-cases'] })
  }

  const moveStageMutation = useMutation({
    mutationFn: ({ caseId, targetStage, targetStageCode }: { caseId: string; targetStage: number; targetStageCode: string }) =>
      authedJson(`/api/v1/cases/${caseId}/move-stage`, {
        method: 'PATCH',
        body: JSON.stringify({ targetStage, targetStageCode }),
      }),
    // Optimistic UI: move the case card into the target Kanban column immediately at 0ms
    onMutate: async (vars) => {
      await queryClient.cancelQueries({ queryKey: ['cases', 'kanban'] })
      const prev = queryClient.getQueryData<{ items: CaseSummaryDto[] }>(['cases', 'kanban'])
      const col = stageColumns.find((c) => c.code === vars.targetStageCode)
      if (prev) {
        queryClient.setQueryData<{ items: CaseSummaryDto[] }>(['cases', 'kanban'], {
          ...prev,
          items: prev.items.map((c) =>
            c.id === vars.caseId
              ? {
                  ...c,
                  currentStage: vars.targetStageCode === 'ready' ? c.currentStage : vars.targetStage,
                  currentStageCode: vars.targetStageCode === 'ready' ? c.currentStageCode : vars.targetStageCode,
                  currentStageNameAr: col && vars.targetStageCode !== 'ready' ? col.ar : c.currentStageNameAr,
                  currentStageNameEn: col && vars.targetStageCode !== 'ready' ? col.en : c.currentStageNameEn,
                  status: vars.targetStageCode === 'ready' ? CaseStatus.ReadyForDelivery : CaseStatus.InProduction,
                }
              : c,
          ),
        })
      }
      return { prev }
    },
    onSuccess: (_, vars) => {
      const col = stageColumns.find((c) => c.code === vars.targetStageCode)
      showToast(
        lang === 'ar'
          ? `تم نقل الحالة إلى مرحلة «${col?.ar ?? vars.targetStageCode}» وحفظها بنجاح ✓`
          : `Moved case to ${col?.en ?? vars.targetStageCode} ✓`,
      )
    },
    onError: (e, _vars, ctx) => {
      if (ctx?.prev) queryClient.setQueryData(['cases', 'kanban'], ctx.prev)
      showToast(e instanceof Error ? e.message : 'Move failed')
    },
    onSettled: () => invalidate(),
  })

  const assignTechMutation = useMutation({
    mutationFn: ({ caseId, stageId, technicianId }: { caseId: string; stageId: string; technicianId: string | null }) =>
      authedJson(`/api/v1/cases/${caseId}/stages/${stageId}/assign`, {
        method: 'PATCH',
        body: JSON.stringify({ technicianId }),
      }),
    // Optimistic UI: reassign case to technician column at 0ms, rollback on failure
    onMutate: async (vars) => {
      await queryClient.cancelQueries({ queryKey: ['cases', 'kanban'] })
      const prev = queryClient.getQueryData<{ items: CaseSummaryDto[] }>(['cases', 'kanban'])
      const tech = (techsQuery.data ?? []).find((t) => t.id === vars.technicianId)
      if (prev) {
        queryClient.setQueryData<{ items: CaseSummaryDto[] }>(['cases', 'kanban'], {
          ...prev,
          items: prev.items.map((c) =>
            c.id === vars.caseId
              ? {
                  ...c,
                  assignedTechnicianId: vars.technicianId,
                  assignedTechnicianName: tech?.fullName ?? null,
                }
              : c,
          ),
        })
      }
      return { prev }
    },
    onSuccess: (_, vars) => {
      const tech = (techsQuery.data ?? []).find((t) => t.id === vars.technicianId)
      showToast(
        lang === 'ar'
          ? `تم تعيين الحالة بنجاح للفني: ${tech?.fullName ?? 'قائمة الانتظار'} ✓`
          : `Assigned case to ${tech?.fullName ?? 'Unassigned'} ✓`,
      )
    },
    onError: (e, _vars, ctx) => {
      if (ctx?.prev) queryClient.setQueryData(['cases', 'kanban'], ctx.prev)
      showToast(e instanceof Error ? e.message : 'Assignment failed')
    },
    onSettled: () => invalidate(),
  })

  const deleteCaseMutation = useMutation({
    mutationFn: (caseId: string) => authedJson(`/api/v1/cases/${caseId}`, { method: 'DELETE' }),
    onSuccess: () => {
      const num = deleteTarget?.caseNumber ?? ''
      setDeleteTarget(null)
      invalidate()
      showToast(lang === 'ar' ? `تم حذف الحالة ${num} بنجاح ✓` : `Case ${num} deleted ✓`)
    },
    onError: (e) => {
      setDeleteTarget(null)
      showToast(e instanceof Error ? e.message : 'Delete failed')
    },
  })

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
      showToast(lang === 'ar' ? 'تم تسجيل إنهاء المرحلة بنجاح ✓' : 'Stage marked completed ✓')
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Action failed'),
  })

  // Unified Touch + Mouse Pointer Drag & Drop (works seamlessly on Mobile Android/iOS AND Desktop!)
  const startPointerDrag = (e: React.PointerEvent, caseItem: CaseSummaryDto, kind: 'stages' | 'dispatch') => {
    if (!canAssign) return
    e.preventDefault()
    e.stopPropagation()

    const initial: PointerDragState = {
      caseItem,
      kind,
      x: e.clientX,
      y: e.clientY,
      activeTarget: null,
    }
    pointerDragRef.current = initial
    setPointerDrag(initial)
    setPageTextSelection(false)

    const attr = kind === 'stages' ? 'data-drop-stage' : 'data-drop-tech'

    const resolveTarget = (clientX: number, clientY: number): string | null => {
      const els = document.elementsFromPoint(clientX, clientY)
      for (const el of els) {
        const hit = el.closest(`[${attr}]`)
        if (hit) return hit.getAttribute(attr)
      }
      return null
    }

    const onMove = (ev: PointerEvent) => {
      ev.preventDefault()
      const target = resolveTarget(ev.clientX, ev.clientY)
      const next: PointerDragState = {
        caseItem,
        kind,
        x: ev.clientX,
        y: ev.clientY,
        activeTarget: target,
      }
      pointerDragRef.current = next
      setPointerDrag(next)
      setHoverTarget(target)

      // Gentle vertical edge auto-scroll when dragging near top/bottom on mobile
      if (ev.clientY < 80) window.scrollBy(0, -10)
      else if (ev.clientY > window.innerHeight - 90) window.scrollBy(0, 10)
    }

    const onEnd = () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onEnd)
      window.removeEventListener('pointercancel', onEnd)
      setPageTextSelection(true)

      const finalState = pointerDragRef.current
      pointerDragRef.current = null
      setPointerDrag(null)
      setHoverTarget(null)

      if (!finalState?.activeTarget) return
      if (finalState.kind === 'stages') {
        const targetCol = stageColumns.find((c) => c.code === finalState.activeTarget)
        if (targetCol) {
          moveStageMutation.mutate({ caseId: finalState.caseItem.id, targetStage: targetCol.stage, targetStageCode: targetCol.code })
        }
      } else if (finalState.caseItem.currentStageId) {
        const techId = finalState.activeTarget === 'unassigned' ? null : finalState.activeTarget
        if (techId !== (finalState.caseItem.assignedTechnicianId ?? null)) {
          assignTechMutation.mutate({
            caseId: finalState.caseItem.id,
            stageId: finalState.caseItem.currentStageId,
            technicianId: techId,
          })
        }
      }
    }

    window.addEventListener('pointermove', onMove, { passive: false })
    window.addEventListener('pointerup', onEnd)
    window.addEventListener('pointercancel', onEnd)
  }

  const activeCases = (casesQuery.data?.items ?? []).filter(
    (c) =>
      c.status === CaseStatus.Received ||
      c.status === CaseStatus.InProduction ||
      c.status === CaseStatus.ReadyForDelivery ||
      c.status === CaseStatus.Remake,
  )

  const technicians = techsQuery.data ?? []
  const unassignedCases = activeCases.filter((c) => !c.assignedTechnicianId && c.currentStageId)

  return (
    <div className="space-y-3.5">
      {toast && (
        <div
          className="rounded-2xl border px-4 py-2.5 text-xs font-semibold"
          style={{ backgroundColor: 'var(--bg-teal-tint)', borderColor: 'var(--brand-teal)', color: 'var(--brand-teal-ink)' }}
        >
          {toast}
        </div>
      )}

      {/* Mode Switcher */}
      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <div className="grid grid-cols-1 gap-2 sm:flex sm:flex-wrap">
          <button
            type="button"
            onClick={() => {
              setMode('stages')
              setMobileFilterCol('all')
            }}
            className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-2xl px-4 py-2.5 text-xs font-bold transition"
            style={{
              background: mode === 'stages' ? 'var(--nav-active-bg)' : 'var(--bg-surface-1)',
              color: mode === 'stages' ? 'var(--nav-active-fg)' : 'var(--ink-secondary)',
            }}
          >
            <Kanban size={16} />
            {lang === 'ar' ? 'خط المراحل (سحب وإفلات)' : 'Production Stages'}
          </button>

          {canAssign && (
            <button
              type="button"
              onClick={() => {
                setMode('dispatch')
                setMobileFilterCol('all')
              }}
              className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-2xl px-4 py-2.5 text-xs font-bold transition"
              style={{
                background: mode === 'dispatch' ? 'var(--nav-active-bg)' : 'var(--bg-surface-1)',
                color: mode === 'dispatch' ? 'var(--nav-active-fg)' : 'var(--ink-secondary)',
              }}
            >
              <UsersThree size={16} />
              {lang === 'ar' ? 'توزيع الحالات والـ Remake على الفنيين' : 'Technician Dispatch & Remakes'}
            </button>
          )}
        </div>

        <span className="inline-flex items-center gap-1.5 text-[11px] font-medium" style={{ color: 'var(--ink-muted)' }}>
          <HandGrabbing size={15} style={{ color: 'var(--brand-teal-ink)' }} className="shrink-0" />
          {mode === 'stages'
            ? lang === 'ar'
              ? 'اسحب الحالة من مقبض (⋮⋮) وأفلتها فوق أي مرحلة بالأعلى أو في العمود (يعمل باللمس والماوس)'
              : 'Grab the (⋮⋮) handle and drop onto any stage pill or column (Touch & Mouse)'
            : lang === 'ar'
              ? 'اسحب أي حالة من مقبض (⋮⋮) وأفلتها فوق اسم الفني بالأعلى أو داخل عموده (يعمل على الموبايل والكمبيوتر)'
              : 'Grab (⋮⋮) handle and drop onto any technician pill at the top or column (Touch & Mouse)'}
        </span>
      </div>

      {/* STICKY TOUCH DROP-TARGET & QUICK FILTER BAR (Makes mobile 1-thumb Drag & Drop effortless!) */}
      {canAssign && (
        <div
          className="sticky top-2 z-20 rounded-2xl border p-2 shadow-sm"
          style={{
            backgroundColor: 'var(--bg-surface-solid)',
            borderColor: pointerDrag ? 'var(--brand-teal)' : 'var(--border-hairline)',
          }}
        >
          {pointerDrag && (
            <p className="mb-1.5 px-1 text-[10px] font-bold" style={{ color: 'var(--brand-teal-ink)' }}>
              {mode === 'stages'
                ? lang === 'ar'
                  ? `↓ أفلت «${pointerDrag.caseItem.caseNumber}» فوق المرحلة المطلوبة:`
                  : `↓ Drop ${pointerDrag.caseItem.caseNumber} onto a stage:`
                : lang === 'ar'
                  ? `↓ أفلت «${pointerDrag.caseItem.caseNumber}» فوق الفني المطلوب تعيينه:`
                  : `↓ Drop ${pointerDrag.caseItem.caseNumber} onto a technician:`}
            </p>
          )}

          {mode === 'stages' ? (
            <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
              {!pointerDrag && (
                <button
                  type="button"
                  onClick={() => setMobileFilterCol('all')}
                  className="shrink-0 cursor-pointer rounded-xl border px-2.5 py-1.5 text-[11px] font-bold xl:hidden"
                  style={{
                    backgroundColor: mobileFilterCol === 'all' ? 'var(--brand-teal-solid)' : 'var(--bg-surface-2)',
                    borderColor: mobileFilterCol === 'all' ? 'var(--brand-teal)' : 'var(--border-hairline)',
                    color: mobileFilterCol === 'all' ? '#fff' : 'var(--ink-secondary)',
                  }}
                >
                  {lang === 'ar' ? `الكل (${activeCases.length})` : `All (${activeCases.length})`}
                </button>
              )}
              {stageColumns.map((col) => {
                const count = activeCases.filter((c) => resolveCaseStageCode(c) === col.code).length
                const isHit = hoverTarget === col.code
                const isSelected = mobileFilterCol === col.key
                return (
                  <button
                    key={col.key}
                    type="button"
                    data-drop-stage={col.code}
                    onClick={() => setMobileFilterCol((prev) => (prev === col.key ? 'all' : col.key))}
                    className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border px-3 py-1.5 text-[11px] font-bold transition-all"
                    style={{
                      backgroundColor: isHit
                        ? col.color
                        : isSelected
                          ? 'var(--bg-teal-tint)'
                          : 'var(--bg-surface-2)',
                      borderColor: isHit || isSelected ? col.color : 'var(--border-hairline)',
                      color: isHit ? '#ffffff' : 'var(--ink-primary)',
                      transform: isHit ? 'scale(1.06)' : undefined,
                    }}
                  >
                    <span className="h-2 w-2 rounded-full" style={{ backgroundColor: isHit ? '#fff' : col.color }} />
                    <span>{pickLang(lang, col.ar, col.en, col.fr ?? col.en)}</span>
                    <span className="font-num rounded-full bg-black/10 px-1.5 text-[10px]">{count}</span>
                  </button>
                )
              })}
            </div>
          ) : (
            <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
              {!pointerDrag && (
                <button
                  type="button"
                  onClick={() => setMobileFilterCol('all')}
                  className="shrink-0 cursor-pointer rounded-xl border px-2.5 py-1.5 text-[11px] font-bold md:hidden"
                  style={{
                    backgroundColor: mobileFilterCol === 'all' ? 'var(--brand-teal-solid)' : 'var(--bg-surface-2)',
                    borderColor: mobileFilterCol === 'all' ? 'var(--brand-teal)' : 'var(--border-hairline)',
                    color: mobileFilterCol === 'all' ? '#fff' : 'var(--ink-secondary)',
                  }}
                >
                  {lang === 'ar' ? 'الكل' : 'All'}
                </button>
              )}
              <button
                type="button"
                data-drop-tech="unassigned"
                onClick={() => setMobileFilterCol((prev) => (prev === 'unassigned' ? 'all' : 'unassigned'))}
                className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border px-3 py-1.5 text-[11px] font-bold transition-all"
                style={{
                  backgroundColor:
                    hoverTarget === 'unassigned'
                      ? '#FF5722'
                      : mobileFilterCol === 'unassigned'
                        ? 'var(--bg-coral-tint)'
                        : 'var(--bg-surface-2)',
                  borderColor:
                    hoverTarget === 'unassigned' || mobileFilterCol === 'unassigned'
                      ? '#FF5722'
                      : 'var(--border-hairline)',
                  color: hoverTarget === 'unassigned' ? '#fff' : 'var(--accent-coral-ink)',
                  transform: hoverTarget === 'unassigned' ? 'scale(1.06)' : undefined,
                }}
              >
                <span>{lang === 'ar' ? 'انتظار غير معيّن' : 'Unassigned'}</span>
                <span className="font-num rounded-full bg-black/10 px-1.5 text-[10px]">{unassignedCases.length}</span>
              </button>
              {technicians.map((tech) => {
                const count = activeCases.filter((c) => c.assignedTechnicianId === tech.id).length
                const isHit = hoverTarget === tech.id
                const isSelected = mobileFilterCol === tech.id
                return (
                  <button
                    key={tech.id}
                    type="button"
                    data-drop-tech={tech.id}
                    onClick={() => setMobileFilterCol((prev) => (prev === tech.id ? 'all' : tech.id))}
                    className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border px-3 py-1.5 text-[11px] font-bold transition-all"
                    style={{
                      backgroundColor: isHit
                        ? '#3A7578'
                        : isSelected
                          ? 'var(--bg-teal-tint)'
                          : 'var(--bg-surface-2)',
                      borderColor: isHit || isSelected ? '#3A7578' : 'var(--border-hairline)',
                      color: isHit ? '#ffffff' : 'var(--ink-primary)',
                      transform: isHit ? 'scale(1.06)' : undefined,
                    }}
                  >
                    <UserCircle size={14} style={{ color: isHit ? '#fff' : 'var(--brand-teal-ink)' }} />
                    <span>{tech.fullName}</span>
                    <span className="font-num rounded-full bg-black/10 px-1.5 text-[10px]">{count}</span>
                  </button>
                )
              })}
            </div>
          )}
        </div>
      )}

      {/* MODE 1: Stage-to-Stage Drag & Drop Kanban */}
      {casesQuery.isLoading ? (
        <CardGridSkeleton count={6} colsClass="grid-cols-1 md:grid-cols-2 xl:grid-cols-3" />
      ) : mode === 'stages' ? (
        <div
          className={
            stageColumns.length > 6
              ? 'grid grid-cols-1 gap-3 md:grid-cols-2 xl:flex xl:overflow-x-auto xl:pb-2'
              : 'grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6'
          }
        >
          {stageColumns.filter((col) => mobileFilterCol === 'all' || mobileFilterCol === col.key).map((col) => {
            const items = activeCases.filter((c) => resolveCaseStageCode(c) === col.code)
            const isOver = hoverTarget === col.code

            return (
              <div
                key={col.key}
                data-drop-stage={col.code}
                className={stageColumns.length > 6 ? 'xl:w-[260px] xl:shrink-0' : undefined}
                onDragOver={(e) => {
                  if (!canAssign) return
                  e.preventDefault()
                  setHoverTarget(col.code)
                }}
                onDragLeave={() => setHoverTarget(null)}
                onDrop={(e) => {
                  e.preventDefault()
                  setHoverTarget(null)
                  if (!canAssign || !draggedCase) return
                  moveStageMutation.mutate({ caseId: draggedCase.id, targetStage: col.stage, targetStageCode: col.code })
                  setDraggedCase(null)
                }}
              >
                <Card
                  className="flex min-h-[180px] xl:min-h-[380px] flex-col p-3.5 transition-all"
                  style={{
                    borderColor: isOver ? col.color : undefined,
                    boxShadow: isOver ? `0 0 0 2px ${col.color}66` : undefined,
                  }}
                >
                  <div className="mb-3 flex items-center justify-between border-b pb-2.5" style={{ borderColor: 'var(--border-hairline)' }}>
                    <span className="flex items-center gap-2 text-xs font-bold">
                      <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: col.color }} />
                      {pickLang(lang, col.ar, col.en, col.fr ?? col.en)}
                    </span>
                    <span className="font-num rounded-full px-2 py-0.5 text-[11px] font-bold" style={{ backgroundColor: 'var(--bg-surface-2)' }}>
                      {items.length}
                    </span>
                  </div>

                  <div className="flex-1 space-y-2.5">
                    {items.length === 0 ? (
                      <div
                        className="flex h-20 items-center justify-center rounded-2xl border border-dashed text-[11px]"
                        style={{ borderColor: isOver ? col.color : 'var(--border-hairline)', color: 'var(--ink-subtle)' }}
                      >
                        {isOver ? (lang === 'ar' ? 'أفلت الحالة هنا' : 'Drop here') : lang === 'ar' ? 'لا توجد حالات — اسحب هنا' : 'Drop case here'}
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
                          {...pressable(() => onOpenCase(c.id))}
                          className={`group rounded-2xl border p-3 transition-all duration-150 hover:border-[var(--brand-teal)] ${
                            pointerDrag?.caseItem.id === c.id ? 'opacity-40' : ''
                          }`}
                          style={{
                            backgroundColor: 'var(--bg-surface-2)',
                            borderColor: c.isRemake || c.isUrgent ? 'var(--accent-coral)' : 'var(--border-hairline)',
                          }}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="inline-flex items-center gap-1.5">
                              {canAssign && (
                                <button
                                  type="button"
                                  aria-label={lang === 'ar' ? 'اسحب لنقل الحالة' : 'Drag case'}
                                  onClick={(e) => e.stopPropagation()}
                                  onPointerDown={(e) => startPointerDrag(e, c, 'stages')}
                                  className="inline-flex cursor-grab touch-none items-center gap-0.5 rounded-lg border px-1.5 py-1 text-[10px] font-bold active:cursor-grabbing"
                                  style={{
                                    backgroundColor: 'var(--bg-surface-solid)',
                                    borderColor: 'var(--border-strong)',
                                    color: 'var(--brand-teal-ink)',
                                  }}
                                >
                                  <DotsSixVertical size={14} />
                                  <span className="xl:hidden">{lang === 'ar' ? 'سحب' : 'Drag'}</span>
                                </button>
                              )}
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
                              {c.isUrgent && <Lightning size={13} style={{ color: 'var(--accent-coral)' }} />}
                            </span>
                          </div>

                          <p className="mt-1.5 text-xs font-bold">{c.patientName}</p>
                          <p className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                            {c.doctorNameAr}
                          </p>
                          <p className="mt-1 text-[10px] font-medium" style={{ color: 'var(--ink-secondary)' }}>
                            {c.primaryServiceAr} · {c.totalUnits}u · {c.primaryShade}
                          </p>

                          {c.assignedTechnicianName && (
                            <p className="mt-1.5 inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[10px] font-semibold" style={{ backgroundColor: 'var(--bg-teal-tint)', color: 'var(--brand-teal-ink)' }}>
                              <UserCircle size={12} />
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
                              {canEditCase && onEditCase && (
                                <button
                                  type="button"
                                  title={pickLang(lang, 'تعديل الحالة', 'Edit case', 'Modifier')}
                                  onClick={(e) => {
                                    e.stopPropagation()
                                    onEditCase(c.id)
                                  }}
                                  className="btn-surface flex h-6 w-6 cursor-pointer items-center justify-center rounded-md"
                                  style={{ color: 'var(--brand-teal-ink)' }}
                                >
                                  <PencilSimple size={11} />
                                </button>
                              )}
                              {canDeleteCase && (
                                <button
                                  type="button"
                                  title={pickLang(lang, 'حذف الحالة', 'Delete case', 'Supprimer')}
                                  onClick={(e) => {
                                    e.stopPropagation()
                                    setDeleteTarget({ id: c.id, caseNumber: c.caseNumber, patientName: c.patientName })
                                  }}
                                  className="btn-surface flex h-6 w-6 cursor-pointer items-center justify-center rounded-md"
                                  style={{ color: 'var(--accent-coral-ink)' }}
                                >
                                  <Trash size={11} />
                                </button>
                              )}
                              {canAssign && (
                                <select
                                  aria-label={lang === 'ar' ? 'نقل المرحلة' : 'Move stage'}
                                  value={col.code}
                                  onClick={(e) => e.stopPropagation()}
                                  onChange={(e) => {
                                    e.stopPropagation()
                                    const nextCol = stageColumns.find((sc) => sc.code === e.target.value)
                                    if (nextCol) {
                                      moveStageMutation.mutate({ caseId: c.id, targetStage: nextCol.stage, targetStageCode: nextCol.code })
                                    }
                                  }}
                                  className="rounded-lg border px-1.5 py-1 text-[10px] font-semibold xl:hidden"
                                  style={{ backgroundColor: 'var(--bg-surface-solid)', borderColor: 'var(--border-hairline)', color: 'var(--ink-primary)' }}
                                >
                                  {stageColumns.map((sc) => (
                                    <option key={sc.key} value={sc.code}>
                                      {pickLang(lang, sc.ar, sc.en, sc.fr ?? sc.en)}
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
                                    <Truck size={11} />
                                    {lang === 'ar' ? 'تسليم' : 'Deliver'}
                                  </>
                                ) : (
                                  <>
                                    <CheckCircle size={11} />
                                    {lang === 'ar' ? 'إنهاء' : 'Done'}
                                  </>
                                )}
                              </button>
                            </div>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </Card>
              </div>
            )
          })}
        </div>
      ) : (
        /* MODE 2: Technician Dispatch & Remake Tracking Drag-and-Drop Board (Mobile-Optimized + Touch Drag & Drop!) */
        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 xl:grid-cols-4">
          {/* Unassigned Queue Column */}
          {(mobileFilterCol === 'all' || mobileFilterCol === 'unassigned') && (() => {
            const isOver = hoverTarget === 'unassigned'
            return (
              <div
                data-drop-tech="unassigned"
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
                <Card
                  className="flex min-h-[180px] md:min-h-[380px] flex-col p-3.5 sm:p-4"
                  style={{
                    borderColor: isOver ? '#FF5722' : undefined,
                    boxShadow: isOver ? '0 0 0 2px rgba(255,87,34,0.45)' : undefined,
                  }}
                >
                  <div className="mb-3 flex items-center justify-between border-b pb-2.5" style={{ borderColor: 'var(--border-hairline)' }}>
                    <span className="text-xs font-bold">{lang === 'ar' ? 'حالات غير معيّنة لفني' : 'Unassigned Queue'}</span>
                    <span className="font-num rounded-full px-2 py-0.5 text-[11px] font-bold" style={{ backgroundColor: 'var(--bg-coral-tint)', color: 'var(--accent-coral-ink)' }}>
                      {unassignedCases.length}
                    </span>
                  </div>
                  <div className="space-y-2.5">
                    {unassignedCases.map((c) => (
                      <DispatchCaseCard
                        key={c.id}
                        c={c}
                        lang={lang}
                        technicians={technicians}
                        isDragging={pointerDrag?.caseItem.id === c.id}
                        onQuickAssign={(techId) =>
                          c.currentStageId &&
                          assignTechMutation.mutate({ caseId: c.id, stageId: c.currentStageId, technicianId: techId })
                        }
                        onDragStart={() => setDraggedCase(c)}
                        onPointerDragStart={(e) => startPointerDrag(e, c, 'dispatch')}
                        onOpen={() => onOpenCase(c.id)}
                      />
                    ))}
                    {unassignedCases.length === 0 && (
                      <p className="py-6 text-center text-[11px]" style={{ color: 'var(--ink-subtle)' }}>
                        {lang === 'ar' ? 'كل الحالات النشطة معيّنة للفنيين ✓' : 'All active cases are assigned ✓'}
                      </p>
                    )}
                  </div>
                </Card>
              </div>
            )
          })()}

          {/* Technician Columns (Drop Target per Technician!) */}
          {technicians
            .filter((tech) => mobileFilterCol === 'all' || mobileFilterCol === tech.id)
            .map((tech) => {
              const techCases = activeCases.filter((c) => c.assignedTechnicianId === tech.id)
              const isOver = hoverTarget === tech.id
              return (
                <div
                  key={tech.id}
                  data-drop-tech={tech.id}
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
                  <Card
                    className="flex min-h-[160px] md:min-h-[380px] flex-col p-3.5 sm:p-4 transition-all"
                    style={{
                      borderColor: isOver ? '#76ABAE' : undefined,
                      boxShadow: isOver ? '0 0 0 2px rgba(118,171,174,0.55)' : undefined,
                    }}
                  >
                    <div className="mb-3 space-y-1 border-b pb-2.5" style={{ borderColor: 'var(--border-hairline)' }}>
                      <div className="flex items-center justify-between gap-2">
                        <p className="truncate text-xs font-bold">{tech.fullName}</p>
                        <span className="font-num shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold" style={{ backgroundColor: 'var(--bg-teal-tint)', color: 'var(--brand-teal-ink)' }}>
                          {techCases.length} {lang === 'ar' ? 'نشط' : 'active'}
                        </span>
                      </div>
                      <p className="truncate text-[10px]" style={{ color: 'var(--ink-muted)' }}>
                        {tech.specialtyLabel || tech.role}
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
                          isDragging={pointerDrag?.caseItem.id === c.id}
                          onQuickAssign={(techId) =>
                            c.currentStageId &&
                            assignTechMutation.mutate({ caseId: c.id, stageId: c.currentStageId, technicianId: techId })
                          }
                          onDragStart={() => setDraggedCase(c)}
                          onPointerDragStart={(e) => startPointerDrag(e, c, 'dispatch')}
                          onOpen={() => onOpenCase(c.id)}
                        />
                      ))}
                      <div
                        className="rounded-xl border border-dashed p-2.5 text-center text-[10px]"
                        style={{
                          borderColor: isOver ? '#76ABAE' : 'var(--border-hairline)',
                          color: isOver ? 'var(--brand-teal-ink)' : 'var(--ink-subtle)',
                        }}
                      >
                        {lang === 'ar' ? 'أفلت حالة هنا لتعيينها لهذا الفني' : 'Drop case here to assign'}
                      </div>
                    </div>
                  </Card>
                </div>
              )
            })}
        </div>
      )}

      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        dismissible={!deleteCaseMutation.isPending}
        size="sm"
        title={pickLang(lang, 'تأكيد حذف الحالة', 'Confirm Case Deletion', 'Confirmer la suppression')}
        footer={
          <>
            <Button onClick={() => setDeleteTarget(null)}>{pickLang(lang, 'إلغاء', 'Cancel', 'Annuler')}</Button>
            <Button
              variant="danger"
              loading={deleteCaseMutation.isPending}
              onClick={() => deleteTarget && deleteCaseMutation.mutate(deleteTarget.id)}
            >
              {pickLang(lang, 'نعم، حذف الحالة', 'Yes, Delete', 'Supprimer')}
            </Button>
          </>
        }
      >
        <p className="text-xs leading-relaxed" style={{ color: 'var(--ink-secondary)' }}>
          {pickLang(
            lang,
            `هل أنت متأكد من حذف الحالة ${deleteTarget?.caseNumber ?? ''} (${deleteTarget?.patientName ?? ''})؟`,
            `Are you sure you want to delete case ${deleteTarget?.caseNumber ?? ''} (${deleteTarget?.patientName ?? ''})?`,
          )}
        </p>
      </Modal>

      {/* Floating Touch/Mouse Drag Ghost Overlay */}
      {pointerDrag &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            style={{
              position: 'fixed',
              left: pointerDrag.x,
              top: pointerDrag.y,
              transform: 'translate(-50%, -65%) scale(1.03)',
              zIndex: 10000,
              pointerEvents: 'none',
              backgroundColor: 'var(--bg-surface-solid)',
              borderColor: 'var(--brand-teal)',
              boxShadow: '0 22px 44px -10px rgba(14, 20, 26, 0.42)',
            }}
            className="w-60 rounded-2xl border-2 p-3 text-xs"
          >
            <div className="flex items-center justify-between gap-2">
              <bdi dir="ltr" className="font-mono-code text-[11px] font-extrabold" style={{ color: 'var(--brand-teal-ink)' }}>
                {pointerDrag.caseItem.caseNumber}
              </bdi>
              <span className="rounded-full px-2 py-0.5 text-[9px] font-bold text-white" style={{ backgroundColor: 'var(--accent-coral)' }}>
                {lang === 'ar' ? 'جاري النقل...' : 'Moving...'}
              </span>
            </div>
            <p className="mt-1 truncate font-bold">{pointerDrag.caseItem.patientName}</p>
            <p className="truncate text-[10px]" style={{ color: 'var(--ink-muted)' }}>
              {pointerDrag.caseItem.primaryServiceAr} ({pointerDrag.caseItem.totalUnits}u · {pointerDrag.caseItem.primaryShade})
            </p>
          </div>,
          document.body,
        )}
    </div>
  )
}

function DispatchCaseCard({
  c,
  lang,
  technicians,
  isDragging,
  onQuickAssign,
  onDragStart,
  onPointerDragStart,
  onOpen,
}: {
  c: CaseSummaryDto
  lang: Lang
  technicians: TechnicianSummaryDto[]
  isDragging: boolean
  onQuickAssign: (techId: string | null) => void
  onDragStart: () => void
  onPointerDragStart: (e: React.PointerEvent) => void
  onOpen: () => void
}) {
  return (
    <div
      draggable
      onDragStart={onDragStart}
      {...pressable(onOpen)}
      className={`rounded-2xl border p-3 transition hover:border-[var(--brand-teal)] ${isDragging ? 'opacity-40' : ''}`}
      style={{
        backgroundColor: 'var(--bg-surface-2)',
        borderColor: c.isRemake ? 'var(--accent-coral)' : 'var(--border-hairline)',
      }}
    >
      <div className="flex items-center justify-between gap-1.5">
        <span className="inline-flex items-center gap-1.5">
          <button
            type="button"
            aria-label={lang === 'ar' ? 'اسحب لتعيين الفني' : 'Drag to assign'}
            onClick={(e) => e.stopPropagation()}
            onPointerDown={onPointerDragStart}
            className="inline-flex cursor-grab touch-none items-center gap-0.5 rounded-lg border px-1.5 py-1 text-[10px] font-bold active:cursor-grabbing"
            style={{
              backgroundColor: 'var(--bg-surface-solid)',
              borderColor: 'var(--border-strong)',
              color: 'var(--brand-teal-ink)',
            }}
          >
            <DotsSixVertical size={14} />
            <span className="md:hidden">{lang === 'ar' ? 'اسحب' : 'Drag'}</span>
          </button>
          <bdi dir="ltr" className="font-mono-code text-[10px] font-bold" style={{ color: 'var(--brand-teal-ink)' }}>
            {c.caseNumber}
          </bdi>
        </span>
        <span className="rounded-md px-1.5 py-0.5 text-[9px] font-bold" style={{ backgroundColor: 'var(--bg-surface-solid)' }}>
          {lang === 'ar'
            ? (c.currentStageNameAr || (c.currentStage ? STAGE_META[c.currentStage]?.ar : '—'))
            : (c.currentStageNameEn || (c.currentStage ? STAGE_META[c.currentStage]?.en : '—'))}
        </span>
      </div>
      <p className="mt-1.5 text-xs font-bold">{c.patientName}</p>
      <p className="text-[10px]" style={{ color: 'var(--ink-muted)' }}>
        {c.primaryServiceAr} ({c.totalUnits}u · {c.primaryShade})
      </p>
      {c.isRemake && (
        <p className="mt-1 text-[10px] font-bold" style={{ color: 'var(--accent-coral-ink)' }}>
          {lang === 'ar'
            ? `Remake — الفني الأصلي: ${c.originalResponsibleTechnicianName ?? 'غير محدد'}`
            : `Remake — Original: ${c.originalResponsibleTechnicianName ?? 'N/A'}`}
        </p>
      )}
      {technicians.length > 0 && (
        <div className="mt-2 border-t pt-2" style={{ borderColor: 'var(--border-hairline)' }} onClick={(e) => e.stopPropagation()}>
          <select
            aria-label={lang === 'ar' ? 'توجيه سريع لفني' : 'Quick assign technician'}
            value={c.assignedTechnicianId ?? ''}
            onChange={(e) => onQuickAssign(e.target.value || null)}
            className="w-full rounded-lg border px-2 py-1.5 text-[11px] font-bold"
            style={{ backgroundColor: 'var(--bg-surface-solid)', borderColor: 'var(--border-hairline)', color: 'var(--ink-primary)' }}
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
