import { Preferences } from '@capacitor/preferences'
import { env } from './env'

const TOKEN_KEY = 'orbit_auth_token'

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

export async function apiRequest<T>(
  path: string,
  options: RequestInit & { timeoutMs?: number } = {},
): Promise<T> {
  if (env.dataMode === 'local' || !env.apiBaseUrl) {
    throw new ApiError('Orbit is running in offline-first local mode', 0, 'LOCAL_MODE')
  }

  const { timeoutMs = 15_000, headers, ...rest } = options
  const token = await getAuthToken()
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)

  try {
    const res = await fetch(`${env.apiBaseUrl.replace(/\/$/, '')}${path}`, {
      ...rest,
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...headers,
      },
    })
    if (!res.ok) {
      const text = await res.text().catch(() => '')
      throw new ApiError(text || res.statusText || 'Request failed', res.status)
    }
    return (await res.json()) as T
  } finally {
    clearTimeout(timer)
  }
}
