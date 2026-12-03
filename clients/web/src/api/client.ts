import createClient, { type Middleware } from 'openapi-fetch'
import type { paths } from './schema'

export const API_BASE_URL =
  import.meta.env.VITE_API_URL?.replace(/\/+$/, '') || 'http://localhost:5280'

const STORAGE_KEY = 'denterp_auth_v1'

export interface UserPermissions {
  canViewAllCases: boolean
  canCreateCases: boolean
  canAssignTechnicians: boolean
  canManageCatalog: boolean
  canManageDoctors: boolean
  canManageInvoices: boolean
  canManageInventory: boolean
  canViewFinance: boolean
  canViewPrices: boolean
  onlyAssignedCases: boolean
}

export interface SubscriptionPlan {
  code: string
  nameAr: string
  nameEn: string
  durationDays: number
  months: number
  priceEgp: number
  savingsEgp: number
  badgeAr: string
  badgeEn: string
}

export interface GraceRequestSummary {
  id: string
  tenantId: string
  labNameAr: string
  requestedByName: string
  requestedDays: number
  reason: string
  status: string
  approvedDays?: number | null
  adminNotes?: string | null
  reviewedByName?: string | null
  reviewedAtUtc?: string | null
  createdAtUtc: string
}

export interface SubscriptionPaymentRecord {
  id: string
  planCode: string
  planNameAr: string
  durationDays: number
  amountEgp: number
  paymentMethod: string
  referenceNumber: string
  wasEarlyRenewal: boolean
  periodStartsAtUtc: string
  periodEndsAtUtc: string
  paidByName: string
  paidAtUtc: string
}

export interface TenantSubscription {
  planCode: string
  planName: string
  planNameEn: string
  currentPlanPriceEgp: number
  monthlyPriceEgp: number
  currencyCode: string
  status: string
  isTrial: boolean
  isExpired: boolean
  isInGracePeriod: boolean
  graceDaysGranted: number
  graceUsedInCurrentCycle: boolean
  canRequestGracePeriod: boolean
  showExpiryWarning: boolean
  startedAtUtc: string
  endsAtUtc: string
  queuedPlanStartsAtUtc?: string | null
  daysRemaining: number
  totalSecondsRemaining: number
  lastRenewalReference?: string | null
  latestGraceRequest?: GraceRequestSummary | null
  availablePlans?: SubscriptionPlan[]
  paymentHistory?: SubscriptionPaymentRecord[]
}

export interface StoredAuth {
  accessToken: string
  refreshToken: string
  accessTokenExpiresAtUtc: string
  user: {
    userId: string
    tenantId?: string | null
    labNameAr?: string | null
    labNameEn?: string | null
    fullName: string
    email: string
    phone: string
    role: string
    canViewPrices: boolean
    hasFinancePin: boolean
    preferredLang: string
    preferredTheme: string
    specialtyLabel?: string
    allowedStagesCsv?: string
    allowedCategoriesCsv?: string
    permissions?: UserPermissions
    subscription?: TenantSubscription | null
  }
}

export function loadStoredAuth(): StoredAuth | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as StoredAuth
    if (!parsed?.accessToken || !parsed?.user) return null
    return parsed
  } catch {
    return null
  }
}

export function saveStoredAuth(auth: StoredAuth | null): void {
  if (!auth) {
    localStorage.removeItem(STORAGE_KEY)
  } else {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(auth))
  }
}

let refreshPromise: Promise<string | null> | null = null
let onAuthExpiredCallback: (() => void) | null = null
let onSubscriptionExpiredCallback: ((detail?: string) => void) | null = null

export function setAuthExpiredHandler(cb: (() => void) | null) {
  onAuthExpiredCallback = cb
}

export function setSubscriptionExpiredHandler(cb: ((detail?: string) => void) | null) {
  onSubscriptionExpiredCallback = cb
}

async function refreshAccessToken(): Promise<string | null> {
  if (refreshPromise) return refreshPromise
  const current = loadStoredAuth()
  if (!current?.refreshToken) return null

  refreshPromise = (async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken: current.refreshToken }),
      })
      if (!res.ok) {
        saveStoredAuth(null)
        onAuthExpiredCallback?.()
        return null
      }
      const next = (await res.json()) as StoredAuth
      saveStoredAuth(next)
      return next.accessToken
    } catch {
      return null
    } finally {
      refreshPromise = null
    }
  })()

  return refreshPromise
}

