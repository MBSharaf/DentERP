import { useCallback, useState } from 'react'

type PageUpdate = number | ((current: number) => number)

/**
 * A page number that goes back to 1 whenever `resetKey` changes (a search term, a filter...).
 * The reset is worked out during render, so there is no effect and no extra render.
 */
export function useResettablePage(resetKey: string): readonly [number, (next: PageUpdate) => void] {
  const [state, setState] = useState({ key: resetKey, page: 1 })
  const page = state.key === resetKey ? state.page : 1

  const setPage = useCallback(
    (next: PageUpdate) =>
      setState((prev) => {
        const current = prev.key === resetKey ? prev.page : 1
        return { key: resetKey, page: typeof next === 'function' ? next(current) : next }
      }),
    [resetKey],
  )
  return [page, setPage] as const
}
