import { fmtDate, pickLang } from '../../../api/enums'
import { ArrowCounterClockwise, CheckCircle, Lightning, PencilSimple, Trash, Truck, UserCircle, Warning } from '../../../components/icons'
import { Card } from '../../../components/ui/Card'
import type { Lang } from '../../../i18n/translations'
import { pressable } from '../../../lib/pressable'
import { caseColumnCode, isReadyColumn, type BoardCase, type StageColumn } from '../board'
import type { useBoardDrag } from '../hooks/useBoardDrag'
import { ALL } from './DropTargetBar'
import { DragHandle } from './DragHandle'

/** Beyond six columns the board scrolls sideways on wide screens instead of squeezing. */
const MAX_GRID_COLUMNS = 6
const DELIVERED_GREEN = '#15803D'

export interface StageCardActions {
  canAssign: boolean
  canEdit: boolean
  canDelete: boolean
  isCompleting: boolean
  onOpen: (c: BoardCase) => void
  onEdit?: (c: BoardCase) => void
  onDelete: (c: BoardCase) => void
  onMove: (c: BoardCase, code: string) => void
  onComplete: (c: BoardCase) => void
}

interface StageCaseCardProps {
  lang: Lang
  c: BoardCase
  column: StageColumn
  stageColumns: StageColumn[]
  actions: StageCardActions
  drag: ReturnType<typeof useBoardDrag>
}

/** Stops a click or key on a control inside the card from also opening the case. */
const keepInside = {
  onClick: (e: React.MouseEvent) => e.stopPropagation(),
  onKeyDown: (e: React.KeyboardEvent) => e.stopPropagation(),
}

function StageCaseCard({ lang, c, column, stageColumns, actions, drag }: StageCaseCardProps) {
  const ready = isReadyColumn(column)
  // A case with no open stage has nothing to finish; "Done" would do nothing.
  const canComplete = ready || Boolean(c.currentStageId)

  return (
    <div
      {...drag.draggableCard(c)}
      {...pressable(() => actions.onOpen(c))}
      aria-label={pickLang(lang, `فتح الحالة ${c.caseNumber}`, `Open case ${c.caseNumber}`)}
      className={`group rounded-2xl border p-3 transition-all duration-150 hover:border-[var(--brand-teal)] ${drag.pointerDrag?.caseItem.id === c.id ? 'opacity-40' : ''}`}
      style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: c.isRemake || c.isUrgent ? 'var(--accent-coral)' : 'var(--border-hairline)' }}
    >
      <div className="flex items-center justify-between gap-1">
        <span className="inline-flex items-center gap-1.5">
          {actions.canAssign && (
            <DragHandle
              label={pickLang(lang, 'اسحب لنقل الحالة', 'Drag case')}
              hint={pickLang(lang, 'سحب', 'Drag')}
              hintHiddenFrom="xl"
              onPointerDown={(e) => drag.startPointerDrag(e, c, 'stages')}
            />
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
          {c.isUrgent && <Lightning size={13} aria-label={pickLang(lang, 'مستعجلة', 'Urgent')} style={{ color: 'var(--accent-coral)' }} />}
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
          {pickLang(lang, `تنفيذ أصلي: ${c.originalResponsibleTechnicianName}`, `Original: ${c.originalResponsibleTechnicianName}`)}
        </p>
      )}

      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-1.5 text-[10px]">
        <span className="font-num" style={{ color: 'var(--ink-muted)' }}>
          {fmtDate(c.dueDateUtc)}
        </span>
        <div className="flex items-center gap-1" {...keepInside}>
          {actions.canEdit && actions.onEdit && (
            <button
              type="button"
              aria-label={pickLang(lang, `تعديل الحالة ${c.caseNumber}`, `Edit case ${c.caseNumber}`)}
              onClick={() => actions.onEdit?.(c)}
              className="btn-surface flex h-6 w-6 cursor-pointer items-center justify-center rounded-md"
              style={{ color: 'var(--brand-teal-ink)' }}
            >
              <PencilSimple size={11} />
            </button>
          )}
          {actions.canDelete && (
            <button
              type="button"
              aria-label={pickLang(lang, `حذف الحالة ${c.caseNumber}`, `Delete case ${c.caseNumber}`)}
              onClick={() => actions.onDelete(c)}
              className="btn-surface flex h-6 w-6 cursor-pointer items-center justify-center rounded-md"
              style={{ color: 'var(--accent-coral-ink)' }}
            >
              <Trash size={11} />
            </button>
          )}
          {actions.canAssign && (
            <select
              aria-label={pickLang(lang, 'نقل المرحلة', 'Move stage')}
              value={column.code}
              onChange={(e) => actions.onMove(c, e.target.value)}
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
            disabled={actions.isCompleting || !canComplete}
            onClick={() => actions.onComplete(c)}
            className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1 font-bold text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
            style={{ backgroundColor: ready ? DELIVERED_GREEN : 'var(--brand-teal-solid)' }}
          >
            {ready ? <Truck size={11} /> : <CheckCircle size={11} />}
            {ready ? pickLang(lang, 'تسليم', 'Deliver') : pickLang(lang, 'إنهاء', 'Done')}
          </button>
        </div>
      </div>
    </div>
  )
}

