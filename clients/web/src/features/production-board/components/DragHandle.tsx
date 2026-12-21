import type { PointerEvent } from 'react'
import { DotsSixVertical } from '../../../components/icons'

interface DragHandleProps {
  label: string
  /** Short word shown beside the grip on small screens, where dragging is less obvious. */
  hint: string
  hintHiddenFrom: 'md' | 'xl'
  onPointerDown: (e: PointerEvent) => void
}

const HINT_CLASS = { md: 'md:hidden', xl: 'xl:hidden' } as const

/** The grip a card is dragged by, with touch or mouse. */
export function DragHandle({ label, hint, hintHiddenFrom, onPointerDown }: DragHandleProps) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => e.stopPropagation()}
      onPointerDown={onPointerDown}
      className="inline-flex cursor-grab touch-none items-center gap-0.5 rounded-lg border px-1.5 py-1 text-[10px] font-bold active:cursor-grabbing"
      style={{ backgroundColor: 'var(--bg-surface-solid)', borderColor: 'var(--border-strong)', color: 'var(--brand-teal-ink)' }}
    >
      <DotsSixVertical size={14} />
      <span className={HINT_CLASS[hintHiddenFrom]}>{hint}</span>
    </button>
  )
}
