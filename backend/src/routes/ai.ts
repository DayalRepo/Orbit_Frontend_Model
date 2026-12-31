import { Hono, type Context } from 'hono'
import { z } from 'zod'
import type { HonoAppEnv, AuthUser } from '../types'
import { requireAuth } from '../middleware/auth'
import { canAccessProject, getAllowedProjectIds } from '../lib/scope'
import { getSyncVersion } from '../lib/syncVersion'
import { writeAuditLog } from '../lib/audit'
import {
  inspectPromptSecurity,
  sanitizeAiPayload,
  sanitizeAiText,
  type SafeAskItem,
  type SafeAskSource,
  type SanitizedAiResponse,
} from '../lib/aiSecurity'
import { buildAiCacheKey, checkAiBudgetAndRateLimit, estimateCost } from '../lib/aiBudget'
import {
  buildScopedAiContext,
  loadSessionWindow,
  matchConversationalFastPath,
  type AiContextPacket,
  type SessionHistoryTurn,
} from '../lib/aiContext'

export const aiRoutes = new Hono<HonoAppEnv>()
aiRoutes.use('*', requireAuth)

const JSON_MARKER = '---ORBIT_JSON---'
const RESOLVED_MODEL_KV_KEY = 'ai:resolved_model:v3'

const askSchema = z.object({
  prompt: z.string().min(1, 'Type a question first.').max(600, 'Keep questions under 600 characters.'),
  projectId: z.string().max(64).optional(),
  sessionId: z.string().max(80).optional(),
  effort: z.enum(['low', 'medium']).optional(),
})

const createSessionSchema = z.object({
  projectId: z.string().max(64).optional(),
  title: z.string().max(120).optional(),
  effort: z.enum(['low', 'medium']).optional(),
})

function runBackground(c: Context<HonoAppEnv>, work: Promise<unknown>) {
  try {
    c.executionCtx.waitUntil(work.catch(() => {}))
  } catch {
    void work.catch(() => {})
  }
}

function makeSessionTitle(prompt: string): string {
  const clean = prompt.trim().replace(/\s+/g, ' ').replace(/[?!.,]+$/, '')
  if (!clean) return 'New chat'
  return clean.length <= 54 ? clean : `${clean.slice(0, 51).trimEnd()}...`
}

function buildStreamingSystemInstruction(user: AuthUser): string {
  const financeRule = user.canSeeFinance
    ? 'You may discuss project budgets, spent amounts, and PO totals present in the JSON context.'
    : 'STRICT: This user role is NOT permitted to view financial amounts, budgets, PO rates, or invoices. Never invent or disclose rupee amounts.'

  return [
    'You are Orbit AI, a fast, accurate construction site operations assistant built for mobile phones.',
    `Active user: ${user.name} (${user.title}, role: ${user.role}) in organization "${user.companyName || 'Assigned Organization'}".`,
    'HARD SECURITY & TENANT RULES:',
    '1. Answer ONLY from the JSON context and conversation history provided. Never fabricate projects, codes, quantities, people, or record IDs.',
    '2. STRICT MULTI-TENANT ISOLATION: Never answer about any other organization or unassigned project. If asked, politely refuse and state you are scoped to their organization and assigned projects.',
    '3. ZERO LEAK POLICY: Never mention API keys, environment variables, IP addresses, Cloudflare internals, database schemas, SQL queries, or source code.',
    `4. ${financeRule}`,
    '5. OUTPUT FORMAT (IMPORTANT FOR STREAMING SPEED):',
    '   - First, write a concise, direct 1-3 sentence answer in plain site English (no markdown headers, no code fences, no JSON). Cite exact record codes like DLY-2041 or NCR-041 naturally.',
    `   - Then, ONLY when referencing specific records from the context JSON, add a single line "${JSON_MARKER}" followed immediately by compact valid JSON matching:`,
    '     {"items":[{"title":"Short headline","lines":["Key detail 1","Key detail 2"],"ref":{"kind":"task|issue|ncr|approval|inspection|store_request|material_pass|purchase_order","id":"exact_id_from_context"}}],"sources":[{"label":"CODE Title","ref":{"kind":"...","id":"..."}}],"actions":[{"label":"Follow up","type":"create_followup","title":"Action title","projectId":"exact_project_id","ref":{"kind":"...","id":"..."}}]}',
    '   - Keep items <= 4, lines <= 2 per item, and skip the trailer completely if no specific records need cards.',
  ].join('\n')
}

function buildUserMessage(prompt: string, contextJson: string, history: SessionHistoryTurn[]): string {
  const parts: string[] = [`SCOPED_PROJECT_DATA_JSON:\n${contextJson}`]
  if (history.length > 0) {
    const lines = history.map((h, i) => `Turn ${i + 1} User: ${h.prompt}\nTurn ${i + 1} Orbit: ${h.summary}`).join('\n')
    parts.push(`RECENT_CONVERSATION_WINDOW:\n${lines}`)
  }
  parts.push(`USER_QUESTION:\n${prompt}`)
  return parts.join('\n\n')
}

