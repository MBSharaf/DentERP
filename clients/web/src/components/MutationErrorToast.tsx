import { useEffect, useState } from 'react'

/** Event fired by the global MutationCache when a mutation fails and has no error handler of its own. */
export const MUTATION_ERROR_EVENT = 'denttag:mutation-error'

const TOAST_MS = 6000
const CLOSE_LABEL: Record<string, string> = { ar: 'إغلاق', fr: 'Fermer' }

/**
 * One shared, screen-reader-announced error toast, so no failed save is silent
 * even on screens that forgot to handle errors themselves.
 */
export function MutationErrorToast() {
  const [message, setMessage] = useState<string | null>(null)

  useEffect(() => {
    let timer: number | undefined
    const onError = (e: Event) => {
      setMessage((e as CustomEvent<string>).detail)
      window.clearTimeout(timer)
      timer = window.setTimeout(() => setMessage(null), TOAST_MS)
    }
    window.addEventListener(MUTATION_ERROR_EVENT, onError)
    return () => {
      window.removeEventListener(MUTATION_ERROR_EVENT, onError)
      window.clearTimeout(timer)
    }
  }, [])

  return (
    <div role="alert" aria-live="assertive" className="pointer-events-none fixed inset-x-0 bottom-4 z-[1000] flex justify-center px-4">
      {message && (
        <div className="pointer-events-auto flex max-w-md items-start gap-3 rounded-xl border px-4 py-3 text-sm font-semibold shadow-lg"
          style={{ background: 'var(--bg-surface-solid)', borderColor: 'var(--semantic-danger, #b42318)', color: 'var(--ink-primary)' }}>
          <span className="min-w-0 flex-1">{message}</span>
          <button type="button" onClick={() => setMessage(null)} aria-label={CLOSE_LABEL[document.documentElement.lang] ?? 'Close'}
            className="shrink-0 rounded px-1 text-base leading-none opacity-70 hover:opacity-100">×</button>
        </div>
      )}
    </div>
  )
}
