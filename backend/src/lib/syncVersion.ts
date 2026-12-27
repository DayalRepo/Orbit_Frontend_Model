import type { WorkerEnv } from '../types'

const SYNC_KEY_PREFIX = 'orbit:sync_ver:'

export async function getSyncVersion(env: WorkerEnv, companyId: string): Promise<string> {
  try {
    const val = await env.KV?.get(`${SYNC_KEY_PREFIX}${companyId}`)
    return val || '1'
  } catch {
    return '1'
  }
}

export async function bumpSyncVersion(env: WorkerEnv, companyId: string): Promise<string> {
  const next = String(Date.now())
  try {
    await env.KV?.put(`${SYNC_KEY_PREFIX}${companyId}`, next, { expirationTtl: 60 * 60 * 24 * 30 })
  } catch {
    /* ignore KV write failures in local test environments */
  }
  return next
}

export async function notifyProjectRoles(
  db: D1Database,
  opts: {
    projectId: string
    actorId: string
    roles: string[]
    kind: string
    title: string
    body: string
    entityKind?: string
    entityId?: string
  },
): Promise<void> {
  if (!opts.roles.length) return
  const placeholders = opts.roles.map(() => '?').join(', ')
  const res = await db
    .prepare(
      `SELECT DISTINCT u.id FROM users u
       LEFT JOIN user_project_assignments upa ON upa.user_id = u.id
       WHERE u.is_active = 1 AND u.deleted_at IS NULL
         AND u.role IN (${placeholders})
         AND u.id != ?
         AND (u.role IN ('executive', 'project_lead') OR upa.project_id = ?)`,
    )
    .bind(...opts.roles, opts.actorId, opts.projectId)
    .all<{ id: string }>()

  if (!res.results.length) return
  const now = new Date().toISOString()
  const stmts = res.results.map((u) =>
    db
      .prepare(
        `INSERT INTO notifications (id, user_id, kind, title, body, entity_kind, entity_id, project_id, is_read, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`,
      )
      .bind(
        `n-${crypto.randomUUID().slice(0, 10)}`,
        u.id,
        opts.kind,
        opts.title,
        opts.body,
        opts.entityKind ?? null,
        opts.entityId ?? null,
        opts.projectId,
        now,
      ),
  )
  await db.batch(stmts)
}
