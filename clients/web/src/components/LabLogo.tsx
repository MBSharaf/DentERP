import { useQuery } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { authedJson, fetchAuthedBlobUrl } from '../api/client'
import { useAuth } from '../context/AuthContext'

/** Query keys the lab profile screen invalidates after the logo changes. */
export const LAB_PROFILE_QUERY_KEY = ['lab-profile'] as const
export const LAB_LOGO_QUERY_KEY = ['lab-logo'] as const

const DEFAULT_LOGO_SIZE = 40

interface LabProfileLogoFlag {
  hasLogo: boolean
}

/** Object URL of the signed-in lab's own logo, or null when the lab has none (or the user has no lab). */
export function useLabLogoUrl(): string | null {
  const { user } = useAuth()
  const hasLab = Boolean(user?.tenantId)

  const profile = useQuery({
    queryKey: LAB_PROFILE_QUERY_KEY,
    queryFn: () => authedJson<LabProfileLogoFlag>('/api/v1/lab/profile'),
    enabled: hasLab,
    staleTime: Infinity,
  })
  const hasLogo = Boolean(profile.data?.hasLogo)

  const logo = useQuery({
    queryKey: LAB_LOGO_QUERY_KEY,
    queryFn: () => fetchAuthedBlobUrl('/api/v1/lab/profile/logo'),
    enabled: hasLab && hasLogo,
    staleTime: Infinity,
  })

  // The object URL is shared by every logo on screen through the query cache, so it is never revoked here.
  return hasLogo ? (logo.data ?? null) : null
}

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