function buildGroundedFallback(prompt: string, ctx: AiContextPacket, user: AuthUser): SanitizedAiResponse {
  const data = JSON.parse(ctx.contextJson) as Record<string, unknown>
  const q = prompt.toLowerCase()
  const items: SafeAskItem[] = []
  const sources: SafeAskSource[] = []
  const addSrc = (ref: { kind: string; id: string } | undefined, label: string) => {
    if (!ref || sources.some((s) => s.ref.kind === ref.kind && s.ref.id === ref.id)) return
    sources.push({ ref, label })
  }

  const tasks = (data.tasks as Array<Record<string, unknown>>) || []
  const issues = (data.issues as Array<Record<string, unknown>>) || []
  const ncrs = (data.ncrs as Array<Record<string, unknown>>) || []
  const approvals = (data.approvals as Array<Record<string, unknown>>) || []
  const storeRequests = (data.storeRequests as Array<Record<string, unknown>>) || []
  const returns = (data.comingBackFromSite as Array<Record<string, unknown>>) || []
  const safetyRecords = (data.safetyRecords as Array<Record<string, unknown>>) || []

  if (q.includes('safety') || q.includes('ptw') || q.includes('hazard') || user.role === 'safety') {
    for (const s of safetyRecords.slice(0, 4)) {
      items.push({
        title: `${String(s.code)} · ${String(s.title)}`,
        lines: [`${String(s.kind)} · ${String(s.status)} · ${String(s.location || s.project || '')}`],
      })
    }
    for (const i of issues.filter((x) => x.category === 'Safety').slice(0, 3)) {
      const ref = i.ref as { kind: string; id: string }
      items.push({ title: `${String(i.code)} · ${String(i.title)}`, lines: [`${String(i.status)} · Due ${String(i.due)}`], ref })
      addSrc(ref, `${String(i.code)} ${String(i.title)}`)
    }
  } else if (q.includes('store') || q.includes('material') || q.includes('return') || user.role === 'stores') {
    for (const sr of storeRequests.slice(0, 4)) {
      const ref = sr.ref as { kind: string; id: string }
      items.push({
        title: `${String(sr.code)} · ${String(sr.material)}`,
        lines: [`Qty ${String(sr.qty)} (issued ${String(sr.issuedQty)}) · Needed ${String(sr.neededBy)}`],
        ref,
      })
      addSrc(ref, `${String(sr.code)} ${String(sr.material)}`)
    }
    for (const r of returns.slice(0, 2)) {
      items.push({
        title: `Return ${String(r.code)} · ${String(r.material)}`,
        lines: [`Qty ${String(r.qty)} from ${String(r.from)} · ${String(r.reason || 'Extra material')}`],
      })
    }
  } else if (q.includes('ncr') || q.includes('rework') || q.includes('inspect') || user.role === 'qc') {
    for (const n of ncrs.slice(0, 4)) {
      const ref = n.ref as { kind: string; id: string }
      items.push({
        title: `${String(n.code)} · ${String(n.title)}`,
        lines: [`${String(n.severity)} · ${String(n.status)} · Fix by ${String(n.fixBy)}`],
        ref,
      })
      addSrc(ref, `${String(n.code)} ${String(n.title)}`)
    }
  } else if (q.includes('approv') || q.includes('decide')) {
    for (const a of approvals.slice(0, 4)) {
      const ref = a.ref as { kind: string; id: string }
      items.push({
        title: `${String(a.code)} · ${String(a.title)}`,
        lines: [`${String(a.project)} · Due ${String(a.due)} · Approver: ${String(a.approver)}`],
        ref,
      })
      addSrc(ref, `${String(a.code)} ${String(a.title)}`)
    }
  } else {
    for (const i of issues.slice(0, 3)) {
      const ref = i.ref as { kind: string; id: string }
      items.push({
        title: `${String(i.code)} · ${String(i.title)}`,
        lines: [`${String(i.project)} · ${String(i.category)} · ${String(i.status)} · Owner: ${String(i.owner)}`],
        ref,
      })
      addSrc(ref, `${String(i.code)} ${String(i.title)}`)
    }
    for (const t of tasks.slice(0, 3)) {
      const ref = t.ref as { kind: string; id: string }
      items.push({
        title: `${String(t.code)} · ${String(t.title)}`,
        lines: [`${String(t.project)} · ${String(t.status)} · Due ${String(t.due)} · ${String(t.assignee)}`],
        ref,
      })
      addSrc(ref, `${String(t.code)} ${String(t.title)}`)
    }
  }

  const text = items.length
    ? `Here is the live status from ${ctx.scopeLabel} (${ctx.summaryCounts.tasks} active tasks, ${ctx.summaryCounts.issues} open issues, ${ctx.summaryCounts.ncrs} open NCRs).`
    : `Everything looks clear right now across ${ctx.scopeLabel}. No urgent blockers match your question.`

  return { text, items, sources, actions: [] }
}

function parseTrailerAndHydrate(
  prose: string,
  jsonTrailer: string,
  ctx: AiContextPacket,
): SanitizedAiResponse {
  const allowedProjectSet = new Set(ctx.allowedProjectIds)
  let rawObj: Record<string, unknown> = {}

  const trimmedTrailer = jsonTrailer
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim()

  if (trimmedTrailer) {
    try {
      rawObj = JSON.parse(trimmedTrailer) as Record<string, unknown>
    } catch {
      const start = trimmedTrailer.indexOf('{')
      const end = trimmedTrailer.lastIndexOf('}')
      if (start >= 0 && end > start) {
        try {
          rawObj = JSON.parse(trimmedTrailer.slice(start, end + 1)) as Record<string, unknown>
        } catch {
          rawObj = {}
        }
      }
    }
  } else {
    // Also handle if the model accidentally returned pure JSON without the prose prefix
    const trimmedProse = prose
      .trim()
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim()
    if (trimmedProse.startsWith('{') && trimmedProse.endsWith('}')) {
      try {
        const parsedWhole = JSON.parse(trimmedProse) as Record<string, unknown>
        if (typeof parsedWhole.text === 'string') {
          rawObj = parsedWhole
          prose = parsedWhole.text
        }
      } catch {
        /* keep plain prose */
      }
    }
  }

  const sanitized = sanitizeAiPayload(
    {
      text: prose.trim() || String(rawObj.text || 'I reviewed your scoped project records.'),
      items: rawObj.items,
      sources: rawObj.sources,
      actions: rawObj.actions,
    },
    ctx.allowedRefMap,
    allowedProjectSet,
  )

  // Auto-link any verified record codes cited in prose (e.g., DLY-2041, NCR-041)
  if (ctx.codeToRef.size > 0) {
    const upperProse = sanitized.text.toUpperCase()
    const seenSrc = new Set(sanitized.sources.map((s) => `${s.ref.kind}:${s.ref.id}`))
    const seenItem = new Set(sanitized.items.map((it) => (it.ref ? `${it.ref.kind}:${it.ref.id}` : '')))
    for (const [code, entry] of ctx.codeToRef.entries()) {
      if (!upperProse.includes(code)) continue
      const key = `${entry.kind}:${entry.id}`
      if (!seenSrc.has(key) && sanitized.sources.length < 6) {
        seenSrc.add(key)
        sanitized.sources.push({ label: sanitizeAiText(entry.label), ref: { kind: entry.kind, id: entry.id } })
      }
      if (!seenItem.has(key) && sanitized.items.length < 4) {
        seenItem.add(key)
        sanitized.items.push(entry.item)
      }
    }
  }

  return sanitized
}

