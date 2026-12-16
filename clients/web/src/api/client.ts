import createClient, { type Middleware } from 'openapi-fetch'
import type { paths } from './schema'

// Same-origin relative `/api/...` by default (works seamlessly via Vite proxy on Desktop/Mobile LAN/HTTPS AND Nginx/IIS in Production!)
const configuredApiUrl = (import.meta.env.VITE_API_URL ?? import.meta.env.VITE_API_BASE_URL ?? '').trim()
export const API_BASE_URL = configuredApiUrl.replace(/\/+$/, '')

const STORAGE_KEY = 'denttag_auth_v1'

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
  canManageBlocks?: boolean
  canLinkCaseBlocks?: boolean
  canEditCases?: boolean
  canDeleteCases?: boolean
}

export interface PlatformPermissions {
  canViewCeoAnalytics: boolean
  canApprovePayments: boolean
  canApproveGraceRequests: boolean
  maxGraceApprovalDays: number
  canManageTenants: boolean
  canManagePromoCodes: boolean
  canSendBroadcasts: boolean
  canManagePlatformStaff: boolean
  canViewAuditLogs: boolean
  canExportReports: boolean
  canViewFinance: boolean
  canManageSupportTickets: boolean
}

export interface PlatformFinanceSummary {
  mrrEgp: number
  cashCollectedThisMonthEgp: number
  cashCollectedQuarterEgp: number
  cashCollectedAllTimeEgp: number
  totalPromoDiscountsGivenEgp: number
  confirmedPaymentsCount: number
  methodBreakdown: { method: string; count: number; totalEgp: number }[]
  planBreakdown: { planCode: string; planNameAr: string; labsCount: number; revenueEgp: number }[]
  monthlySeries: { labelAr: string; labelEn: string; cashCollectedEgp: number; newLabsCount: number; paymentsCount: number }[]
  ledger: {
    id: string
    tenantId: string
    labNameAr: string
    planCode: string
    planNameAr: string
    amountEgp: number
    paymentMethod: string
    referenceNumber: string
    wasEarlyRenewal: boolean
    periodStartsAtUtc: string
    periodEndsAtUtc: string
    paidByName: string
    paidAtUtc: string
  }[]
}

export interface SupportTicketReply {
  id: string
  authorName: string
  authorRole: string
  isFromPlatform: boolean
  message: string
  createdAtUtc: string
}

export interface SupportTicketSummary {
  id: string
  ticketNumber: string
  tenantId: string
  labNameAr: string
  createdByName: string
  createdByPhone: string
  category: string
  priority: number // 0=Normal, 1=High, 2=Urgent
  subject: string
  status: number // 0=Open, 1=InProgress, 2=Resolved, 3=Closed
  assignedToName?: string | null
  hasAttachment: boolean
  repliesCount: number
  createdAtUtc: string
  updatedAtUtc: string
}

export interface SupportTicketDetail extends Omit<SupportTicketSummary, 'repliesCount'> {
  description: string
  attachmentFileName?: string | null
  resolvedAtUtc?: string | null
  replies: SupportTicketReply[]
}

export interface AppNotificationItem {
  id: string
  category: string
  severity: string
  titleAr: string
  bodyAr: string
  titleEn?: string | null
  bodyEn?: string | null
  titleFr?: string | null
  bodyFr?: string | null
  eventType?: string | null
  actionRoute: string
  entityId?: string | null
  isRead: boolean
  createdAtUtc: string
}

export interface NotificationsFeed {
  unreadCount: number
  items: AppNotificationItem[]
  categoryUnreadCounts?: Record<string, number> | null
}

export interface PlatformSearchHit {
  id: string
  title: string
  subtitle: string
  kind: string
  badge?: string | null
}

export interface PlatformGlobalSearchResult {
  labs: PlatformSearchHit[]
  payments: PlatformSearchHit[]
  tickets: PlatformSearchHit[]
  staff: PlatformSearchHit[]
}

export interface PlatformStaffItem {
  id: string
  fullName: string
  email: string
  phone: string
  role: string
  isActive: boolean
  permissions: PlatformPermissions
  createdAtUtc: string
}

export type CheckoutStatusName = 'Pending' | 'Paid' | 'Failed'

export type PaymentMethodName = 'InstaPay' | 'Wallet'

/** A subscription payment the lab sent by InstaPay or wallet. Pending = under review, Failed = rejected. */
export interface CheckoutStatus {
  checkoutId: string
  status: CheckoutStatusName
  planCode: string
  planNameAr: string
  amountEgp: number
  paymentMethod: string
  transferReference: string
  senderPhone?: string | null
  failureReason?: string | null
  createdAtUtc: string
  paidAtUtc?: string | null
  reviewedAtUtc?: string | null
  subscriptionEndsAtUtc?: string | null
}

/** A reported transfer in the platform's review queue. */
export interface PaymentReview {
  checkoutId: string
  tenantId: string
  labNameAr: string
  status: CheckoutStatusName
  planCode: string
  planNameAr: string
  originalPriceEgp: number
  discountEgp: number
  amountEgp: number
  promoCode?: string | null
  paymentMethod: string
  transferReference: string
  senderPhone?: string | null
  createdByName: string
  createdAtUtc: string
  failureReason?: string | null
  reviewedByName?: string | null
  reviewedAtUtc?: string | null
}

