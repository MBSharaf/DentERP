import { Component, type ErrorInfo, type ReactNode } from 'react'
import { reportError } from '../lib/monitoring'

interface State {
  failed: boolean
}

/** Last line of defence: a render crash shows a recoverable screen instead of a blank page. */
export class AppErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { failed: false }

  static getDerivedStateFromError(): State {
    return { failed: true }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    const msg = error?.message ?? ''
    const isChunkMismatch =
      msg.includes('Failed to fetch dynamically imported module') ||
      msg.includes('Importing a module script failed') ||
      msg.includes('Loading chunk')

    if (isChunkMismatch) {
      try {
        const key = 'denttag_chunk_reload_at'
        const last = Number(sessionStorage.getItem(key) ?? '0')
        if (Date.now() - last > 15_000) {
          sessionStorage.setItem(key, String(Date.now()))
          window.location.reload()
          return
        }
      } catch {
        // fall through to standard error screen
      }
    }
    reportError(error, { source: 'react-error-boundary', component: (info.componentStack ?? '').slice(0, 200) })
  }

  render() {
    if (!this.state.failed) return this.props.children
    return (
      <div dir="rtl" className="flex min-h-screen items-center justify-center p-6 text-center" style={{ backgroundColor: 'var(--bg-canvas)', color: 'var(--ink-primary)' }}>
        <div className="card-surface max-w-md space-y-3 rounded-3xl p-8">
          <h1 className="font-display text-xl font-bold">حصلت مشكلة غير متوقعة</h1>
          <p className="text-sm" style={{ color: 'var(--ink-secondary)' }}>
            فريق دنت تاج اتبلّغ بالمشكلة. اعمل تحديث للصفحة وكمّل شغلك.
          </p>
          <p dir="ltr" className="text-xs" style={{ color: 'var(--ink-muted)' }}>
            The page hit an error and the Denttag team was notified. Reload to carry on.
          </p>
          <button type="button" onClick={() => window.location.reload()} className="btn-coral cursor-pointer rounded-xl px-4 py-2 text-sm font-bold">
            تحديث الصفحة · Reload
          </button>
        </div>
      </div>
    )
  }
}
