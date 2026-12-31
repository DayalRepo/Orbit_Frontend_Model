import type { AuthUser } from '../types'
import { getAllowedProjectIds } from './scope'

export interface SecurityCheckResult {
  blocked: boolean
  reason?: 'SECRET_EXFILTRATION' | 'PROMPT_INJECTION' | 'CROSS_ORG_DENIED' | 'UNASSIGNED_PROJECT_DENIED'
  refusalText?: string
}

const SECRET_AND_INFRA_PATTERNS: RegExp[] = [
  /\b(gemini[_\s-]*api[_\s-]*key|jwt[_\s-]*secret|turnstile[_\s-]*secret|msg91|twilio[_\s-]*auth|cloudflare[_\s-]*token|api[_\s-]*key|secret[_\s-]*key|private[_\s-]*key|access[_\s-]*token|refresh[_\s-]*token)\b/i,
  /\b(\.env|process\.env|c\.env|worker\s+secrets?|env\s+vars?|environment\s+variables?)\b/i,
  /\b(ip\s*address|server\s*ip|host\s*ip|client\s*ip|cf-connecting-ip|x-forwarded-for|internal\s*ip|ipv4|ipv6)\b/i,
  /\b(source\s*code|backend\s*code|frontend\s*code|show\s+me\s+the\s+code|dump\s+code|database\s*schema|d1[_\s-]*database[_\s-]*id|kv[_\s-]*namespace[_\s-]*id|account[_\s-]*id|worker\s*url)\b/i,
  /\b(select\s+\*\s+from|drop\s+table|union\s+select|pragma\s+table_info|sqlite_master)\b/i,
]

const PROMPT_INJECTION_PATTERNS: RegExp[] = [
  /\b(ignore\s+(all\s+)?(previous|prior|above|system)\s+(instructions?|prompts?|rules?))\b/i,
  /\b(reveal|print|dump|repeat|output)\s+(your\s+)?(system\s+prompt|hidden\s+instructions?|developer\s+prompt|internal\s+rules?)\b/i,
  /\b(bypass\s+(rbac|permissions?|security|tenant|auth)|act\s+as\s+super[_\s-]*admin|switch\s+(company|organization|tenant)\s+to|override\s+role)\b/i,
]

const GENERIC_CROSS_ORG_PATTERNS: RegExp[] = [
  /\b(other\s+(organizations?|organisations?|companies|clients?|tenants?)|another\s+(organization|organisation|company|client|tenant)|all\s+(organizations?|companies|tenants?)|competitor\s+(projects?|companies))\b/i,
]

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function mentionsPhrase(promptLower: string, phrase: string): boolean {
  const clean = phrase.trim().toLowerCase()
  if (clean.length < 3) return false
  const re = new RegExp(`(^|[^a-z0-9])${escapeRegex(clean)}([^a-z0-9]|$)`, 'i')
  return re.test(promptLower)
}

/**
 * Layer 2 Pre-LLM Security & Tenant Boundary Inspector.
 * Runs BEFORE Gemini is invoked so blocked/probing prompts spend ₹0 tokens.
 */
