import { useCallback, useEffect, useRef, useState } from 'react'

const DEFAULT_VISIBLE_MS = 3500

/** A short status message (a toast) that clears itself after a few seconds. */
export function useTimedMessage(visibleMs = DEFAULT_VISIBLE_MS): readonly [string | null, (message: string) => void] {
  const [message, setMessage] = useState<string | null>(null)
  const timer = useRef<number | undefined>(undefined)

  const show = useCallback(
    (next: string) => {
      window.clearTimeout(timer.current)
      setMessage(next)
      timer.current = window.setTimeout(() => setMessage(null), visibleMs)
    },
    [visibleMs],
  )

  useEffect(() => () => window.clearTimeout(timer.current), [])

  return [message, show] as const
}