/** Body of every paginated list endpoint (PagedResult<T> on the server). */
export interface PagedResult<T> {
  items: T[]
  page: number
  pageSize: number
  totalCount: number
  totalPages: number
}

export interface PromoCodeItem {
  id: string
  code: string
  description: string
  discountType: number // 0=FixedEgp, 1=Percentage
  discountValue: number
  applicablePlanCode?: string | null
  maxRedemptions?: number | null
  usedCount: number
  expiresAtUtc?: string | null
  isActive: boolean
  createdByName: string
  createdAtUtc: string
}

export interface PromoValidationResult {
  isValid: boolean
  errorAr?: string | null
  code?: string | null
  originalPriceEgp: number
  discountAmountEgp: number
  finalPriceEgp: number
}

export interface PlatformAnnouncementItem {
  id: string
  title: string
  message: string
  severity: string // Info | Success | Warning
  targetTenantId?: string | null
  targetLabNameAr?: string | null
  isActive: boolean
  expiresAtUtc?: string | null
  createdByName: string
  createdAtUtc: string
}

export interface PlatformAuditLogItem {
  id: string
  tenantId?: string | null
  labNameAr?: string | null
  actorName: string
  actorRole: string
  action: string
  entityType: string
  entityId: string
  detailsJson: string
  isAlert: boolean
  createdAtUtc: string
}

export interface CeoDashboardData {
  mrrEgp: number
  cashCollectedThisMonthEgp: number
  cashCollectedTotalEgp: number
  pendingGraceRequestsCount: number
  totalLabsCount: number
  activePaidLabsCount: number
  activeTrialLabsCount: number
  inGracePeriodCount: number
  expiredOrSuspendedCount: number
  trialToPaidConversionPct: number
  churnRatePct: number
  totalCasesPlatform: number
  casesThisMonthPlatform: number
  totalInvoicesPlatform: number
  totalStorageBytes: number
  platformStaffCount: number
  activePromoCodesCount: number
  planBreakdown: {
    planCode: string
    planNameAr: string
    labsCount: number
    revenueEgp: number
  }[]
  monthlySeries: {
    labelAr: string
    labelEn: string
    cashCollectedEgp: number
    newLabsCount: number
    paymentsCount: number
  }[]
  atRiskLabs: {
    tenantId: string
    labNameAr: string
    phonePrimary: string
    governorate: string
    riskType: string
    riskReasonAr: string
    daysRemaining: number
    casesCount: number
    subscriptionEndsAtUtc: string
  }[]
  securityAlerts: {
    id: string
    severity: string
    titleAr: string
    detailsAr: string
    actorName: string
    actorRole: string
    createdAtUtc: string
  }[]
}

