import { useEffect, useId, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import {
  X,
} from '../icons'
import { cn } from '../../lib/cn'

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

const WIDTHS = { sm: 'max-w-md', md: 'max-w-xl', lg: 'max-w-3xl', xl: 'max-w-5xl' } as const

interface ModalProps {
  open: boolean
  onClose: () => void
  title: ReactNode
  description?: ReactNode
  children: ReactNode
  /** Action row pinned under the scrolling body. */
  footer?: ReactNode
  size?: keyof typeof WIDTHS
  /** Blocks Esc, backdrop clicks and the close button, e.g. while a save is running. */
  dismissible?: boolean
  closeLabel?: string
  /** Hide the close button, for blocking dialogs that the user must answer (with dismissible=false). */
  hideCloseButton?: boolean
}

/**
 * Accessible dialog: portal, labelled by its title, Esc to close, focus kept inside while open
 * and handed back to the opener on close, page scroll locked underneath.
 */
const CLOSE_LABELS: Record<string, string> = { ar: 'إغلاق', en: 'Close', fr: 'Fermer' }

/** The close button's name in the page language, for dialogs that do not pass one. */
const defaultCloseLabel = () => CLOSE_LABELS[document.documentElement.lang] ?? CLOSE_LABELS.en

/** Open dialogs, oldest first: only the last one answers the keyboard. */
const openPanels: HTMLElement[] = []

export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  size = 'md',
  dismissible = true,
  closeLabel,
  hideCloseButton = false,
}: ModalProps) {
  const panelRef = useRef<HTMLDivElement>(null)
  const titleId = useId()
  const descriptionId = useId()
  // Latest handler/flag for the keydown listener, without re-binding it (and re-focusing) on every render.
  const onCloseRef = useRef(onClose)
  const dismissibleRef = useRef(dismissible)
  useEffect(() => {
    onCloseRef.current = onClose
    dismissibleRef.current = dismissible
  })

  useEffect(() => {
    if (!open) return
    const opener = document.activeElement as HTMLElement | null
    const panel = panelRef.current
    const firstField = panel?.querySelector<HTMLElement>('[autofocus], input, select, textarea') ?? panel
    firstField?.focus()

    if (panel) openPanels.push(panel)

    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    const onKeyDown = (event: KeyboardEvent) => {
      if (openPanels.at(-1) !== panel) return
      if (event.key === 'Escape' && dismissibleRef.current) {
        // The dialog underneath listens on the same document and must not close too.
        event.stopImmediatePropagation()
        onCloseRef.current()
        return
      }
      if (event.key !== 'Tab' || !panel) return
      const items = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE))
      if (items.length === 0) return
      const first = items[0]
      const last = items[items.length - 1]
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      if (panel) openPanels.splice(openPanels.indexOf(panel), 1)
      document.body.style.overflow = previousOverflow
      opener?.focus()
    }
  }, [open])

  if (!open) return null

  return createPortal(
    <div className="fixed inset-0 z-[1000] flex items-end justify-center p-0 sm:items-center sm:p-4">
      <div className="absolute inset-0 bg-[#14181d]/55" aria-hidden="true" onClick={() => dismissible && onClose()} />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descriptionId : undefined}
        tabIndex={-1}
        className={cn(
          'relative flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-[var(--radius-panel)] border border-hairline bg-surface shadow-[var(--shadow-float)] sm:rounded-[var(--radius-panel)]',
          WIDTHS[size],
        )}
      >
        <header className="flex items-start gap-3 border-b border-hairline px-5 py-4">
          <div className="min-w-0 flex-1">
            <h2 id={titleId} className="text-base font-bold text-ink">
              {title}
            </h2>
            {description ? (
              <p id={descriptionId} className="mt-0.5 text-sm text-ink-muted">
                {description}
              </p>
            ) : null}
          </div>
          {hideCloseButton ? null : (
          <button
            type="button"
            onClick={onClose}
            disabled={!dismissible}
            aria-label={closeLabel ?? defaultCloseLabel()}
            className="-me-1.5 grid size-9 shrink-0 place-items-center rounded-lg text-ink-muted transition-colors hover:bg-surface-hover hover:text-ink disabled:opacity-40"
          >
            <X size={16} />
          </button>
          )}
        </header>
        <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>
        {footer ? (
          <footer className="flex flex-wrap items-center justify-end gap-2 border-t border-hairline bg-surface-2 px-5 py-3">
            {footer}
          </footer>
        ) : null}
      </div>
    </div>,
    document.body,
  )
}
