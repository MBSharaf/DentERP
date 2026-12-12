import { useEffect, useState } from 'react'

/**
 * Delays updating a fast-changing value (search box / autocomplete input) until the user
 * pauses typing, preventing redundant API calls on every keystroke.
 */
export function useDebounce<T>(value: T, delayMs = 280): T {
  const [debounced, setDebounced] = useState(value)

  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delayMs)
    return () => window.clearTimeout(timer)
  }, [value, delayMs])

  return debounced
}
