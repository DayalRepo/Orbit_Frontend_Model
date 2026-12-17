import { PushNotifications } from '@capacitor/push-notifications'
import { isNativePlatform } from '@/platform/runtime'
import { env } from './env'

export interface PushHooks {
  onToken?: (token: string) => void
  onNotificationTap?: (data: Record<string, unknown>) => void
}

/**
 * Registers native FCM/APNs push listeners when VITE_ENABLE_PUSH=true.
 * Safe no-op in offline-first local mode and web browsers.
 */
export async function initPushNotifications(hooks: PushHooks = {}): Promise<void> {
  if (!isNativePlatform() || !env.enablePush) return

  try {
    let perm = await PushNotifications.checkPermissions()
    if (perm.receive === 'prompt') {
      perm = await PushNotifications.requestPermissions()
    }
    if (perm.receive !== 'granted') return

    await PushNotifications.addListener('registration', (token) => {
      hooks.onToken?.(token.value)
    })
    await PushNotifications.addListener('pushNotificationActionPerformed', (action) => {
      hooks.onNotificationTap?.((action.notification.data ?? {}) as Record<string, unknown>)
    })
    await PushNotifications.register()
  } catch (err) {
    console.warn('[Orbit] Push registration skipped:', err)
  }
}
