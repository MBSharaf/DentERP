import { STAGE_META, pickLang } from '../../../api/enums'
import { Card } from '../../../components/ui/Card'
import type { Lang } from '../../../i18n/translations'
import { pressable } from '../../../lib/pressable'
import { UNASSIGNED, type BoardCase, type BoardTechnician } from '../board'
import type { useBoardDrag } from '../hooks/useBoardDrag'
import { ALL } from './DropTargetBar'
import { DragHandle } from './DragHandle'

const CORAL = '#FF5722'
const TEAL_LIGHT = '#76ABAE'

interface DispatchCardProps {
  lang: Lang
  c: BoardCase
  technicians: BoardTechnician[]
  drag: ReturnType<typeof useBoardDrag>
  onAssign: (c: BoardCase, technicianId: string | null) => void
  onOpen: (c: BoardCase) => void
}

function stageName(lang: Lang, c: BoardCase): string {
  const meta = c.currentStage ? STAGE_META[c.currentStage] : undefined
  return lang === 'ar' ? c.currentStageNameAr || meta?.ar || '—' : c.currentStageNameEn || meta?.en || '—'
}

function DispatchCaseCard({ lang, c, technicians, drag, onAssign, onOpen }: DispatchCardProps) {
  return (
    <div
      {...drag.draggableCard(c)}
      {...pressable(() => onOpen(c))}
      aria-label={pickLang(lang, `فتح الحالة ${c.caseNumber}`, `Open case ${c.caseNumber}`)}
      className={`rounded-2xl border p-3 transition hover:border-[var(--brand-teal)] ${drag.pointerDrag?.caseItem.id === c.id ? 'opacity-40' : ''}`}
      style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: c.isRemake ? 'var(--accent-coral)' : 'var(--border-hairline)' }}
    >
      <div className="flex items-center justify-between gap-1.5">
        <span className="inline-flex items-center gap-1.5">
          <DragHandle label={pickLang(lang, 'اسحب لتعيين الفني', 'Drag to assign')} hint={pickLang(lang, 'اسحب', 'Drag')} hintHiddenFrom="md" onPointerDown={(e) => drag.startPointerDrag(e, c, 'dispatch')} />
          <bdi dir="ltr" className="font-mono-code text-[10px] font-bold" style={{ color: 'var(--brand-teal-ink)' }}>
            {c.caseNumber}
          </bdi>
        </span>
        <span className="rounded-md px-1.5 py-0.5 text-[9px] font-bold" style={{ backgroundColor: 'var(--bg-surface-solid)' }}>
          {stageName(lang, c)}
        </span>
      </div>
      <p className="mt-1.5 text-xs font-bold">{c.patientName}</p>
      <p className="text-[10px]" style={{ color: 'var(--ink-muted)' }}>
        {c.primaryServiceAr} ({c.totalUnits}u · {c.primaryShade})
      </p>
      {c.isRemake && (
        <p className="mt-1 text-[10px] font-bold" style={{ color: 'var(--accent-coral-ink)' }}>
          {pickLang(lang, `Remake — الفني الأصلي: ${c.originalResponsibleTechnicianName ?? 'غير محدد'}`, `Remake — Original: ${c.originalResponsibleTechnicianName ?? 'N/A'}`)}
        </p>
      )}
      {technicians.length > 0 && (
        <div className="mt-2 border-t pt-2" style={{ borderColor: 'var(--border-hairline)' }} onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
          <select
            aria-label={pickLang(lang, 'توجيه سريع لفني', 'Quick assign technician')}
            value={c.assignedTechnicianId ?? ''}
            disabled={!c.currentStageId}
            onChange={(e) => onAssign(c, e.target.value || null)}
            className="w-full rounded-lg border px-2 py-1.5 text-[11px] font-bold disabled:opacity-50"
            style={{ backgroundColor: 'var(--bg-surface-solid)', borderColor: 'var(--border-hairline)', color: 'var(--ink-primary)' }}
          >
            <option value="">{pickLang(lang, '— غير معيّن (قائمة الانتظار) —', '— Unassigned —')}</option>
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

interface DispatchBoardProps {
  lang: Lang
  cases: BoardCase[]
  technicians: BoardTechnician[]
  filter: string
  drag: ReturnType<typeof useBoardDrag>
  onAssign: (c: BoardCase, technicianId: string | null) => void
  onOpen: (c: BoardCase) => void
}

/** The unassigned queue and one column per technician; cards move by drag or the quick menu. */
export function DispatchBoard({ lang, cases, technicians, filter, drag, onAssign, onOpen }: DispatchBoardProps) {
  const unassigned = cases.filter((c) => !c.assignedTechnicianId && c.currentStageId)
  const card = (c: BoardCase) => <DispatchCaseCard key={c.id} lang={lang} c={c} technicians={technicians} drag={drag} onAssign={onAssign} onOpen={onOpen} />
  const queueOver = drag.hoverTarget === UNASSIGNED

  return (
    <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 xl:grid-cols-4">
      {(filter === ALL || filter === UNASSIGNED) && (
        <section data-drop-tech={UNASSIGNED} aria-label={pickLang(lang, 'حالات غير معيّنة لفني', 'Unassigned Queue')} {...drag.dropZone('dispatch', UNASSIGNED)}>
          <Card className="flex min-h-[180px] flex-col p-3.5 sm:p-4 md:min-h-[380px]" style={{ borderColor: queueOver ? CORAL : undefined, boxShadow: queueOver ? '0 0 0 2px rgba(255,87,34,0.45)' : undefined }}>
            <div className="mb-3 flex items-center justify-between border-b pb-2.5" style={{ borderColor: 'var(--border-hairline)' }}>
              <h3 className="text-xs font-bold">{pickLang(lang, 'حالات غير معيّنة لفني', 'Unassigned Queue')}</h3>
              <span className="font-num rounded-full px-2 py-0.5 text-[11px] font-bold" style={{ backgroundColor: 'var(--bg-coral-tint)', color: 'var(--accent-coral-ink)' }}>
                {unassigned.length}
              </span>
            </div>
            <div className="space-y-2.5">
              {unassigned.map(card)}
              {unassigned.length === 0 && (
                <p className="py-6 text-center text-[11px]" style={{ color: 'var(--ink-subtle)' }}>
                  {pickLang(lang, 'كل الحالات النشطة معيّنة للفنيين ✓', 'All active cases are assigned ✓')}
                </p>
              )}
            </div>
          </Card>
        </section>
      )}

      {technicians.length === 0 && (
        <Card className="p-4 text-xs" style={{ color: 'var(--ink-muted)' }}>
          {pickLang(lang, 'مفيش فنيين لسه. ضيف الفنيين من «ملف المعمل ← الفنيين والصلاحيات».', 'No technicians yet. Add them under Lab settings → Technicians & Permissions.')}
        </Card>
      )}

      {technicians
        .filter((tech) => filter === ALL || filter === tech.id)
        .map((tech) => {
          const techCases = cases.filter((c) => c.assignedTechnicianId === tech.id)
          const isOver = drag.hoverTarget === tech.id
          return (
            <section key={tech.id} data-drop-tech={tech.id} aria-label={tech.fullName} {...drag.dropZone('dispatch', tech.id)}>
              <Card className="flex min-h-[160px] flex-col p-3.5 transition-all sm:p-4 md:min-h-[380px]" style={{ borderColor: isOver ? TEAL_LIGHT : undefined, boxShadow: isOver ? '0 0 0 2px rgba(118,171,174,0.55)' : undefined }}>
                <div className="mb-3 space-y-1 border-b pb-2.5" style={{ borderColor: 'var(--border-hairline)' }}>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="truncate text-xs font-bold">{tech.fullName}</h3>
                    <span className="font-num shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold" style={{ backgroundColor: 'var(--bg-teal-tint)', color: 'var(--brand-teal-ink)' }}>
                      {techCases.length} {pickLang(lang, 'نشط', 'active')}
                    </span>
                  </div>
                  <p className="truncate text-[10px]" style={{ color: 'var(--ink-muted)' }}>
                    {tech.specialtyLabel || tech.role}
                  </p>
                  <div className="flex flex-wrap gap-1.5 text-[10px]">
                    <span className="rounded-md px-1.5 py-0.5 font-semibold" style={{ backgroundColor: 'var(--semantic-success-bg)', color: 'var(--semantic-success)' }}>
                      ✓ {tech.completedStagesCount} {pickLang(lang, 'مكتمل', 'done')}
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
                  {techCases.map(card)}
                  <div className="rounded-xl border border-dashed p-2.5 text-center text-[10px]" style={{ borderColor: isOver ? TEAL_LIGHT : 'var(--border-hairline)', color: isOver ? 'var(--brand-teal-ink)' : 'var(--ink-subtle)' }}>
                    {pickLang(lang, 'أفلت حالة هنا لتعيينها لهذا الفني', 'Drop case here to assign')}
                  </div>
                </div>
              </Card>
            </section>
          )
        })}
    </div>
  )
}
