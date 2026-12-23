import { Browser } from '@capacitor/browser'
import { Share } from '@capacitor/share'
import { isNativePlatform } from './runtime'

export async function openExternalUrl(url: string): Promise<void> {
  if (isNativePlatform()) {
    if (url.startsWith('http://') || url.startsWith('https://')) {
      try {
        await Browser.open({ url })
        return
      } catch {
        /* fallback below */
      }
    }
    window.location.href = url
    return
  }
  window.open(url, '_blank', 'noopener')
}

export async function shareWhatsAppText(text: string): Promise<void> {
  if (isNativePlatform()) {
    try {
      await Share.share({ text, dialogTitle: 'Share from Orbit' })
    } catch (err) {
      const msg = err instanceof Error ? err.message.toLowerCase() : ''
      if (msg.includes('cancel')) return
      window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener')
    }
    return
  }
  window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener')
}