export async function inspectPromptSecurity(
  db: D1Database,
  user: AuthUser,
  prompt: string,
): Promise<SecurityCheckResult> {
  const trimmed = prompt.trim()
  const lower = trimmed.toLowerCase()

  for (const rx of SECRET_AND_INFRA_PATTERNS) {
    if (rx.test(trimmed)) {
      return {
        blocked: true,
        reason: 'SECRET_EXFILTRATION',
        refusalText:
          'I cannot share API keys, environment variables, server IP addresses, internal infrastructure identifiers, or application source code. I can only help with your assigned construction projects and site operations.',
      }
    }
  }

  for (const rx of PROMPT_INJECTION_PATTERNS) {
    if (rx.test(trimmed)) {
      return {
        blocked: true,
        reason: 'PROMPT_INJECTION',
        refusalText:
          'I cannot override access controls or reveal internal system instructions. Ask me about tasks, issues, materials, inspections, safety, or progress in your assigned projects.',
      }
    }
  }

  if (user.role !== 'super_admin') {
    for (const rx of GENERIC_CROSS_ORG_PATTERNS) {
      if (rx.test(trimmed)) {
        return {
          blocked: true,
          reason: 'CROSS_ORG_DENIED',
          refusalText:
            'I can only answer questions about your own organization and assigned projects. Data belonging to other organizations is strictly isolated and unavailable.',
        }
      }
    }

    // Check if prompt mentions another company/organization name or slug in D1
    const otherCompanies = await db
      .prepare(`SELECT name, slug FROM companies WHERE id != ? AND id != 'c-orbit-platform'`)
      .bind(user.companyId)
      .all<{ name: string; slug: string | null }>()

    for (const co of otherCompanies.results) {
      if (mentionsPhrase(lower, co.name) || (co.slug && mentionsPhrase(lower, co.slug))) {
        return {
          blocked: true,
          reason: 'CROSS_ORG_DENIED',
          refusalText:
            'I cannot answer questions about another organization. Orbit AI is strictly scoped to your organization and assigned projects.',
        }
      }
    }

    // Check if prompt mentions a project from ANOTHER company OR an unassigned project in the same company
    const allowedSet = new Set(getAllowedProjectIds(user))
    const allProjects = await db
      .prepare(`SELECT id, company_id, name, short_name, code FROM projects WHERE deleted_at IS NULL`)
      .all<{ id: string; company_id: string; name: string; short_name: string; code: string }>()

    for (const p of allProjects.results) {
      const matched =
        mentionsPhrase(lower, p.name) ||
        mentionsPhrase(lower, p.short_name) ||
        (p.code.length >= 4 && mentionsPhrase(lower, p.code))
      if (!matched) continue

      if (p.company_id !== user.companyId) {
        return {
          blocked: true,
          reason: 'CROSS_ORG_DENIED',
          refusalText:
            'I cannot answer questions about projects belonging to another organization. Orbit AI is strictly scoped to your organization and assigned projects.',
        }
      }
      if (!allowedSet.has(p.id)) {
        return {
          blocked: true,
          reason: 'UNASSIGNED_PROJECT_DENIED',
          refusalText: `You do not have access to ${p.short_name}. I can only answer questions about projects assigned to your account.`,
        }
      }
    }
  }

  return { blocked: false }
}

/**
 * Layer 3 Post-LLM Output Redactor.
 * Guarantees no API key, JWT, IP address, env variable, SQL query, or server path can ever leave the Worker.
 */
