import { useState } from 'react'

const NOT_SEEN = Symbol('not-seen')

/**
 * Calls `onChange` during render when `value` differs from the last one seen (and on first render).
 * This is React's "adjust state when a prop changes" pattern: it replaces a `useEffect` that copies
 * a prop or server data into state, and avoids the extra render that effect causes.
 * `onChange` may only set state of the calling component.
 */
export function useOnValueChange<T>(value: T, onChange: (value: T) => void): void {
  const [seen, setSeen] = useState<T | typeof NOT_SEEN>(NOT_SEEN)
  if (!Object.is(seen, value)) {
    setSeen(value)
    onChange(value)
  }
}
