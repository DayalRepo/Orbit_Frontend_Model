import { Hono } from 'hono'
import { z } from 'zod'
import type { HonoAppEnv } from '../types'
import { requireAuth } from '../middleware/auth'

export const syncRoutes = new Hono<HonoAppEnv>()
syncRoutes.use('*', requireAuth)

const batchSchema = z.object({
  mutations: z
    .array(
      z.object({
        id: z.string().min(4).max(120),
        kind: z.string().min(2).max(80),
        payload: z.record(z.unknown()),
      }),
    )
    .max(100),
})

syncRoutes.post('/mutations', async (c) => {
  const user = c.get('auth')
  const parsed = batchSchema.safeParse(await c.req.json().catch(() => null))
  if (!parsed.success) {
    return c.json({ error: 'Invalid mutation batch', code: 'VALIDATION_ERROR' }, 400)
  }

  const results: Array<{ id: string; status: 'applied' | 'duplicate' }> = []
  for (const m of parsed.data.mutations) {
    const existing = await c.env.DB.prepare(`SELECT mutation_id FROM sync_mutations WHERE mutation_id = ?`)
      .bind(m.id)
      .first()
    if (existing) {
      results.push({ id: m.id, status: 'duplicate' })
      continue
    }

    await c.env.DB.prepare(
      `INSERT INTO sync_mutations (mutation_id, user_id, kind, payload_json, status) VALUES (?, ?, ?, ?, 'applied')`,
    )
      .bind(m.id, user.id, m.kind, JSON.stringify(m.payload))
      .run()
    results.push({ id: m.id, status: 'applied' })
  }

  return c.json({
    ok: true,
    processed: results.length,
    results,
    syncedAt: new Date().toISOString(),
  })
})
