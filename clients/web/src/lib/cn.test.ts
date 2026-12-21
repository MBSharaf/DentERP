import { describe, expect, it } from 'vitest'
import { cn } from './cn'

describe('cn', () => {
  it('lets a later Tailwind utility win over an earlier one', () => {
    expect(cn('p-2 text-sm', 'p-4')).toBe('text-sm p-4')
  })

  it('drops falsy conditional classes', () => {
    const isActive = false
    expect(cn('rounded', isActive && 'bg-coral', undefined, null)).toBe('rounded')
  })
})
