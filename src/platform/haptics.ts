import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics'
import { isNativePlatform } from './runtime'

export function hapticLight(): void {
  if (!isNativePlatform()) return
  void Haptics.impact({ style: ImpactStyle.Light }).catch(() => {})
}

export function hapticMedium(): void {
  if (!isNativePlatform()) return
  void Haptics.impact({ style: ImpactStyle.Medium }).catch(() => {})
}

export function hapticSelection(): void {
  if (!isNativePlatform()) return
  void Haptics.selectionStart()
    .then(() => Haptics.selectionChanged())
    .then(() => Haptics.selectionEnd())
    .catch(() => {})
}

export function hapticSuccess(): void {
  if (!isNativePlatform()) return
  void Haptics.notification({ type: NotificationType.Success }).catch(() => {})
}

export function hapticWarning(): void {
  if (!isNativePlatform()) return
  void Haptics.notification({ type: NotificationType.Warning }).catch(() => {})
}

export function hapticError(): void {
  if (!isNativePlatform()) return
  void Haptics.notification({ type: NotificationType.Error }).catch(() => {})
}
