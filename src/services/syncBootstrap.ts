import { apiRequest } from './apiClient'
import { env } from './env'
import { useOrbit } from '@/store/useOrbitStore'
import type { Conversation, Invoice, MaterialPass, Message, NCR, RoleKey, User } from '@/types'

interface RemoteBootstrap {
  users?: Array<Record<string, unknown>>
  ncrs?: Array<Record<string, unknown>>
  materialPasses?: Array<Record<string, unknown>>
  invoices?: Array<Record<string, unknown>>
  conversations?: Array<Record<string, unknown>>
  messages?: Array<Record<string, unknown>>
  syncedAt?: string
}

function safeJson<T>(raw: unknown, fallback: T): T {
  if (typeof raw !== 'string') return (raw as T) ?? fallback
  try {
    return JSON.parse(raw) as T
  } catch {
    return fallback
  }
}

/**
 * Hydrates live production records from Cloudflare Workers (`GET /v1/bootstrap`)
 * into the Orbit store after OTP sign-in, merging cleanly so offline continuity holds.
 */
export async function hydrateFromBackend(): Promise<boolean> {
  if (env.dataMode !== 'api' || !env.apiBaseUrl) return false
  try {
    const data = await apiRequest<RemoteBootstrap>('/v1/bootstrap')
    useOrbit.setState((state) => {
      const db = state.db

      // Merge onboarded users from D1 so newly added mobile users appear immediately
      if (Array.isArray(data.users) && data.users.length) {
        const existingById = new Map(db.users.map((u) => [u.id, u]))
        for (const row of data.users) {
          const id = String(row.id)
          const prev = existingById.get(id)
          const merged: User = {
            ...(prev ?? {
              id,
              name: String(row.name || ''),
              initials: String(row.initials || 'OR'),
              title: String(row.title || 'Team Member'),
              role: (String(row.role || 'site_engineer') as RoleKey),
              department: String(row.department || 'Operations'),
              projectIds: [],
              phone: String(row.phone_e164 || ''),
            }),
            name: String(row.name || prev?.name || ''),
            title: String(row.title || prev?.title || ''),
            role: (String(row.role || prev?.role || 'site_engineer') as RoleKey),
            phone: String(row.phone_e164 || prev?.phone || ''),
            phoneE164: String(row.phone_e164 || prev?.phoneE164 || ''),
            isActive: row.is_active !== 0,
            isDemoAccount: row.is_demo_account === 1,
          }
          existingById.set(id, merged)
        }
        db.users = Array.from(existingById.values())
      }

      if (Array.isArray(data.ncrs) && data.ncrs.length) {
        const map = new Map((db.ncrs ?? []).map((n) => [n.id, n]))
        for (const r of data.ncrs) {
          const id = String(r.id)
          map.set(id, {
            id,
            ncrCode: String(r.ncr_code || ''),
            projectId: String(r.project_id || ''),
            unitId: r.unit_id ? String(r.unit_id) : undefined,
            stageId: r.stage_id ? String(r.stage_id) : undefined,
            title: String(r.title || ''),
            description: String(r.description || ''),
            severity: (String(r.severity || 'major') as NCR['severity']),
            location: String(r.location || ''),
            rootCause: String(r.root_cause || ''),
            capaAction: String(r.capa_action || ''),
            status: (String(r.status || 'open') as NCR['status']),
            reworkRound: Number(r.rework_round || 1),
            raisedById: String(r.raised_by_id || ''),
            assignedToId: String(r.assigned_to_id || ''),
            fixBy: String(r.fix_by || ''),
            createdAt: String(r.created_at || new Date().toISOString()),
          })
        }
        db.ncrs = Array.from(map.values())
      }

      if (Array.isArray(data.materialPasses) && data.materialPasses.length) {
        const map = new Map((db.materialPasses ?? []).map((p) => [p.id, p]))
        for (const r of data.materialPasses) {
          const id = String(r.id)
          map.set(id, {
            id,
            passCode: String(r.pass_code || ''),
            projectId: String(r.project_id || ''),
            unitId: r.unit_id ? String(r.unit_id) : undefined,
            passType: (String(r.pass_type || 'need_pass') as MaterialPass['passType']),
            title: String(r.title || ''),
            description: String(r.description || ''),
            urgency: (String(r.urgency || 'normal') as MaterialPass['urgency']),
            status: (String(r.status || 'pending_approval') as MaterialPass['status']),
            linkedDelayIssueId: r.linked_delay_issue_id ? String(r.linked_delay_issue_id) : undefined,
            items: safeJson(r.items_json, []),
            requestedById: String(r.requested_by_id || ''),
            approvedById: r.approved_by_id ? String(r.approved_by_id) : undefined,
            neededBy: String(r.needed_by || ''),
            takenByName: String(r.taken_by_name || ''),
            takenByPhone: r.taken_by_phone ? String(r.taken_by_phone) : undefined,
            vehicleNumber: r.vehicle_number ? String(r.vehicle_number) : undefined,
            securityGateNote: r.security_gate_note ? String(r.security_gate_note) : undefined,
            createdAt: String(r.created_at || new Date().toISOString()),
          })
        }
        db.materialPasses = Array.from(map.values())
      }

      if (Array.isArray(data.invoices) && data.invoices.length) {
        const map = new Map((db.invoices ?? []).map((inv) => [inv.id, inv]))
        for (const r of data.invoices) {
          const id = String(r.id)
          map.set(id, {
            id,
            invoiceCode: String(r.invoice_code || ''),
            projectId: String(r.project_id || ''),
            orgId: String(r.org_id || ''),
            invoiceType: (String(r.invoice_type || 'ra_bill') as Invoice['invoiceType']),
            invoiceNumber: String(r.invoice_number || ''),
            title: String(r.title || ''),
            description: String(r.description || ''),
            invoiceDate: String(r.invoice_date || ''),
            dueDate: String(r.due_date || ''),
            lineItems: safeJson(r.line_items_json, []),
            subtotalInr: Number(r.subtotal_inr || 0),
            gstInr: Number(r.gst_inr || 0),
            retentionInr: Number(r.retention_inr || 0),
            recoveryDeductionInr: Number(r.recovery_deduction_inr || 0),
            netPayableInr: Number(r.net_payable_inr || 0),
            status: (String(r.status || 'submitted') as Invoice['status']),
            submittedById: String(r.submitted_by_id || ''),
            createdAt: String(r.created_at || new Date().toISOString()),
          })
        }
        db.invoices = Array.from(map.values())
      }

      if (Array.isArray(data.conversations) && data.conversations.length) {
        const map = new Map(db.conversations.map((c) => [c.id, c]))
        for (const r of data.conversations) {
          const id = String(r.id)
          const prev = map.get(id)
          map.set(id, {
            ...(prev ?? {
              id,
              kind: (String(r.kind || 'channel') as Conversation['kind']),
              name: String(r.name || ''),
              memberIds: [],
              createdAt: String(r.created_at || new Date().toISOString()),
              createdById: String(r.created_by_id || ''),
            }),
            name: String(r.name || prev?.name || ''),
            topic: r.topic ? String(r.topic) : prev?.topic,
            projectId: r.project_id ? String(r.project_id) : prev?.projectId,
            memberIds: Array.isArray(r.memberIds) ? r.memberIds.map(String) : prev?.memberIds ?? [],
          })
        }
        db.conversations = Array.from(map.values())
      }

      if (Array.isArray(data.messages) && data.messages.length) {
        const map = new Map(db.messages.map((m) => [m.id, m]))
        for (const r of data.messages) {
          const id = String(r.id)
          if (!map.has(id)) {
            const msg: Message = {
              id,
              conversationId: String(r.conversation_id || ''),
              senderId: String(r.sender_id || ''),
              body: String(r.body || ''),
              at: String(r.created_at || new Date().toISOString()),
              replyToId: r.reply_to_id ? String(r.reply_to_id) : undefined,
              attachments: safeJson(r.attachments_json, []),
              mentions: safeJson(r.mentions_json, []),
              readBy: safeJson(r.read_by_json, []),
              links: safeJson(r.links_json, []),
              system: r.is_system === 1,
              editedAt: r.edited_at ? String(r.edited_at) : undefined,
            }
            map.set(id, msg)
          }
        }
        db.messages = Array.from(map.values())
      }
    })
    return true
  } catch {
    return false
  }
}
