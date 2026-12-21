import type { ReactNode } from 'react'
import { useLabLogoUrl } from '../hooks/useLabLogoUrl'


const DEFAULT_LOGO_SIZE = 40



interface LabLogoProps {
  size?: number
  /** Shown when the lab has not uploaded a logo. */
  fallback?: ReactNode
  className?: string
}

/** The lab's uploaded logo on a white tile, so any logo colours read on light and dark themes. */
export function LabLogo({ size = DEFAULT_LOGO_SIZE, fallback = null, className = '' }: LabLogoProps) {
  const url = useLabLogoUrl()
  if (!url) return <>{fallback}</>
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center overflow-hidden rounded-xl bg-white p-1 shadow-xs ${className}`}
      style={{ width: size, height: size }}
    >
      <img src={url} alt="" loading="lazy" decoding="async" className="h-full w-full object-contain" />
    </span>
  )
}
