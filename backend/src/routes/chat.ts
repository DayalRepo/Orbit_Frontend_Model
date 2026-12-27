import { Hono } from 'hono'
import { z } from 'zod'
import type { HonoAppEnv } from '../types'
import { requireAuth } from '../middleware/auth'
import { canAccessProject } from '../lib/scope'
import { writeAuditLog } from '../lib/audit'

export const chatRoutes = new Hono<HonoAppEnv>()
chatRoutes.use('*', requireAuth)

const createConversationSchema = z.object({
  kind: z.enum(['channel', 'dm']),
  name: z.string().min(1).max(120),
  topic: z.string().max(400).optional(),
  projectId: z.string().nullable().optional(),
  groupLabel: z.enum(['Company', 'Projects', 'Site']).nullable().optional(),
  memberIds: z.array(z.string()).min(1).max(100),
})

const sendMessageSchema = z.object({
  body: z.string().min(1).max(4000),
  replyToId: z.string().nullable().optional(),
  attachments: z.array(z.record(z.unknown())).default([]),
  mentions: z.array(z.string()).default([]),
  links: z.array(z.object({ kind: z.string(), id: z.string() })).default([]),
})

const editMessageSchema = z.object({
  body: z.string().min(1).max(4000),
})

chatRoutes.get('/conversations', async (c) => {
  const user = c.get('auth')
  const [convsRes, membersRes, lastMsgsRes] = await Promise.all([
    c.env.DB.prepare(
      `SELECT c.*, cm.last_read_at FROM conversations c
       INNER JOIN conversation_members cm ON cm.conversation_id = c.id
       WHERE cm.user_id = ? AND c.deleted_at IS NULL
       ORDER BY c.updated_at DESC`,
    )
      .bind(user.id)
      .all<Record<string, unknown>>(),
    c.env.DB.prepare(
      `SELECT conversation_id, user_id FROM conversation_members
       WHERE conversation_id IN (
         SELECT conversation_id FROM conversation_members WHERE user_id = ?
       )`,
    )
      .bind(user.id)
      .all<{ conversation_id: string; user_id: string }>(),
    c.env.DB.prepare(
      `SELECT m.* FROM messages m
       INNER JOIN (
         SELECT conversation_id, MAX(created_at) AS max_at
         FROM messages
         WHERE deleted_at IS NULL
           AND conversation_id IN (SELECT conversation_id FROM conversation_members WHERE user_id = ?)
         GROUP BY conversation_id
       ) latest ON latest.conversation_id = m.conversation_id AND latest.max_at = m.created_at
       WHERE m.deleted_at IS NULL`,
    )
      .bind(user.id)
      .all<Record<string, unknown>>(),
  ])

  const membersByConv = new Map<string, string[]>()
  for (const row of membersRes.results) {
    const arr = membersByConv.get(row.conversation_id) || []
    arr.push(row.user_id)
    membersByConv.set(row.conversation_id, arr)
  }

  const lastByConv = new Map<string, Record<string, unknown>>()
  for (const m of lastMsgsRes.results) {
    lastByConv.set(String(m.conversation_id), m)
  }

  const conversations = convsRes.results.map((conv) => {
    const id = String(conv.id)
    return {
      ...conv,
      memberIds: membersByConv.get(id) || [],
      lastMessage: lastByConv.get(id) || null,
    }
  })

  return c.json({ conversations })
})

