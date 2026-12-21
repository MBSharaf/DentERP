import type { HTMLAttributes, ReactNode } from 'react'
import { cn } from '../../lib/cn'

interface CardProps extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode
  /** `hero` is the inverted panel for the one figure a screen is about. */
  variant?: 'default' | 'hero'
  /** Hover affordance. On by default only when the card itself is clickable. */
  interactive?: boolean
}

/** Flat surface with a hairline border, the base container of every screen. */
export function Card({ children, variant = 'default', interactive, className = '', ...props }: CardProps) {
  const hoverable = interactive ?? Boolean(props.onClick)
  const surface = variant === 'hero' ? 'bento-hero' : `bento-card ${hoverable ? 'bento-card-interactive cursor-pointer' : ''}`
  return (
    <div className={cn('overflow-hidden', surface, className)} {...props}>
      <div className="relative h-full">{children}</div>
    </div>
  )
}
