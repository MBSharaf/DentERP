import { useState } from 'react'
import { pickLang } from '../api/enums'
import { HandGrabbing, Kanban, UsersThree, type IconComponent } from '../components/icons'
import { CardGridSkeleton } from '../components/Skeleton'
import { ConfirmDialog } from '../components/ui/ConfirmDialog'
import { useAuth } from '../context/useAuth'
import { UNASSIGNED, type BoardCase, type BoardMode } from '../features/production-board/board'
import { DispatchBoard } from '../features/production-board/components/DispatchBoard'
import { DragGhost } from '../features/production-board/components/DragGhost'
import { ALL, DropTargetBar } from '../features/production-board/components/DropTargetBar'
import { StagesBoard } from '../features/production-board/components/StagesBoard'
import { useBoardActions } from '../features/production-board/hooks/useBoardActions'
import { BOARD_PAGE_SIZE, useBoardData } from '../features/production-board/hooks/useBoardData'
import { useBoardDrag } from '../features/production-board/hooks/useBoardDrag'
import { useOnValueChange } from '../hooks/useOnValueChange'
import { useTimedMessage } from '../hooks/useTimedMessage'
import type { Lang } from '../i18n/translations'

const TOAST_MS = 3200
const SKELETON_CARDS = 6

interface ProductionBoardViewProps {
  lang: Lang
  initialMode?: BoardMode
  onOpenCase: (caseId: string) => void
  onEditCase?: (caseId: string) => void
}

