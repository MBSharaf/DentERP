import type { ReactNode } from 'react'

const TONES = {
  neutral: 'bg-surface-subtle text-ink-secondary',
  teal: 'bg-teal-tint text-teal-ink',
  coral: 'bg-coral-tint text-coral-ink',
  success: 'bg-[var(--semantic-success-bg)] text-success',
  warning: 'bg-[var(--semantic-warning-bg)] text-warning',
  danger: 'bg-[var(--semantic-danger-bg)] text-danger',
  info: 'bg-[var(--semantic-info-bg)] text-info',
} as const

export type BadgeTone = keyof typeof TONES

/** Short status label. Colour supports the text, never replaces it. */
export function Badge({ tone = 'neutral', children, className = '' }: { tone?: BadgeTone; children: ReactNode; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-semibold whitespace-nowrap ${TONES[tone]} ${className}`}>
      {children}
    </span>
  )
}
