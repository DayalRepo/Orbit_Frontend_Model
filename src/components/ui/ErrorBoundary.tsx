import { Component, type ErrorInfo, type ReactNode } from 'react'
import { isRouteErrorResponse, useNavigate, useRouteError } from 'react-router-dom'
import { useAuth } from '@/store/auth'

interface Props {
  children: ReactNode
  fallback?: (error: Error, reset: () => void) => ReactNode
}

interface State {
  error: Error | null
}

function RecoveryCard({
  title,
  message,
  onRetry,
  onHome,
  onSignOut,
}: {
  title: string
  message: string
  onRetry: () => void
  onHome?: () => void
  onSignOut?: () => void
}) {
  return (
    <div className="pt-safe pb-safe flex min-h-dvh flex-col items-center justify-center bg-canvas px-6 text-center text-ink">
      <div className="w-full max-w-sm rounded-panel bg-surface p-6 shadow-card">
        <div className="mx-auto mb-3 flex size-11 items-center justify-center rounded-xl bg-tint-soft text-[17px] font-semibold text-tint">
          O
        </div>
        <h1 className="text-title font-semibold">{title}</h1>
        <p className="mt-2 text-body text-ink-2">{message}</p>
        <div className="mt-5 flex flex-col gap-2">
          {onHome && (
            <button
              type="button"
              onClick={onHome}
              className="inline-flex h-11 w-full items-center justify-center rounded-control bg-tint px-4 text-body font-semibold text-on-tint active:scale-[0.98]"
            >
              Go to Home
            </button>
          )}
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex h-11 w-full items-center justify-center rounded-control border border-line-strong bg-surface px-4 text-body font-semibold text-ink active:scale-[0.98]"
          >
            Reload app
          </button>
          {onSignOut && (
            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex h-10 w-full items-center justify-center rounded-control text-label font-medium text-ink-2 hover:text-bad"
            >
              Sign out and switch account
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

/**
 * Prevents uncaught component errors from white-screening the mobile WebView.
 * Never displays raw stack traces or internal code paths to end users.
 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null }

  static getDerivedStateFromError(error: Error): State {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[Orbit] Uncaught render error:', error.message, info.componentStack)
  }

  reset = () => {
    this.setState({ error: null })
  }

  render() {
    if (!this.state.error) return this.props.children
    if (this.props.fallback) return this.props.fallback(this.state.error, this.reset)

    return (
      <RecoveryCard
        title="Something went wrong"
        message="Orbit hit an unexpected problem on this screen. Your saved site records are safe."
        onHome={() => {
          this.reset()
          window.location.assign('/home')
        }}
        onRetry={() => window.location.reload()}
      />
    )
  }
}

/**
 * React Router `errorElement` so route-level runtime exceptions never fall back
 * to React Router's raw developer stack trace screen on Android or iOS.
 */
export function RouteErrorBoundary() {
  const err = useRouteError()
  const navigate = useNavigate()
  const logout = useAuth((s) => s.logout)

  const title = isRouteErrorResponse(err) ? `Page unavailable (${err.status})` : 'Screen could not load'
  const message = isRouteErrorResponse(err)
    ? err.statusText || 'This page is not available for your current account.'
    : 'Orbit hit a temporary data sync issue on this screen. Return home or reload to continue.'

  return (
    <RecoveryCard
      title={title}
      message={message}
      onHome={() => navigate('/home', { replace: true })}
      onRetry={() => window.location.reload()}
      onSignOut={() => void logout().then(() => navigate('/home', { replace: true }))}
    />
  )
}
