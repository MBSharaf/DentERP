import type { CSSProperties } from 'react'

// Theme-token styles shared by the intake form's controls (the tokens switch with light/dark).

export const FIELD_CLASS = 'ui-control w-full'
export const LABEL_CLASS = 'mb-1.5 block text-xs font-semibold'

export const LABEL_STYLE: CSSProperties = { color: 'var(--ink-secondary)' }

export const SOLID_CONTROL_STYLE: CSSProperties = {
  backgroundColor: 'var(--bg-surface-solid)',
  borderColor: 'var(--border-hairline)',
  color: 'var(--ink-primary)',
}

export const SUBTLE_CONTROL_STYLE: CSSProperties = {
  backgroundColor: 'var(--bg-surface-2)',
  borderColor: 'var(--border-hairline)',
  color: 'var(--ink-primary)',
}

export const PANEL_STYLE: CSSProperties = { backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }
export const TILE_STYLE: CSSProperties = { backgroundColor: 'var(--bg-surface-solid)', borderColor: 'var(--border-hairline)' }
export const TEAL_CHIP_STYLE: CSSProperties = { backgroundColor: 'var(--bg-teal-tint)', color: 'var(--brand-teal-ink)' }
