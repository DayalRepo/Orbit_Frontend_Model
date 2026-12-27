import { Hono } from 'hono'
import { z } from 'zod'
import type { HonoAppEnv } from '../types'
import { requireAuth } from '../middleware/auth'
import { canAccessProject, canDeleteRecord, canManageUsers } from '../lib/scope'
import { writeAuditLog } from '../lib/audit'

export const mediaRoutes = new Hono<HonoAppEnv>()

// Note: image/svg+xml intentionally excluded to prevent stored inline XSS
const ALLOWED_MIME_PREFIXES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
  'video/mp4',
  'video/webm',
  'video/quicktime',
  'application/pdf',
  'text/csv',
  'text/plain',
  'application/vnd.openxmlformats-officedocument.',
  'application/msword',
  'application/acad',
  'image/vnd.dwg',
]

const ALLOWED_ENTITY_KINDS = new Set([
  'project',
  'unit',
  'task',
  'issue',
  'rfi',
  'ncr',
  'inspection',
  'approval',
  'dpr',
  'site_update',
  'material_pass',
  'material_request',
  'store_request',
  'work_package',
  'purchase_order',
  'invoice',
  'delivery',
  'grn',
  'message',
  'document',
  'stock',
  'brand',
  'avatar',
])

const MAX_UPLOAD_BYTES = 50 * 1024 * 1024 // 50 MB for R2
const MAX_D1_BLOB_BYTES = 1_400_000 // ~1.4 MB raw when using D1 blob fallback

function inferMediaType(mime: string): 'image' | 'video' | 'document' {
  if (mime.startsWith('image/')) return 'image'
  if (mime.startsWith('video/')) return 'video'
  return 'document'
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = ''
  const chunk = 0x8000
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk))
  }
  return btoa(binary)
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64)
  const out = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i)
  return out
}

async function readStoredBlob(
  env: HonoAppEnv['Bindings'],
  r2Key: string,
  rangeHeader?: string | null,
  rawHeaders?: Headers,
): Promise<{
  body: ReadableStream | Uint8Array
  size: number
  contentType: string
  etag: string
  range?: { offset: number; length: number }
} | null> {
  if (env.MEDIA) {
    const obj =
      rangeHeader && rawHeaders
        ? await env.MEDIA.get(r2Key, { range: rawHeaders })
        : await env.MEDIA.get(r2Key)
    if (obj) {
      const h = new Headers()
      obj.writeHttpMetadata(h)
      let range: { offset: number; length: number } | undefined
      if (
        rangeHeader &&
        obj.range &&
        'offset' in obj.range &&
        'length' in obj.range &&
        typeof obj.range.offset === 'number' &&
        typeof obj.range.length === 'number'
      ) {
        range = { offset: obj.range.offset, length: obj.range.length }
      }
      return {
        body: obj.body,
        size: obj.size,
        contentType: h.get('Content-Type') || 'application/octet-stream',
        etag: obj.httpEtag,
        range,
      }
    }
  }

  const row = await env.DB.prepare(
    `SELECT content_type, size_bytes, data_base64, etag FROM media_blobs WHERE r2_key = ?`,
  )
    .bind(r2Key)
    .first<{ content_type: string; size_bytes: number; data_base64: string; etag: string }>()
  if (!row) return null

  const full = base64ToBytes(row.data_base64)
  if (rangeHeader) {
    const m = /^bytes=(\d+)-(\d*)$/.exec(rangeHeader)
    if (m) {
      const start = Number(m[1])
      const end = m[2] ? Math.min(Number(m[2]), full.length - 1) : full.length - 1
      const slice = full.subarray(start, end + 1)
      return {
        body: slice,
        size: full.length,
        contentType: row.content_type,
        etag: row.etag,
        range: { offset: start, length: slice.length },
      }
    }
  }
  return {
    body: full,
    size: full.length,
    contentType: row.content_type,
    etag: row.etag,
  }
}

