import { useEffect, useState, type ReactNode } from 'react'
import { useAuth } from '@/store/auth'
import { useOrbit } from '@/store/useOrbitStore'
import { env } from '@/services/env'
import { hydrateFromBackend } from '@/services/syncBootstrap'
import { flushMutations } from '@/services/syncQueue'
import { LoginPage } from './LoginPage'

export function AuthGate({ children }: { children: ReactNode }) {
  const isAuthenticated = useAuth((s) => s.isAuthenticated)
  const userId = useAuth((s) => s.userId)
  const hydrated = useOrbit((s) => s.hydrated)
  const hasUsers = useOrbit((s) => s.db.users.length > 0)
  const [syncError, setSyncError] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (!isAuthenticated) return
    let alive = true
    setSyncError(false)
    void flushMutations()
      .then(() => hydrateFromBackend())
      .then((ok) => {
        if (!alive) return
        if (!ok && env.dataMode === 'api' && useOrbit.getState().db.users.length === 0) {
          setSyncError(true)
        }
      })
    return () => {
      alive = false
    }
  }, [isAuthenticated, userId, attempt])

  if (!isAuthenticated) return <LoginPage />

  if (env.dataMode === 'api' && !hasUsers && (!hydrated || syncError)) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-canvas px-6 text-center">
        <div className="flex size-12 items-center justify-center rounded-2xl bg-tint text-white shadow-sm">
          <span className="text-[18px] font-semibold tracking-tight">O</span>
        </div>
        {syncError ? (
          <>
            <div>
              <p className="text-section font-semibold text-ink">Could not reach Orbit production server</p>
              <p className="mt-1 text-meta text-ink-2">Check your connection and retry to load live site data.</p>
            </div>
            <button
              type="button"
              onClick={() => setAttempt((n) => n + 1)}
              className="inline-flex h-11 items-center rounded-control bg-tint px-5 text-label font-semibold text-white hover:opacity-90"
            >
              Retry sync
            </button>
          </>
        ) : (
          <div>
            <p className="text-section font-semibold text-ink">Syncing Orbit workspace…</p>
            <p className="mt-1 text-meta text-ink-2">Loading live projects, stores, passes, and site records</p>
          </div>
        )}
      </div>
    )
  }

  return <>{children}</>
}