chatRoutes.post('/conversations', async (c) => {
  const user = c.get('auth')
  const parsed = createConversationSchema.safeParse(await c.req.json().catch(() => null))
  if (!parsed.success) {
    return c.json({ error: 'Invalid conversation payload', details: parsed.error.flatten() }, 400)
  }
  const d = parsed.data
  if (d.projectId && !canAccessProject(user, d.projectId)) {
    return c.json({ error: 'No access to project' }, 403)
  }

  const uniqueMembers = Array.from(new Set([user.id, ...d.memberIds]))

  // Reuse existing 1:1 DM if one already exists between the exact two users
  if (d.kind === 'dm' && uniqueMembers.length === 2) {
    const otherId = uniqueMembers.find((id) => id !== user.id)!
    const existing = await c.env.DB.prepare(
      `SELECT c.id FROM conversations c
       INNER JOIN conversation_members cm1 ON cm1.conversation_id = c.id AND cm1.user_id = ?
       INNER JOIN conversation_members cm2 ON cm2.conversation_id = c.id AND cm2.user_id = ?
       WHERE c.kind = 'dm' AND c.deleted_at IS NULL LIMIT 1`,
    )
      .bind(user.id, otherId)
      .first<{ id: string }>()
    if (existing) {
      return c.json({ id: existing.id, reused: true }, 200)
    }
  }

  const id = `c-${crypto.randomUUID().slice(0, 10)}`
  const stmts: D1PreparedStatement[] = [
    c.env.DB.prepare(
      `INSERT INTO conversations (id, kind, name, topic, project_id, group_label, created_by_id)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    ).bind(
      id,
      d.kind,
      d.name.trim(),
      d.topic?.trim() ?? null,
      d.projectId ?? null,
      d.groupLabel ?? (d.projectId ? 'Projects' : 'Site'),
      user.id,
    ),
  ]

  for (const uid of uniqueMembers) {
    stmts.push(
      c.env.DB.prepare(
        `INSERT OR IGNORE INTO conversation_members (conversation_id, user_id) VALUES (?, ?)`,
      ).bind(id, uid),
    )
  }

  await c.env.DB.batch(stmts)

  await writeAuditLog(c.env.DB, {
    actorId: user.id,
    action: 'conversation.create',
    entityKind: 'conversation',
    entityId: id,
    projectId: d.projectId ?? null,
    after: { kind: d.kind, name: d.name.trim(), memberCount: uniqueMembers.length },
    ipHash: c.get('ipHash'),
  })

  return c.json({ id, kind: d.kind, name: d.name.trim(), memberIds: uniqueMembers }, 201)
})

chatRoutes.post('/conversations/:id/read', async (c) => {
  const user = c.get('auth')
  const convId = c.req.param('id')
  await c.env.DB.prepare(
    `UPDATE conversation_members
     SET last_read_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
     WHERE conversation_id = ? AND user_id = ?`,
  )
    .bind(convId, user.id)
    .run()
  return c.json({ ok: true })
})

chatRoutes.get('/conversations/:id/messages', async (c) => {
  const user = c.get('auth')
  const convId = c.req.param('id')

  const member = await c.env.DB.prepare(
    `SELECT 1 AS ok FROM conversation_members WHERE conversation_id = ? AND user_id = ?`,
  )
    .bind(convId, user.id)
    .first()
  if (!member) return c.json({ error: 'Not a member of this chat' }, 403)

  const rows = await c.env.DB.prepare(
    `SELECT * FROM messages WHERE conversation_id = ? AND deleted_at IS NULL ORDER BY created_at ASC LIMIT 200`,
  )
    .bind(convId)
    .all()

  return c.json({ messages: rows.results })
})

chatRoutes.post('/conversations/:id/messages', async (c) => {
  const user = c.get('auth')
  const convId = c.req.param('id')

  const member = await c.env.DB.prepare(
    `SELECT 1 AS ok FROM conversation_members WHERE conversation_id = ? AND user_id = ?`,
  )
    .bind(convId, user.id)
    .first()
  if (!member) return c.json({ error: 'Not a member of this chat' }, 403)

  const parsed = sendMessageSchema.safeParse(await c.req.json().catch(() => null))
  if (!parsed.success) return c.json({ error: 'Message body is required' }, 400)
  const d = parsed.data
  const id = `m-${crypto.randomUUID().slice(0, 10)}`

  await c.env.DB.batch([
    c.env.DB.prepare(
      `INSERT INTO messages (id, conversation_id, sender_id, body, reply_to_id, attachments_json, mentions_json, read_by_json, links_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).bind(
      id,
      convId,
      user.id,
      d.body.trim(),
      d.replyToId ?? null,
      JSON.stringify(d.attachments),
      JSON.stringify(d.mentions),
      JSON.stringify([user.id]),
      JSON.stringify(d.links),
    ),
    c.env.DB.prepare(
      `UPDATE conversations SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?`,
    ).bind(convId),
    c.env.DB.prepare(
      `UPDATE conversation_members SET last_read_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE conversation_id = ? AND user_id = ?`,
    ).bind(convId, user.id),
  ])

  return c.json({ id, conversationId: convId, senderId: user.id, body: d.body.trim() }, 201)
})

chatRoutes.patch('/messages/:id', async (c) => {
  const user = c.get('auth')
  const id = c.req.param('id')
  const existing = await c.env.DB.prepare(`SELECT * FROM messages WHERE id = ? AND deleted_at IS NULL`)
    .bind(id)
    .first<Record<string, unknown>>()
  if (!existing) return c.json({ error: 'Message not found' }, 404)
  if (String(existing.sender_id) !== user.id) {
    return c.json({ error: 'You can only edit your own messages' }, 403)
  }

  const parsed = editMessageSchema.safeParse(await c.req.json().catch(() => null))
  if (!parsed.success) return c.json({ error: 'Message body is required' }, 400)

  await c.env.DB.prepare(
    `UPDATE messages SET body = ?, edited_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?`,
  )
    .bind(parsed.data.body.trim(), id)
    .run()

  await writeAuditLog(c.env.DB, {
    actorId: user.id,
    action: 'message.edit',
    entityKind: 'message',
    entityId: id,
    before: { body: existing.body },
    after: { body: parsed.data.body.trim() },
    ipHash: c.get('ipHash'),
  })

  return c.json({ ok: true, id })
})

chatRoutes.delete('/messages/:id', async (c) => {
  const user = c.get('auth')
  const id = c.req.param('id')
  const existing = await c.env.DB.prepare(`SELECT * FROM messages WHERE id = ? AND deleted_at IS NULL`)
    .bind(id)
    .first<Record<string, unknown>>()
  if (!existing) return c.json({ error: 'Message not found' }, 404)
  if (String(existing.sender_id) !== user.id && user.role !== 'executive' && user.role !== 'project_manager') {
    return c.json({ error: 'Not allowed to delete this message' }, 403)
  }

  await c.env.DB.prepare(
    `UPDATE messages SET deleted_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?`,
  )
    .bind(id)
    .run()

  return c.json({ ok: true, id })
})
