import type { CSSProperties } from 'react'
import { pickLang } from '../../../api/enums'
import { UserCircle } from '../../../components/icons'
import type { Lang } from '../../../i18n/translations'
import { UNASSIGNED, caseColumnCode, type BoardCase, type BoardMode, type BoardTechnician, type StageColumn } from '../board'
import type { PointerDrag } from '../hooks/useBoardDrag'

export const ALL = 'all'
const HIT_SCALE = 'scale(1.06)'
const TEAL = '#3A7578'
const CORAL = '#FF5722'

interface DropTargetBarProps {
  lang: Lang
  mode: BoardMode
  cases: BoardCase[]
  stageColumns: StageColumn[]
  technicians: BoardTechnician[]
  filter: string
  onFilter: (next: string) => void
  pointerDrag: PointerDrag | null
  hoverTarget: string | null
}

function pillStyle(isHit: boolean, isSelected: boolean, color: string, selectedBg: string): CSSProperties {
  let backgroundColor = 'var(--bg-surface-2)'
  if (isSelected) backgroundColor = selectedBg
  if (isHit) backgroundColor = color
  return {
    backgroundColor,
    borderColor: isHit || isSelected ? color : 'var(--border-hairline)',
    color: isHit ? '#ffffff' : 'var(--ink-primary)',
    transform: isHit ? HIT_SCALE : undefined,
  }
}

function AllPill({ label, active, onClick, hideFrom }: { label: string; active: boolean; onClick: () => void; hideFrom: string }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`shrink-0 cursor-pointer rounded-xl border px-2.5 py-1.5 text-[11px] font-bold ${hideFrom}`}
      style={{
        backgroundColor: active ? 'var(--brand-teal-solid)' : 'var(--bg-surface-2)',
        borderColor: active ? 'var(--brand-teal)' : 'var(--border-hairline)',
        color: active ? '#fff' : 'var(--ink-secondary)',
      }}
    >
      {label}
    </button>
  )
}

/**
 * Sticky pills above the board: tap one to show only that column on small screens,
 * or drop a dragged card on it, so a phone user never has to scroll to the target column.
 */
export function DropTargetBar({ lang, mode, cases, stageColumns, technicians, filter, onFilter, pointerDrag, hoverTarget }: DropTargetBarProps) {
  const toggle = (key: string) => onFilter(filter === key ? ALL : key)
  const dragNumber = pointerDrag?.caseItem.caseNumber ?? ''
  const prompt =
    mode === 'stages'
      ? pickLang(lang, `↓ أفلت «${dragNumber}» فوق المرحلة المطلوبة:`, `↓ Drop ${dragNumber} onto a stage:`)
      : pickLang(lang, `↓ أفلت «${dragNumber}» فوق الفني المطلوب تعيينه:`, `↓ Drop ${dragNumber} onto a technician:`)
  const unassignedCount = cases.filter((c) => !c.assignedTechnicianId && c.currentStageId).length

  return (
    <div className="sticky top-2 z-20 rounded-2xl border p-2 shadow-sm" style={{ backgroundColor: 'var(--bg-surface-solid)', borderColor: pointerDrag ? 'var(--brand-teal)' : 'var(--border-hairline)' }}>
      {pointerDrag && (
        <p className="mb-1.5 px-1 text-[10px] font-bold" style={{ color: 'var(--brand-teal-ink)' }}>
          {prompt}
        </p>
      )}

      <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-0.5">
        {mode === 'stages' ? (
          <>
            {!pointerDrag && <AllPill label={pickLang(lang, `الكل (${cases.length})`, `All (${cases.length})`)} active={filter === ALL} onClick={() => onFilter(ALL)} hideFrom="xl:hidden" />}
            {stageColumns.map((col) => (
              <button
                key={col.key}
                type="button"
                data-drop-stage={col.code}
                aria-pressed={filter === col.key}
                onClick={() => toggle(col.key)}
                className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border px-3 py-1.5 text-[11px] font-bold transition-all"
                style={pillStyle(hoverTarget === col.code, filter === col.key, col.color, 'var(--bg-teal-tint)')}
              >
                <span aria-hidden="true" className="h-2 w-2 rounded-full" style={{ backgroundColor: hoverTarget === col.code ? '#fff' : col.color }} />
                <span>{pickLang(lang, col.ar, col.en, col.fr ?? col.en)}</span>
                <span className="font-num rounded-full bg-black/10 px-1.5 text-[10px]">{cases.filter((c) => caseColumnCode(c) === col.code).length}</span>
              </button>
            ))}
          </>
        ) : (
          <>
            {!pointerDrag && <AllPill label={pickLang(lang, 'الكل', 'All')} active={filter === ALL} onClick={() => onFilter(ALL)} hideFrom="md:hidden" />}
            <button
              type="button"
              data-drop-tech={UNASSIGNED}
              aria-pressed={filter === UNASSIGNED}
              onClick={() => toggle(UNASSIGNED)}
              className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border px-3 py-1.5 text-[11px] font-bold transition-all"
              style={{ ...pillStyle(hoverTarget === UNASSIGNED, filter === UNASSIGNED, CORAL, 'var(--bg-coral-tint)'), color: hoverTarget === UNASSIGNED ? '#fff' : 'var(--accent-coral-ink)' }}
            >
              <span>{pickLang(lang, 'انتظار غير معيّن', 'Unassigned')}</span>
              <span className="font-num rounded-full bg-black/10 px-1.5 text-[10px]">{unassignedCount}</span>
            </button>
            {technicians.map((tech) => (
              <button
                key={tech.id}
                type="button"
                data-drop-tech={tech.id}
                aria-pressed={filter === tech.id}
                onClick={() => toggle(tech.id)}
                className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border px-3 py-1.5 text-[11px] font-bold transition-all"
                style={pillStyle(hoverTarget === tech.id, filter === tech.id, TEAL, 'var(--bg-teal-tint)')}
              >
                <UserCircle size={14} style={{ color: hoverTarget === tech.id ? '#fff' : 'var(--brand-teal-ink)' }} />
                <span>{tech.fullName}</span>
                <span className="font-num rounded-full bg-black/10 px-1.5 text-[10px]">{cases.filter((c) => c.assignedTechnicianId === tech.id).length}</span>
              </button>
            ))}
          </>
        )}
      </div>
    </div>
  )
}
