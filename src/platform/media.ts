import { Camera, CameraResultType, CameraSource } from '@capacitor/camera'
import { isNativePlatform } from './runtime'
import type { Photo } from '@/types'

/**
 * Captures or selects a photo natively via @capacitor/camera on iOS/Android.
 * Returns null if cancelled or if running on web (caller falls back to <input type="file">).
 */
export async function pickNativePhoto(source: 'prompt' | 'camera' | 'photos' = 'prompt'): Promise<Photo | null> {
  if (!isNativePlatform()) return null
  try {
    const camSource =
      source === 'camera' ? CameraSource.Camera : source === 'photos' ? CameraSource.Photos : CameraSource.Prompt
    const result = await Camera.getPhoto({
      quality: 65,
      width: 960,
      height: 960,
      allowEditing: false,
      resultType: CameraResultType.DataUrl,
      source: camSource,
      promptLabelHeader: 'Add site photo',
      promptLabelPhoto: 'Choose from library',
      promptLabelPicture: 'Take photo',
    })
    if (!result.dataUrl) return null
    const byteLength = Math.round((result.dataUrl.length * 3) / 4)
    return {
      id: `ph-${Date.now()}`,
      name: `Site_${new Date().toISOString().slice(11, 19).replace(/:/g, '')}.${result.format || 'jpg'}`,
      size: byteLength,
      thumb: result.dataUrl,
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    if (!/cancel/i.test(msg)) {
      console.warn('[Orbit] Camera capture error:', err)
    }
    return null
  }
}
