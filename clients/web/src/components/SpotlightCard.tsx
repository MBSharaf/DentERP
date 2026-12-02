import { useRef, type HTMLAttributes, type MouseEvent, type ReactNode } from 'react'

interface SpotlightCardProps extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode
  variant?: 'default' | 'hero'
  interactive?: boolean
  /** Enables refined Apple-style 3D perspective pointer tilt */
  tilt3d?: boolean
}

export function SpotlightCard({
  children,
  variant = 'default',
  interactive = true,
  tilt3d = false,
  className = '',
  onMouseMove,
  onMouseLeave,
  ...props
}: SpotlightCardProps) {
  const ref = useRef<HTMLDivElement>(null)

  const handleMouseMove = (e: MouseEvent<HTMLDivElement>) => {
    const el = ref.current
    if (el) {
      const rect = el.getBoundingClientRect()
      const x = e.clientX - rect.left
      const y = e.clientY - rect.top
      el.style.setProperty('--mx', `${x}px`)
      el.style.setProperty('--my', `${y}px`)

      if (tilt3d && rect.width > 0 && rect.height > 0) {
        const px = x / rect.width - 0.5
        const py = y / rect.height - 0.5
        const rx = (-py * 7).toFixed(2)
        const ry = (px * 7).toFixed(2)
        el.style.transform = `perspective(950px) rotateX(${rx}deg) rotateY(${ry}deg) translateY(-3px)`
      }
    }
    onMouseMove?.(e)
  }

  const handleMouseLeave = (e: MouseEvent<HTMLDivElement>) => {
    const el = ref.current
    if (el && tilt3d) {
      el.style.transform = ''
    }
    onMouseLeave?.(e)
  }

  return (
    <div
      ref={ref}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      className={`group overflow-hidden ${
        variant === 'hero'
          ? 'bento-hero'
          : `bento-card ${interactive ? 'bento-card-interactive' : ''}`
      } ${className}`}
      style={{
        willChange: tilt3d ? 'transform' : undefined,
        transformStyle: tilt3d ? 'preserve-3d' : undefined,
        ...props.style,
      }}
      {...props}
    >
      {/* Pointer-following studio spotlight */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -inset-px rounded-[inherit] opacity-0 transition-opacity duration-300 group-hover:opacity-100"
        style={{
          background:
            variant === 'hero'
              ? 'radial-gradient(380px circle at var(--mx, 50%) var(--my, 50%), rgba(118, 171, 174, 0.28), transparent 62%)'
              : 'radial-gradient(340px circle at var(--mx, 50%) var(--my, 50%), var(--spotlight-color), transparent 62%)',
        }}
      />
      <div className="relative z-10 h-full">{children}</div>
    </div>
  )
}
