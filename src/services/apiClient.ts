import { Preferences } from '@capacitor/preferences'
import { env } from './env'

const TOKEN_KEY = 'orbit_auth_token'
const REFRESH_KEY = 'orbit_refresh_token'
const BOOKMARK_KEY = 'orbit_d1_bookmark'

export class ApiError extends Error {
  status: number
  code?: string
  constructor(message: string, status: number, code?: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
  }
}

export async function getAuthToken(): Promise<string | null> {
  try {
    const { value } = await Preferences.get({ key: TOKEN_KEY })
    return value
  } catch {
    return null
  }
}

export async function setAuthToken(token: string | null): Promise<void> {
  try {
    if (token) await Preferences.set({ key: TOKEN_KEY, value: token })
    else await Preferences.remove({ key: TOKEN_KEY })
  } catch {
    /* ignore storage failures */
  }
}

export async function getRefreshToken(): Promise<string | null> {
  try {
    const { value } = await Preferences.get({ key: REFRESH_KEY })
    return value
  } catch {
    return null
  }
}

export async function setRefreshToken(token: string | null): Promise<void> {
  try {
    if (token) await Preferences.set({ key: REFRESH_KEY, value: token })
    else await Preferences.remove({ key: REFRESH_KEY })
  } catch {
    /* ignore storage failures */
  }
}

async function getBookmark(): Promise<string | null> {
  try {
    const { value } = await Preferences.get({ key: BOOKMARK_KEY })
    return value
  } catch {
    return null
  }
}

async function setBookmark(bookmark: string | null): Promise<void> {
  try {
    if (bookmark) await Preferences.set({ key: BOOKMARK_KEY, value: bookmark })
  } catch {
    /* ignore */
  }
}

async function tryRefreshAccessToken(): Promise<string | null> {
  const refreshToken = await getRefreshToken()
  if (!refreshToken || !env.apiBaseUrl) return null
  try {
    const res = await fetch(`${env.apiBaseUrl.replace(/\/$/, '')}/v1/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
    })
    if (!res.ok) return null
    const data = (await res.json()) as { accessToken?: string; refreshToken?: string }
    if (data.accessToken) await setAuthToken(data.accessToken)
    if (data.refreshToken) await setRefreshToken(data.refreshToken)
    return data.accessToken ?? null
  } catch {
    return null
  }
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit & { timeoutMs?: number; skipAuth?: boolean; _retried?: boolean } = {},
): Promise<T> {
  if (env.dataMode === 'local' || !env.apiBaseUrl) {
    throw new ApiError('Orbit is running in offline-first local mode', 0, 'LOCAL_MODE')
  }

  const { timeoutMs = 15_000, headers, skipAuth = false, _retried = false, ...rest } = options
  const token = skipAuth ? null : await getAuthToken()
  const bookmark = await getBookmark()
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)

  try {
    const isFormData = typeof FormData !== 'undefined' && rest.body instanceof FormData
    const res = await fetch(`${env.apiBaseUrl.replace(/\/$/, '')}${path}`, {
      ...rest,
      signal: controller.signal,
      headers: {
        ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(bookmark ? { 'X-Orbit-Bookmark': bookmark } : {}),
        ...headers,
      },
    })

    const nextBookmark = res.headers.get('X-Orbit-Bookmark')
    if (nextBookmark) await setBookmark(nextBookmark)

    if (res.status === 401 && !skipAuth && !_retried) {
      const refreshed = await tryRefreshAccessToken()
      if (refreshed) {
        return apiRequest<T>(path, { ...options, _retried: true })
      }
    }

    if (!res.ok) {
      const text = await res.text().catch(() => '')
      let message = text || res.statusText || 'Request failed'
      let code: string | undefined
      try {
        const parsed = JSON.parse(text) as { error?: string; code?: string }
        if (parsed.error) message = parsed.error
        if (parsed.code) code = parsed.code
      } catch {
        /* raw text error */
      }
      throw new ApiError(message, res.status, code)
    }

    return (await res.json()) as T
  } finally {
    clearTimeout(timer)
  }
}

export async function apiUploadMedia(formData: FormData): Promise<{
  id: string
  url: string
  mediaType: 'image' | 'video' | 'document'
  sizeBytes: number
}> {
  return apiRequest('/v1/media/upload', {
    method: 'POST',
    body: formData,
    timeoutMs: 60_000,
  })
}
