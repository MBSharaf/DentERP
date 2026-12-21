import { act, renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { useDebounce } from './useDebounce'
import { useOnValueChange } from './useOnValueChange'
import { useResettablePage } from './useResettablePage'
import { useRowKeys } from './useRowKeys'

describe('useResettablePage', () => {
  it('goes back to page 1 when the search changes', () => {
    const { result, rerender } = renderHook(({ key }) => useResettablePage(key), { initialProps: { key: 'a' } })
    act(() => result.current[1](3))
    expect(result.current[0]).toBe(3)
    rerender({ key: 'b' })
    expect(result.current[0]).toBe(1)
  })

  it('supports updater functions', () => {
    const { result } = renderHook(() => useResettablePage('x'))
    act(() => result.current[1]((p) => p + 1))
    act(() => result.current[1]((p) => p + 1))
    expect(result.current[0]).toBe(3)
  })
})

describe('useRowKeys', () => {
  it('keeps the keys of the rows that stay when one is removed', () => {
    const { result, rerender } = renderHook(({ count }) => useRowKeys(count), { initialProps: { count: 3 } })
    const [first, , third] = [0, 1, 2].map((i) => result.current.keyAt(i))
    act(() => result.current.removeAt(1))
    rerender({ count: 2 })
    expect(result.current.keyAt(0)).toBe(first)
    expect(result.current.keyAt(1)).toBe(third)
  })

  it('gives a new key to an added row', () => {
    const { result, rerender } = renderHook(({ count }) => useRowKeys(count), { initialProps: { count: 1 } })
    const first = result.current.keyAt(0)
    rerender({ count: 2 })
    expect(result.current.keyAt(1)).not.toBe(first)
  })
})

describe('useOnValueChange', () => {
  it('calls back on first render and only when the value changes', () => {
    const onChange = vi.fn()
    const { rerender } = renderHook(({ value }) => useOnValueChange(value, onChange), { initialProps: { value: 1 } })
    rerender({ value: 1 })
    rerender({ value: 2 })
    expect(onChange.mock.calls).toEqual([[1], [2]])
  })
})

describe('useDebounce', () => {
  it('waits for the pause before updating', () => {
    vi.useFakeTimers()
    const { result, rerender } = renderHook(({ value }) => useDebounce(value, 300), { initialProps: { value: 'a' } })
    rerender({ value: 'ab' })
    expect(result.current).toBe('a')
    act(() => vi.advanceTimersByTime(300))
    expect(result.current).toBe('ab')
    vi.useRealTimers()
  })
})
