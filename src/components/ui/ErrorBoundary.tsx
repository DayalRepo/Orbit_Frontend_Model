import { Component, type ErrorInfo, type ReactNode } from 'react'

interface Props {
  children: ReactNode
  fallback?: (error: Error, reset: () => void) => ReactNode
}

interface State {
  error: Error | null
}

/**
 * Prevents uncaught component errors from white-screening the mobile WebView.
 * Provides safe reload and local-cache reset actions.
 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null }

  static getDerivedStateFromError(error: Error): State {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[Orbit] Uncaught render error:', error, info.componentStack)
  }

  reset = () => {
    this.setState({ error: null })
  }

  render() {
    if (!this.state.error) return this.props.children
    if (this.props.fallback) return this.props.fallback(this.state.error, this.reset)

    return (
      <div className="flex min-h-dvh flex-col items-center justify-center bg-canvas px-6 text-center text-ink">
        <div className="w-full max-w-sm rounded-panel bg-surface p-6 shadow-card">
          <h1 className="text-title font-semibold">Something went wrong</h1>
          <p className="mt-2 text-body text-ink-2">
            Orbit hit an unexpected problem. Your saved site data is safe on this device.
          </p>
          <p className="mt-3 rounded-control bg-subtle px-3 py-2 text-left font-code text-meta text-ink-2 break-words">
            {this.state.error.message || 'Unknown error'}
          </p>
          <div className="mt-5 flex flex-col gap-2">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex h-11 w-full items-center justify-center rounded-control bg-tint px-4 text-body font-semibold text-on-tint active:scale-[0.98]"
            >
              Reload app
            </button>
            <button
              type="button"
              onClick={this.reset}
              className="inline-flex h-11 w-full items-center justify-center rounded-control border border-line-strong bg-surface px-4 text-body font-semibold text-ink active:scale-[0.98]"
            >
              Try again
            </button>
          </div>
        </div>
      </div>
    )
  }
}