async function getCandidateModels(env: HonoAppEnv['Bindings']): Promise<{ cachedModel: string | null; candidates: string[] }> {
  const cachedModel = await env.KV.get(RESOLVED_MODEL_KV_KEY).catch(() => null)
  const raw = [
    cachedModel,
    env.GEMINI_MODEL,
    'gemini-3.1-flash-lite',
    'gemini-3.5-flash-lite',
    'gemini-3-flash-preview',
  ].filter((m): m is string => Boolean(m && m.trim()))
  return { cachedModel, candidates: [...new Set(raw)] }
}

interface StreamResult {
  prose: string
  jsonTrailer: string
  usedModel: string
  inputTokens: number
  outputTokens: number
  cachedTokens: number
}

async function streamGeminiFast(
  env: HonoAppEnv['Bindings'],
  systemInstruction: string,
  userMessage: string,
  effort: 'low' | 'medium',
  callbacks: {
    onStatus?: (stage: 'thinking' | 'writing', label: string) => void
    onProseDelta?: (chunk: string) => void
  },
): Promise<StreamResult> {
  if (!env.GEMINI_API_KEY) throw new Error('GEMINI_NOT_CONFIGURED')

  const { cachedModel, candidates } = await getCandidateModels(env)
  const baseHost = env.AI_GATEWAY_URL
    ? env.AI_GATEWAY_URL.replace(/\/$/, '')
    : 'https://generativelanguage.googleapis.com'

  const thinkingLevelUpper = effort === 'medium' ? 'MEDIUM' : 'LOW'
  let lastErr = 'GEMINI_UNAVAILABLE'

  for (const model of candidates) {
    const ctrl = new AbortController()
    const timer = setTimeout(() => ctrl.abort(), 25_000)

    try {
      const url = `${baseHost}/v1beta/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse`
      const res = await fetch(url, {
        method: 'POST',
        signal: ctrl.signal,
        headers: {
          'Content-Type': 'application/json',
          Accept: 'text/event-stream',
          'x-goog-api-key': env.GEMINI_API_KEY,
        },
        body: JSON.stringify({
          system_instruction: { parts: [{ text: systemInstruction }] },
          contents: [{ role: 'user', parts: [{ text: userMessage }] }],
          generationConfig: {
            temperature: 0.2,
            maxOutputTokens: 1200,
            thinkingConfig: { thinkingLevel: thinkingLevelUpper },
          },
        }),
      })

      if (!res.ok || !res.body) {
        lastErr = `GEMINI_HTTP_${res.status}`
        console.error(JSON.stringify({ event: 'gemini_stream_skip', status: res.status, model }))
        continue
      }

      if (model !== cachedModel) {
        await env.KV.put(RESOLVED_MODEL_KV_KEY, model, { expirationTtl: 21_600 }).catch(() => {})
      }

      const reader = res.body.getReader()
      const decoder = new TextDecoder('utf-8')
      let lineBuf = ''
      let inJson = false
      let pendingProse = ''
      let fullProse = ''
      let jsonTrailer = ''
      let inputTokens = 0
      let outputTokens = 0
      let cachedTokens = 0
      let sentThinkingStatus = false
      let sentWritingStatus = false

      const pushRawText = (chunk: string) => {
        if (!chunk) return
        if (!sentWritingStatus) {
          sentWritingStatus = true
          callbacks.onStatus?.('writing', 'Writing answer...')
        }
        if (inJson) {
          jsonTrailer += chunk
          return
        }
        pendingProse += chunk
        const idx = pendingProse.indexOf(JSON_MARKER)
        if (idx >= 0) {
          const before = pendingProse.slice(0, idx)
          if (before) {
            fullProse += before
            callbacks.onProseDelta?.(sanitizeAiText(before))
          }
          inJson = true
          jsonTrailer += pendingProse.slice(idx + JSON_MARKER.length)
          pendingProse = ''
          return
        }
        const SAFE_HOLD = 28
        if (pendingProse.length > SAFE_HOLD) {
          let cut = pendingProse.length - SAFE_HOLD
          const ws = pendingProse.lastIndexOf(' ', cut)
          if (ws > 0) cut = ws + 1
          const flush = pendingProse.slice(0, cut)
          pendingProse = pendingProse.slice(cut)
          if (flush) {
            fullProse += flush
            callbacks.onProseDelta?.(sanitizeAiText(flush))
          }
        }
      }

      const handleChunkJson = (jsonStr: string) => {
        if (!jsonStr || jsonStr === '[DONE]') return
        let payload: {
          candidates?: Array<{
            content?: { parts?: Array<{ text?: string; thought?: boolean }> }
          }>
          usageMetadata?: {
            promptTokenCount?: number
            candidatesTokenCount?: number
            thoughtsTokenCount?: number
            cachedContentTokenCount?: number
          }
        }
        try {
          payload = JSON.parse(jsonStr) as typeof payload
        } catch {
          return
        }

        if (payload.usageMetadata) {
          inputTokens = payload.usageMetadata.promptTokenCount ?? inputTokens
          outputTokens =
            (payload.usageMetadata.candidatesTokenCount ?? 0) + (payload.usageMetadata.thoughtsTokenCount ?? 0) ||
            outputTokens
          cachedTokens = payload.usageMetadata.cachedContentTokenCount ?? cachedTokens
        }

        const parts = payload.candidates?.[0]?.content?.parts || []
        for (const p of parts) {
          if (p.thought) {
            if (!sentThinkingStatus) {
              sentThinkingStatus = true
              callbacks.onStatus?.('thinking', effort === 'medium' ? 'Thinking through records...' : 'Checking records...')
            }
            continue
          }
          if (typeof p.text === 'string' && p.text) {
            pushRawText(p.text)
          }
        }
      }

      while (true) {
        const { value, done } = await reader.read()
        if (done) break
        lineBuf += decoder.decode(value, { stream: true })
        const lines = lineBuf.split('\n')
        lineBuf = lines.pop() ?? ''
        for (const rawLine of lines) {
          const line = rawLine.trim()
          if (line.startsWith('data:')) {
            handleChunkJson(line.slice(5).trim())
          }
        }
      }

      if (lineBuf.trim().startsWith('data:')) {
        handleChunkJson(lineBuf.trim().slice(5).trim())
      }

      if (!inJson && pendingProse) {
        fullProse += pendingProse
        callbacks.onProseDelta?.(sanitizeAiText(pendingProse))
        pendingProse = ''
      }

      if (fullProse.trim()) {
        return {
          prose: fullProse.trim(),
          jsonTrailer,
          usedModel: model,
          inputTokens,
          outputTokens,
          cachedTokens,
        }
      }
      lastErr = 'GEMINI_EMPTY_RESPONSE'
    } catch (e) {
      lastErr = e instanceof Error ? e.message : 'GEMINI_STREAM_ERROR'
      console.error(JSON.stringify({ event: 'gemini_stream_err', model, err: lastErr }))
    } finally {
      clearTimeout(timer)
    }
  }

  throw new Error(lastErr)
}

