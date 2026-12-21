import type { ButtonHTMLAttributes, ReactNode } from 'react'
import {
  CircleNotch,
  type IconComponent,
} from '../icons'
import { cn } from '../../lib/cn'

const VARIANTS = {
  primary: 'btn-coral',
  secondary: 'btn-surface',
  ghost: 'text-ink-secondary hover:bg-surface-hover hover:text-ink',
  danger: 'bg-[var(--semantic-danger)] text-white hover:brightness-95',
} as const

const SIZES = {
  sm: 'h-8 gap-1.5 px-3 text-xs',
  md: 'h-10 gap-2 px-4 text-sm',
} as const

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: keyof typeof VARIANTS
  size?: keyof typeof SIZES
  icon?: IconComponent
  /** Shows a spinner, disables the button and announces the busy state. */
  loading?: boolean
  children?: ReactNode
}

export function Button({
  variant = 'secondary',
  size = 'md',
  icon: Icon,
  loading = false,
  disabled,
  type = 'button',
  className = '',
  children,
  ...props
}: ButtonProps) {
  const LeadingIcon = loading ? CircleNotch : Icon
  return (
    <button
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cn(
        'inline-flex shrink-0 cursor-pointer items-center justify-center rounded-[var(--radius-control)] font-semibold whitespace-nowrap transition-colors disabled:cursor-not-allowed disabled:opacity-55',
        VARIANTS[variant],
        SIZES[size],
        className,
      )}
      {...props}
    >
      {LeadingIcon ? <LeadingIcon size={size === 'sm' ? 13 : 15} className={loading ? 'animate-spin' : undefined} /> : null}
      {children}
    </button>
  )
}
