import { Directory, Encoding, Filesystem } from '@capacitor/filesystem'
import type { StateStorage } from 'zustand/middleware'
import { isNativePlatform } from './runtime'

export const storageStatus = { failed: false }

const SAFE_FILE = (key: string) => `${key.replace(/[^\w.-]+/g, '_')}.json`

/**
 * Storage adapter for Zustand persist.
 * - Web: synchronous localStorage with quota error guard.
 * - Native (Android/iOS): Capacitor Filesystem (Directory.Data) so large photo
 *   thumbnails and offline records never hit the 5 MB WebView localStorage cap.
 */
export function createOrbitStorage(): StateStorage {
  if (!isNativePlatform()) {
    return {
      getItem: (k) => {
        try {
          return localStorage.getItem(k)
        } catch {
          return null
        }
      },
      setItem: (k, v) => {
        try {
          localStorage.setItem(k, v)
          storageStatus.failed = false
        } catch {
          storageStatus.failed = true
        }
      },
      removeItem: (k) => {
        try {
          localStorage.removeItem(k)
        } catch {
          /* ignore */
        }
      },
    }
  }

  return {
    getItem: async (k) => {
      try {
        const target = SAFE_FILE(k)
        const dir = await Filesystem.readdir({ path: '', directory: Directory.Data })
        if (!dir.files.some((f) => f.name === target)) {
          try {
            return localStorage.getItem(k)
          } catch {
            return null
          }
        }
        const res = await Filesystem.readFile({
          path: target,
          directory: Directory.Data,
          encoding: Encoding.UTF8,
        })
        return typeof res.data === 'string' ? res.data : null
      } catch {
        try {
          return localStorage.getItem(k)
        } catch {
          return null
        }
      }
    },
    setItem: async (k, v) => {
      try {
        await Filesystem.writeFile({
          path: SAFE_FILE(k),
          data: v,
          directory: Directory.Data,
          encoding: Encoding.UTF8,
        })
        storageStatus.failed = false
      } catch {
        storageStatus.failed = true
      }
    },
    removeItem: async (k) => {
      try {
        await Filesystem.deleteFile({ path: SAFE_FILE(k), directory: Directory.Data })
      } catch {
        /* file may not exist */
      }
      try {
        localStorage.removeItem(k)
      } catch {
        /* ignore */
      }
    },
  }
}