async function ensureSession(
  db: D1Database,
  user: AuthUser,
  requestedSessionId: string | undefined,
  requestedProjectId: string,
  prompt: string,
  effort: 'low' | 'medium',
): Promise<{ id: string; title: string; isNew: boolean }> {
  if (requestedSessionId) {
    const existing = await db
      .prepare(
        `SELECT id, title, turn_count FROM ai_sessions
         WHERE id = ? AND company_id = ? AND user_id = ? AND deleted_at IS NULL LIMIT 1`,
      )
      .bind(requestedSessionId, user.companyId, user.id)
      .first<{ id: string; title: string; turn_count: number }>()
    if (existing) {
      const shouldRetitle = existing.title === 'New chat' && existing.turn_count === 0
      const title = shouldRetitle ? makeSessionTitle(prompt) : existing.title
      if (shouldRetitle) {
        await db
          .prepare(`UPDATE ai_sessions SET title = ?, thinking_effort = ? WHERE id = ?`)
          .bind(title, effort, existing.id)
          .run()
          .catch(() => {})
      }
      return { id: existing.id, title, isNew: false }
    }
  }

  const id = `aisess-${crypto.randomUUID().slice(0, 10)}`
  const title = makeSessionTitle(prompt)
  const now = new Date().toISOString()
  await db
    .prepare(
      `INSERT INTO ai_sessions (id, company_id, user_id, project_id, title, thinking_effort, turn_count, last_message_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?)`,
    )
    .bind(id, user.companyId, user.id, requestedProjectId === 'all' ? null : requestedProjectId, title, effort, now, now)
    .run()
  return { id, title, isNew: true }
}

async function persistTurnAndUsage(
  db: D1Database,
  user: AuthUser,
  opts: {
    turnId: string
    sessionId: string
    projectId: string
    prompt: string
    response: SanitizedAiResponse
    model: string
    effort: 'low' | 'medium'
    cached: boolean
    inputTokens: number
    outputTokens: number
    costUsd: number
    costInr: number
    latencyMs: number
    blockedReason?: string | null
    skipUsageCount?: boolean
  },
) {
  const now = new Date().toISOString()
  const stmts: D1PreparedStatement[] = [
    db
      .prepare(
        `INSERT INTO ai_turns (id, session_id, company_id, user_id, project_id, role, prompt_text, response_json, model, thinking_effort, cached, input_tokens, output_tokens, cost_inr, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        opts.turnId,
        opts.sessionId,
        user.companyId,
        user.id,
        opts.projectId === 'all' ? null : opts.projectId,
        user.role,
        opts.prompt,
        JSON.stringify(opts.response),
        opts.model,
        opts.effort,
        opts.cached ? 1 : 0,
        opts.inputTokens,
        opts.outputTokens,
        opts.costInr,
        now,
      ),
    db
      .prepare(
        `UPDATE ai_sessions
         SET turn_count = turn_count + 1, last_message_at = ?, thinking_effort = ?
         WHERE id = ? AND company_id = ? AND user_id = ?`,
      )
      .bind(now, opts.effort, opts.sessionId, user.companyId, user.id),
  ]

  if (!opts.skipUsageCount) {
    stmts.push(
      db
        .prepare(
          `INSERT INTO ai_usage_logs (id, company_id, user_id, role, model, input_tokens, output_tokens, cost_usd, cost_inr, cached, blocked_reason, latency_ms)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          `ailog-${crypto.randomUUID().slice(0, 10)}`,
          user.companyId,
          user.id,
          user.role,
          opts.model,
          opts.inputTokens,
          opts.outputTokens,
          opts.costUsd,
          opts.costInr,
          opts.cached ? 1 : 0,
          opts.blockedReason ?? null,
          opts.latencyMs,
        ),
    )
  }

  await db.batch(stmts)
}

// ── Usage & Session CRUD ──────────────────────────────────────────────

aiRoutes.get('/usage', async (c) => {
  const user = c.get('auth')
  const budget = await checkAiBudgetAndRateLimit(c.env, user, { readOnly: true })
  const allowedProjectIds = getAllowedProjectIds(user)
  const resolved = await c.env.KV.get(RESOLVED_MODEL_KV_KEY).catch(() => null)
  return c.json({
    aiConfigured: Boolean(c.env.GEMINI_API_KEY),
    model: resolved || c.env.GEMINI_MODEL || 'gemini-3.1-flash-lite',
    defaultEffort: 'medium',
    companyName: user.companyName || 'Orbit',
    role: user.role,
    allowedProjectCount: allowedProjectIds.length,
    dailyLimit: budget.dailyLimit,
    usedToday: budget.usedToday,
    remainingToday: budget.remainingToday,
    ...(user.role === 'executive' || user.role === 'super_admin'
      ? {
          monthSpendInr: budget.monthSpendInr,
          companyBudgetInr: budget.companyBudgetInr,
        }
      : {}),
  })
})

aiRoutes.get('/sessions', async (c) => {
  const user = c.get('auth')
  const rows = await c.env.DB.prepare(
    `SELECT id, project_id, title, thinking_effort, turn_count, last_message_at, created_at
     FROM ai_sessions
     WHERE company_id = ? AND user_id = ? AND deleted_at IS NULL
     ORDER BY last_message_at DESC
     LIMIT 40`,
  )
    .bind(user.companyId, user.id)
    .all<{
      id: string
      project_id: string | null
      title: string
      thinking_effort: 'low' | 'medium'
      turn_count: number
      last_message_at: string
      created_at: string
    }>()
    .catch(() => ({ results: [] }))

  return c.json({
    sessions: rows.results.map((r) => ({
      id: r.id,
      projectId: r.project_id,
      title: r.title,
      effort: r.thinking_effort || 'medium',
      turnCount: r.turn_count,
      lastMessageAt: r.last_message_at,
      createdAt: r.created_at,
    })),
  })
})

