import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import type { BoardCase, BoardMode } from '../board'

/** Distance from the screen edge (px) where dragging near it scrolls the page. */
const EDGE_SCROLL_TOP = 80
const EDGE_SCROLL_BOTTOM = 90
const EDGE_SCROLL_STEP = 10

export interface PointerDrag {
  caseItem: BoardCase
  kind: BoardMode
  x: number
  y: number
  target: string | null
}

const DROP_ATTRIBUTE: Record<BoardMode, string> = { stages: 'data-drop-stage', dispatch: 'data-drop-tech' }

/** The drop target under the pointer: the nearest element carrying the mode's drop attribute. */
function targetAt(kind: BoardMode, x: number, y: number): string | null {
  const attr = DROP_ATTRIBUTE[kind]
  const hit = document
    .elementsFromPoint(x, y)
    .map((el) => el.closest(`[${attr}]`))
    .find((el) => el !== null)
  return hit?.getAttribute(attr) ?? null
}

/** Stops text from being selected while a card is dragged. */
const setTextSelection = (enabled: boolean) => {
  document.body.style.userSelect = enabled ? '' : 'none'
}

/**
 * Dragging cards onto columns, with the pointer (touch and mouse, from the card's handle)
 * or with the browser's own drag and drop on desktop. `onDrop` gets the case and the target's id.
 */
export function useBoardDrag(enabled: boolean, onDrop: (caseItem: BoardCase, kind: BoardMode, target: string) => void) {
  const [pointerDrag, setPointerDrag] = useState<PointerDrag | null>(null)
  const [hoverTarget, setHoverTarget] = useState<string | null>(null)
  const [nativeDragged, setNativeDragged] = useState<BoardCase | null>(null)
  const latest = useRef<PointerDrag | null>(null)
  const detach = useRef<(() => void) | null>(null)
  // The drag outlives the render that started it; the latest drop handler is read when it ends.
  const dropRef = useRef(onDrop)
  useEffect(() => {
    dropRef.current = onDrop
  })

  // A drag cut short by leaving the screen must not leave listeners or a locked selection behind.
  useEffect(() => () => detach.current?.(), [])

  const startPointerDrag = (e: ReactPointerEvent, caseItem: BoardCase, kind: BoardMode) => {
    if (!enabled) return
    e.preventDefault()
    e.stopPropagation()
    const first: PointerDrag = { caseItem, kind, x: e.clientX, y: e.clientY, target: null }
    latest.current = first
    setPointerDrag(first)
    setTextSelection(false)

    const onMove = (ev: PointerEvent) => {
      ev.preventDefault()
      const next: PointerDrag = { caseItem, kind, x: ev.clientX, y: ev.clientY, target: targetAt(kind, ev.clientX, ev.clientY) }
      latest.current = next
      setPointerDrag(next)
      setHoverTarget(next.target)
      if (ev.clientY < EDGE_SCROLL_TOP) window.scrollBy(0, -EDGE_SCROLL_STEP)
      else if (ev.clientY > window.innerHeight - EDGE_SCROLL_BOTTOM) window.scrollBy(0, EDGE_SCROLL_STEP)
    }

    const stop = () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onEnd)
      window.removeEventListener('pointercancel', onEnd)
      setTextSelection(true)
      detach.current = null
    }

    function onEnd() {
      stop()
      const final = latest.current
      latest.current = null
      setPointerDrag(null)
      setHoverTarget(null)
      if (final?.target) dropRef.current(final.caseItem, final.kind, final.target)
    }

    detach.current = stop
    window.addEventListener('pointermove', onMove, { passive: false })
    window.addEventListener('pointerup', onEnd)
    window.addEventListener('pointercancel', onEnd)
  }

  /** Props for a column that accepts cards dropped with the browser's own drag and drop. */
  const dropZone = (kind: BoardMode, target: string) => ({
    onDragOver: (e: React.DragEvent) => {
      if (!enabled) return
      e.preventDefault()
      setHoverTarget(target)
    },
    onDragLeave: () => setHoverTarget(null),
    onDrop: (e: React.DragEvent) => {
      e.preventDefault()
      setHoverTarget(null)
      if (enabled && nativeDragged) onDrop(nativeDragged, kind, target)
      setNativeDragged(null)
    },
  })

  /** Props for a card the browser can drag (desktop). */
  const draggableCard = (caseItem: BoardCase) => ({
    draggable: enabled,
    onDragStart: () => setNativeDragged(caseItem),
    onDragEnd: () => {
      setNativeDragged(null)
      setHoverTarget(null)
    },
  })

  return { pointerDrag, hoverTarget, startPointerDrag, dropZone, draggableCard }
}
