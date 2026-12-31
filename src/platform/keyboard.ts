import { Keyboard } from '@capacitor/keyboard'
import { isNativePlatform } from './runtime'

let installed = false

function isTextInputElement(el: Element | null): el is HTMLElement {
  if (!(el instanceof HTMLElement)) return false
  if (el.isContentEditable) return true
  const tag = el.tagName
  if (tag === 'TEXTAREA' || tag === 'SELECT') return true
  if (tag === 'INPUT') {
    const type = ((el as HTMLInputElement).type || 'text').toLowerCase()
    return !['button', 'submit', 'reset', 'checkbox', 'radio', 'file', 'range', 'color', 'hidden'].includes(type)
  }
  return false
}

/**
 * Unified Android, iOS & Mobile-Web keyboard coordinator.
 *
 * Single-source-of-truth contract:
 * - On native Android (MainActivity single-owner DecorView IME padding) and native iOS
 *   (KeyboardPlugin ResizeNative), the native WebView itself resizes cleanly to the exact
 *   visible area above the keyboard. Therefore `--vv-height` remains `100%` and
 *   `--kb-overlay-offset` remains `0px` (NEVER double-subtracting native keyboard height).
 * - Only if a non-standard overlay ROM fails to shrink `window.innerHeight` after
 *   `keyboardDidShow` settles does the safe fallback apply `--kb-overlay-offset`, and it
 *   clears the moment `window.innerHeight` shrinks or the keyboard hides.
 * - On mobile web browsers (non-native), tracks `window.visualViewport.height` cleanly.
 * - Toggles `html.keyboard-open` so bottom navigation hides and composers dock 0px above the IME.
 */
export function initKeyboardManager(): void {
  if (installed || typeof window === 'undefined' || typeof document === 'undefined') return
  installed = true

  const root = document.documentElement
  const native = isNativePlatform()

  let nativeKbHeight = 0
  let keyboardShownConfirmed = false
  let maxInnerHeight = Math.round(window.innerHeight)
  let maxVisualHeight = Math.round(window.visualViewport?.height ?? window.innerHeight)
  let blurTimer: number | undefined
  let overlayCheckTimer: number | undefined

  const syncLayoutVars = () => {
    const innerH = Math.round(window.innerHeight)
    const vv = window.visualViewport
    const vvHeight = Math.round(vv ? vv.height : innerH)

    if (nativeKbHeight === 0) {
      if (innerH > maxInnerHeight) maxInnerHeight = innerH
      if (vvHeight > maxVisualHeight) maxVisualHeight = vvHeight
    }

    const innerShrink = Math.max(0, maxInnerHeight - innerH)
    const visualShrink = Math.max(0, maxVisualHeight - vvHeight)

    if (native) {
      const webviewResized = innerShrink > 60
      const isOpen = nativeKbHeight > 0 || webviewResized
      const effectiveKb = nativeKbHeight > 0 ? nativeKbHeight : webviewResized ? innerShrink : 0

      // Only apply an overlay offset if `keyboardDidShow` has completed AND the native WebView
      // truly stayed at full screen height (overlay-only ROM). Never double-subtract!
      const isOverlayFallback = keyboardShownConfirmed && nativeKbHeight > 80 && !webviewResized
      const overlayOffset = isOverlayFallback ? nativeKbHeight : 0

      root.style.setProperty('--keyboard-height', `${effectiveKb}px`)
      root.style.setProperty('--kb-overlay-offset', `${overlayOffset}px`)
      root.style.setProperty(
        '--vv-height',
        overlayOffset > 0 ? `${Math.max(260, innerH - overlayOffset)}px` : '100%',
      )
      root.classList.toggle('keyboard-open', isOpen)
      return
    }

    // Mobile web browser (Safari / Chrome mobile)
    const webKbOpen = visualShrink > 110
    root.style.setProperty('--keyboard-height', `${webKbOpen ? visualShrink : 0}px`)
    root.style.setProperty('--kb-overlay-offset', '0px')
    root.style.setProperty('--vv-height', vv ? `${vvHeight}px` : '100dvh')
    root.classList.toggle('keyboard-open', webKbOpen)
  }

  const scrollFocusedIntoView = (target: Element | null) => {
    if (!isTextInputElement(target)) return
    if (target.dataset.composerInput === 'true') return
    const run = () => {
      if (document.activeElement !== target) return
      const scrollTarget = target.closest('[data-kb-anchor="true"]') ?? target
      try {
        scrollTarget.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' })
      } catch {
        scrollTarget.scrollIntoView(false)
      }
    }
    window.setTimeout(run, 120)
    window.setTimeout(run, 300)
  }

  const vv = window.visualViewport
  if (vv) {
    vv.addEventListener('resize', () => {
      syncLayoutVars()
      if (document.activeElement && isTextInputElement(document.activeElement)) {
        scrollFocusedIntoView(document.activeElement)
      }
    })
    vv.addEventListener('scroll', syncLayoutVars)
  }

  window.addEventListener('resize', () => {
    syncLayoutVars()
    if (document.activeElement && isTextInputElement(document.activeElement)) {
      scrollFocusedIntoView(document.activeElement)
    }
  })

  window.addEventListener('orientationchange', () => {
    window.setTimeout(() => {
      maxInnerHeight = Math.round(window.innerHeight)
      maxVisualHeight = Math.round(window.visualViewport?.height ?? window.innerHeight)
      syncLayoutVars()
    }, 250)
  })

  document.addEventListener('focusin', (e) => {
    if (blurTimer) {
      window.clearTimeout(blurTimer)
      blurTimer = undefined
    }
    const target = e.target as Element | null
    if (isTextInputElement(target)) {
      syncLayoutVars()
      scrollFocusedIntoView(target)
    }
  })

  document.addEventListener('focusout', () => {
    if (blurTimer) window.clearTimeout(blurTimer)
    blurTimer = window.setTimeout(() => {
      if (!isTextInputElement(document.activeElement)) {
        nativeKbHeight = 0
        keyboardShownConfirmed = false
        syncLayoutVars()
      }
    }, 220)
  })

  if (native) {
    const onWillShow = (height: number) => {
      if (overlayCheckTimer) window.clearTimeout(overlayCheckTimer)
      nativeKbHeight = Math.max(0, Math.round(height))
      keyboardShownConfirmed = false
      syncLayoutVars()
    }
    const onDidShow = (height: number) => {
      nativeKbHeight = Math.max(0, Math.round(height))
      syncLayoutVars()
      scrollFocusedIntoView(document.activeElement)
      if (overlayCheckTimer) window.clearTimeout(overlayCheckTimer)
      overlayCheckTimer = window.setTimeout(() => {
        if (nativeKbHeight > 0) {
          keyboardShownConfirmed = true
          syncLayoutVars()
        }
      }, 220)
    }
    const onHide = () => {
      if (overlayCheckTimer) window.clearTimeout(overlayCheckTimer)
      nativeKbHeight = 0
      keyboardShownConfirmed = false
      syncLayoutVars()
    }
    void Keyboard.addListener('keyboardWillShow', (info) => onWillShow(info.keyboardHeight)).catch(() => {})
    void Keyboard.addListener('keyboardDidShow', (info) => onDidShow(info.keyboardHeight)).catch(() => {})
    void Keyboard.addListener('keyboardWillHide', onHide).catch(() => {})
    void Keyboard.addListener('keyboardDidHide', onHide).catch(() => {})
  }

  syncLayoutVars()
}