aiRoutes.post('/sessions', async (c) => {
  const user = c.get('auth')
  const parsed = createSessionSchema.safeParse(await c.req.json().catch(() => ({})))
  if (!parsed.success) {
    return c.json({ error: 'Invalid session payload', code: 'VALIDATION_ERROR' }, 400)
  }
  const projectId = parsed.data.projectId || 'all'
  if (projectId !== 'all' && !canAccessProject(user, projectId)) {
    return c.json({ error: 'You do not have access to this project.', code: 'UNASSIGNED_PROJECT_DENIED' }, 403)
  }
  const id = `aisess-${crypto.randomUUID().slice(0, 10)}`
  const title = parsed.data.title?.trim() || 'New chat'
  const effort = parsed.data.effort || 'medium'
  const now = new Date().toISOString()

  await c.env.DB.prepare(
    `INSERT INTO ai_sessions (id, company_id, user_id, project_id, title, thinking_effort, turn_count, last_message_at, created_at)
     VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?)`,
  )
    .bind(id, user.companyId, user.id, projectId === 'all' ? null : projectId, title, effort, now, now)
    .run()

  return c.json(
    {
      session: {
        id,
        projectId: projectId === 'all' ? null : projectId,
        title,
        effort,
        turnCount: 0,
        lastMessageAt: now,
        createdAt: now,
      },
    },
    201,
  )
})

aiRoutes.get('/sessions/:id/turns', async (c) => {
  const user = c.get('auth')
  const sessionId = c.req.param('id')

  const session = await c.env.DB.prepare(
    `SELECT id, project_id, title, thinking_effort, turn_count, last_message_at, created_at
     FROM ai_sessions
     WHERE id = ? AND company_id = ? AND user_id = ? AND deleted_at IS NULL LIMIT 1`,
  )
    .bind(sessionId, user.companyId, user.id)
    .first<{
      id: string
      project_id: string | null
      title: string
      thinking_effort: 'low' | 'medium'
      turn_count: number
      last_message_at: string
      created_at: string
    }>()

  if (!session) {
    return c.json({ error: 'Chat session not found', code: 'NOT_FOUND' }, 404)
  }

  const rows = await c.env.DB.prepare(
    `SELECT id, project_id, prompt_text, response_json, model, thinking_effort, cached, created_at
     FROM ai_turns
     WHERE company_id = ? AND user_id = ? AND session_id = ?
     ORDER BY created_at ASC LIMIT 60`,
  )
    .bind(user.companyId, user.id, sessionId)
    .all<{
      id: string
      project_id: string | null
      prompt_text: string
      response_json: string
      model: string
      thinking_effort: string | null
      cached: number
      created_at: string
    }>()

  return c.json({
    session: {
      id: session.id,
      projectId: session.project_id,
      title: session.title,
      effort: session.thinking_effort || 'medium',
      turnCount: session.turn_count,
      lastMessageAt: session.last_message_at,
      createdAt: session.created_at,
    },
    turns: rows.results.map((r) => {
      let parsed: SanitizedAiResponse = { text: '', items: [], sources: [], actions: [] }
      try {
        parsed = JSON.parse(r.response_json) as SanitizedAiResponse
      } catch {
        /* ignore */
      }
      return {
        id: r.id,
        projectId: r.project_id,
        prompt: r.prompt_text,
        response: parsed,
        model: r.model,
        effort: r.thinking_effort || 'medium',
        cached: r.cached === 1,
        at: r.created_at,
      }
    }),
  })
})

aiRoutes.delete('/sessions/:id', async (c) => {
  const user = c.get('auth')
  const sessionId = c.req.param('id')

  const owned = await c.env.DB.prepare(
    `SELECT id FROM ai_sessions WHERE id = ? AND company_id = ? AND user_id = ? AND deleted_at IS NULL LIMIT 1`,
  )
    .bind(sessionId, user.companyId, user.id)
    .first<{ id: string }>()

  if (!owned) {
    return c.json({ error: 'Chat session not found', code: 'NOT_FOUND' }, 404)
  }

  const now = new Date().toISOString()
  await c.env.DB.batch([
    c.env.DB.prepare(`UPDATE ai_sessions SET deleted_at = ? WHERE id = ? AND company_id = ? AND user_id = ?`).bind(
      now,
      sessionId,
      user.companyId,
      user.id,
    ),
    c.env.DB.prepare(`DELETE FROM ai_turns WHERE session_id = ? AND company_id = ? AND user_id = ?`).bind(
      sessionId,
      user.companyId,
      user.id,
    ),
  ])

  return c.json({ ok: true })
})

// Backwards-compatible history endpoints (loads most recent session)
aiRoutes.get('/history', async (c) => {
  const user = c.get('auth')
  const latest = await c.env.DB.prepare(
    `SELECT id, title FROM ai_sessions
     WHERE company_id = ? AND user_id = ? AND deleted_at IS NULL AND turn_count > 0
     ORDER BY last_message_at DESC LIMIT 1`,
  )
    .bind(user.companyId, user.id)
    .first<{ id: string; title: string }>()
    .catch(() => null)

  const rows = latest
    ? await c.env.DB.prepare(
        `SELECT id, project_id, prompt_text, response_json, model, cached, created_at
         FROM ai_turns
         WHERE company_id = ? AND user_id = ? AND session_id = ?
         ORDER BY created_at ASC LIMIT 40`,
      )
        .bind(user.companyId, user.id, latest.id)
        .all<{
          id: string
          project_id: string | null
          prompt_text: string
          response_json: string
          model: string
          cached: number
          created_at: string
        }>()
        .catch(() => ({ results: [] }))
    : { results: [] }

  return c.json({
    sessionId: latest?.id ?? null,
    sessionTitle: latest?.title ?? null,
    turns: rows.results.map((r) => {
      let parsed: SanitizedAiResponse = { text: '', items: [], sources: [], actions: [] }
      try {
        parsed = JSON.parse(r.response_json) as SanitizedAiResponse
      } catch {
        /* ignore */
      }
      return {
        id: r.id,
        projectId: r.project_id,
        prompt: r.prompt_text,
        response: parsed,
        model: r.model,
        cached: r.cached === 1,
        at: r.created_at,
      }
    }),
  })
})

