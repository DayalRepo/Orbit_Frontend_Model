import { App } from '@capacitor/app'
import { toast } from '@/store/ui'

type BackHandler = () => void

const stack: { id: symbol; close: BackHandler }[] = []
let lastBackAt = 0

/**
 * Registers an overlay/drawer/sheet on the LIFO Android hardware back stack.
 * Returns an unregister cleanup function.
 */
export function registerBackHandler(close: BackHandler): () => void {
  const id = Symbol('back-handler')
  stack.push({ id, close })
  return () => {
    const idx = stack.findIndex((entry) => entry.id === id)
    if (idx !== -1) stack.splice(idx, 1)
  }
}

export function handleHardwareBack(canGoBack: boolean): void {
  const top = stack[stack.length - 1]
  if (top) {
    top.close()
    return
  }

  const path = window.location.pathname
  if (canGoBack && path !== '/home' && path !== '/') {
    window.history.back()
    return
  }

  const now = Date.now()
  if (now - lastBackAt < 2000) {
    void App.exitApp()
    return
  }
  lastBackAt = now
  toast('Press back again to exit Orbit')
}
