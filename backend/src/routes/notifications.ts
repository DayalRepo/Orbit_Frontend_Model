import { Hono } from 'hono'
import { z } from 'zod'
import type { HonoAppEnv } from '../types'
import { requireAuth } from '../middleware/auth'

export const notificationsRoutes = new Hono<HonoAppEnv>()
notificationsRoutes.use('*', requireAuth)

const pushTokenSchema = z.object({
  platform: z.enum(['android', 'ios', 'web']),
  token: z.string().min(10).max(512),
})

notificationsRoutes.post('/push-token', async (c) => {
  const user = c.get('auth')
  const parsed = pushTokenSchema.safeParse(await c.req.json().catch(() => null))
  if (!parsed.success) {
    return c.json({ error: 'Invalid push token payload', code: 'VALIDATION_ERROR' }, 400)
  }

  const id = `pt-${crypto.randomUUID().slice(0, 10)}`
  await c.env.DB.prepare(
    `INSERT INTO push_tokens (id, user_id, platform, token)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(token) DO UPDATE SET
       user_id = excluded.user_id,
       platform = excluded.platform,
       updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')`,
  )
    .bind(id, user.id, parsed.data.platform, parsed.data.token.trim())
    .run()

  return c.json({ ok: true })
})

notificationsRoutes.patch('/:id/read', async (c) => {
  const user = c.get('auth')
  const id = c.req.param('id')
  await c.env.DB.prepare(`UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?`)
    .bind(id, user.id)
    .run()
  return c.json({ ok: true, id })
})

notificationsRoutes.post('/read-all', async (c) => {
  const user = c.get('auth')
  await c.env.DB.prepare(`UPDATE notifications SET is_read = 1 WHERE user_id = ? AND is_read = 0`)
    .bind(user.id)
    .run()
  return c.json({ ok: true })
})
