import { Directory, Encoding, Filesystem } from '@capacitor/filesystem'
import { Share } from '@capacitor/share'
import { isNativePlatform } from './runtime'

/**
 * Saves text content and opens the native share sheet on mobile,
 * or triggers a browser file download on web.
 */
export async function saveAndShareText(filename: string, body: string, title?: string): Promise<void> {
  if (isNativePlatform()) {
    const safeName = filename.replace(/[^\w.\- ]+/g, '_')
    const res = await Filesystem.writeFile({
      path: safeName,
      data: body,
      directory: Directory.Cache,
      encoding: Encoding.UTF8,
    })
    await Share.share({
      title: title ?? safeName,
      url: res.uri,
      dialogTitle: title ?? 'Share document',
    })
    return
  }

  const url = URL.createObjectURL(new Blob([body], { type: 'text/plain;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/**
 * Exports an HTML report safely on native mobile (cache write + native Share sheet)
 * or opens the print dialog on desktop/web browsers.
 */
export async function printOrShareHtml(filename: string, title: string, html: string): Promise<boolean> {
  if (isNativePlatform()) {
    try {
      const safeName = filename.replace(/[^\w.\- ]+/g, '_')
      const res = await Filesystem.writeFile({
        path: safeName,
        data: html,
        directory: Directory.Cache,
        encoding: Encoding.UTF8,
      })
      await Share.share({
        title,
        url: res.uri,
        dialogTitle: `Share ${title}`,
      })
      return true
    } catch (err) {
      console.error('[Orbit] Native report export failed:', err)
      return false
    }
  }

  const w = window.open('', '_blank')
  if (!w) return false
  w.document.write(html)
  w.document.close()
  return true
}