export function ProductionBoardView({ lang, initialMode = 'stages', onOpenCase, onEditCase }: ProductionBoardViewProps) {
  const { user } = useAuth()
  const isOwnerOrManager = user?.role === 'LabOwner' || user?.role === 'LabManager'
  const canAssign = isOwnerOrManager || user?.role === 'Supervisor' || Boolean(user?.permissions?.canAssignTechnicians)
  const canEdit = isOwnerOrManager || Boolean(user?.permissions?.canEditCases)
  const canDelete = isOwnerOrManager || Boolean(user?.permissions?.canDeleteCases)

  const [mode, setMode] = useState<BoardMode>(canAssign ? initialMode : 'stages')
  const [filter, setFilter] = useState(ALL)
  const [toDelete, setToDelete] = useState<BoardCase | null>(null)
  const [toast, notify] = useTimedMessage(TOAST_MS)

  useOnValueChange(`${initialMode}|${canAssign}`, () => {
    setMode(canAssign ? initialMode : 'stages')
    setFilter(ALL)
  })

  const data = useBoardData(canAssign)
  const actions = useBoardActions(lang, notify, data.stageColumns, data.technicians)
  const drag = useBoardDrag(canAssign, (c, kind, target) => {
    if (kind === 'stages') actions.moveTo(c, target)
    else actions.assignTo(c, target === UNASSIGNED ? null : target)
  })

  const switchMode = (next: BoardMode) => {
    setMode(next)
    setFilter(ALL)
  }

  const modes: [BoardMode, IconComponent, string][] = [
    ['stages', Kanban, pickLang(lang, 'خط المراحل (سحب وإفلات)', 'Production Stages')],
    ['dispatch', UsersThree, pickLang(lang, 'توزيع الحالات والـ Remake على الفنيين', 'Technician Dispatch & Remakes')],
  ]
  const hint =
    mode === 'stages'
      ? pickLang(lang, 'اسحب الحالة من مقبض (⋮⋮) وأفلتها فوق أي مرحلة بالأعلى أو في العمود (يعمل باللمس والماوس)', 'Grab the (⋮⋮) handle and drop onto any stage pill or column (Touch & Mouse)')
      : pickLang(lang, 'اسحب أي حالة من مقبض (⋮⋮) وأفلتها فوق اسم الفني بالأعلى أو داخل عموده (يعمل على الموبايل والكمبيوتر)', 'Grab (⋮⋮) handle and drop onto any technician pill at the top or column (Touch & Mouse)')

  return (
    <div className="space-y-3.5">
      {toast && (
        <div role="status" className="rounded-2xl border px-4 py-2.5 text-xs font-semibold" style={{ backgroundColor: 'var(--bg-teal-tint)', borderColor: 'var(--brand-teal)', color: 'var(--brand-teal-ink)' }}>
          {toast}
        </div>
      )}

      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <div className="grid grid-cols-1 gap-2 sm:flex sm:flex-wrap">
          {modes
            .filter(([key]) => key === 'stages' || canAssign)
            .map(([key, Icon, label]) => (
              <button
                key={key}
                type="button"
                aria-pressed={mode === key}
                onClick={() => switchMode(key)}
                className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-2xl px-4 py-2.5 text-xs font-bold transition"
                style={{ background: mode === key ? 'var(--nav-active-bg)' : 'var(--bg-surface-1)', color: mode === key ? 'var(--nav-active-fg)' : 'var(--ink-secondary)' }}
              >
                <Icon size={16} />
                {label}
              </button>
            ))}
        </div>
        {canAssign && (
          <span className="inline-flex items-center gap-1.5 text-[11px] font-medium" style={{ color: 'var(--ink-muted)' }}>
            <HandGrabbing size={15} style={{ color: 'var(--brand-teal-ink)' }} className="shrink-0" />
            {hint}
          </span>
        )}
      </div>

      {data.hiddenCount > 0 && (
        <p role="status" className="rounded-2xl border px-4 py-2.5 text-xs font-semibold" style={{ borderColor: 'var(--semantic-warning)', color: 'var(--semantic-warning)', backgroundColor: 'var(--semantic-warning-bg)' }}>
          {pickLang(
            lang,
            `اللوحة بتعرض أحدث ${BOARD_PAGE_SIZE} حالة مفتوحة. فيه ${data.hiddenCount} حالة تانية مفتوحة، دوّر عليها من شاشة الحالات.`,
            `The board shows the newest ${BOARD_PAGE_SIZE} open cases. ${data.hiddenCount} more are open; find them on the cases screen.`,
          )}
        </p>
      )}

      {canAssign && (
        <DropTargetBar
          lang={lang}
          mode={mode}
          cases={data.cases}
          stageColumns={data.stageColumns}
          technicians={data.technicians}
          filter={filter}
          onFilter={setFilter}
          pointerDrag={drag.pointerDrag}
          hoverTarget={drag.hoverTarget}
        />
      )}

      {data.isLoading && <CardGridSkeleton count={SKELETON_CARDS} colsClass="grid-cols-1 md:grid-cols-2 xl:grid-cols-3" />}
      {!data.isLoading && mode === 'stages' && (
        <StagesBoard
          lang={lang}
          cases={data.cases}
          stageColumns={data.stageColumns}
          filter={filter}
          drag={drag}
          actions={{
            canAssign,
            canEdit,
            canDelete,
            isCompleting: actions.complete.isPending,
            onOpen: (c) => onOpenCase(c.id),
            onEdit: onEditCase ? (c) => onEditCase(c.id) : undefined,
            onDelete: setToDelete,
            onMove: actions.moveTo,
            onComplete: (c) => actions.complete.mutate(c),
          }}
        />
      )}
      {!data.isLoading && mode === 'dispatch' && (
        <DispatchBoard lang={lang} cases={data.cases} technicians={data.technicians} filter={filter} drag={drag} onAssign={actions.assignTo} onOpen={(c) => onOpenCase(c.id)} />
      )}

      <ConfirmDialog
        open={toDelete !== null}
        destructive
        title={pickLang(lang, 'تأكيد حذف الحالة', 'Confirm Case Deletion', 'Confirmer la suppression')}
        confirmLabel={pickLang(lang, 'نعم، حذف الحالة', 'Yes, Delete', 'Supprimer')}
        cancelLabel={pickLang(lang, 'إلغاء', 'Cancel', 'Annuler')}
        busy={actions.remove.isPending}
        onCancel={() => setToDelete(null)}
        onConfirm={() => toDelete && actions.remove.mutate(toDelete, { onSettled: () => setToDelete(null) })}
      >
        <p className="text-xs leading-relaxed" style={{ color: 'var(--ink-secondary)' }}>
          {pickLang(
            lang,
            `هل أنت متأكد من حذف الحالة ${toDelete?.caseNumber ?? ''} (${toDelete?.patientName ?? ''})؟`,
            `Are you sure you want to delete case ${toDelete?.caseNumber ?? ''} (${toDelete?.patientName ?? ''})?`,
          )}
        </p>
      </ConfirmDialog>

      {drag.pointerDrag && <DragGhost lang={lang} drag={drag.pointerDrag} />}
    </div>
  )
}
