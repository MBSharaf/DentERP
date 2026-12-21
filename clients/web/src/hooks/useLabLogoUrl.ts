import { useQuery } from '@tanstack/react-query'
import { authedJson, fetchAuthedBlobUrl } from '../api/client'
import { useAuth } from '../context/useAuth'

/** Query keys the lab profile screen invalidates after the logo changes. */
export const LAB_PROFILE_QUERY_KEY = ['lab-profile'] as const

export const LAB_LOGO_QUERY_KEY = ['lab-logo'] as const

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