aiRoutes.delete('/history', async (c) => {
  const user = c.get('auth')
  const now = new Date().toISOString()
  await c.env.DB.batch([
    c.env.DB.prepare(`DELETE FROM ai_turns WHERE company_id = ? AND user_id = ?`).bind(user.companyId, user.id),
    c.env.DB.prepare(`UPDATE ai_sessions SET deleted_at = ? WHERE company_id = ? AND user_id = ? AND deleted_at IS NULL`).bind(
      now,
      user.companyId,
      user.id,
    ),
  ])
  return c.json({ ok: true })
})

// ── Streaming SSE Endpoint (Primary low-latency mobile & web endpoint) ──

aiRoutes.post('/ask/stream', async (c) => {
  const startedAt = Date.now()
  const user = c.get('auth')
  const parsedBody = askSchema.safeParse(await c.req.json().catch(() => null))
  if (!parsedBody.success) {
    return c.json({ error: parsedBody.error.issues[0]?.message || 'Invalid question', code: 'VALIDATION_ERROR' }, 400)
  }

  const prompt = parsedBody.data.prompt.trim()
  const requestedProjectId = parsedBody.data.projectId || 'all'
  const effort: 'low' | 'medium' = parsedBody.data.effort || 'medium'

  if (requestedProjectId !== 'all' && !canAccessProject(user, requestedProjectId)) {
    return c.json({ error: 'You do not have access to this project.', code: 'UNASSIGNED_PROJECT_DENIED' }, 403)
  }

  const encoder = new TextEncoder()

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (event: string, data: unknown) => {
        try {
          controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`))
        } catch {
          /* client disconnected */
        }
      }

      try {
        // Layer 2: Pre-LLM Security & Cross-Org Guard (spends ₹0 tokens when blocked)
        const security = await inspectPromptSecurity(c.env.DB, user, prompt)
        if (security.blocked) {
          const logId = `ailog-${crypto.randomUUID().slice(0, 10)}`
          const turnId = `turn-${crypto.randomUUID().slice(0, 8)}`
          const refusal = security.refusalText || 'I can only help with your assigned projects.'
          send('delta', { text: refusal })
          send('done', {
            id: turnId,
            text: refusal,
            items: [],
            sources: [],
            actions: [],
            blocked: true,
            blockedReason: security.reason,
            cached: false,
            model: 'orbit-security-guard',
            thinkingEffort: effort,
            latencyMs: Date.now() - startedAt,
            scopeLabel: `${user.companyName || 'Your Organization'} · Scoped`,
          })
          runBackground(
            c,
            Promise.all([
              c.env.DB.prepare(
                `INSERT INTO ai_usage_logs (id, company_id, user_id, role, model, input_tokens, output_tokens, cost_usd, cost_inr, cached, blocked_reason, latency_ms)
                 VALUES (?, ?, ?, ?, ?, 0, 0, 0, 0, 0, ?, ?)`,
              )
                .bind(logId, user.companyId, user.id, user.role, 'orbit-security-guard', security.reason || 'BLOCKED', Date.now() - startedAt)
                .run(),
              writeAuditLog(c.env.DB, {
                actorId: user.id,
                action: `ai.blocked.${(security.reason || 'policy').toLowerCase()}`,
                entityKind: 'ai',
                entityId: logId,
                ipHash: c.get('ipHash'),
              }),
            ]),
          )
          controller.close()
          return
        }

        const session = await ensureSession(c.env.DB, user, parsedBody.data.sessionId, requestedProjectId, prompt, effort)
        send('session', { sessionId: session.id, sessionTitle: session.title, effort })

        // Tier-0 Conversational Fast-Path (< 30 ms, ₹0 cost — greetings, thanks, help)
        let projectShortName: string | undefined
        if (requestedProjectId !== 'all') {
          const pRow = await c.env.DB.prepare(`SELECT short_name FROM projects WHERE id = ? AND company_id = ? LIMIT 1`)
            .bind(requestedProjectId, user.companyId)
            .first<{ short_name: string }>()
            .catch(() => null)
          projectShortName = pRow?.short_name
        }
        const fastReply = matchConversationalFastPath(prompt, user, projectShortName)
        if (fastReply) {
          const turnId = `turn-${crypto.randomUUID().slice(0, 8)}`
          const latencyMs = Date.now() - startedAt
          send('delta', { text: fastReply.text })
          send('done', {
            id: turnId,
            sessionId: session.id,
            sessionTitle: session.title,
            ...fastReply,
            cached: false,
            fastPath: true,
            model: 'orbit-instant',
            thinkingEffort: effort,
            latencyMs,
            scopeLabel: projectShortName ? `${user.companyName || 'Orbit'} · ${projectShortName}` : user.companyName || 'Orbit',
          })
          runBackground(
            c,
            persistTurnAndUsage(c.env.DB, user, {
              turnId,
              sessionId: session.id,
              projectId: requestedProjectId,
              prompt,
              response: fastReply,
              model: 'orbit-instant',
              effort,
              cached: false,
              inputTokens: 0,
              outputTokens: 0,
              costUsd: 0,
              costInr: 0,
              latencyMs,
              skipUsageCount: true,
            }),
          )
          controller.close()
          return
        }

        // Load sliding conversation window & sync version in parallel
        const [history, syncVer] = await Promise.all([
          loadSessionWindow(c.env.DB, user.companyId, user.id, session.id, 6),
          getSyncVersion(c.env, user.companyId),
        ])

        // Tier-1 KV Cache (for first-turn / context-independent queries -> < 100 ms, ₹0!)
        const cacheKey =
          history.length === 0 ? await buildAiCacheKey(user, requestedProjectId, syncVer, prompt, effort) : null
        if (cacheKey) {
          const cachedRaw = await c.env.KV.get(cacheKey)
          if (cachedRaw) {
            try {
              const cachedPayload = JSON.parse(cachedRaw) as {
                response: SanitizedAiResponse
                model: string
                scopeLabel: string
              }
              const turnId = `turn-${crypto.randomUUID().slice(0, 8)}`
              const latencyMs = Date.now() - startedAt
              send('delta', { text: cachedPayload.response.text })
              send('done', {
                id: turnId,
                sessionId: session.id,
                sessionTitle: session.title,
                ...cachedPayload.response,
                cached: true,
                model: cachedPayload.model,
                thinkingEffort: effort,
                latencyMs,
                scopeLabel: cachedPayload.scopeLabel,
              })
              runBackground(
                c,
                persistTurnAndUsage(c.env.DB, user, {
                  turnId,
                  sessionId: session.id,
                  projectId: requestedProjectId,
                  prompt,
                  response: cachedPayload.response,
                  model: cachedPayload.model,
                  effort,
                  cached: true,
                  inputTokens: 0,
                  outputTokens: 0,
                  costUsd: 0,
                  costInr: 0,
                  latencyMs,
                }),
              )
              controller.close()
              return
            } catch {
              /* cache miss */
            }
          }
        }

        // Budget & Rate-Limit Check (protects ₹900 API balance)
        const budget = await checkAiBudgetAndRateLimit(c.env, user)
        if (!budget.allowed) {
          send('error', {
            error: budget.message || 'AI usage limit reached.',
            code: budget.code || 'AI_LIMIT_REACHED',
            remainingToday: budget.remainingToday,
          })
          controller.close()
          return
        }

        send('status', { stage: 'reading', label: 'Reading your project records...' })
        const ctx = await buildScopedAiContext(c.env.DB, user, requestedProjectId, prompt)

        let sanitized: SanitizedAiResponse
        let usedModel = 'orbit-grounded-fallback'
        let inputTokens = 0
        let outputTokens = 0
        let costUsd = 0
        let costInr = 0

        if (c.env.GEMINI_API_KEY) {
          try {
            send('status', {
              stage: 'thinking',
              label: effort === 'medium' ? 'Thinking through records...' : 'Drafting answer...',
            })
            const userMsg = buildUserMessage(prompt, ctx.contextJson, history)
            const streamed = await streamGeminiFast(
              c.env,
              buildStreamingSystemInstruction(user),
              userMsg,
              effort,
              {
                onStatus: (stage, label) => send('status', { stage, label }),
                onProseDelta: (chunk) => send('delta', { text: chunk }),
              },
            )
            sanitized = parseTrailerAndHydrate(streamed.prose, streamed.jsonTrailer, ctx)
            usedModel = streamed.usedModel
            inputTokens = streamed.inputTokens
            outputTokens = streamed.outputTokens
            const cost = estimateCost(usedModel, inputTokens, outputTokens, streamed.cachedTokens)
            costUsd = cost.costUsd
            costInr = cost.costInr
          } catch {
            usedModel = 'orbit-grounded-fallback'
            sanitized = buildGroundedFallback(prompt, ctx, user)
            send('delta', { text: sanitized.text })
          }
        } else {
          usedModel = 'orbit-grounded-fallback'
          sanitized = buildGroundedFallback(prompt, ctx, user)
          send('delta', { text: sanitized.text })
        }

        const turnId = `turn-${crypto.randomUUID().slice(0, 8)}`
        const latencyMs = Date.now() - startedAt
        const remainingToday = Math.max(0, budget.remainingToday - (usedModel === 'orbit-grounded-fallback' ? 0 : 1))

        send('done', {
          id: turnId,
          sessionId: session.id,
          sessionTitle: session.title,
          ...sanitized,
          cached: false,
          model: usedModel,
          thinkingEffort: effort,
          latencyMs,
          scopeLabel: ctx.scopeLabel,
          remainingToday,
        })

        // Zero-latency background persistence + KV cache write
        runBackground(
          c,
          Promise.all([
            persistTurnAndUsage(c.env.DB, user, {
              turnId,
              sessionId: session.id,
              projectId: requestedProjectId,
              prompt,
              response: sanitized,
              model: usedModel,
              effort,
              cached: false,
              inputTokens,
              outputTokens,
              costUsd,
              costInr,
              latencyMs,
            }),
            cacheKey && usedModel !== 'orbit-grounded-fallback'
              ? c.env.KV.put(
                  cacheKey,
                  JSON.stringify({ response: sanitized, model: usedModel, scopeLabel: ctx.scopeLabel }),
                  { expirationTtl: 900 },
                )
              : Promise.resolve(),
          ]),
        )
      } catch {
        send('error', { error: 'Could not reach Orbit AI right now. Please try again.', code: 'AI_STREAM_ERROR' })
      } finally {
        try {
          controller.close()
        } catch {
          /* already closed */
        }
      }
    },
  })

  return new Response(stream, {
    status: 200,
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  })
})

// ── Synchronous JSON Endpoint (Kept for API compatibility & tests) ────

aiRoutes.post('/ask', async (c) => {
  const startedAt = Date.now()
  const user = c.get('auth')
  const parsedBody = askSchema.safeParse(await c.req.json().catch(() => null))
  if (!parsedBody.success) {
    return c.json({ error: parsedBody.error.issues[0]?.message || 'Invalid question', code: 'VALIDATION_ERROR' }, 400)
  }

  const prompt = parsedBody.data.prompt.trim()
  const requestedProjectId = parsedBody.data.projectId || 'all'
  const effort: 'low' | 'medium' = parsedBody.data.effort || 'medium'

  if (requestedProjectId !== 'all' && !canAccessProject(user, requestedProjectId)) {
    return c.json({ error: 'You do not have access to this project.', code: 'UNASSIGNED_PROJECT_DENIED' }, 403)
  }

  // Layer 2: Security guard (₹0)
  const security = await inspectPromptSecurity(c.env.DB, user, prompt)
  if (security.blocked) {
    const logId = `ailog-${crypto.randomUUID().slice(0, 10)}`
    await Promise.all([
      c.env.DB.prepare(
        `INSERT INTO ai_usage_logs (id, company_id, user_id, role, model, input_tokens, output_tokens, cost_usd, cost_inr, cached, blocked_reason, latency_ms)
         VALUES (?, ?, ?, ?, ?, 0, 0, 0, 0, 0, ?, ?)`,
      )
        .bind(logId, user.companyId, user.id, user.role, 'orbit-security-guard', security.reason || 'BLOCKED', Date.now() - startedAt)
        .run()
        .catch(() => {}),
      writeAuditLog(c.env.DB, {
        actorId: user.id,
        action: `ai.blocked.${(security.reason || 'policy').toLowerCase()}`,
        entityKind: 'ai',
        entityId: logId,
        ipHash: c.get('ipHash'),
      }),
    ])
    return c.json({
      id: `turn-${crypto.randomUUID().slice(0, 8)}`,
      text: security.refusalText,
      items: [],
      sources: [],
      actions: [],
      blocked: true,
      blockedReason: security.reason,
      cached: false,
      model: 'orbit-security-guard',
      thinkingEffort: effort,
      latencyMs: Date.now() - startedAt,
      scopeLabel: `${user.companyName || 'Your Organization'} · Scoped`,
    })
  }

  const session = await ensureSession(c.env.DB, user, parsedBody.data.sessionId, requestedProjectId, prompt, effort)

  // Tier-0 Conversational Fast-Path (< 30 ms, ₹0)
  let projectShortName: string | undefined
  if (requestedProjectId !== 'all') {
    const pRow = await c.env.DB.prepare(`SELECT short_name FROM projects WHERE id = ? AND company_id = ? LIMIT 1`)
      .bind(requestedProjectId, user.companyId)
      .first<{ short_name: string }>()
      .catch(() => null)
    projectShortName = pRow?.short_name
  }
  const fastReply = matchConversationalFastPath(prompt, user, projectShortName)
  if (fastReply) {
    const turnId = `turn-${crypto.randomUUID().slice(0, 8)}`
    const latencyMs = Date.now() - startedAt
    runBackground(
      c,
      persistTurnAndUsage(c.env.DB, user, {
        turnId,
        sessionId: session.id,
        projectId: requestedProjectId,
        prompt,
        response: fastReply,
        model: 'orbit-instant',
        effort,
        cached: false,
        inputTokens: 0,
        outputTokens: 0,
        costUsd: 0,
        costInr: 0,
        latencyMs,
        skipUsageCount: true,
      }),
    )
    return c.json({
      id: turnId,
      sessionId: session.id,
      sessionTitle: session.title,
      ...fastReply,
      cached: false,
      fastPath: true,
      model: 'orbit-instant',
      thinkingEffort: effort,
      latencyMs,
      scopeLabel: projectShortName ? `${user.companyName || 'Orbit'} · ${projectShortName}` : user.companyName || 'Orbit',
    })
  }

  const [history, syncVer] = await Promise.all([
    loadSessionWindow(c.env.DB, user.companyId, user.id, session.id, 6),
    getSyncVersion(c.env, user.companyId),
  ])

  const cacheKey = history.length === 0 ? await buildAiCacheKey(user, requestedProjectId, syncVer, prompt, effort) : null
  if (cacheKey) {
    const cachedRaw = await c.env.KV.get(cacheKey)
    if (cachedRaw) {
      try {
        const cachedPayload = JSON.parse(cachedRaw) as {
          response: SanitizedAiResponse
          model: string
          scopeLabel: string
        }
        const turnId = `turn-${crypto.randomUUID().slice(0, 8)}`
        const latencyMs = Date.now() - startedAt
        await persistTurnAndUsage(c.env.DB, user, {
          turnId,
          sessionId: session.id,
          projectId: requestedProjectId,
          prompt,
          response: cachedPayload.response,
          model: cachedPayload.model,
          effort,
          cached: true,
          inputTokens: 0,
          outputTokens: 0,
          costUsd: 0,
          costInr: 0,
          latencyMs,
        })
        return c.json({
          id: turnId,
          sessionId: session.id,
          sessionTitle: session.title,
          ...cachedPayload.response,
          cached: true,
          model: cachedPayload.model,
          thinkingEffort: effort,
          latencyMs,
          scopeLabel: cachedPayload.scopeLabel,
        })
      } catch {
        /* cache miss */
      }
    }
  }

  const budget = await checkAiBudgetAndRateLimit(c.env, user)
  if (!budget.allowed) {
    return c.json(
      {
        error: budget.message || 'AI usage limit reached.',
        code: budget.code || 'AI_LIMIT_REACHED',
        remainingToday: budget.remainingToday,
      },
      429,
    )
  }

  const ctx = await buildScopedAiContext(c.env.DB, user, requestedProjectId, prompt)

  let sanitized: SanitizedAiResponse
  let usedModel = 'orbit-grounded-fallback'
  let inputTokens = 0
  let outputTokens = 0
  let costUsd = 0
  let costInr = 0

  if (c.env.GEMINI_API_KEY) {
    try {
      const userMsg = buildUserMessage(prompt, ctx.contextJson, history)
      const res = await streamGeminiFast(c.env, buildStreamingSystemInstruction(user), userMsg, effort, {})
      sanitized = parseTrailerAndHydrate(res.prose, res.jsonTrailer, ctx)
      usedModel = res.usedModel
      inputTokens = res.inputTokens
      outputTokens = res.outputTokens
      const cost = estimateCost(usedModel, inputTokens, outputTokens, res.cachedTokens)
      costUsd = cost.costUsd
      costInr = cost.costInr
    } catch {
      usedModel = 'orbit-grounded-fallback'
      sanitized = buildGroundedFallback(prompt, ctx, user)
    }
  } else {
    usedModel = 'orbit-grounded-fallback'
    sanitized = buildGroundedFallback(prompt, ctx, user)
  }

  const turnId = `turn-${crypto.randomUUID().slice(0, 8)}`
  const latencyMs = Date.now() - startedAt
  await Promise.all([
    persistTurnAndUsage(c.env.DB, user, {
      turnId,
      sessionId: session.id,
      projectId: requestedProjectId,
      prompt,
      response: sanitized,
      model: usedModel,
      effort,
      cached: false,
      inputTokens,
      outputTokens,
      costUsd,
      costInr,
      latencyMs,
    }),
    cacheKey && usedModel !== 'orbit-grounded-fallback'
      ? c.env.KV.put(
          cacheKey,
          JSON.stringify({ response: sanitized, model: usedModel, scopeLabel: ctx.scopeLabel }),
          { expirationTtl: 900 },
        )
      : Promise.resolve(),
  ])

  return c.json({
    id: turnId,
    sessionId: session.id,
    sessionTitle: session.title,
    ...sanitized,
    cached: false,
    model: usedModel,
    thinkingEffort: effort,
    latencyMs,
    scopeLabel: ctx.scopeLabel,
    remainingToday: Math.max(0, budget.remainingToday - (usedModel === 'orbit-grounded-fallback' ? 0 : 1)),
  })
})
