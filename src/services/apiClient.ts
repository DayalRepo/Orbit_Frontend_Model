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
  let timedOut = false
  const timer = setTimeout(() => {
    timedOut = true
    controller.abort()
  }, timeoutMs)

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
  } catch (err) {
    if (timedOut) {
      throw new ApiError('The server took too long to respond. Please try again.', 408, 'TIMEOUT')
    }
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new ApiError('Request cancelled.', 0, 'ABORTED')
    }
    throw err
  } finally {
    clearTimeout(timer)
  }
}

export async function apiStreamSse(
  path: string,
  body: Record<string, unknown>,
  handlers: {
    onEvent: (event: string, data: Record<string, unknown>) => void
    signal?: AbortSignal
    timeoutMs?: number
    _retried?: boolean
  },
): Promise<void> {
  if (env.dataMode === 'local' || !env.apiBaseUrl) {
    throw new ApiError('Orbit AI requires an active connection to Orbit Cloud.', 0, 'OFFLINE')
  }

  const token = await getAuthToken()
  const bookmark = await getBookmark()
  const controller = new AbortController()
  let timedOut = false
  let userCancelled = false

  const onExternalAbort = () => {
    userCancelled = true
    controller.abort()
  }
  if (handlers.signal) {
    if (handlers.signal.aborted) {
      userCancelled = true
      controller.abort()
    } else {
      handlers.signal.addEventListener('abort', onExternalAbort, { once: true })
    }
  }

  const timer = setTimeout(() => {
    timedOut = true
    controller.abort()
  }, handlers.timeoutMs ?? 90_000)

  try {
    const res = await fetch(`${env.apiBaseUrl.replace(/\/$/, '')}${path}`, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        Accept: 'text/event-stream',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(bookmark ? { 'X-Orbit-Bookmark': bookmark } : {}),
      },
      body: JSON.stringify(body),
    })

    if (res.status === 401 && !handlers._retried) {
      const refreshed = await tryRefreshAccessToken()
      if (refreshed) {
        return apiStreamSse(path, body, { ...handlers, _retried: true })
      }
    }

    if (!res.ok) {
      const text = await res.text().catch(() => '')
      let message = 'Unable to reach Orbit AI right now.'
      let code: string | undefined
      try {
        const parsed = JSON.parse(text) as { error?: string; code?: string }
        if (parsed.error) message = parsed.error
        if (parsed.code) code = parsed.code
      } catch {
        /* ignore */
      }
      throw new ApiError(message, res.status, code)
    }

    if (!res.body) {
      const data = (await res.json()) as Record<string, unknown>
      handlers.onEvent('done', data)
      return
    }

    const reader = res.body.getReader()
    const decoder = new TextDecoder('utf-8')
    let buffer = ''
    let currentEvent = 'message'

    const dispatch = (rawData: string) => {
      if (!rawData || rawData === '[DONE]') return
      try {
        const parsed = JSON.parse(rawData) as Record<string, unknown>
        handlers.onEvent(currentEvent, parsed)
      } catch {
        /* ignore malformed chunk */
      }
    }

    while (true) {
      const { value, done } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true })
      const lines = buffer.split('\n')
      buffer = lines.pop() ?? ''
      for (const rawLine of lines) {
        const line = rawLine.trim()
        if (line === '') {
          currentEvent = 'message'
        } else if (line.startsWith('event:')) {
          currentEvent = line.slice(6).trim()
        } else if (line.startsWith('data:')) {
          dispatch(line.slice(5).trim())
        }
      }
    }

    if (buffer.trim().startsWith('data:')) {
      dispatch(buffer.trim().slice(5).trim())
    }
  } catch (err) {
    if (userCancelled) {
      throw new ApiError('Stopped.', 0, 'ABORTED')
    }
    if (timedOut) {
      throw new ApiError('Orbit AI timed out. Please try again or switch to Fast mode.', 408, 'TIMEOUT')
    }
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new ApiError('Stopped.', 0, 'ABORTED')
    }
    throw err
  } finally {
    clearTimeout(timer)
    handlers.signal?.removeEventListener('abort', onExternalAbort)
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