// Public edge-cached route for static stock/brand/project-photo/avatar media
mediaRoutes.get('/public/*', async (c) => {
  const key = c.req.path.replace(/^\/v1\/media\/public\//, '')
  if (!key || key.includes('..')) {
    return c.json({ error: 'Invalid key' }, 400)
  }

  const cfCache = typeof caches !== 'undefined' && 'default' in caches ? (caches as unknown as { default: Cache }).default : null
  const cacheReq = new Request(c.req.url, { method: 'GET' })
  if (cfCache) {
    const hit = await cfCache.match(cacheReq)
    if (hit) return hit
  }

  const stored = await readStoredBlob(c.env, `public/${key}`)
  if (!stored) {
    return c.json({ error: 'Asset not found' }, 404)
  }

  const headers = new Headers()
  headers.set('Content-Type', stored.contentType)
  headers.set('etag', stored.etag)
  headers.set('Cache-Control', 'public, max-age=31536000, immutable')
  headers.set('X-Content-Type-Options', 'nosniff')
  headers.set('Content-Security-Policy', 'sandbox')
  const response = new Response(stored.body as BodyInit, { headers })
  if (cfCache) {
    c.executionCtx?.waitUntil(cfCache.put(cacheReq, response.clone()))
  }
  return response
})

// Authenticated attachment listing, upload, streaming (with video Range), metadata edit, and delete
mediaRoutes.use('*', requireAuth)

mediaRoutes.get('/', async (c) => {
  const user = c.get('auth')
  const entityKind = c.req.query('entityKind')
  const entityId = c.req.query('entityId')
  const projectId = c.req.query('projectId')

  if (projectId && !canAccessProject(user, projectId)) {
    return c.json({ error: 'Forbidden', code: 'FORBIDDEN' }, 403)
  }

  let rows: Record<string, unknown>[] = []
  if (entityKind && entityId) {
    const res = await c.env.DB.prepare(
      `SELECT * FROM attachments WHERE entity_kind = ? AND entity_id = ? AND deleted_at IS NULL ORDER BY created_at DESC`,
    )
      .bind(entityKind, entityId)
      .all<Record<string, unknown>>()
    rows = res.results
  } else if (projectId) {
    const res = await c.env.DB.prepare(
      `SELECT * FROM attachments WHERE project_id = ? AND deleted_at IS NULL ORDER BY created_at DESC LIMIT 300`,
    )
      .bind(projectId)
      .all<Record<string, unknown>>()
    rows = res.results
  } else {
    const res = await c.env.DB.prepare(
      `SELECT * FROM attachments WHERE deleted_at IS NULL ORDER BY created_at DESC LIMIT 300`,
    ).all<Record<string, unknown>>()
    rows = res.results
  }

  const filtered = rows.filter((r) => {
    if (r.is_financial === 1 && !user.canSeeFinance) return false
    if (r.project_id && !canAccessProject(user, String(r.project_id))) return false
    return true
  })

  return c.json({ attachments: filtered })
})

mediaRoutes.post('/upload', async (c) => {
  const actor = c.get('auth')
  const form = await c.req.formData().catch(() => null)
  if (!form) {
    return c.json({ error: 'Multipart form-data required.', code: 'INVALID_FORM' }, 400)
  }

  const rawFile = form.get('file')
  if (!rawFile || typeof rawFile === 'string') {
    return c.json({ error: 'Missing file field.', code: 'MISSING_FILE' }, 400)
  }
  const file = rawFile as unknown as File

  const entityKind = String(form.get('entityKind') || 'document')
  if (!ALLOWED_ENTITY_KINDS.has(entityKind)) {
    return c.json({ error: `Invalid entityKind: ${entityKind}`, code: 'VALIDATION_ERROR' }, 400)
  }

  const entityId = String(form.get('entityId') || 'general')
  const projectId = form.get('projectId') ? String(form.get('projectId')) : null
  const title = String(form.get('title') || file.name || 'Attachment').trim()
  const description = String(form.get('description') || '').trim()
  const category = String(form.get('category') || 'Photo').trim()
  const revision = form.get('revision') ? String(form.get('revision')).trim() : null
  const isFinancial = form.get('isFinancial') === 'true' ? 1 : 0

  if (projectId && !canAccessProject(actor, projectId)) {
    return c.json({ error: 'No access to project', code: 'FORBIDDEN' }, 403)
  }
  if (isFinancial === 1 && !actor.canSeeFinance) {
    return c.json({ error: 'Financial access required', code: 'FINANCE_FORBIDDEN' }, 403)
  }

  const mime = (file.type || 'application/octet-stream').toLowerCase()
  if (!ALLOWED_MIME_PREFIXES.some((prefix) => mime.startsWith(prefix))) {
    return c.json({ error: `Unsupported file type: ${mime}`, code: 'UNSUPPORTED_MIME' }, 415)
  }

  const maxAllowed = c.env.MEDIA ? MAX_UPLOAD_BYTES : MAX_D1_BLOB_BYTES
  if (file.size > maxAllowed) {
    return c.json(
      {
        error: c.env.MEDIA
          ? 'File exceeds maximum 50 MB limit.'
          : 'File exceeds 1.4 MB D1 fallback limit; enable Cloudflare R2 bucket to upload up to 50 MB.',
        code: 'FILE_TOO_LARGE',
      },
      413,
    )
  }

  const id = `att-${crypto.randomUUID().slice(0, 10)}`
  const safeName = (file.name || 'file').replace(/[^a-zA-Z0-9._-]/g, '_')
  const r2Key = `uploads/${projectId || 'global'}/${entityKind}/${entityId}/${id}-${safeName}`
  const mediaType = inferMediaType(mime)

  if (c.env.MEDIA) {
    await c.env.MEDIA.put(r2Key, file.stream(), {
      httpMetadata: { contentType: mime },
      customMetadata: {
        attachmentId: id,
        entityKind,
        entityId,
        uploadedBy: actor.id,
      },
    })
  } else {
    const buf = new Uint8Array(await file.arrayBuffer())
    await c.env.DB.prepare(
      `INSERT OR REPLACE INTO media_blobs (r2_key, content_type, size_bytes, data_base64, etag)
       VALUES (?, ?, ?, ?, ?)`,
    )
      .bind(r2Key, mime, buf.byteLength, bytesToBase64(buf), `"${id}-${buf.byteLength}"`)
      .run()
  }

  await c.env.DB.prepare(
    `INSERT INTO attachments (
      id, project_id, entity_kind, entity_id, media_type, category, title, description,
      file_name, r2_key, mime_type, size_bytes, revision, is_public, is_financial, uploaded_by_id
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`,
  )
    .bind(
      id,
      projectId,
      entityKind,
      entityId,
      mediaType,
      category,
      title,
      description,
      safeName,
      r2Key,
      mime,
      file.size,
      revision,
      isFinancial,
      actor.id,
    )
    .run()

  await writeAuditLog(c.env.DB, {
    actorId: actor.id,
    action: 'media.upload',
    entityKind: 'attachment',
    entityId: id,
    projectId,
    after: { r2Key, title, mediaType, sizeBytes: file.size, backend: c.env.MEDIA ? 'r2' : 'd1_blobs' },
    ipHash: c.get('ipHash'),
  })

  return c.json(
    {
      id,
      projectId,
      entityKind,
      entityId,
      mediaType,
      category,
      title,
      description,
      fileName: safeName,
      r2Key,
      mimeType: mime,
      sizeBytes: file.size,
      revision,
      url: `/v1/media/${id}/content`,
    },
    201,
  )
})

mediaRoutes.get('/:id/content', async (c) => {
  const user = c.get('auth')
  const id = c.req.param('id')
  const meta = await c.env.DB.prepare(`SELECT * FROM attachments WHERE id = ? AND deleted_at IS NULL`)
    .bind(id)
    .first<Record<string, unknown>>()

  if (!meta) return c.json({ error: 'Attachment not found' }, 404)
  if (meta.is_financial === 1 && !user.canSeeFinance) {
    return c.json({ error: 'Financial attachment restricted' }, 403)
  }
  if (meta.project_id && !canAccessProject(user, String(meta.project_id))) {
    return c.json({ error: 'Forbidden' }, 403)
  }

  const r2Key = String(meta.r2_key)
  const rangeHeader = c.req.header('Range')
  const stored = await readStoredBlob(c.env, r2Key, rangeHeader, c.req.raw.headers)
  if (!stored) return c.json({ error: 'Stored object missing in storage' }, 404)

  const headers = new Headers()
  headers.set('Content-Type', stored.contentType)
  headers.set('etag', stored.etag)
  headers.set('Accept-Ranges', 'bytes')
  headers.set('X-Content-Type-Options', 'nosniff')
  headers.set('Content-Security-Policy', 'sandbox')
  headers.set('Cache-Control', meta.is_public === 1 ? 'public, max-age=86400' : 'private, max-age=300')
  if (c.req.query('download') === '1') {
    headers.set('Content-Disposition', `attachment; filename="${String(meta.file_name || 'attachment')}"`)
  }

  if (rangeHeader && stored.range) {
    const start = stored.range.offset
    const end = start + stored.range.length - 1
    headers.set('Content-Range', `bytes ${start}-${end}/${stored.size}`)
    headers.set('Content-Length', String(stored.range.length))
    return new Response(stored.body as BodyInit, { status: 206, headers })
  }

  headers.set('Content-Length', String(stored.size))
  return new Response(stored.body as BodyInit, { status: 200, headers })
})

const updateMetaSchema = z.object({
  title: z.string().min(1).max(200).optional(),
  description: z.string().max(2000).optional(),
  category: z.string().max(80).optional(),
  revision: z.string().max(40).nullable().optional(),
  markupJson: z.string().max(50000).nullable().optional(),
})

mediaRoutes.patch('/:id', async (c) => {
  const actor = c.get('auth')
  const id = c.req.param('id')
  const existing = await c.env.DB.prepare(`SELECT * FROM attachments WHERE id = ? AND deleted_at IS NULL`)
    .bind(id)
    .first<Record<string, unknown>>()
  if (!existing) return c.json({ error: 'Attachment not found' }, 404)

  if (existing.is_financial === 1 && !actor.canSeeFinance) {
    return c.json({ error: 'Financial attachment restricted' }, 403)
  }
  if (existing.project_id && !canAccessProject(actor, String(existing.project_id))) {
    return c.json({ error: 'Forbidden' }, 403)
  }
  const uploaderId = existing.uploaded_by_id ? String(existing.uploaded_by_id) : null
  if (uploaderId && uploaderId !== actor.id && !canManageUsers(actor.role)) {
    return c.json({ error: 'Only the uploader or a manager can edit this attachment' }, 403)
  }

  const parsed = updateMetaSchema.safeParse(await c.req.json().catch(() => null))
  if (!parsed.success) return c.json({ error: 'Invalid metadata' }, 400)
  const d = parsed.data

  await c.env.DB.prepare(
    `UPDATE attachments
     SET title = ?, description = ?, category = ?, revision = ?, markup_json = ?
     WHERE id = ?`,
  )
    .bind(
      d.title?.trim() ?? existing.title,
      d.description?.trim() ?? existing.description,
      d.category?.trim() ?? existing.category,
      d.revision !== undefined ? d.revision : existing.revision,
      d.markupJson !== undefined ? d.markupJson : existing.markup_json,
      id,
    )
    .run()

  await writeAuditLog(c.env.DB, {
    actorId: actor.id,
    action: 'media.update',
    entityKind: 'attachment',
    entityId: id,
    projectId: existing.project_id ? String(existing.project_id) : null,
    after: d,
    ipHash: c.get('ipHash'),
  })

  return c.json({ ok: true, id })
})

mediaRoutes.delete('/:id', async (c) => {
  const actor = c.get('auth')
  const id = c.req.param('id')
  const existing = await c.env.DB.prepare(`SELECT * FROM attachments WHERE id = ? AND deleted_at IS NULL`)
    .bind(id)
    .first<Record<string, unknown>>()
  if (!existing) return c.json({ error: 'Attachment not found' }, 404)
  if (existing.is_financial === 1 && !actor.canSeeFinance) {
    return c.json({ error: 'Financial attachment restricted' }, 403)
  }
  if (
    !canDeleteRecord(
      actor,
      existing.uploaded_by_id ? String(existing.uploaded_by_id) : null,
      existing.project_id ? String(existing.project_id) : null,
    )
  ) {
    return c.json({ error: 'Not allowed to delete this attachment' }, 403)
  }

  await c.env.DB.prepare(
    `UPDATE attachments SET deleted_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?`,
  )
    .bind(id)
    .run()

  // Clean up non-public uploaded binary to avoid orphaned R2/D1 storage spend
  const r2Key = String(existing.r2_key || '')
  if (existing.is_public !== 1 && r2Key.startsWith('uploads/')) {
    if (c.env.MEDIA && typeof c.env.MEDIA.delete === 'function') {
      await c.env.MEDIA.delete(r2Key).catch(() => {})
    }
    await c.env.DB.prepare(`DELETE FROM media_blobs WHERE r2_key = ?`).bind(r2Key).run().catch(() => {})
  }

  await writeAuditLog(c.env.DB, {
    actorId: actor.id,
    action: 'media.delete',
    entityKind: 'attachment',
    entityId: id,
    projectId: existing.project_id ? String(existing.project_id) : null,
    ipHash: c.get('ipHash'),
  })

  return c.json({ ok: true, id })
})
