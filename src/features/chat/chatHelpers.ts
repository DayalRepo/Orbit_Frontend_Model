import { apiRequest } from '@/services/apiClient'
import { env } from '@/services/env'
import { enqueueMutation } from '@/services/syncQueue'
import { projectImage, projectImagePosition, stockAsset, type StockName } from '@/utils/siteHelpers'
import type { Attachment, Conversation, ID, Project, RecordRef, User } from '@/types'

export function conversationTitle(c: Conversation, me: ID, users: User[]): string {
  if (c.kind !== 'dm') return c.name
  const others = c.memberIds
    .filter((id) => id !== me)
    .map((id) => users.find((u) => u.id === id)?.name ?? '')
    .filter(Boolean)
  return others.join(', ') || c.name
}

function topicStockName(c: Conversation): StockName {
  const hay = `${c.name} ${c.topic ?? ''} ${c.group ?? ''}`.toLowerCase()
  if (/safety|hse|ptw|scaffold/.test(hay)) return 'scaffold'
  if (/store|cement|procure|material|warehouse/.test(hay)) return 'store-cement'
  if (/qc|rebar|struct|slab|quality/.test(hay)) return 'rebar-slab'
  if (/mep|elec|plumb/.test(hay)) return 'bare-room'
  if (/dpr|daily|report|site/.test(hay)) return 'aerial-site'
  if (/announce|villa|finish/.test(hay)) return 'villa-finished'
  return 'engineer'
}

export function groupPhotoSrc(c: Conversation, projects?: Project[]): { src: string; pos: string } {
  const proj = c.projectId && projects ? projects.find((p) => p.id === c.projectId) : undefined
  if (proj?.photoUrl) {
    return { src: projectImage(proj), pos: projectImagePosition() }
  }
  return { src: stockAsset(topicStockName(c)), pos: '50% 50%' }
}

const NAME_TONES = [
  'text-(--av-0-fg)',
  'text-(--av-1-fg)',
  'text-(--av-2-fg)',
  'text-(--av-3-fg)',
  'text-(--av-4-fg)',
  'text-(--av-5-fg)',
]

export function senderNameTone(name = '?'): string {
  const hash = name.split('').reduce((a, c) => a + c.charCodeAt(0), 0)
  return NAME_TONES[hash % NAME_TONES.length]
}

// Background sync helpers to Cloudflare Worker / Docker API with offline outbox fallback
export function syncCreateConversation(input: {
  kind: Conversation['kind']
  name: string
  topic?: string
  projectId?: ID
  memberIds: ID[]
}) {
  if (env.dataMode !== 'api' || !env.apiBaseUrl) return
  void apiRequest('/v1/chat/conversations', {
    method: 'POST',
    body: JSON.stringify(input),
  }).catch(() => {})
}

export async function syncSendMessage(input: {
  conversationId: ID
  body: string
  replyToId?: ID
  attachments?: Attachment[]
  links?: RecordRef[]
}): Promise<string | null> {
  if (env.dataMode !== 'api' || !env.apiBaseUrl) return null
  const payload = {
    body: input.body,
    replyToId: input.replyToId ?? null,
    attachments: input.attachments ?? [],
    links: input.links ?? [],
  }
  try {
    const res = await apiRequest<{ message?: { id?: string } }>(
      `/v1/chat/conversations/${encodeURIComponent(input.conversationId)}/messages`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    )
    return res?.message?.id ?? null
  } catch {
    await enqueueMutation('message.send', { conversationId: input.conversationId, ...payload })
    return null
  }
}

export function syncEditMessage(id: ID, body: string) {
  if (env.dataMode !== 'api' || !env.apiBaseUrl) return
  void apiRequest(`/v1/chat/messages/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify({ body }),
  }).catch(() => {
    void enqueueMutation('message.edit', { id, body })
  })
}

export function syncDeleteMessage(id: ID) {
  if (env.dataMode !== 'api' || !env.apiBaseUrl) return
  void apiRequest(`/v1/chat/messages/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  }).catch(() => {
    void enqueueMutation('message.delete', { id })
  })
}

export function syncMarkRead(conversationId: ID) {
  if (env.dataMode !== 'api' || !env.apiBaseUrl) return
  void apiRequest(`/v1/chat/conversations/${encodeURIComponent(conversationId)}/read`, {
    method: 'POST',
    body: JSON.stringify({}),
  }).catch(() => {})
}
