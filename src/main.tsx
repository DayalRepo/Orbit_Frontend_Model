import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from '@/app/App'
import { ErrorBoundary } from '@/components/ui/ErrorBoundary'
import { hideNativeSplash, initPlatformRuntime } from '@/platform/runtime'
import { initPushNotifications } from '@/services/notifications'
import { startNetworkSyncListener } from '@/services/syncQueue'
import '@/styles/globals.css'
import '@/store/theme'

initPlatformRuntime((url) => {
  try {
    const parsed = new URL(url)
    const isCustomScheme = parsed.protocol === 'orbit:'
    const pathPart = isCustomScheme
      ? `/${[parsed.host, parsed.pathname.replace(/^\/+/, '')].filter(Boolean).join('/')}`
      : parsed.pathname
    const target = `${pathPart}${parsed.search}`
    if (target && target !== '/') {
      window.history.pushState({}, '', target)
      window.dispatchEvent(new PopStateEvent('popstate'))
    }
  } catch {
    /* ignore malformed deep links */
  }
})

startNetworkSyncListener()
void initPushNotifications({
  onNotificationTap: (data) => {
    const record = typeof data.record === 'string' ? data.record : null
    if (record) {
      window.history.pushState({}, '', `/work?record=${encodeURIComponent(record)}`)
      window.dispatchEvent(new PopStateEvent('popstate'))
    }
  },
})

window.addEventListener('unhandledrejection', (event) => {
  console.error('[Orbit] Unhandled promise rejection:', event.reason)
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
)

hideNativeSplash()
