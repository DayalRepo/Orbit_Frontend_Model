import { apiRequest } from './apiClient'
import { env } from './env'
import { useOrbit } from '@/store/useOrbitStore'
import type {
  Activity,
  Approval,
  BOQItem,
  Comment,
  Conversation,
  DailyProgressReport,
  Delivery,
  GoodsReceipt,
  Headcount,
  Indent,
  Inspection,
  Invoice,
  Issue,
  IssueNote,
  MaterialPass,
  MaterialRequest,
  MaterialReturn,
  MaterialStock,
  MaterialUse,
  MediaAttachment,
  Message,
  Milestone,
  NCR,
  OrbitDocument,
  OrbitNotification,
  Organisation,
  Project,
  PurchaseOrder,
  Reconciliation,
  ReportSnapshot,
  RFI,
  RoleKey,
  SafetyInspection,
  SiteUpdate,
  StageDef,
  StorePO,
  StoreRequest,
  Task,
  Unit,
  UnitStage,
  User,
  WeekPlan,
  WorkPackage,
  Zone,
} from '@/types'

interface RemoteBootstrap {
  me?: { id: string; role: RoleKey; projectIds?: string[] }
  company?: Record<string, unknown> | null
  organizations?: Array<Record<string, unknown>>
  users?: Array<Record<string, unknown>>
  projects?: Array<Record<string, unknown>>
  zones?: Array<Record<string, unknown>>
  workPackages?: Array<Record<string, unknown>>
  milestones?: Array<Record<string, unknown>>
  stageDefs?: Array<Record<string, unknown>>
  units?: Array<Record<string, unknown>>
  unitStages?: Array<Record<string, unknown>>
  inspections?: Array<Record<string, unknown>>
  tasks?: Array<Record<string, unknown>>
  issues?: Array<Record<string, unknown>>
  rfis?: Array<Record<string, unknown>>
  ncrs?: Array<Record<string, unknown>>
  approvals?: Array<Record<string, unknown>>
  dailyReports?: Array<Record<string, unknown>>
  siteUpdates?: Array<Record<string, unknown>>
  comments?: Array<Record<string, unknown>>
  boqItems?: Array<Record<string, unknown>>
  materialStock?: Array<Record<string, unknown>>
  storeRequests?: Array<Record<string, unknown>>
  issueNotes?: Array<Record<string, unknown>>
  materialUses?: Array<Record<string, unknown>>
  materialReturns?: Array<Record<string, unknown>>
  materialPasses?: Array<Record<string, unknown>>
  indents?: Array<Record<string, unknown>>
  materialRequests?: Array<Record<string, unknown>>
  purchaseOrders?: Array<Record<string, unknown>>
  deliveries?: Array<Record<string, unknown>>
  goodsReceipts?: Array<Record<string, unknown>>
  reconciliations?: Array<Record<string, unknown>>
  invoices?: Array<Record<string, unknown>>
  weekPlans?: Array<Record<string, unknown>>
  headcounts?: Array<Record<string, unknown>>
  safetyInspections?: Array<Record<string, unknown>>
  attachments?: Array<Record<string, unknown>>
  reportSnapshots?: Array<Record<string, unknown>>
  realxImports?: Array<Record<string, unknown>>
  activityLogs?: Array<Record<string, unknown>>
  conversations?: Array<Record<string, unknown>>
  messages?: Array<Record<string, unknown>>
  notifications?: Array<Record<string, unknown>>
  syncVersion?: string
  syncedAt?: string
}

let lastSyncedVersion: string | null = null
export function getLastSyncVersion() {
  return lastSyncedVersion
}
export function setLastSyncVersion(v: string) {
  lastSyncedVersion = v
}

function safeJson<T>(raw: unknown, fallback: T): T {
  if (raw === null || raw === undefined) return fallback
  if (typeof raw !== 'string') return raw as T
  try {
    return JSON.parse(raw) as T
  } catch {
    return fallback
  }
}

function mediaUrlForRow(r: Record<string, unknown>): string {
  const r2Key = String(r.r2_key || '')
  const id = String(r.id || '')
  if (r.is_public === 1 && r2Key.startsWith('public/')) {
    return `/${r2Key.replace(/^public\//, '')}`
  }
  if (r2Key.startsWith('public/')) {
    return `/${r2Key.replace(/^public\//, '')}`
  }
  if (env.apiBaseUrl && id) {
    return `${env.apiBaseUrl.replace(/\/$/, '')}/v1/media/${encodeURIComponent(id)}/content`
  }
  return r2Key
}

/**
 * Hydrates 100% of live production records from Cloudflare Workers (`GET /v1/bootstrap`)
 * into the Orbit store so zero local/seed data is relied upon in production `api` mode.
 */
