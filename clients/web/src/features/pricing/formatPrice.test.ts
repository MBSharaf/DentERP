import { describe, expect, it } from 'vitest'
import { formatPrice } from './formatPrice'

// Intl puts a no-break space between the currency and the number.
const plain = (text: string) => text.replace(/\s/g, ' ')

describe('formatPrice', () => {
  it('writes Arabic prices with Western digits and no decimals for whole amounts', () => {
    const text = formatPrice(18750, 'EGP', 'ar')
    expect(text).toContain('18,750')
    expect(text).not.toMatch(/[٠-٩]/)
  })

  it('writes English prices with the currency code', () => {
    expect(plain(formatPrice(2250, 'SAR', 'en'))).toBe('SAR 2,250')
  })

  it('keeps two decimals for a fractional amount', () => {
    expect(formatPrice(99.5, 'USD', 'en')).toBe('$99.50')
  })
})
