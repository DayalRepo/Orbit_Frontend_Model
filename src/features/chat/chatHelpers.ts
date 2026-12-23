import { apiRequest } from '@/services/apiClient'
import { env } from '@/services/env'
import { projectImage, projectImagePosition, stock, type StockName } from '@/data/stock'
import type { Attachment, Conversation, ID, RecordRef, User } from '@/types'

export function conversationTitle(c: Conversation, me: ID, users: User[]): string {
  if (c.kind !== 'dm') return c.name
  const others = c.memberIds
    .filter((id) => id !== me)
    .map((id) => users.find((u) => u.id === id)?.name ?? '')
    .filter(Boolean)
  return others.join(', ') || c.name
}

export const COMPANY_CHAT_PHOTOS: Record<string, StockName> = {
  'c-announce': 'villa-finished',
  'c-procurement': 'store-cement',
  'c-leadership': 'engineer',
  'c-dpr': 'aerial-site',
  'c-safety': 'scaffold',
  'c-treasor-structure': 'rebar-slab',
  'c-treasor-mep': 'bare-room',
  'c-site-a': 'concrete-pour',
  'c-pm-qc': 'rebar-slab',
  'c-pm-store': 'store-cement',
}

export function groupPhotoSrc(c: Conversation): { src: string; pos: string } {
  const subject = COMPANY_CHAT_PHOTOS[c.id]
  const src = subject ? stock(subject) : c.projectId ? projectImage(c.projectId) : stock('engineer')
  const pos = !subject && c.projectId ? projectImagePosition(c.projectId) : '50% 50%'
  return { src, pos }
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

// Background sync helpers to Cloudflare Worker / Docker API (optimistic UI stays instant offline)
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

export function syncSendMessage(input: {
  conversationId: ID
  body: string
  replyToId?: ID
  attachments?: Attachment[]
  links?: RecordRef[]
}) {
  if (env.dataMode !== 'api' || !env.apiBaseUrl) return
  void apiRequest(`/v1/chat/conversations/${encodeURIComponent(input.conversationId)}/messages`, {
    method: 'POST',
    body: JSON.stringify({
      body: input.body,
      replyToId: input.replyToId ?? null,
      attachments: input.attachments ?? [],
      links: input.links ?? [],
    }),
  }).catch(() => {})
}

export function syncEditMessage(id: ID, body: string) {
  if (env.dataMode !== 'api' || !env.apiBaseUrl) return
  void apiRequest(`/v1/chat/messages/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify({ body }),
  }).catch(() => {})
}

export function syncDeleteMessage(id: ID) {
  if (env.dataMode !== 'api' || !env.apiBaseUrl) return
  void apiRequest(`/v1/chat/messages/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  }).catch(() => {})
}

export function syncMarkRead(conversationId: ID) {
  if (env.dataMode !== 'api' || !env.apiBaseUrl) return
  void apiRequest(`/v1/chat/conversations/${encodeURIComponent(conversationId)}/read`, {
    method: 'POST',
    body: JSON.stringify({}),
  }).catch(() => {})
}