export async function hydrateFromBackend(): Promise<boolean> {
  if (env.dataMode !== 'api' || !env.apiBaseUrl) {
    useOrbit.getState().setHydrated(true)
    return false
  }
  try {
    const data = await apiRequest<RemoteBootstrap>('/v1/bootstrap')
    useOrbit.setState((state) => {
      const db = state.db

      if (data.company) {
        db.company = {
          id: String(data.company.id || 'c-hallmark'),
          name: String(data.company.name || 'Orbit'),
          city: String(data.company.city || ''),
          slug: data.company.slug ? String(data.company.slug) : undefined,
          status: (data.company.status ? String(data.company.status) : 'active') as 'active' | 'trial' | 'suspended',
          planTier: data.company.plan_tier ? String(data.company.plan_tier) : undefined,
        }
      }

      if (Array.isArray(data.organizations)) {
        db.orgs = data.organizations.map((r): Organisation => ({
          id: String(r.id),
          type: (String(r.type || 'contractor') as Organisation['type']),
          name: String(r.name || ''),
          discipline: String(r.discipline || ''),
          contactName: String(r.contact_name || ''),
          phone: String(r.phone_e164 || ''),
        }))
      }

      if (Array.isArray(data.users)) {
        db.users = data.users.map((row): User => {
          const projectIds = Array.isArray(row.projectIds) ? row.projectIds.map(String) : []
          const towerIds = Array.isArray(row.towerIds) ? row.towerIds.map(String) : undefined
          return {
            id: String(row.id),
            name: String(row.name || ''),
            initials: String(row.initials || 'OR'),
            title: String(row.title || 'Team Member'),
            role: String(row.role || 'site_engineer') as RoleKey,
            department: String(row.department || 'Operations'),
            orgId: row.org_id ? String(row.org_id) : undefined,
            projectIds,
            towerIds: towerIds?.length ? towerIds : undefined,
            phone: row.phone_e164 ? String(row.phone_e164) : undefined,
            phoneE164: row.phone_e164 ? String(row.phone_e164) : undefined,
            email: row.email ? String(row.email) : undefined,
            responsibility: row.responsibility ? String(row.responsibility) : undefined,
            unitsLabel: row.units_label ? String(row.units_label) : undefined,
            isActive: row.is_active !== 0,
            isDemoAccount: row.is_demo_account === 1,
          }
        })
      }

      if (Array.isArray(data.projects)) {
        db.projects = data.projects.map((p): Project => {
          const hasMoney = p.money_budget !== undefined && p.money_budget !== null
          return {
            id: String(p.id),
            code: String(p.code || ''),
            name: String(p.name || ''),
            shortName: String(p.short_name || p.name || ''),
            location: String(p.location || ''),
            type: String(p.project_type || 'Residential'),
            floors: Number(p.floors || 2),
            form: String(p.form || 'villa') as Project['form'],
            towers: safeJson(p.towers_json, []),
            stage: String(p.stage || ''),
            status: String(p.status || 'on_track') as Project['status'],
            progress: Number(p.progress || 0),
            pmId: String(p.pm_id || ''),
            siteManagerIds: safeJson(p.site_manager_ids_json, []),
            orgIds: safeJson(p.org_ids_json, []),
            units: String(p.units_summary || ''),
            plan: {
              start: String(p.plan_start || ''),
              plannedFinish: String(p.plan_planned_finish || ''),
              likelyFinish: String(p.plan_likely_finish || ''),
            },
            money: hasMoney
              ? {
                  budget: Number(p.money_budget || 0),
                  spent: Number(p.money_spent || 0),
                  committed: Number(p.money_committed || 0),
                  likelyCost: Number(p.money_likely_cost || 0),
                  billsWaiting: Number(p.money_bills_waiting || 0),
                }
              : undefined,
            homes: {
              total: Number(p.homes_total || 0),
              sold: Number(p.homes_sold || 0),
            },
            safeDays: Number(p.safe_days || 0),
            photoUrl: p.photo_key ? String(p.photo_key) : undefined,
          }
        })
      }

      if (Array.isArray(data.zones)) {
        db.zones = data.zones.map((z): Zone => ({
          id: String(z.id),
          projectId: String(z.project_id),
          name: String(z.name || ''),
          kind: String(z.kind || 'road') as Zone['kind'],
          towerId: z.tower_id ? String(z.tower_id) : undefined,
        }))
      }

      if (Array.isArray(data.workPackages)) {
        db.workPackages = data.workPackages.map((wp): WorkPackage => ({
          id: String(wp.id),
          projectId: String(wp.project_id),
          name: String(wp.name || ''),
          managerId: String(wp.manager_id || ''),
          contractorId: String(wp.contractor_id || ''),
          status: String(wp.status || 'on_track') as WorkPackage['status'],
          progress: Number(wp.progress || 0),
          due: String(wp.due_date || ''),
          towerIds: safeJson(wp.tower_ids_json, []),
          workforce: Number(wp.workforce || 0),
          nextActivity: String(wp.next_activity || ''),
          forecastSlipDays: wp.forecast_slip_days != null ? Number(wp.forecast_slip_days) : undefined,
          slipSource: wp.slip_source_json ? safeJson(wp.slip_source_json, undefined) : undefined,
        }))
      }

      if (Array.isArray(data.milestones)) {
        db.milestones = data.milestones.map((m): Milestone => ({
          id: String(m.id),
          projectId: String(m.project_id),
          workPackageId: m.work_package_id ? String(m.work_package_id) : undefined,
          towerId: m.tower_id ? String(m.tower_id) : undefined,
          name: String(m.name || ''),
          due: String(m.due_date || ''),
          status: String(m.status || 'upcoming') as Milestone['status'],
          delayDays: m.delay_days != null ? Number(m.delay_days) : undefined,
        }))
      }

      if (Array.isArray(data.stageDefs)) {
        const seqs: Record<string, StageDef[]> = {}
        for (const st of data.stageDefs) {
          const pid = String(st.project_id)
          if (!seqs[pid]) seqs[pid] = []
          seqs[pid].push({
            id: String(st.id),
            name: String(st.name || ''),
            short: String(st.short_code || ''),
            group: String(st.stage_group || 'Structure') as StageDef['group'],
            by: String(st.by_party || 'contractor') as StageDef['by'],
            checkBefore: st.check_before === 1,
            checklist: safeJson(st.checklist_json, []),
            beforeChecklist: st.before_checklist_json ? safeJson(st.before_checklist_json, undefined) : undefined,
            contractorId: st.contractor_id ? String(st.contractor_id) : undefined,
          })
        }
        db.sequences = seqs
      }

      if (Array.isArray(data.units)) {
        db.units = data.units.map((u): Unit => ({
          id: String(u.id),
          projectId: String(u.project_id),
          zoneId: String(u.zone_id),
          code: String(u.code || ''),
          name: String(u.name || ''),
          typology: String(u.typology || ''),
          engineerId: String(u.engineer_id || ''),
          doneThrough: Number(u.done_through || 0),
          floor: u.floor_num != null ? Number(u.floor_num) : undefined,
          change: u.change_note ? String(u.change_note) : undefined,
        }))
      }

      if (Array.isArray(data.unitStages)) {
        db.unitStages = data.unitStages.map((us): UnitStage => ({
          id: String(us.id),
          projectId: String(us.project_id),
          unitId: String(us.unit_id),
          stageId: String(us.stage_id),
          status: String(us.status || 'in_progress') as UnitStage['status'],
          waitingFor: us.waiting_for ? String(us.waiting_for) : undefined,
          startedAt: us.started_at ? String(us.started_at) : undefined,
          approvedAt: us.approved_at ? String(us.approved_at) : undefined,
          photos: safeJson(us.photos_json, []),
          inspectionIds: safeJson(us.inspection_ids_json, []),
        }))
      }

      if (Array.isArray(data.inspections)) {
        db.inspections = data.inspections.map((ins): Inspection => ({
          id: String(ins.id),
          code: String(ins.code || ''),
          projectId: String(ins.project_id),
          unitId: String(ins.unit_id),
          stageId: String(ins.stage_id),
          unitStageId: String(ins.unit_stage_id || ''),
          kind: String(ins.kind || 'after') as Inspection['kind'],
          status: String(ins.status || 'requested') as Inspection['status'],
          requestedById: String(ins.requested_by_id || ''),
          requestedAt: String(ins.requested_at || ''),
          note: ins.note ? String(ins.note) : undefined,
          photos: safeJson(ins.photos_json, []),
          inspectorId: String(ins.inspector_id || ''),
          round: Number(ins.round || 1),
          checks: safeJson(ins.checks_json, []),
          observations: safeJson(ins.observations_json, []),
          decidedAt: ins.decided_at ? String(ins.decided_at) : undefined,
        }))
      }

      if (Array.isArray(data.tasks)) {
        db.tasks = data.tasks.map((r): Task => ({
          id: String(r.id),
          code: String(r.code || ''),
          title: String(r.title || ''),
          description: String(r.description || ''),
          projectId: String(r.project_id || ''),
          towerId: r.tower_id ? String(r.tower_id) : undefined,
          workPackageId: r.work_package_id ? String(r.work_package_id) : undefined,
          assigneeId: String(r.assignee_id || ''),
          creatorId: String(r.creator_id || ''),
          due: String(r.due_date || ''),
          priority: String(r.priority || 'medium') as Task['priority'],
          status: String(r.status || 'todo') as Task['status'],
          blockedBy: r.blocked_by_json ? safeJson(r.blocked_by_json, undefined) : undefined,
          blockedReason: r.blocked_reason ? String(r.blocked_reason) : undefined,
          related: safeJson(r.related_json, []),
          source: r.source_json ? safeJson(r.source_json, undefined) : undefined,
          formAction: r.form_action_json ? safeJson(r.form_action_json, undefined) : undefined,
          createdAt: String(r.created_at || new Date().toISOString()),
          completedAt: r.completed_at ? String(r.completed_at) : undefined,
        }))
      }

      if (Array.isArray(data.issues)) {
        db.issues = data.issues.map((r): Issue => ({
          id: String(r.id),
          code: String(r.code || ''),
          title: String(r.title || ''),
          category: String(r.category || 'Quality') as Issue['category'],
          description: String(r.description || ''),
          projectId: String(r.project_id || ''),
          towerId: r.tower_id ? String(r.tower_id) : undefined,
          unitId: r.unit_id ? String(r.unit_id) : undefined,
          workPackageId: r.work_package_id ? String(r.work_package_id) : undefined,
          location: String(r.location || ''),
          priority: String(r.priority || 'medium') as Issue['priority'],
          ownerId: String(r.owner_id || ''),
          creatorId: String(r.creator_id || ''),
          due: String(r.due_date || ''),
          status: String(r.status || 'open') as Issue['status'],
          isDelayIssue: r.is_delay_issue === 1,
          delayCause: r.delay_cause ? (String(r.delay_cause) as Issue['delayCause']) : undefined,
          delayDays: typeof r.delay_days === 'number' ? r.delay_days : undefined,
          linkedPassId: r.linked_pass_id ? String(r.linked_pass_id) : undefined,
          escalated: r.escalated_json ? safeJson(r.escalated_json, undefined) : undefined,
          financialImpact: typeof r.financial_impact === 'number' ? r.financial_impact : undefined,
          related: safeJson(r.related_json, []),
          source: r.source_json ? safeJson(r.source_json, undefined) : undefined,
          createdAt: String(r.created_at || new Date().toISOString()),
          resolvedAt: r.resolved_at ? String(r.resolved_at) : undefined,
        }))
      }

      if (Array.isArray(data.rfis)) {
        db.rfis = data.rfis.map((r): RFI => ({
          id: String(r.id),
          code: String(r.code || ''),
          subject: String(r.subject || ''),
          question: String(r.question || ''),
          projectId: String(r.project_id || ''),
          towerId: r.tower_id ? String(r.tower_id) : undefined,
          workPackageId: r.work_package_id ? String(r.work_package_id) : undefined,
          drawingRef: String(r.drawing_ref || ''),
          raisedById: String(r.raised_by_id || ''),
          ownerId: String(r.owner_id || ''),
          sentToId: String(r.sent_to_id || ''),
          raisedOn: String(r.raised_on || ''),
          responseBy: String(r.response_by || ''),
          response: r.response_json ? safeJson(r.response_json, undefined) : undefined,
          status: String(r.status || 'open') as RFI['status'],
          priority: String(r.priority || 'medium') as RFI['priority'],
          escalated: r.escalated_json ? safeJson(r.escalated_json, undefined) : undefined,
          related: safeJson(r.related_json, []),
          createdAt: String(r.created_at || new Date().toISOString()),
        }))
      }

      if (Array.isArray(data.ncrs)) {
        db.ncrs = data.ncrs.map((r): NCR => ({
          id: String(r.id),
          ncrCode: String(r.ncr_code || ''),
          projectId: String(r.project_id || ''),
          unitId: r.unit_id ? String(r.unit_id) : undefined,
          stageId: r.stage_id ? String(r.stage_id) : undefined,
          inspectionId: r.inspection_id ? String(r.inspection_id) : undefined,
          title: String(r.title || ''),
          description: String(r.description || ''),
          severity: String(r.severity || 'major') as NCR['severity'],
          location: String(r.location || ''),
          rootCause: String(r.root_cause || ''),
          capaAction: String(r.capa_action || ''),
          status: String(r.status || 'open') as NCR['status'],
          reworkRound: Number(r.rework_round || 1),
          raisedById: String(r.raised_by_id || ''),
          assignedToId: String(r.assigned_to_id || ''),
          verifiedById: r.verified_by_id ? String(r.verified_by_id) : undefined,
          fixBy: String(r.fix_by || ''),
          reworkNote: r.rework_note ? String(r.rework_note) : undefined,
          verificationNote: r.verification_note ? String(r.verification_note) : undefined,
          closedAt: r.closed_at ? String(r.closed_at) : undefined,
          createdAt: String(r.created_at || new Date().toISOString()),
        }))
      }

      if (Array.isArray(data.approvals)) {
        db.approvals = data.approvals.map((a): Approval => ({
          id: String(a.id),
          code: String(a.code || ''),
          type: String(a.type || 'purchase_order') as Approval['type'],
          title: String(a.title || ''),
          summary: String(a.summary || ''),
          projectId: String(a.project_id || ''),
          towerId: a.tower_id ? String(a.tower_id) : undefined,
          workPackageId: a.work_package_id ? String(a.work_package_id) : undefined,
          requestedById: String(a.requested_by_id || ''),
          approverId: String(a.approver_id || ''),
          amount: typeof a.amount === 'number' ? a.amount : undefined,
          subject: a.subject_json ? safeJson(a.subject_json, undefined) : undefined,
          storePoId: a.store_po_id ? String(a.store_po_id) : undefined,
          status: String(a.status || 'pending') as Approval['status'],
          due: String(a.due_date || ''),
          priority: String(a.priority || 'medium') as Approval['priority'],
          details: safeJson(a.details_json, []),
          priceCheck: a.price_check_json ? safeJson(a.price_check_json, undefined) : undefined,
          checklist: a.checklist_json ? safeJson(a.checklist_json, undefined) : undefined,
          related: safeJson(a.related_json, []),
          decidedAt: a.decided_at ? String(a.decided_at) : undefined,
          decidedById: a.decided_by_id ? String(a.decided_by_id) : undefined,
          decisionNote: a.decision_note ? String(a.decision_note) : undefined,
          createdAt: String(a.created_at || new Date().toISOString()),
        }))
      }

      if (Array.isArray(data.dailyReports)) {
        db.dprs = data.dailyReports.map((d): DailyProgressReport => ({
          id: String(d.id),
          code: String(d.code || ''),
          projectId: String(d.project_id || ''),
          towerId: d.tower_id ? String(d.tower_id) : undefined,
          location: String(d.location || ''),
          date: String(d.report_date || ''),
          workCompleted: String(d.work_completed || ''),
          quantities: String(d.quantities || ''),
          workforce: Number(d.workforce || 0),
          equipment: String(d.equipment || ''),
          blockers: String(d.blockers || ''),
          safety: String(d.safety || ''),
          photos: safeJson(d.photos_json, []),
          crews: d.crews_json ? safeJson(d.crews_json, undefined) : undefined,
          progressUpdates: d.progress_updates_json ? safeJson(d.progress_updates_json, undefined) : undefined,
          status: String(d.status || 'submitted') as DailyProgressReport['status'],
          createdById: String(d.created_by_id || ''),
          submittedAt: d.submitted_at ? String(d.submitted_at) : undefined,
          reviewedById: d.reviewed_by_id ? String(d.reviewed_by_id) : undefined,
          reviewedAt: d.reviewed_at ? String(d.reviewed_at) : undefined,
          reviewNote: d.review_note ? String(d.review_note) : undefined,
        }))
      }

      if (Array.isArray(data.siteUpdates)) {
        db.siteUpdates = data.siteUpdates.map((su): SiteUpdate => {
          const payload = safeJson<Record<string, unknown>>(su.payload_json, {})
          return {
            id: String(su.id),
            code: String(su.code || ''),
            type: String(su.type || 'progress') as SiteUpdate['type'],
            title: String(su.title || ''),
            note: String(su.note || ''),
            projectId: String(su.project_id || ''),
            towerId: su.tower_id ? String(su.tower_id) : undefined,
            workPackageId: su.work_package_id ? String(su.work_package_id) : undefined,
            byId: String(su.by_id || ''),
            at: String(su.at || ''),
            progress: payload.progress as SiteUpdate['progress'],
            trades: payload.trades as SiteUpdate['trades'],
            total: typeof payload.total === 'number' ? payload.total : undefined,
            photos: payload.photos as SiteUpdate['photos'],
          }
        })
      }

      if (Array.isArray(data.boqItems)) {
        db.boq = data.boqItems.map((b): BOQItem => ({
          id: String(b.id),
          projectId: String(b.project_id),
          code: String(b.code || ''),
          name: String(b.name || ''),
          group: String(b.item_group || 'General'),
          unit: String(b.unit || 'nos'),
          boqQty: Number(b.boq_qty || 0),
          rate: Number(b.rate || 0),
          perUnit: b.per_unit_json ? safeJson(b.per_unit_json, undefined) : undefined,
          stageIds: b.stage_ids_json ? safeJson(b.stage_ids_json, undefined) : undefined,
          carried: safeJson(b.carried_json, { ordered: 0, received: 0, issued: 0 }),
          wastagePct: b.wastage_pct != null ? Number(b.wastage_pct) : undefined,
        }))
      }

      if (Array.isArray(data.materialStock)) {
        db.stock = data.materialStock.map((s): MaterialStock => ({
          id: String(s.id),
          projectId: String(s.project_id),
          towerId: s.tower_id ? String(s.tower_id) : undefined,
          workPackageId: s.work_package_id ? String(s.work_package_id) : undefined,
          material: String(s.material || ''),
          spec: String(s.spec || ''),
          unit: String(s.unit || ''),
          onHand: Number(s.on_hand || 0),
          dailyBurn: Number(s.daily_burn || 0),
        }))
      }

      if (Array.isArray(data.storeRequests)) {
        db.storeRequests = data.storeRequests.map((sr): StoreRequest => ({
          id: String(sr.id),
          code: String(sr.code || ''),
          projectId: String(sr.project_id),
          itemId: String(sr.item_id),
          qty: Number(sr.qty || 0),
          unitId: sr.unit_id ? String(sr.unit_id) : undefined,
          stageId: sr.stage_id ? String(sr.stage_id) : undefined,
          zoneId: sr.zone_id ? String(sr.zone_id) : undefined,
          requestedById: String(sr.requested_by_id || ''),
          requestedAt: String(sr.requested_at || ''),
          neededBy: String(sr.needed_by || ''),
          note: sr.note ? String(sr.note) : undefined,
          status: String(sr.status || 'open') as StoreRequest['status'],
          issuedQty: Number(sr.issued_qty || 0),
          rejectNote: sr.reject_note ? String(sr.reject_note) : undefined,
        }))
      }

      if (Array.isArray(data.issueNotes)) {
        db.issueNotes = data.issueNotes.map((n): IssueNote => ({
          id: String(n.id),
          code: String(n.code || ''),
          projectId: String(n.project_id),
          requestId: n.request_id ? String(n.request_id) : undefined,
          itemId: String(n.item_id),
          qty: Number(n.qty || 0),
          unitId: n.unit_id ? String(n.unit_id) : undefined,
          stageId: n.stage_id ? String(n.stage_id) : undefined,
          contractorId: n.contractor_id ? String(n.contractor_id) : undefined,
          engineerId: n.engineer_id ? String(n.engineer_id) : undefined,
          issuedById: String(n.issued_by_id || ''),
          takenBy: String(n.taken_by || 'Site'),
          at: String(n.at || ''),
        }))
      }

      if (Array.isArray(data.materialUses)) {
        db.materialUses = data.materialUses.map((u): MaterialUse => ({
          id: String(u.id),
          code: String(u.code || ''),
          projectId: String(u.project_id),
          itemId: String(u.item_id),
          unitId: String(u.unit_id),
          stageId: u.stage_id ? String(u.stage_id) : undefined,
          engineerId: String(u.engineer_id || ''),
          used: Number(u.used_qty || 0),
          rework: Number(u.rework_qty || 0),
          wasted: Number(u.wasted_qty || 0),
          returned: Number(u.returned_qty || 0),
          moved: Number(u.moved_qty || 0),
          movedToUnitId: u.moved_to_unit_id ? String(u.moved_to_unit_id) : undefined,
          reworkInspectionId: u.rework_inspection_id ? String(u.rework_inspection_id) : undefined,
          returnId: u.return_id ? String(u.return_id) : undefined,
          note: u.note ? String(u.note) : undefined,
          at: String(u.at || ''),
        }))
      }

      if (Array.isArray(data.materialReturns)) {
        db.materialReturns = data.materialReturns.map((r): MaterialReturn => ({
          id: String(r.id),
          code: String(r.code || ''),
          projectId: String(r.project_id),
          itemId: String(r.item_id),
          unitId: r.unit_id ? String(r.unit_id) : undefined,
          linkedTaskId: r.linked_task_id ? String(r.linked_task_id) : undefined,
          linkedIssueId: r.linked_issue_id ? String(r.linked_issue_id) : undefined,
          engineerId: String(r.engineer_id || ''),
          qty: Number(r.qty || 0),
          reason: r.reason ? String(r.reason) : undefined,
          conditionNote: r.condition_note ? String(r.condition_note) : undefined,
          status: (r.status === 'received' ? 'received' : 'pending') as MaterialReturn['status'],
          receivedQty: r.received_qty != null ? Number(r.received_qty) : undefined,
          receivedById: r.received_by_id ? String(r.received_by_id) : undefined,
          receivedAt: r.received_at ? String(r.received_at) : undefined,
          at: String(r.at || ''),
        }))
      }

      if (Array.isArray(data.materialPasses)) {
        db.materialPasses = data.materialPasses.map((r): MaterialPass => ({
          id: String(r.id),
          passCode: String(r.pass_code || ''),
          projectId: String(r.project_id || ''),
          unitId: r.unit_id ? String(r.unit_id) : undefined,
          zoneId: r.zone_id ? String(r.zone_id) : undefined,
          passType: String(r.pass_type || 'need_pass') as MaterialPass['passType'],
          title: String(r.title || ''),
          description: String(r.description || ''),
          urgency: String(r.urgency || 'normal') as MaterialPass['urgency'],
          status: String(r.status || 'pending_approval') as MaterialPass['status'],
          linkedDelayIssueId: r.linked_delay_issue_id ? String(r.linked_delay_issue_id) : undefined,
          linkedStoreRequestId: r.linked_store_request_id ? String(r.linked_store_request_id) : undefined,
          items: safeJson(r.items_json, []),
          requestedById: String(r.requested_by_id || ''),
          approvedById: r.approved_by_id ? String(r.approved_by_id) : undefined,
          issuedById: r.issued_by_id ? String(r.issued_by_id) : undefined,
          neededBy: String(r.needed_by || ''),
          takenByName: String(r.taken_by_name || ''),
          takenByPhone: r.taken_by_phone ? String(r.taken_by_phone) : undefined,
          vehicleNumber: r.vehicle_number ? String(r.vehicle_number) : undefined,
          securityGateNote: r.security_gate_note ? String(r.security_gate_note) : undefined,
          voidReason: r.void_reason ? String(r.void_reason) : undefined,
          issuedAt: r.issued_at ? String(r.issued_at) : undefined,
          gateVerifiedAt: r.gate_verified_at ? String(r.gate_verified_at) : undefined,
          createdAt: String(r.created_at || new Date().toISOString()),
        }))
      }

      if (Array.isArray(data.indents)) {
        db.indents = data.indents.map((ind): Indent => ({
          id: String(ind.id),
          code: String(ind.code || ''),
          projectId: String(ind.project_id),
          itemId: String(ind.item_id),
          qty: Number(ind.qty || 0),
          raisedById: String(ind.raised_by_id || ''),
          raisedAt: String(ind.raised_at || ''),
          neededBy: String(ind.needed_by || ''),
          reason: String(ind.reason || ''),
          status: (ind.status === 'ordered' || ind.status === 'rejected' ? ind.status : 'pending') as Indent['status'],
          poId: ind.po_id ? String(ind.po_id) : undefined,
        }))
      }

      if (Array.isArray(data.materialRequests)) {
        db.materialRequests = data.materialRequests.map((mr): MaterialRequest => ({
          id: String(mr.id),
          code: String(mr.code || ''),
          projectId: String(mr.project_id),
          towerId: mr.tower_id ? String(mr.tower_id) : undefined,
          workPackageId: mr.work_package_id ? String(mr.work_package_id) : undefined,
          material: String(mr.material || ''),
          spec: String(mr.spec || ''),
          qty: Number(mr.qty || 0),
          unit: String(mr.unit || ''),
          requiredBy: String(mr.required_by || ''),
          urgency: String(mr.urgency || 'normal') as MaterialRequest['urgency'],
          reason: String(mr.reason || ''),
          stage: String(mr.stage || 'pm_review') as MaterialRequest['stage'],
          createdById: String(mr.created_by_id || ''),
          procurementId: String(mr.procurement_id || ''),
          vendorId: mr.vendor_id ? String(mr.vendor_id) : undefined,
          expectedDelivery: mr.expected_delivery ? String(mr.expected_delivery) : undefined,
          poIds: safeJson(mr.po_ids_json, []),
          deliveryIds: safeJson(mr.delivery_ids_json, []),
          receivedQty: Number(mr.received_qty || 0),
          stageTimes: safeJson(mr.stage_times_json, {}),
          related: safeJson(mr.related_json, []),
          source: mr.source_json ? safeJson(mr.source_json, undefined) : undefined,
          createdAt: String(mr.created_at || new Date().toISOString()),
        }))
      }

      if (Array.isArray(data.purchaseOrders)) {
        const projectPOs: PurchaseOrder[] = []
        const storePOs: StorePO[] = []
        for (const po of data.purchaseOrders) {
          if (String(po.po_scope) === 'store') {
            storePOs.push({
              id: String(po.id),
              code: String(po.code || ''),
              projectId: String(po.project_id),
              vendorId: String(po.vendor_id),
              lines: safeJson(po.lines_json, []),
              indentIds: safeJson(po.indent_ids_json, []),
              createdById: String(po.created_by_id || ''),
              createdAt: String(po.created_at || ''),
              deliveryBy: String(po.delivery_date || ''),
              status: String(po.status || 'pending') as StorePO['status'],
              approvalId: po.approval_id ? String(po.approval_id) : undefined,
              decidedById: po.decided_by_id ? String(po.decided_by_id) : undefined,
              decidedAt: po.decided_at ? String(po.decided_at) : undefined,
            })
          } else {
            projectPOs.push({
              id: String(po.id),
              code: String(po.code || ''),
              vendorId: String(po.vendor_id),
              projectId: String(po.project_id),
              towerId: po.tower_id ? String(po.tower_id) : undefined,
              lines: safeJson(po.lines_json, []),
              total: typeof po.total_inr === 'number' ? po.total_inr : undefined,
              status: String(po.status || 'pending') as PurchaseOrder['status'],
              deliveryDate: String(po.delivery_date || ''),
              mrIds: safeJson(po.mr_ids_json, []),
              deliveryIds: safeJson(po.delivery_ids_json, []),
              createdById: String(po.created_by_id || ''),
              createdAt: String(po.created_at || ''),
            })
          }
        }
        db.purchaseOrders = projectPOs
        db.storePOs = storePOs
      }

      if (Array.isArray(data.deliveries)) {
        db.deliveries = data.deliveries.map((d): Delivery => ({
          id: String(d.id),
          code: String(d.code || ''),
          projectId: String(d.project_id),
          towerId: d.tower_id ? String(d.tower_id) : undefined,
          poId: d.po_id ? String(d.po_id) : undefined,
          mrId: d.mr_id ? String(d.mr_id) : undefined,
          vendorId: String(d.vendor_id || ''),
          material: String(d.material || ''),
          qty: Number(d.qty || 0),
          unit: String(d.unit || ''),
          receivedQty: Number(d.received_qty || 0),
          expected: String(d.expected_date || ''),
          originalExpected: String(d.original_expected || d.expected_date || ''),
          status: String(d.status || 'expected') as Delivery['status'],
          note: d.note ? String(d.note) : undefined,
          loggedById: d.logged_by_id ? String(d.logged_by_id) : undefined,
          loggedAt: d.logged_at ? String(d.logged_at) : undefined,
        }))
      }

      if (Array.isArray(data.goodsReceipts)) {
        db.grns = data.goodsReceipts.map((g): GoodsReceipt => ({
          id: String(g.id),
          code: String(g.code || ''),
          projectId: String(g.project_id),
          poId: String(g.po_id),
          lines: safeJson(g.lines_json, []),
          challan: String(g.challan || ''),
          vehicle: g.vehicle ? String(g.vehicle) : undefined,
          note: g.note ? String(g.note) : undefined,
          receivedById: String(g.received_by_id || ''),
          at: String(g.at || ''),
        }))
      }

      if (Array.isArray(data.reconciliations)) {
        db.reconciliations = data.reconciliations.map((rec): Reconciliation => ({
          id: String(rec.id),
          code: String(rec.code || ''),
          projectId: String(rec.project_id),
          contractorId: String(rec.contractor_id),
          asOf: String(rec.as_of || ''),
          preparedById: String(rec.prepared_by_id || ''),
          preparedAt: String(rec.prepared_at || ''),
          lines: safeJson(rec.lines_json, []),
          status: String(rec.status || 'draft') as Reconciliation['status'],
          note: rec.note ? String(rec.note) : undefined,
          history: safeJson(rec.history_json, []),
        }))
      }

      if (Array.isArray(data.invoices)) {
        db.invoices = data.invoices.map((r): Invoice => ({
          id: String(r.id),
          invoiceCode: String(r.invoice_code || ''),
          projectId: String(r.project_id || ''),
          orgId: String(r.org_id || ''),
          poId: r.po_id ? String(r.po_id) : undefined,
          reconciliationId: r.reconciliation_id ? String(r.reconciliation_id) : undefined,
          invoiceType: String(r.invoice_type || 'ra_bill') as Invoice['invoiceType'],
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
          status: String(r.status || 'submitted') as Invoice['status'],
          submittedById: String(r.submitted_by_id || ''),
          verifiedById: r.verified_by_id ? String(r.verified_by_id) : undefined,
          approvedById: r.approved_by_id ? String(r.approved_by_id) : undefined,
          decisionNote: r.decision_note ? String(r.decision_note) : undefined,
          paidAt: r.paid_at ? String(r.paid_at) : undefined,
          createdAt: String(r.created_at || new Date().toISOString()),
        }))
      }

      if (Array.isArray(data.weekPlans)) {
        db.weekPlans = data.weekPlans.map((wp): WeekPlan => ({
          id: String(wp.id),
          projectId: String(wp.project_id),
          engineerId: String(wp.engineer_id),
          weekOf: String(wp.week_of || ''),
          postedAt: String(wp.posted_at || ''),
          lines: safeJson(wp.lines_json, []),
        }))
      }

      if (Array.isArray(data.headcounts)) {
        db.headcounts = data.headcounts.map((hc): Headcount => ({
          id: String(hc.id),
          projectId: String(hc.project_id),
          engineerId: String(hc.engineer_id),
          date: String(hc.count_date || ''),
          contractors: safeJson(hc.contractors_json, []),
          note: hc.note ? String(hc.note) : undefined,
          at: String(hc.logged_at || ''),
        }))
      }

      if (Array.isArray(data.safetyInspections)) {
        db.safetyInspections = data.safetyInspections.map((s): SafetyInspection => ({
          id: String(s.id),
          code: String(s.code || ''),
          projectId: String(s.project_id),
          unitId: s.unit_id ? String(s.unit_id) : undefined,
          kind: String(s.kind || 'inspection') as SafetyInspection['kind'],
          title: String(s.title || ''),
          location: String(s.location || ''),
          status: String(s.status || 'open') as SafetyInspection['status'],
          severity: String(s.severity || 'medium') as SafetyInspection['severity'],
          permitType: s.permit_type ? String(s.permit_type) : undefined,
          permitValidUntil: s.permit_valid_until ? String(s.permit_valid_until) : undefined,
          attendeesCount: Number(s.attendees_count || 0),
          checklist: safeJson(s.checklist_json, []),
          notes: String(s.notes || ''),
          photos: safeJson(s.photos_json, []),
          conductedById: String(s.conducted_by_id || ''),
          assignedToId: s.assigned_to_id ? String(s.assigned_to_id) : undefined,
          linkedIssueId: s.linked_issue_id ? String(s.linked_issue_id) : undefined,
          linkedNcrId: s.linked_ncr_id ? String(s.linked_ncr_id) : undefined,
          createdAt: String(s.created_at || new Date().toISOString()),
          updatedAt: s.updated_at ? String(s.updated_at) : undefined,
        }))
      }

      if (Array.isArray(data.attachments)) {
        const media: MediaAttachment[] = []
        const docs: OrbitDocument[] = []
        const validDocCats = new Set(['Drawing', 'Cost list', 'Site report', 'Order', 'Contract', 'Question attachment', 'Photo', 'Other'])
        for (const r of data.attachments) {
          if (r.is_public === 1) continue
          const id = String(r.id)
          const url = mediaUrlForRow(r)
          const mediaType = String(r.media_type || 'document') as MediaAttachment['mediaType']
          media.push({
            id,
            projectId: r.project_id ? String(r.project_id) : undefined,
            entityKind: String(r.entity_kind || 'document') as MediaAttachment['entityKind'],
            entityId: String(r.entity_id || ''),
            mediaType,
            category: String(r.category || 'Photo'),
            title: String(r.title || r.file_name || 'Attachment'),
            description: String(r.description || ''),
            fileName: String(r.file_name || ''),
            url,
            thumbUrl: mediaType === 'image' ? url : undefined,
            mimeType: String(r.mime_type || 'application/octet-stream'),
            sizeBytes: Number(r.size_bytes || 0),
            durationSec: r.duration_sec != null ? Number(r.duration_sec) : undefined,
            isFinancial: r.is_financial === 1,
            uploadedById: String(r.uploaded_by_id || 'u-arvind'),
            createdAt: String(r.created_at || new Date().toISOString()),
          })
          if (r.project_id && (String(r.entity_kind) === 'document' || mediaType === 'document' || validDocCats.has(String(r.category)))) {
            const cat = validDocCats.has(String(r.category)) ? (String(r.category) as OrbitDocument['category']) : 'Other'
            docs.push({
              id,
              name: String(r.title || r.file_name || 'File'),
              category: cat,
              projectId: String(r.project_id),
              revision: r.revision ? String(r.revision) : undefined,
              uploadedById: String(r.uploaded_by_id || 'u-arvind'),
              at: String(r.created_at || new Date().toISOString()),
              size: Number(r.size_bytes || 0),
              financial: r.is_financial === 1,
              summary: r.description ? String(r.description) : undefined,
              thumb: mediaType === 'image' ? url : undefined,
            })
          }
        }
        db.mediaAttachments = media
        db.documents = docs
      }

      if (Array.isArray(data.reportSnapshots)) {
        db.reportSnapshots = data.reportSnapshots.map((rs): ReportSnapshot => ({
          id: String(rs.id),
          projectId: String(rs.project_id),
          byId: String(rs.by_id || 'u-arvind'),
          metrics: safeJson(rs.metrics_json, { progress: 0, likelyFinish: '', delay: 0, sold: 0, stopped: 0, decisions: 0, safeDays: 0 }),
          at: String(rs.created_at || ''),
        }))
      }

      if (Array.isArray(data.realxImports)) {
        db.realxImports = data.realxImports.map((ri) => ({
          projectId: String(ri.project_id),
          at: String(ri.at || ''),
          byId: String(ri.by_id || 'u-naresh'),
          file: String(ri.file_name || 'RealX.csv'),
          rows: Number(ri.row_count || 0),
        }))
      }

      if (Array.isArray(data.activityLogs)) {
        db.activity = data.activityLogs.map((a): Activity => ({
          id: String(a.id),
          projectId: a.project_id ? String(a.project_id) : undefined,
          actorId: String(a.actor_id || 'u-arvind'),
          text: String(a.action || '').replace('.', ' '),
          at: String(a.created_at || ''),
        }))
      }

      if (Array.isArray(data.comments)) {
        db.comments = data.comments.map((r): Comment => ({
          id: String(r.id),
          ref: { kind: String(r.entity_kind || 'task') as Comment['ref']['kind'], id: String(r.entity_id || '') },
          authorId: String(r.author_id || ''),
          body: String(r.body || ''),
          at: String(r.created_at || new Date().toISOString()),
        }))
      }

      if (Array.isArray(data.conversations)) {
        db.conversations = data.conversations.map((r): Conversation => ({
          id: String(r.id),
          kind: String(r.kind || 'channel') as Conversation['kind'],
          name: String(r.name || ''),
          topic: r.topic ? String(r.topic) : undefined,
          projectId: r.project_id ? String(r.project_id) : undefined,
          group: (r.group_label ? String(r.group_label) : undefined) as Conversation['group'],
          memberIds: Array.isArray(r.memberIds) ? r.memberIds.map(String) : [],
          createdById: String(r.created_by_id || ''),
          createdAt: String(r.created_at || new Date().toISOString()),
        }))
      }

      if (Array.isArray(data.messages)) {
        db.messages = data.messages.map((r): Message => ({
          id: String(r.id),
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
        }))
      }

      if (Array.isArray(data.notifications)) {
        db.notifications = data.notifications.map((n): OrbitNotification => ({
          id: String(n.id),
          userId: String(n.user_id),
          kind: (String(n.kind || 'assignment') as OrbitNotification['kind']),
          title: String(n.title || ''),
          body: String(n.body || ''),
          ref: n.entity_kind && n.entity_id ? { kind: String(n.entity_kind) as NonNullable<OrbitNotification['ref']>['kind'], id: String(n.entity_id) } : undefined,
          conversationId: n.conversation_id ? String(n.conversation_id) : undefined,
          projectId: n.project_id ? String(n.project_id) : undefined,
          at: String(n.created_at || ''),
          read: n.is_read === 1,
        }))
      }

      if (data.syncVersion) {
        lastSyncedVersion = String(data.syncVersion)
      }
      state.hydrated = true
    })
    return true
  } catch {
    useOrbit.getState().setHydrated(true)
    return false
  }
}
