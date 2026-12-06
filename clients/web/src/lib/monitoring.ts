/**
 * Error monitoring (Sentry). Off unless VITE_SENTRY_DSN is set at build time, and the SDK
 * is only downloaded in that case, so it costs nothing on page load otherwise.
 * Lab data includes patient names: no session replay and no PII (the SDK default), ids only.
 */
const dsn = import.meta.env.VITE_SENTRY_DSN as string | undefined
const TRACES_SAMPLE_RATE = 0.1

type SentryModule = typeof import('@sentry/react')
let sentry: Promise<SentryModule> | null = null

export function initMonitoring(): void {
  if (!dsn) return
  sentry = import('@sentry/react').then((S) => {
    S.init({
      dsn,
      environment: import.meta.env.MODE,
      release: import.meta.env.VITE_APP_RELEASE as string | undefined,
      integrations: [S.browserTracingIntegration()],
      tracesSampleRate: TRACES_SAMPLE_RATE,
    })
    return S
  })
}

export function reportError(error: unknown, context?: Record<string, string>): void {
  if (!sentry) return
  void sentry.then((S) => S.captureException(error, { tags: context }))
}

/** Attach ids (never names, emails or phones) so errors can be traced to a lab. */
export function setMonitoringUser(user: { id: string; tenantId?: string | null; role?: string } | null): void {
  if (!sentry) return
  void sentry.then((S) => {
    S.setUser(user ? { id: user.id } : null)
    S.setTag('tenant_id', user?.tenantId ?? 'none')
    S.setTag('role', user?.role ?? 'anonymous')
  })
}
