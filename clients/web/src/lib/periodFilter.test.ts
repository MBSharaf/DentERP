import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createDefaultPeriodFilter, resolvePeriodBounds, type PeriodFilterValue } from './periodFilter'

const base = (patch: Partial<PeriodFilterValue>): PeriodFilterValue => ({ ...createDefaultPeriodFilter(), ...patch })

describe('resolvePeriodBounds', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 11, 21, 12, 0, 0))
  })
  afterEach(() => vi.useRealTimers())

  it('has no bounds for "all"', () => {
    const bounds = resolvePeriodBounds(base({ mode: 'all' }), 'en')
    expect(bounds.fromIso).toBeUndefined()
    expect(bounds.toIso).toBeUndefined()
  })

  it('covers the last 7 days including today for "week"', () => {
    const bounds = resolvePeriodBounds(base({ mode: 'week' }), 'en')
    expect(bounds.fromIso).toBe('2026-12-15T00:00:00Z')
    expect(bounds.toIso).toBe('2026-12-21T23:59:59Z')
  })

  it('covers the whole current month for "month"', () => {
    const bounds = resolvePeriodBounds(base({ mode: 'month' }), 'en')
    expect(bounds.fromIso).toBe('2026-12-01T00:00:00Z')
    expect(bounds.toIso).toBe('2026-12-31T23:59:59Z')
  })

  it('knows February of a leap year', () => {
    const bounds = resolvePeriodBounds(base({ mode: 'specific-month', specificMonth: '2028-02' }), 'en')
    expect(bounds.toIso).toBe('2028-02-29T23:59:59Z')
  })

  it('swaps an exact range entered backwards', () => {
    const bounds = resolvePeriodBounds(
      base({ mode: 'custom-days', useExactRange: true, fromDate: '2026-12-10', toDate: '2026-12-01' }),
      'en',
    )
    expect(bounds.fromIso).toBe('2026-12-01T00:00:00Z')
    expect(bounds.toIso).toBe('2026-12-10T23:59:59Z')
  })

  it('clamps a trailing-days count to at least one day', () => {
    const bounds = resolvePeriodBounds(base({ mode: 'custom-days', useExactRange: false, daysCount: -5 }), 'en')
    expect(bounds.fromIso).toBe('2026-12-21T00:00:00Z')
  })
})