interface StagesBoardProps {
  lang: Lang
  cases: BoardCase[]
  stageColumns: StageColumn[]
  filter: string
  actions: StageCardActions
  drag: ReturnType<typeof useBoardDrag>
}

/** One column per production stage plus "ready"; cards move by drag, the stage menu or "Done". */
export function StagesBoard({ lang, cases, stageColumns, filter, actions, drag }: StagesBoardProps) {
  const wide = stageColumns.length > MAX_GRID_COLUMNS
  return (
    <div className={wide ? 'grid grid-cols-1 gap-3 md:grid-cols-2 xl:flex xl:overflow-x-auto xl:pb-2' : 'grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6'}>
      {stageColumns
        .filter((col) => filter === ALL || filter === col.key)
        .map((col) => {
          const items = cases.filter((c) => caseColumnCode(c) === col.code)
          const isOver = drag.hoverTarget === col.code
          return (
            <section key={col.key} data-drop-stage={col.code} aria-label={pickLang(lang, col.ar, col.en, col.fr ?? col.en)} className={wide ? 'xl:w-[260px] xl:shrink-0' : undefined} {...drag.dropZone('stages', col.code)}>
              <Card className="flex min-h-[180px] flex-col p-3.5 transition-all xl:min-h-[380px]" style={{ borderColor: isOver ? col.color : undefined, boxShadow: isOver ? `0 0 0 2px ${col.color}66` : undefined }}>
                <div className="mb-3 flex items-center justify-between border-b pb-2.5" style={{ borderColor: 'var(--border-hairline)' }}>
                  <h3 className="flex items-center gap-2 text-xs font-bold">
                    <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: col.color }} />
                    {pickLang(lang, col.ar, col.en, col.fr ?? col.en)}
                  </h3>
                  <span className="font-num rounded-full px-2 py-0.5 text-[11px] font-bold" style={{ backgroundColor: 'var(--bg-surface-2)' }}>
                    {items.length}
                  </span>
                </div>
                <div className="flex-1 space-y-2.5">
                  {items.length === 0 && (
                    <div className="flex h-20 items-center justify-center rounded-2xl border border-dashed text-[11px]" style={{ borderColor: isOver ? col.color : 'var(--border-hairline)', color: 'var(--ink-subtle)' }}>
                      {isOver ? pickLang(lang, 'أفلت الحالة هنا', 'Drop here') : pickLang(lang, 'لا توجد حالات — اسحب هنا', 'Drop case here')}
                    </div>
                  )}
                  {items.map((c) => (
                    <StageCaseCard key={c.id} lang={lang} c={c} column={col} stageColumns={stageColumns} actions={actions} drag={drag} />
                  ))}
                </div>
              </Card>
            </section>
          )
        })}
    </div>
  )
}
