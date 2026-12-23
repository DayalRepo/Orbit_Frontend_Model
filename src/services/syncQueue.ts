import { Network } from '@capacitor/network'
import { Preferences } from '@capacitor/preferences'
import { env } from './env'
import { apiRequest } from './apiClient'

const QUEUE_KEY = 'orbit_offline_outbox_v1'

export interface OutboxMutation {
  id: string
  action: string
  payload: unknown
  createdAt: string
  attempts: number
}

let queue: OutboxMutation[] = []
let loaded = false
let flushing = false

async function loadQueue(): Promise<OutboxMutation[]> {
  if (loaded) return queue
  try {
    const { value } = await Preferences.get({ key: QUEUE_KEY })
    queue = value ? (JSON.parse(value) as OutboxMutation[]) : []
  } catch {
    queue = []
  }
  loaded = true
  return queue
}

async function saveQueue(next: OutboxMutation[]): Promise<void> {
  queue = next
  loaded = true
  try {
    await Preferences.set({ key: QUEUE_KEY, value: JSON.stringify(next) })
  } catch {
    /* ignore */
  }
}

export async function enqueueMutation(action: string, payload: unknown): Promise<OutboxMutation> {
  const current = await loadQueue()
  const item: OutboxMutation = {
    id: `mut-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    action,
    payload,
    createdAt: new Date().toISOString(),
    attempts: 0,
  }
  await saveQueue([...current, item])
  return item
}

export async function getPendingMutations(): Promise<OutboxMutation[]> {
  return loadQueue()
}

export async function flushMutations(): Promise<{ flushed: number; remaining: number }> {
  if (flushing || env.dataMode === 'local' || !env.apiBaseUrl) {
    const current = await loadQueue()
    return { flushed: 0, remaining: current.length }
  }

  flushing = true
  let flushed = 0
  try {
    const current = await loadQueue()
    const remaining: OutboxMutation[] = []

    for (const item of current) {
      try {
        await apiRequest('/v1/sync/mutations', {
          method: 'POST',
          body: JSON.stringify({
            mutations: [{ id: item.id, kind: item.action, payload: (item.payload ?? {}) as Record<string, unknown> }],
          }),
        })
        flushed++
      } catch {
        remaining.push({ ...item, attempts: item.attempts + 1 })
      }
    }
    await saveQueue(remaining)
    return { flushed, remaining: remaining.length }
  } finally {
    flushing = false
  }
}

export function startNetworkSyncListener(): () => void {
  const listener = Network.addListener('networkStatusChange', (status) => {
    if (status.connected) void flushMutations()
  })
  return () => {
    void listener.then((h) => h.remove()).catch(() => {})
  }
}
