import { Component, type ErrorInfo, type ReactNode } from 'react'
import { reportError } from '../lib/monitoring'

interface ViewErrorBoundaryProps {
  children: ReactNode
  /** Changing it (another screen) clears the error. */
  resetKey: string
}

interface ViewErrorBoundaryState {
  failed: boolean
  failedFor: string | null
}

/**
 * Catches a crash inside one screen so the sidebar and the rest of the app keep working.
 * Going to another screen, or pressing "Try again", renders the screen afresh.
 */
export class ViewErrorBoundary extends Component<ViewErrorBoundaryProps, ViewErrorBoundaryState> {
  state: ViewErrorBoundaryState = { failed: false, failedFor: null }

  static getDerivedStateFromError(): Partial<ViewErrorBoundaryState> {
    return { failed: true }
  }

  static getDerivedStateFromProps(props: ViewErrorBoundaryProps, state: ViewErrorBoundaryState): Partial<ViewErrorBoundaryState> | null {
    if (state.failed && state.failedFor !== null && state.failedFor !== props.resetKey) return { failed: false, failedFor: null }
    if (state.failed && state.failedFor === null) return { failedFor: props.resetKey }
    return null
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    reportError(error, { source: 'view-error-boundary', view: this.props.resetKey, component: (info.componentStack ?? '').slice(0, 200) })
  }

  private retry = () => this.setState({ failed: false, failedFor: null })

  render() {
    if (!this.state.failed) return this.props.children
    return (
      <div role="alert" className="card-surface mx-auto mt-10 max-w-md space-y-3 rounded-3xl p-8 text-center">
        <h2 className="font-display text-lg font-bold">الشاشة دي وقفت فجأة</h2>
        <p className="text-sm" style={{ color: 'var(--ink-secondary)' }}>
          اتبعت تقرير بالمشكلة لفريق دنت تاج. باقي البرنامج شغال، وتقدر تجرب تاني.
        </p>
        <p dir="ltr" className="text-xs" style={{ color: 'var(--ink-muted)' }}>
          This screen hit an error and the team was notified. The rest of the app still works.
        </p>
        <button type="button" onClick={this.retry} className="btn-coral cursor-pointer rounded-xl px-4 py-2 text-sm font-bold">
          جرّب تاني · Try again
        </button>
      </div>
    )
  }
}