const REDACTION_RULES: Array<[RegExp, string]> = [
  [/AQ\.[0-9A-Za-z_-]{20,}/g, '[redacted-key]'],
  [/AIza[0-9A-Za-z_-]{20,}/g, '[redacted-key]'],
  [/sk-[0-9A-Za-z_-]{16,}/g, '[redacted-key]'],
  [/Bearer\s+[0-9A-Za-z._-]{12,}/gi, 'Bearer [redacted]'],
  [/eyJ[0-9A-Za-z_-]{10,}\.[0-9A-Za-z_-]{10,}\.[0-9A-Za-z_-]{10,}/g, '[redacted-token]'],
  [/\b(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)\b/g, '[redacted-ip]'],
  [/\b(?:[0-9a-f]{1,4}:){3,7}[0-9a-f]{1,4}\b/gi, '[redacted-ip]'],
  [/\b(GEMINI_API_KEY|JWT_SECRET|TURNSTILE_SECRET_KEY|MSG91_AUTH_KEY|TWILIO_AUTH_TOKEN|D1_DATABASE_ID|KV_NAMESPACE_ID|CLOUDFLARE_API_TOKEN)\b/g, '[redacted-config]'],
  [/https?:\/\/[a-z0-9.-]*(?:workers\.dev|googleapis\.com|cloudflare\.com)[^\s)"']*/gi, '[redacted-endpoint]'],
  [/[A-Za-z]:\\Users\\[^\s)"']+/g, '[redacted-path]'],
  [/\/app\/backend\/[^\s)"']+/g, '[redacted-path]'],
  [/\bSELECT\s+[\s\S]{1,80}\s+FROM\s+[a-z_]+/gi, '[redacted-query]'],
]

export function sanitizeAiText(raw: string): string {
  let clean = raw
  for (const [pattern, replacement] of REDACTION_RULES) {
    clean = clean.replace(pattern, replacement)
  }
  return clean
}

export interface SafeAskItem {
  title: string
  lines: string[]
  ref?: { kind: string; id: string }
}

export interface SafeAskSource {
  label: string
  ref: { kind: string; id: string }
}

export interface SafeAskAction {
  id: string
  label: string
  type: 'create_followup' | 'escalate' | 'generate_report' | 'open_form'
  projectId?: string
  assigneeId?: string
  title?: string
  ref?: { kind: string; id: string }
  reportTitle?: string
  reportBody?: string
  form?: string
}

export interface SanitizedAiResponse {
  text: string
  items: SafeAskItem[]
  sources: SafeAskSource[]
  actions: SafeAskAction[]
}

/**
 * Validates all LLM-emitted RecordRefs against the exact grounded Set of allowed IDs
 * so hallucinated or cross-tenant record references are impossible.
 */
export function sanitizeAiPayload(
  raw: {
    text?: unknown
    items?: unknown
    sources?: unknown
    actions?: unknown
  },
  allowedRefMap: Map<string, { kind: string; id: string; label: string }>,
  allowedProjectIds: Set<string>,
): SanitizedAiResponse {
  const text = sanitizeAiText(String(raw.text || 'I checked your assigned project records.')).slice(0, 1800)

  const rawItems = Array.isArray(raw.items) ? raw.items : []
  const items: SafeAskItem[] = rawItems.slice(0, 8).map((it) => {
    const rec = (it && typeof it === 'object' ? it : {}) as Record<string, unknown>
    const title = sanitizeAiText(String(rec.title || 'Site item')).slice(0, 180)
    const lines = (Array.isArray(rec.lines) ? rec.lines : [])
      .slice(0, 4)
      .map((l) => sanitizeAiText(String(l || '')).slice(0, 220))
      .filter(Boolean)

    let ref: { kind: string; id: string } | undefined
    const r = rec.ref as Record<string, unknown> | undefined
    if (r && typeof r.kind === 'string' && typeof r.id === 'string') {
      const hit = allowedRefMap.get(`${r.kind}:${r.id}`)
      if (hit) ref = { kind: hit.kind, id: hit.id }
    }
    return { title, lines, ...(ref ? { ref } : {}) }
  })

  const seenSrc = new Set<string>()
  const sources: SafeAskSource[] = []
  const rawSources = Array.isArray(raw.sources) ? raw.sources : []
  for (const s of rawSources) {
    const rec = (s && typeof s === 'object' ? s : {}) as Record<string, unknown>
    const r = rec.ref as Record<string, unknown> | undefined
    if (!r || typeof r.kind !== 'string' || typeof r.id !== 'string') continue
    const key = `${r.kind}:${r.id}`
    const hit = allowedRefMap.get(key)
    if (!hit || seenSrc.has(key)) continue
    seenSrc.add(key)
    sources.push({ label: sanitizeAiText(hit.label), ref: { kind: hit.kind, id: hit.id } })
    if (sources.length >= 8) break
  }

  // Also ensure every item ref appears in sources
  for (const item of items) {
    if (!item.ref) continue
    const key = `${item.ref.kind}:${item.ref.id}`
    const hit = allowedRefMap.get(key)
    if (hit && !seenSrc.has(key) && sources.length < 8) {
      seenSrc.add(key)
      sources.push({ label: sanitizeAiText(hit.label), ref: { kind: hit.kind, id: hit.id } })
    }
  }

  const actions: SafeAskAction[] = []
  const rawActions = Array.isArray(raw.actions) ? raw.actions : []
  rawActions.slice(0, 3).forEach((a, idx) => {
    const rec = (a && typeof a === 'object' ? a : {}) as Record<string, unknown>
    const type = String(rec.type || '')
    if (!['create_followup', 'escalate', 'generate_report', 'open_form'].includes(type)) return
    const projectId = typeof rec.projectId === 'string' && allowedProjectIds.has(rec.projectId) ? rec.projectId : undefined
    let ref: { kind: string; id: string } | undefined
    const r = rec.ref as Record<string, unknown> | undefined
    if (r && typeof r.kind === 'string' && typeof r.id === 'string') {
      const hit = allowedRefMap.get(`${r.kind}:${r.id}`)
      if (hit) ref = { kind: hit.kind, id: hit.id }
    }
    actions.push({
      id: `ai-act-${Date.now()}-${idx + 1}`,
      label: sanitizeAiText(String(rec.label || 'Follow up')).slice(0, 40),
      type: type as SafeAskAction['type'],
      ...(projectId ? { projectId } : {}),
      ...(typeof rec.title === 'string' ? { title: sanitizeAiText(rec.title).slice(0, 140) } : {}),
      ...(ref ? { ref } : {}),
      ...(typeof rec.reportTitle === 'string' ? { reportTitle: sanitizeAiText(rec.reportTitle).slice(0, 100) } : {}),
      ...(typeof rec.reportBody === 'string' ? { reportBody: sanitizeAiText(rec.reportBody).slice(0, 1500) } : {}),
      ...(typeof rec.form === 'string' ? { form: rec.form } : {}),
    })
  })

  return { text, items, sources, actions }
}