const authMiddleware: Middleware = {
  async onRequest({ request }) {
    const auth = loadStoredAuth()
    if (auth?.accessToken && !request.headers.has('Authorization')) {
      request.headers.set('Authorization', `Bearer ${auth.accessToken}`)
    }
    return request
  },
  async onResponse({ request, response }) {
    if (response.status === 401 && !request.url.includes('/api/v1/auth/')) {
      const newToken = await refreshAccessToken()
      if (newToken) {
        const retryHeaders = new Headers(request.headers)
        retryHeaders.set('Authorization', `Bearer ${newToken}`)
        return fetch(request.url, {
          method: request.method,
          headers: retryHeaders,
          body: request.method === 'GET' || request.method === 'HEAD' ? undefined : await request.clone().blob(),
        })
      }
    }
    return response
  },
}

export const apiClient = createClient<paths>({
  baseUrl: API_BASE_URL,
})

apiClient.use(authMiddleware)

export function extractApiError(error: unknown, fallback = 'Request failed'): string {
  if (!error || typeof error !== 'object') return fallback
  const obj = error as Record<string, unknown>
  if (typeof obj.detail === 'string' && obj.detail) return obj.detail
  if (typeof obj.title === 'string' && obj.title) return obj.title
  if (typeof obj.message === 'string' && obj.message) return obj.message
  return fallback
}

/** Authenticated fetch wrapper supporting automatic token refresh for JSON, FormData, and Blob streams. */
export async function authedFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const url = path.startsWith('http') ? path : `${API_BASE_URL}${path}`
  const auth = loadStoredAuth()
  const headers = new Headers(init.headers)
  if (auth?.accessToken) {
    headers.set('Authorization', `Bearer ${auth.accessToken}`)
  }

  let res = await fetch(url, { ...init, headers })
  if (res.status === 401 && !url.includes('/api/v1/auth/')) {
    const newToken = await refreshAccessToken()
    if (newToken) {
      headers.set('Authorization', `Bearer ${newToken}`)
      res = await fetch(url, { ...init, headers })
    }
  }
  if (res.status === 402 && !url.includes('/api/v1/auth/') && !url.includes('/api/v1/lab/subscription')) {
    let detail: string | undefined
    try {
      const cloned = (await res.clone().json()) as Record<string, unknown>
      if (typeof cloned.detail === 'string') detail = cloned.detail
    } catch {
      // ignore
    }
    onSubscriptionExpiredCallback?.(detail)
  }
  return res
}

export async function authedJson<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers)
  if (!(init.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }
  const res = await authedFetch(path, { ...init, headers })
  if (!res.ok) {
    let message = `HTTP ${res.status}`
    try {
      const err = (await res.json()) as Record<string, unknown>
      message = extractApiError(err, message)
    } catch {
      // keep status message
    }
    throw new Error(message)
  }
  if (res.status === 204) return undefined as T
  return (await res.json()) as T
}

export async function downloadAuthedFile(path: string, fallbackFileName: string): Promise<void> {
  const res = await authedFetch(path, { method: 'GET' })
  if (!res.ok) {
    let message = `Download failed (${res.status})`
    try {
      const err = (await res.json()) as Record<string, unknown>
      message = extractApiError(err, message)
    } catch {
      // ignore
    }
    throw new Error(message)
  }
  const blob = await res.blob()
  const disposition = res.headers.get('content-disposition')
  let fileName = fallbackFileName
  if (disposition) {
    const utf8Match = /filename\*=UTF-8''([^;]+)/i.exec(disposition)
    const plainMatch = /filename="?([^";]+)"?/i.exec(disposition)
    if (utf8Match?.[1]) fileName = decodeURIComponent(utf8Match[1])
    else if (plainMatch?.[1]) fileName = plainMatch[1]
  }
  const blobUrl = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = blobUrl
  a.download = fileName
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(blobUrl), 5000)
}

export async function fetchAuthedBlobUrl(path: string): Promise<string | null> {
  const res = await authedFetch(path, { method: 'GET' })
  if (!res.ok) return null
  const blob = await res.blob()
  return URL.createObjectURL(blob)
}
