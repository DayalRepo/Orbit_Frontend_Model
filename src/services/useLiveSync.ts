import { useEffect } from 'react'
import { App as CapApp } from '@capacitor/app'
import { apiRequest } from './apiClient'
import { env } from './env'
import { getLastSyncVersion, hydrateFromBackend, setLastSyncVersion } from './syncBootstrap'
import { flushMutations } from './syncQueue'
import { isNativePlatform } from '@/platform/runtime'
import { useAuth } from '@/store/auth'

const POLL_MS = 15_000

/**
 * Keeps all 7 active site roles (Executive, Project Lead, PM, QC, Safety, Site Engineer, Store)
 * synchronized across devices in near real-time with minimal D1 cost:
 * 1. Polls ultra-fast KV-backed `GET /v1/bootstrap/version` every 15s while visible.
 * 2. Only fetches full `GET /v1/bootstrap` when another role actually changed project state.
 * 3. Flushes offline outbox + checks version immediately on app resume / window focus.
 */
export function useLiveSync() {
  const isAuthenticated = useAuth((s) => s.isAuthenticated)

  useEffect(() => {
    if (!isAuthenticated || env.dataMode !== 'api' || !env.apiBaseUrl) return
    let checking = false

    const checkSync = async (flushFirst = false) => {
      if (checking) return
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return
      checking = true
      try {
        if (flushFirst) {
          await flushMutations().catch(() => {})
        }
        const res = await apiRequest<{ version?: string }>('/v1/bootstrap/version')
        const serverVer = res?.version ? String(res.version) : null
        const localVer = getLastSyncVersion()
        if (serverVer && serverVer !== localVer) {
          setLastSyncVersion(serverVer)
          await hydrateFromBackend()
        }
      } catch {
        /* stay quiet offline */
      } finally {
        checking = false
      }
    }

    const timer = window.setInterval(() => void checkSync(false), POLL_MS)
    const onFocus = () => void checkSync(true)
    const onOnline = () => void checkSync(true)
    window.addEventListener('focus', onFocus)
    window.addEventListener('online', onOnline)

    let removeAppListener: (() => void) | undefined
    if (isNativePlatform()) {
      const handle = CapApp.addListener('appStateChange', ({ isActive }) => {
        if (isActive) void checkSync(true)
      })
      removeAppListener = () => {
        void handle.then((h) => h.remove()).catch(() => {})
      }
    }

    return () => {
      window.clearInterval(timer)
      window.removeEventListener('focus', onFocus)
      window.removeEventListener('online', onOnline)
      removeAppListener?.()
    }
  }, [isAuthenticated])
}