export interface TenantProfile360 {
  id: string
  slug: string
  nameAr: string
  nameEn: string
  governorate: string
  city: string
  address: string
  phonePrimary: string
  email?: string | null
  ownerFullName: string
  ownerEmail?: string | null
  ownerPhone?: string | null
  subscriptionPlanCode: string
  subscriptionPlan: string
  status: string
  monthlyPriceEgp: number
  isExpired: boolean
  isInGracePeriod: boolean
  graceUsedInCurrentCycle: boolean
  daysRemaining: number
  trialStartedAtUtc: string
  subscriptionEndsAtUtc: string
  queuedPlanStartsAtUtc?: string | null
  lastRenewalReference?: string | null
  isActive: boolean
  createdAtUtc: string
  doctorsCount: number
  staffCount: number
  totalCasesCount: number
  activeCasesCount: number
  totalInvoicesCount: number
  storageBytesUsed: number
  lastActivityUtc?: string | null
  payments: SubscriptionPaymentRecord[]
  checkouts: CheckoutStatus[]
  graceRequests: GraceRequestSummary[]
  isPhoneVerified?: boolean
  isEmailVerified?: boolean
  termsAcceptedAtUtc?: string | null
  termsVersion?: string | null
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
  basePriceEgp?: number
  discountPercent?: number
  paidMonths?: number
  freeMonths?: number
  offerEndsAtUtc?: string | null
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
    platformPermissions?: PlatformPermissions | null
    mustChangePassword?: boolean
    doctorId?: string | null
    /** 0 Approved, 1 PendingApproval, 2 Rejected (platform review of self-registered labs) */
    labApprovalStatus?: number | null
    labRejectionReason?: string | null
    /** False only while the lab owner still has to open the link emailed at sign-up. */
    emailConfirmed?: boolean
    /** True when the lab owner runs at least one branch besides the home lab. */
    ownsSeveralLabs?: boolean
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

/** Server rule codes the owner can act on, in the UI language; anything else shows the server's text. */
const KNOWN_ERROR_CODES: Record<string, { ar: string; en: string; fr: string }> = {
  period_locked: {
    ar: 'الفترة دي مقفولة. سجّل بتاريخ بعد آخر يوم مقفول، أو اطلب من صاحب المعمل يفتحها.',
    en: 'This period is locked. Date it after the last locked day, or ask the lab owner to reopen it.',
    fr: 'Cette période est clôturée.',
  },
  insufficient_balance: {
    ar: 'الحساب مفيهوش رصيد كفاية.',
    en: 'The account does not hold enough.',
    fr: 'Solde insuffisant.',
  },
  future_date: {
    ar: 'التاريخ ده لسه مجاش.',
    en: 'That date is in the future.',
    fr: 'Cette date est dans le futur.',
  },
}

function uiLanguage(): 'ar' | 'en' | 'fr' {
  const lang = typeof document === 'undefined' ? 'ar' : document.documentElement.lang
  if (lang.startsWith('en')) return 'en'
  if (lang.startsWith('fr')) return 'fr'
  return 'ar'
}

export function extractApiError(error: unknown, fallback = 'Request failed'): string {
  if (!error || typeof error !== 'object') return fallback
  const obj = error as Record<string, unknown>
  const known = typeof obj.code === 'string' ? KNOWN_ERROR_CODES[obj.code] : undefined
  if (known) return known[uiLanguage()]
  if (typeof obj.detail === 'string' && obj.detail) return obj.detail
  if (typeof obj.title === 'string' && obj.title) return obj.title
  if (typeof obj.message === 'string' && obj.message) return obj.message
  return fallback
}

export const IS_DEMO_PREVIEW = import.meta.env.VITE_DEMO_PREVIEW === 'true'

export async function resetDemoPreview(): Promise<void> {
  if (import.meta.env.VITE_DEMO_PREVIEW === 'true') {
    const { resetDemoPreviewDb } = await import('./demoPreviewServer')
    resetDemoPreviewDb()
  }
}

let activePortalLinkToken: string | null = null

/** Scoped in-memory bearer token for a doctor opening a unique /doctor-portal/:token link without overwriting lab localStorage auth. */
export function setPortalLinkAccessToken(token: string | null): void {
  activePortalLinkToken = token
}

/**
 * In-flight GET request deduplication map: if two components or double-invoked effects
 * request the exact same GET endpoint concurrently, they share ONE network round-trip and
 * each caller receives an independent cloned Response.
 */
const inFlightGets = new Map<string, Promise<Response>>()

async function executeAuthedFetch(url: string, init: RequestInit, headers: Headers): Promise<Response> {
  let res = await fetch(url, { ...init, headers })
  if (res.status === 401 && !activePortalLinkToken && !url.includes('/api/v1/auth/')) {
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

/** Authenticated fetch wrapper supporting automatic token refresh + in-flight GET deduplication. */
export async function authedFetch(path: string, init: RequestInit = {}): Promise<Response> {
  if (import.meta.env.VITE_DEMO_PREVIEW === 'true') {
    const { handleDemoPreviewFetch } = await import('./demoPreviewServer')
    const auth = loadStoredAuth()
    const headers = new Headers(init.headers)
    const tok = activePortalLinkToken ?? auth?.accessToken
    if (tok && !headers.has('Authorization')) {
      headers.set('Authorization', `Bearer ${tok}`)
    }
    return handleDemoPreviewFetch(path, { ...init, headers })
  }

  const url = path.startsWith('http') ? path : `${API_BASE_URL}${path}`
  const auth = loadStoredAuth()
  const headers = new Headers(init.headers)
  const token = activePortalLinkToken ?? auth?.accessToken
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`)
  }

  const method = (init.method ?? 'GET').toUpperCase()
  const canDedupe = method === 'GET' && !init.signal
  if (!canDedupe) {
    return executeAuthedFetch(url, init, headers)
  }

  const authFingerprint = token ? token.slice(-16) : 'anon'
  const dedupeKey = `${authFingerprint}:${url}`
  const existing = inFlightGets.get(dedupeKey)
  if (existing) {
    const shared = await existing
    return shared.clone()
  }

  const promise = executeAuthedFetch(url, init, headers).finally(() => {
    inFlightGets.delete(dedupeKey)
  })
  inFlightGets.set(dedupeKey, promise)
  const result = await promise
  return result.clone()
}

export interface PagedHeaderResult<T> {
  items: T
  totalCount: number | null
  page: number
  pageSize: number
}

/** Fetches a JSON array endpoint that exposes X-Total-Count / X-Page / X-Page-Size pagination headers. */
export async function authedPagedList<T>(path: string): Promise<PagedHeaderResult<T>> {
  const res = await authedFetch(path, { method: 'GET' })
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
  const totalHeader = res.headers.get('X-Total-Count')
  const pageHeader = res.headers.get('X-Page')
  const sizeHeader = res.headers.get('X-Page-Size')
  const items = (await res.json()) as T
  return {
    items,
    totalCount: totalHeader ? Number.parseInt(totalHeader, 10) : null,
    page: pageHeader ? Number.parseInt(pageHeader, 10) : 1,
    pageSize: sizeHeader ? Number.parseInt(sizeHeader, 10) : 25,
  }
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
