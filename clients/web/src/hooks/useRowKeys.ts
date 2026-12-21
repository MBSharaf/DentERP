import { useCallback, useState } from 'react'

const newKey = () => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`)

/**
 * Stable React keys for an editable list whose items have no id of their own.
 * Rows added at the end get new keys; call `removeAt` together with removing the row,
 * so the remaining rows keep their keys (and their inputs keep focus).
 */
export function useRowKeys(count: number): { keyAt: (index: number) => string; removeAt: (index: number) => void } {
  const [keys, setKeys] = useState<string[]>(() => Array.from({ length: count }, newKey))
  if (keys.length !== count) {
    setKeys((prev) =>
      prev.length < count ? [...prev, ...Array.from({ length: count - prev.length }, newKey)] : prev.slice(0, count),
    )
  }
  const removeAt = useCallback((index: number) => setKeys((prev) => prev.filter((_, i) => i !== index)), [])
  const keyAt = useCallback((index: number) => keys[index] ?? `row-${index}`, [keys])
  return { keyAt, removeAt }
}
