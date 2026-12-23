export async function writeAuditLog(
  db: D1Database,
  params: {
    actorId: string | null
    action: string
    entityKind: string
    entityId: string
    projectId?: string | null
    before?: unknown
    after?: unknown
    ipHash?: string | null
  },
): Promise<void> {
  const id = `aud_${crypto.randomUUID().replace(/-/g, '')}`
  await db
    .prepare(
      `INSERT INTO audit_logs (id, actor_id, action, entity_kind, entity_id, project_id, before_json, after_json, ip_hash)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      id,
      params.actorId,
      params.action,
      params.entityKind,
      params.entityId,
      params.projectId ?? null,
      params.before !== undefined ? JSON.stringify(params.before) : null,
      params.after !== undefined ? JSON.stringify(params.after) : null,
      params.ipHash ?? null,
    )
    .run()
}
