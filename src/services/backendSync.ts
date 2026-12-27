import { apiRequest } from './apiClient'
import { env } from './env'
import { enqueueMutation } from './syncQueue'

/**
 * Fires a live API request to Cloudflare Workers when online in `api` mode,
 * and automatically falls back to the persistent Capacitor offline outbox (`syncQueue`)
 * if the network is temporarily unavailable.
 */
export function syncMutation(
  method: 'POST' | 'PATCH' | 'DELETE',
  path: string,
  body: Record<string, unknown> | undefined,
  fallbackKind: string,
  fallbackPayload: Record<string, unknown>,
): Promise<Record<string, unknown> | null> {
  if (env.dataMode !== 'api' || !env.apiBaseUrl) {
    return Promise.resolve(null)
  }

  return apiRequest<Record<string, unknown>>(path, {
    method,
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  }).catch(async () => {
    await enqueueMutation(fallbackKind, fallbackPayload)
    return null
  })
}
