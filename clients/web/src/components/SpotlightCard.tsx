import { useRef, type HTMLAttributes, type MouseEvent, type ReactNode } from 'react'

interface SpotlightCardProps extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode
  variant?: 'default' | 'hero'
  interactive?: boolean
}

export function SpotlightCard({
  children,
  variant = 'default',
  interactive = true,
  className = '',
  onMouseMove,
  ...props
}: SpotlightCardProps) {
  const ref = useRef<HTMLDivElement>(null)

  const handleMouseMove = (e: MouseEvent<HTMLDivElement>) => {
    const el = ref.current
    if (el) {
      const rect = el.getBoundingClientRect()
      el.style.setProperty('--mx', `${e.clientX - rect.left}px`)
      el.style.setProperty('--my', `${e.clientY - rect.top}px`)
    }
    onMouseMove?.(e)
  }

  return (
    <div
      ref={ref}
      onMouseMove={handleMouseMove}
      className={`group overflow-hidden ${
        variant === 'hero'
          ? 'bento-hero'
          : `bento-card ${interactive ? 'bento-card-interactive' : ''}`
      } ${className}`}
      {...props}
    >
      {/* Pointer-following subtle studio spotlight */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -inset-px rounded-[inherit] opacity-0 transition-opacity duration-300 group-hover:opacity-100"
        style={{
          background:
            variant === 'hero'
              ? 'radial-gradient(360px circle at var(--mx, 50%) var(--my, 50%), rgba(118, 171, 174, 0.24), transparent 62%)'
              : 'radial-gradient(340px circle at var(--mx, 50%) var(--my, 50%), var(--spotlight-color), transparent 62%)',
        }}
      />
      <div className="relative z-10 h-full">{children}</div>
    </div>
  )
}
