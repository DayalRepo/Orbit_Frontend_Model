import { Capacitor, registerPlugin } from '@capacitor/core'
import { App } from '@capacitor/app'
import { SplashScreen } from '@capacitor/splash-screen'
import { StatusBar, Style } from '@capacitor/status-bar'
import { handleHardwareBack } from './backButton'
import { initKeyboardManager } from './keyboard'

interface OrbitSystemChromePlugin {
  setTheme(options: { dark: boolean }): Promise<void>
}

const OrbitSystemChrome = registerPlugin<OrbitSystemChromePlugin>('OrbitSystemChrome')

export type PlatformKind = 'ios' | 'android' | 'web'

let initialized = false

/**
 * Returns the active runtime platform. On web, supports `?platform=ios|android`
 * or `localStorage.getItem('orbit-platform-preview')` for desktop QA testing.
 */
export function getPlatform(): PlatformKind {
  const native = Capacitor.getPlatform()
  if (native === 'ios' || native === 'android') return native

  if (typeof window !== 'undefined') {
    const param = new URLSearchParams(window.location.search).get('platform')
    if (param === 'ios' || param === 'android' || param === 'web') return param
    try {
      const stored = localStorage.getItem('orbit-platform-preview')
      if (stored === 'ios' || stored === 'android') return stored
    } catch {
      /* ignore storage errors */
    }
  }
  return 'web'
}

export function isNativePlatform(): boolean {
  return Capacitor.isNativePlatform()
}

export async function syncStatusBarTheme(dark: boolean): Promise<void> {
  if (!isNativePlatform()) return
  const platform = getPlatform()
  try {
    if (platform === 'android') {
      await OrbitSystemChrome.setTheme({ dark })
    } else {
      await StatusBar.setStyle({ style: dark ? Style.Dark : Style.Light })
    }
  } catch (err) {
    try {
      await StatusBar.setStyle({ style: dark ? Style.Dark : Style.Light })
    } catch {
      console.warn('[Orbit] StatusBar sync skipped:', err)
    }
  }
}

export function applyPlatformClasses(platform: PlatformKind = getPlatform()): void {
  if (typeof document === 'undefined') return
  const root = document.documentElement
  root.classList.remove('platform-ios', 'platform-android', 'platform-web')
  root.classList.add(`platform-${platform}`)
  root.dataset.platform = platform
  root.dataset.native = isNativePlatform() ? 'true' : 'false'
}

export function initPlatformRuntime(onDeepLink?: (url: string) => void): void {
  if (initialized) return
  initialized = true

  const platform = getPlatform()
  applyPlatformClasses(platform)
  initKeyboardManager()

  if (!isNativePlatform()) return

  // StatusBar setup (Android 15+ edge-to-edge insets are handled cleanly in MainActivity.java;
  // do NOT force setOverlaysWebView({ overlay: false }) on Android, which fights WindowInsetsCompat
  // and shifts bottom navigation touch targets)
  void (async () => {
    try {
      const isDark = document.documentElement.dataset.theme === 'dark'
      await syncStatusBarTheme(isDark)
    } catch (err) {
      console.warn('[Orbit] StatusBar init failed:', err)
    }
  })()

  // Hardware back button (Android)
  if (platform === 'android') {
    void App.addListener('backButton', ({ canGoBack }) => {
      handleHardwareBack(canGoBack)
    }).catch(() => {})
  }

  // Deep links (Universal Links / App Links / custom schemes)
  if (onDeepLink) {
    void App.addListener('appUrlOpen', ({ url }) => {
      if (url) onDeepLink(url)
    }).catch(() => {})
  }
}

/** Hides the native splash screen once the first React frame has painted. */
export function hideNativeSplash(): void {
  if (!isNativePlatform()) return
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      void SplashScreen.hide({ fadeOutDuration: 180 }).catch(() => {})
    })
  })
}
