import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { seedVillaConversations, seedVillaMessages } from '@/data/villa-chats'
import { immer } from 'zustand/middleware/immer'
import { addDays, nowISO, rollForward, todayIST } from '@/data/clock'
import { createEmptyDB } from '@/data/empty'
import { createSeed } from '@/data/seed'
import { PERSONA_USER } from '@/data/users'
import { env } from '@/services/env'
import type {
  Approval, ApprovalStatus, ApprovalType, AskTurn, Attachment, Conversation, DailyProgressReport, DB, Delivery,
  DeliveryStatus, DocumentCategory, Escalation, ID, Invoice, Issue, IssueStatus, MaterialPass, MaterialRequest,
  MediaAttachment, Message, MessageSource, NCR, NotificationKind, OrbitDocument, Organisation, OrgType, PersonaId,
  POLine, Priority, PurchaseOrder, RecordKind, RecordRef, RFI, RoleKey, SiteUpdate, Task, TaskStatus, User,
} from '@/types'
import { EXEC_APPROVAL_LIMIT } from '@/utils/permissions'
import { daysBetween, fmtDate, inr, num } from '@/utils/format'
import { MR_STAGE_LABEL } from '@/utils/work-items'
import { statusFromPlan } from '@/utils/project'
import { syncStorePO } from './stores'
import { createOrbitStorage, storageStatus } from '@/platform/storage'
import { syncMutation } from '@/services/backendSync'

const STORAGE_KEY = 'orbit-prod-state-v1'

export { storageStatus }

const safeStorage = createJSONStorage(() => createOrbitStorage())

// ── Draft helpers ────────────────────────────────────────────────

function nextId(db: DB, prefix: string): ID {
  db.counters.ID = (db.counters.ID ?? 0) + 1
  return `${prefix}-n${db.counters.ID}`
}

function nextCode(db: DB, series: string): string {
  db.counters[series] = (db.counters[series] ?? 0) + 1
  return `${series}-${db.counters[series]}`
}

function log(db: DB, ref: RecordRef | undefined, projectId: ID | undefined, actorId: ID, text: string) {
  db.activity.unshift({ id: nextId(db, 'ac'), ref, projectId, actorId, text, at: nowISO() })
}

function notify(
  db: DB,
  actorId: ID,
  userId: ID,
  kind: NotificationKind,
  title: string,
  body: string,
  ref?: RecordRef,
  projectId?: ID,
  conversationId?: ID,
) {
  if (userId === actorId) return
  db.notifications.unshift({ id: nextId(db, 'n'), userId, kind, title, body, ref, projectId, conversationId, at: nowISO(), read: false })
}

function userName(db: DB, id: ID) {
  return db.users.find((u) => u.id === id)?.name ?? 'Someone'
}

function pmOf(db: DB, projectId: ID): ID {
  return db.projects.find((p) => p.id === projectId)?.pmId ?? 'u-arvind'
}

function sameRef(a: RecordRef, b: RecordRef) {
  return a.kind === b.kind && a.id === b.id
}

/** Tasks and issues waiting on `ref` are free to continue */
function releaseBlocked(db: DB, ref: RecordRef, actorId: ID, reason: string) {
  const wps = new Set<ID>()
  for (const t of db.tasks) {
    if (t.status !== 'blocked' || !t.blockedBy?.some((b) => sameRef(b, ref))) continue
    t.status = 'todo'
    t.blockedBy = undefined
    t.blockedReason = undefined
    log(db, { kind: 'task', id: t.id }, t.projectId, actorId, `started this task again: ${reason}`)
    notify(db, actorId, t.assigneeId, 'assignment', 'Task can start again', t.title, { kind: 'task', id: t.id }, t.projectId)
    if (t.workPackageId) wps.add(t.workPackageId)
  }
  for (const i of db.issues) {
    if (i.status === 'blocked' && i.related.some((r) => sameRef(r, ref))) {
      i.status = 'resolved'
      i.resolvedAt = nowISO()
      log(db, { kind: 'issue', id: i.id }, i.projectId, actorId, `fixed this problem: ${reason}`)
      if (i.workPackageId) wps.add(i.workPackageId)
    }
  }
  wps.forEach((id) => refreshPackage(db, id))
}

/** A package stops being blocked once nothing in it is */
function refreshPackage(db: DB, wpId: ID) {
  const wp = db.workPackages.find((w) => w.id === wpId)
  if (!wp) return
  const stuck =
    db.tasks.some((t) => t.workPackageId === wpId && t.status === 'blocked') ||
    db.issues.some((i) => i.workPackageId === wpId && i.status === 'blocked')
  if (stuck) wp.status = 'blocked'
  else if (wp.status === 'blocked') wp.status = 'on_track'
}

function setMRStage(db: DB, mr: MaterialRequest, stage: MaterialRequest['stage'], actorId: ID, text: string) {
  mr.stage = stage
  mr.stageTimes[stage] = nowISO()
  log(db, { kind: 'material_request', id: mr.id }, mr.projectId, actorId, text)
}

/** 20 bags to a tonne of cement */
function toStockUnit(qty: number, from: string, to: string) {
  if (from === to) return qty
  if (from === 'tons' && to === 'bags') return qty * 20
  if (from === 'bags' && to === 'tons') return qty / 20
  return qty
}

function postSystem(db: DB, source: MessageSource, senderId: ID, body: string, ref: RecordRef) {
  db.messages.push({
    id: nextId(db, 'm'), conversationId: source.conversationId, senderId, body, at: nowISO(),
    replyToId: source.messageId, attachments: [], mentions: [], readBy: [senderId], links: [ref], system: true,
  })
}

function latestReceipt(db: DB, mr: MaterialRequest) {
  return db.deliveries.filter((d) => mr.deliveryIds.includes(d.id)).reduce((sum, d) => sum + d.receivedQty, 0)
}

// ── Inputs ───────────────────────────────────────────────────────

export interface TaskInput {
  title: string
  description: string
  projectId: ID
  towerId?: ID
  workPackageId?: ID
  assigneeId: ID
  due: string
  priority: Priority
  related?: RecordRef[]
  source?: MessageSource
}

export interface IssueInput {
  title: string
  category: Issue['category']
  description: string
  projectId: ID
  towerId?: ID
  workPackageId?: ID
  location: string
  priority: Priority
  ownerId: ID
  due: string
  attachments?: Attachment[]
  source?: MessageSource
}

export interface RFIInput {
  subject: string
  question: string
  projectId: ID
  towerId?: ID
  workPackageId?: ID
  drawingRef: string
  sentToId: ID
  responseBy: string
  priority: Priority
  attachments?: Attachment[]
  source?: MessageSource
}

export interface MRInput {
  projectId: ID
  towerId?: ID
  workPackageId?: ID
  material: string
  spec: string
  qty: number
  unit: string
  requiredBy: string
  urgency: MaterialRequest['urgency']
  reason: string
  attachments?: Attachment[]
  source?: MessageSource
}

export interface POInput {
  vendorId: ID
  projectId: ID
  towerId?: ID
  lines: POLine[]
  deliveryDate: string
  mrIds: ID[]
}

export type DPRInput = Omit<DailyProgressReport, 'id' | 'code' | 'status' | 'createdById' | 'submittedAt' | 'reviewedById' | 'reviewedAt' | 'reviewNote'>

export interface DeliveryLogInput {
  status: DeliveryStatus
  receivedQty?: number
  expected?: string
  note?: string
}

// ── Store ────────────────────────────────────────────────────────

const DEFAULT_SELECTION: Record<PersonaId, string> = {
  executive: 'all',
  project_lead: 'all',
  project_manager: 'p-meadows',
  site_engineer: 'p-meadows',
  qc: 'p-meadows',
  safety: 'p-meadows',
  stores: 'p-meadows',
}

interface OrbitState {
  db: DB
  hydrated: boolean
  persona: PersonaId
  activeUserId: ID | null
  projectByPersona: Record<PersonaId, string>
  seedDate: string

  setHydrated: (v: boolean) => void
  switchPersona: (p: PersonaId) => void
  setActiveUserId: (id: ID | null) => void
  setProject: (id: string) => void
  resetStore: () => void

  createUser: (input: { name: string; phoneE164: string; title: string; role: RoleKey; department: string; orgId?: ID; unitsLabel?: string; projectIds: ID[]; towerIds?: ID[]; isDemoAccount: boolean }) => User
  updateUser: (id: ID, patch: Partial<User>) => void
  deleteUser: (id: ID) => void
  createOrg: (input: { type: OrgType; name: string; discipline: string; contactName: string; phone: string }) => Organisation
  updateOrg: (id: ID, patch: Partial<Organisation>) => void
  deleteOrg: (id: ID) => void

  createTask: (input: TaskInput) => Task
  updateTask: (id: ID, patch: Partial<Pick<Task, 'status' | 'assigneeId' | 'due' | 'priority' | 'title' | 'description'>>) => void
  deleteTask: (id: ID) => void
  completeTask: (id: ID) => void

  addComment: (ref: RecordRef, projectId: ID, body: string) => void
  addDocument: (input: { name: string; size: number; category: DocumentCategory; projectId: ID; towerId?: ID; ref?: RecordRef; summary?: string; thumb?: string; financial?: boolean }) => OrbitDocument

  createIssue: (input: IssueInput & { isDelayIssue?: boolean; delayCause?: Issue['delayCause']; delayDays?: number; unitId?: ID }) => Issue
  editIssue: (id: ID, patch: Partial<Pick<Issue, 'title' | 'description' | 'category' | 'location' | 'priority' | 'ownerId' | 'due' | 'isDelayIssue' | 'delayCause' | 'delayDays' | 'linkedPassId'>>) => void
  deleteIssue: (id: ID) => void
  setIssueStatus: (id: ID, status: IssueStatus) => void
  reassignIssue: (id: ID, ownerId: ID) => void
  setIssueDue: (id: ID, due: string) => void
  escalateIssue: (id: ID, note: string) => void

  createRFI: (input: RFIInput) => RFI
  editRFI: (id: ID, patch: Partial<Pick<RFI, 'subject' | 'question' | 'drawingRef' | 'responseBy' | 'priority'>>) => void
  deleteRFI: (id: ID) => void
  respondRFI: (id: ID, body: string) => void
  closeRFI: (id: ID) => void
  escalateRFI: (id: ID, note: string, toId?: ID) => void
  remindRFI: (id: ID) => void

  createNCR: (input: Omit<NCR, 'id' | 'ncrCode' | 'status' | 'reworkRound' | 'raisedById' | 'createdAt'>) => NCR
  updateNCR: (id: ID, patch: Partial<NCR>) => void
  deleteNCR: (id: ID) => void

  createMaterialPass: (input: Omit<MaterialPass, 'id' | 'passCode' | 'status' | 'requestedById' | 'createdAt'>) => MaterialPass
  updateMaterialPass: (id: ID, patch: Partial<MaterialPass>) => void
  voidMaterialPass: (id: ID, voidReason?: string) => void
  deleteMaterialPass: (id: ID, voidReason?: string) => void

  createInvoice: (input: Omit<Invoice, 'id' | 'invoiceCode' | 'subtotalInr' | 'netPayableInr' | 'submittedById' | 'createdAt'>) => Invoice
  updateInvoice: (id: ID, patch: Partial<Invoice>) => void
  deleteInvoice: (id: ID) => void

  addMediaAttachment: (input: Omit<MediaAttachment, 'id' | 'uploadedById' | 'createdAt'>) => MediaAttachment
  updateMediaAttachment: (id: ID, patch: Partial<Pick<MediaAttachment, 'title' | 'description' | 'category' | 'marks'>>) => void
  deleteMediaAttachment: (id: ID) => void

  editMessage: (id: ID, body: string) => void
  deleteMessage: (id: ID) => void
  reconcileMessageId: (localId: ID, serverId: ID) => void
  deleteDPR: (id: ID) => void

  createMR: (input: MRInput) => MaterialRequest
  assignVendor: (mrId: ID, vendorId: ID, expected: string) => void
  procurementAccept: (mrId: ID) => void

  createPO: (input: POInput) => PurchaseOrder
  logDelivery: (id: ID, input: DeliveryLogInput) => void

  decideApproval: (id: ID, decision: Exclude<ApprovalStatus, 'pending'>, note: string) => void
  toggleCheck: (approvalId: ID, checkId: ID) => void

  saveDPR: (input: DPRInput, draftId?: ID) => DailyProgressReport
  submitDPR: (input: DPRInput, draftId?: ID) => DailyProgressReport
  reviewDPR: (id: ID, note: string) => void
  requestDPRs: (projectIds: ID[]) => void

  logProgress: (input: { projectId: ID; towerId?: ID; workPackageId: ID; progress: number; note: string }) => SiteUpdate
  reassignWorkers: (input: { fromId: ID; toId: ID; workers: number; note: string }) => void

  markInsightHandled: (id: string) => void

  sendMessage: (input: { conversationId: ID; body: string; replyToId?: ID; attachments?: Attachment[]; links?: RecordRef[] }) => Message
  markConversationRead: (id: ID) => void
  createConversation: (input: { kind: Conversation['kind']; name: string; topic?: string; projectId?: ID; memberIds: ID[] }) => Conversation

  markNotificationRead: (id: ID) => void
  markAllNotificationsRead: () => void

  addAskTurn: (turn: AskTurn) => void
  markAskActionDone: (turnId: ID, actionId: string, doneLabel: string, doneRef?: RecordRef) => void
  clearAsk: () => void

  /** Unit-by-stage building and QC; the rules live in store/build.ts */
  buildAct: <R>(fn: (db: DB, actor: ID) => R) => R
}

export const useOrbit = create<OrbitState>()(
  persist(
    immer((set, get) => {
      const me = () => get().activeUserId || PERSONA_USER[get().persona]

      return {
        db: env.dataMode === 'api' ? createEmptyDB() : createSeed(),
        hydrated: env.dataMode !== 'api',
        persona: 'executive',
        activeUserId: null,
        projectByPersona: { ...DEFAULT_SELECTION },
        seedDate: todayIST(),

        setHydrated: (v) => set((s) => { s.hydrated = v }),
        switchPersona: (p) => set((s) => { s.persona = p; s.activeUserId = PERSONA_USER[p] }),
        setActiveUserId: (id) => set((s) => { s.activeUserId = id }),
        setProject: (id) => set((s) => { s.projectByPersona[s.persona] = id }),
        resetStore: () =>
          set((s) => {
            s.db = env.dataMode === 'api' ? createEmptyDB() : createSeed()
            s.hydrated = env.dataMode !== 'api'
            s.projectByPersona = { ...DEFAULT_SELECTION }
            s.seedDate = todayIST()
          }),

        createUser: (input) => {
          const actor = me()
          let created!: User
          set((s) => {
            const parts = input.name.trim().split(/\s+/).filter(Boolean)
            const initials = parts.length >= 2 ? `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase() : input.name.slice(0, 2).toUpperCase()
            const user: User = {
              id: nextId(s.db, 'u'),
              name: input.name.trim(),
              initials,
              title: input.title.trim(),
              role: input.role,
              department: input.department.trim(),
              orgId: input.orgId,
              projectIds: input.projectIds,
              towerIds: input.towerIds,
              phone: input.phoneE164,
              phoneE164: input.phoneE164,
              unitsLabel: input.unitsLabel,
              isActive: true,
              isDemoAccount: input.isDemoAccount,
            }
            s.db.users.unshift(user)
            log(s.db, undefined, input.projectIds[0], actor, `onboarded ${user.name} (${user.phoneE164})`)
            created = user
          })
          void syncMutation('POST', '/v1/admin/users', { ...input, id: created.id }, 'user.create', { ...input, id: created.id })
          return created
        },

        updateUser: (id, patch) => {
          set((s) => {
            const u = s.db.users.find((x) => x.id === id)
            if (!u) return
            Object.assign(u, patch)
            if (patch.phoneE164) u.phone = patch.phoneE164
            if (patch.name) {
              const parts = patch.name.trim().split(/\s+/).filter(Boolean)
              u.initials = parts.length >= 2 ? `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase() : patch.name.slice(0, 2).toUpperCase()
            }
          })
          void syncMutation('PATCH', `/v1/admin/users/${encodeURIComponent(id)}`, patch as Record<string, unknown>, 'user.update', { id, ...patch })
        },

        deleteUser: (id) => {
          set((s) => {
            const u = s.db.users.find((x) => x.id === id)
            if (u) u.isActive = false
          })
          void syncMutation('DELETE', `/v1/admin/users/${encodeURIComponent(id)}`, undefined, 'user.delete', { id })
        },

        createOrg: (input) => {
          let created!: Organisation
          set((s) => {
            const org: Organisation = { id: nextId(s.db, 'o'), ...input }
            s.db.orgs.unshift(org)
            created = org
          })
          void syncMutation('POST', '/v1/admin/orgs', { ...input, id: created.id }, 'org.create', { ...input, id: created.id })
          return created
        },

        updateOrg: (id, patch) => {
          set((s) => {
            const o = s.db.orgs.find((x) => x.id === id)
            if (o) Object.assign(o, patch)
          })
          void syncMutation('PATCH', `/v1/admin/orgs/${encodeURIComponent(id)}`, patch as Record<string, unknown>, 'org.update', { id, ...patch })
        },

        deleteOrg: (id) => {
          set((s) => {
            s.db.orgs = s.db.orgs.filter((x) => x.id !== id)
          })
          void syncMutation('DELETE', `/v1/admin/orgs/${encodeURIComponent(id)}`, undefined, 'org.delete', { id })
        },

        createTask: (input) => {
          const actor = me()
          let created!: Task
          set((s) => {
            const db = s.db
            const task: Task = {
              id: nextId(db, 't'), code: nextCode(db, 'TASK'), status: 'todo', creatorId: actor, createdAt: nowISO(),
              related: input.related ?? [], ...input,
            }
            db.tasks.unshift(task)
            log(db, { kind: 'task', id: task.id }, task.projectId, actor, `made this task and gave it to ${userName(db, task.assigneeId)}`)
            notify(db, actor, task.assigneeId, 'assignment', 'Task given to you', task.title, { kind: 'task', id: task.id }, task.projectId)
            if (input.source) postSystem(db, input.source, actor, `made ${task.code}${input.source.messageId ? ' from this message' : ' in this chat'}`, { kind: 'task', id: task.id })
            created = task
          })
          void syncMutation('POST', '/v1/work/tasks', { ...input, id: created.id, code: created.code }, 'task.create', { ...input, id: created.id, code: created.code })
          return created
        },

        updateTask: (id, patch) => {
          const actor = me()
          set((s) => {
            const db = s.db
            const t = db.tasks.find((x) => x.id === id)
            if (!t) return
            const ref: RecordRef = { kind: 'task', id }
            if (patch.status && patch.status !== t.status) {
              const label: Record<TaskStatus, string> = { todo: 'Not started', in_progress: 'Going on', blocked: 'Work stopped', done: 'Done' }
              log(db, ref, t.projectId, actor, `changed status to ${label[patch.status]}`)
              t.status = patch.status
              if (patch.status === 'done') {
                t.completedAt = nowISO()
                if (t.creatorId !== actor) notify(db, actor, t.creatorId, 'assignment', 'Task done', t.title, ref, t.projectId)
                // A task whose whole job is closing an issue closes that issue
                if (t.title.toLowerCase().startsWith('close')) {
                  for (const r of t.related) {
                    const issue = r.kind === 'issue' ? db.issues.find((i) => i.id === r.id && i.status !== 'resolved') : undefined
                    if (!issue) continue
                    issue.status = 'resolved'
                    issue.resolvedAt = nowISO()
                    log(db, r, issue.projectId, actor, `fixed ${issue.code} by finishing ${t.code}`)
                    notify(db, actor, issue.creatorId, 'assignment', 'Problem fixed', issue.title, r, issue.projectId)
                    releaseBlocked(db, r, actor, `${issue.code} was fixed`)
                  }
                }
              } else {
                t.completedAt = undefined
              }
              if (patch.status !== 'blocked') { t.blockedBy = undefined; t.blockedReason = undefined }
              if (t.workPackageId) refreshPackage(db, t.workPackageId)
            }
            if (patch.assigneeId && patch.assigneeId !== t.assigneeId) {
              t.assigneeId = patch.assigneeId
              log(db, ref, t.projectId, actor, `gave this to ${userName(db, patch.assigneeId)}`)
              notify(db, actor, patch.assigneeId, 'assignment', 'Task given to you', t.title, ref, t.projectId)
            }
            if (patch.due && patch.due !== t.due) {
              t.due = patch.due
              log(db, ref, t.projectId, actor, `changed the due date to ${fmtDate(patch.due)}`)
            }
            if (patch.priority && patch.priority !== t.priority) {
              t.priority = patch.priority
              log(db, ref, t.projectId, actor, `changed how urgent to ${({critical:'Very urgent',high:'Urgent',medium:'Normal',low:'Low'} as Record<string,string>)[patch.priority as string] ?? patch.priority}`)
            }
            if (patch.title !== undefined && patch.title.trim() && patch.title !== t.title) {
              t.title = patch.title.trim()
              log(db, ref, t.projectId, actor, 'updated the task title')
            }
            if (patch.description !== undefined && patch.description !== t.description) {
              t.description = patch.description.trim()
              log(db, ref, t.projectId, actor, 'updated the task description')
            }
          })
          void syncMutation('PATCH', `/v1/work/tasks/${encodeURIComponent(id)}`, patch as Record<string, unknown>, 'task.update', { id, ...patch })
        },

        deleteTask: (id) => {
          const actor = me()
          set((s) => {
            const t = s.db.tasks.find((x) => x.id === id)
            if (!t) return
            s.db.tasks = s.db.tasks.filter((x) => x.id !== id)
            log(s.db, undefined, t.projectId, actor, `deleted task ${t.code}`)
          })
          void syncMutation('DELETE', `/v1/work/tasks/${encodeURIComponent(id)}`, undefined, 'task.delete', { id })
        },

        completeTask: (id) => get().updateTask(id, { status: 'done' }),

        addComment: (ref, projectId, body) => {
          const actor = me()
          set((s) => {
            const db = s.db
            db.comments.push({ id: nextId(db, 'cm'), ref, authorId: actor, body, at: nowISO() })
            log(db, ref, projectId, actor, 'added a comment')
            const owners = new Set<ID>()
            if (ref.kind === 'task') { const t = db.tasks.find((x) => x.id === ref.id); if (t) { owners.add(t.assigneeId); owners.add(t.creatorId) } }
            if (ref.kind === 'issue') { const i = db.issues.find((x) => x.id === ref.id); if (i) { owners.add(i.ownerId); owners.add(i.creatorId) } }
            if (ref.kind === 'rfi') { const r = db.rfis.find((x) => x.id === ref.id); if (r) owners.add(r.ownerId) }
            if (ref.kind === 'approval') { const a = db.approvals.find((x) => x.id === ref.id); if (a) { owners.add(a.approverId); owners.add(a.requestedById) } }
            if (ref.kind === 'material_request') { const m = db.materialRequests.find((x) => x.id === ref.id); if (m) { owners.add(m.createdById); owners.add(m.procurementId) } }
            owners.forEach((u) => notify(db, actor, u, 'comment', `New comment from ${userName(db, actor)}`, body.slice(0, 80), ref, projectId))
          })
          void syncMutation('POST', '/v1/build/comments', { refKind: ref.kind, refId: ref.id, projectId, body }, 'comment.create', { refKind: ref.kind, refId: ref.id, projectId, body })
        },

        addDocument: (input) => {
          const actor = me()
          let doc!: OrbitDocument
          set((s) => {
            const db = s.db
            const d: OrbitDocument = { id: nextId(db, 'doc'), uploadedById: actor, at: nowISO(), ...input }
            db.documents.unshift(d)
            if (input.ref) log(db, input.ref, input.projectId, actor, `added ${input.name}`)
            else log(db, { kind: 'document', id: d.id }, input.projectId, actor, `added ${input.name}`)
            doc = d
          })
          return doc
        },

        createIssue: ({ attachments, ...input }) => {
          const actor = me()
          let created!: Issue
          set((s) => {
            const db = s.db
            const issue: Issue = {
              id: nextId(db, 'i'), code: nextCode(db, 'PROB'), status: 'open', creatorId: actor, createdAt: nowISO(), related: [], ...input,
            }
            db.issues.unshift(issue)
            const ref: RecordRef = { kind: 'issue', id: issue.id }
            log(db, ref, issue.projectId, actor, `reported ${issue.code}`)
            notify(db, actor, issue.ownerId, 'assignment', 'Problem given to you', issue.title, ref, issue.projectId)
            if (issue.priority === 'critical') notify(db, actor, pmOf(db, issue.projectId), 'escalation', 'Very urgent problem reported', issue.title, ref, issue.projectId)
            attachments?.forEach((a) => {
              db.documents.unshift({ id: nextId(db, 'doc'), name: a.name, size: a.size, category: 'Other', projectId: issue.projectId, towerId: issue.towerId, uploadedById: actor, at: nowISO(), ref })
            })
            if (input.source) postSystem(db, input.source, actor, `made ${issue.code}${input.source.messageId ? ' from this message' : ' in this chat'}`, ref)
            created = issue
          })
          void syncMutation('POST', '/v1/work/issues', { ...input, id: created.id, code: created.code }, 'issue.create', { ...input, id: created.id, code: created.code })
          return created
        },

        setIssueStatus: (id, status) => {
          const actor = me()
          set((s) => {
            const db = s.db
            const i = db.issues.find((x) => x.id === id)
            if (!i || i.status === status) return
            i.status = status
            const ref: RecordRef = { kind: 'issue', id }
            const label: Record<IssueStatus, string> = { open: 'Open', in_progress: 'Going on', blocked: 'Work stopped', resolved: 'Fixed' }
            log(db, ref, i.projectId, actor, `changed status to ${label[status]}`)
            if (status === 'resolved') {
              i.resolvedAt = nowISO()
              notify(db, actor, i.creatorId, 'assignment', 'Problem fixed', i.title, ref, i.projectId)
              releaseBlocked(db, ref, actor, `${i.code} was fixed`)
              // Tasks that exist only to close this issue are done with it
              for (const t of db.tasks) {
                if (t.status !== 'done' && t.related.some((r) => sameRef(r, ref)) && t.title.toLowerCase().startsWith('close')) {
                  t.status = 'done'
                  t.completedAt = nowISO()
                  log(db, { kind: 'task', id: t.id }, t.projectId, actor, `done with ${i.code}`)
                }
              }
            }
            if (i.workPackageId) refreshPackage(db, i.workPackageId)
          })
          void syncMutation('PATCH', `/v1/work/issues/${encodeURIComponent(id)}`, { status }, 'issue.update', { id, status })
        },

        reassignIssue: (id, ownerId) => {
          const actor = me()
          set((s) => {
            const db = s.db
            const i = db.issues.find((x) => x.id === id)
            if (!i || i.ownerId === ownerId) return
            i.ownerId = ownerId
            const ref: RecordRef = { kind: 'issue', id }
            log(db, ref, i.projectId, actor, `gave this to ${userName(db, ownerId)}`)
            notify(db, actor, ownerId, 'assignment', 'Problem given to you', i.title, ref, i.projectId)
          })
          void syncMutation('PATCH', `/v1/work/issues/${encodeURIComponent(id)}`, { ownerId }, 'issue.update', { id, ownerId })
        },

        setIssueDue: (id, due) => {
          const actor = me()
          set((s) => {
            const i = s.db.issues.find((x) => x.id === id)
            if (!i) return
            i.due = due
            log(s.db, { kind: 'issue', id }, i.projectId, actor, `changed the due date to ${fmtDate(due)}`)
          })
          void syncMutation('PATCH', `/v1/work/issues/${encodeURIComponent(id)}`, { due }, 'issue.update', { id, due })
        },

        escalateIssue: (id, note) => {
          const actor = me()
          set((s) => {
            const db = s.db
            const i = db.issues.find((x) => x.id === id)
            if (!i) return
            const toId = actor === pmOf(db, i.projectId) ? 'u-arvind' : pmOf(db, i.projectId)
            const esc: Escalation = { toId, byId: actor, at: nowISO(), note }
            i.escalated = esc
            const ref: RecordRef = { kind: 'issue', id }
            log(db, ref, i.projectId, actor, `sent this to senior ${userName(db, toId)}`)
            notify(db, actor, toId, 'escalation', 'Problem sent to you', i.title, ref, i.projectId)
          })
        },

        createRFI: ({ attachments, ...input }) => {
          const actor = me()
          let created!: RFI
          set((s) => {
            const db = s.db
            const rfi: RFI = {
              id: nextId(db, 'r'), code: nextCode(db, 'Q').replace(/Q-(\d+)/, (_, n) => `Q-${String(n).padStart(4, '0')}`),
              status: 'open', raisedById: actor, ownerId: actor, raisedOn: todayIST(), createdAt: nowISO(), related: [], ...input,
            }
            db.rfis.unshift(rfi)
            const ref: RecordRef = { kind: 'rfi', id: rfi.id }
            log(db, ref, rfi.projectId, actor, `sent ${rfi.code} to ${userName(db, rfi.sentToId)}`)
            attachments?.forEach((a) => {
              db.documents.unshift({ id: nextId(db, 'doc'), name: a.name, size: a.size, category: 'Question attachment', projectId: rfi.projectId, towerId: rfi.towerId, uploadedById: actor, at: nowISO(), ref })
            })
            if (input.source) postSystem(db, input.source, actor, `made ${rfi.code}${input.source.messageId ? ' from this message' : ' in this chat'}`, ref)
            created = rfi
          })
          void syncMutation('POST', '/v1/build/rfis', { ...input, id: created.id, code: created.code }, 'rfi.create', { ...input, id: created.id, code: created.code })
          return created
        },

        respondRFI: (id, body) => {
          const actor = me()
          set((s) => {
            const db = s.db
            const r = db.rfis.find((x) => x.id === id)
            if (!r) return
            r.response = { body, byId: r.sentToId, at: nowISO() }
            r.status = 'answered'
            const ref: RecordRef = { kind: 'rfi', id }
            log(db, ref, r.projectId, actor, `saved the answer from ${userName(db, r.sentToId)}`)
            notify(db, actor, r.ownerId, 'rfi', 'Question answered', `${r.code} ${r.subject}`, ref, r.projectId)
            notify(db, actor, r.raisedById, 'rfi', 'Question answered', `${r.code} ${r.subject}`, ref, r.projectId)
            releaseBlocked(db, ref, actor, `${r.code} was answered`)
          })
          void syncMutation('PATCH', `/v1/build/rfis/${encodeURIComponent(id)}`, { status: 'answered', responseBody: body }, 'rfi.update', { id, status: 'answered', responseBody: body })
        },

        closeRFI: (id) => {
          const actor = me()
          set((s) => {
            const r = s.db.rfis.find((x) => x.id === id)
            if (!r) return
            r.status = 'closed'
            log(s.db, { kind: 'rfi', id }, r.projectId, actor, `closed ${r.code}`)
            releaseBlocked(s.db, { kind: 'rfi', id }, actor, `${r.code} was closed`)
          })
          void syncMutation('PATCH', `/v1/build/rfis/${encodeURIComponent(id)}`, { status: 'closed' }, 'rfi.update', { id, status: 'closed' })
        },

        escalateRFI: (id, note, toId) => {
          const actor = me()
          set((s) => {
            const db = s.db
            const r = db.rfis.find((x) => x.id === id)
            if (!r) return
            const target = toId ?? (actor === 'u-arvind' ? r.sentToId : 'u-arvind')
            r.escalated = { toId: target, byId: actor, at: nowISO(), note }
            const ref: RecordRef = { kind: 'rfi', id }
            log(db, ref, r.projectId, actor, `sent ${r.code} to senior ${userName(db, target)}`)
            notify(db, actor, target, 'escalation', 'Question sent to you', `${r.code} ${r.subject}`, ref, r.projectId)
            notify(db, actor, r.ownerId, 'escalation', 'Question sent to senior', `${r.code} ${r.subject}`, ref, r.projectId)
          })
        },

        remindRFI: (id) => {
          const actor = me()
          set((s) => {
            const r = s.db.rfis.find((x) => x.id === id)
            if (!r) return
            log(s.db, { kind: 'rfi', id }, r.projectId, actor, `reminded ${userName(s.db, r.sentToId)}`)
          })
        },

        createMR: ({ attachments, ...input }) => {
          const actor = me()
          let created!: MaterialRequest
          set((s) => {
            const db = s.db
            const pm = pmOf(db, input.projectId)
            const selfReview = actor === pm || actor === 'u-arvind'
            const at = nowISO()
            const mr: MaterialRequest = {
              id: nextId(db, 'mr'), code: nextCode(db, 'REQ'), createdById: actor, createdAt: at,
              stage: selfReview ? 'procurement' : 'pm_review', procurementId: 'u-imran',
              poIds: [], deliveryIds: [], receivedQty: 0, related: [],
              stageTimes: selfReview ? { submitted: at, pm_review: at, procurement: at } : { submitted: at, pm_review: at },
              ...input,
            }
            db.materialRequests.unshift(mr)
            const ref: RecordRef = { kind: 'material_request', id: mr.id }
            log(db, ref, mr.projectId, actor, `sent ${mr.code} for ${num(mr.qty)} ${mr.unit} of ${mr.material}`)
            attachments?.forEach((a) => {
              db.documents.unshift({ id: nextId(db, 'doc'), name: a.name, size: a.size, category: 'Other', projectId: mr.projectId, towerId: mr.towerId, uploadedById: actor, at: nowISO(), ref })
            })

            if (selfReview) {
              log(db, ref, mr.projectId, actor, 'sent this to the purchase team')
              notify(db, actor, mr.procurementId, 'material', 'New material request', `${mr.code} ${mr.material}, ${num(mr.qty)} ${mr.unit}`, ref, mr.projectId)
            } else {
              const approval: Approval = {
                id: nextId(db, 'a'), code: nextCode(db, 'APPR'), type: 'material_request',
                title: `Check ${mr.material.toLowerCase()} request`,
                summary: `${num(mr.qty)} ${mr.unit} of ${mr.spec}. ${mr.reason}`,
                projectId: mr.projectId, towerId: mr.towerId, workPackageId: mr.workPackageId,
                requestedById: actor, approverId: pm, subject: ref, status: 'pending', due: addDays(todayIST(), 1),
                priority: mr.urgency === 'critical' ? 'critical' : mr.urgency === 'urgent' ? 'high' : 'medium',
                details: [{ label: 'Quantity', value: `${num(mr.qty)} ${mr.unit}` }, { label: 'Needed by', value: fmtDate(mr.requiredBy) }],
                related: [], createdAt: at,
              }
              db.approvals.unshift(approval)
              mr.related.push({ kind: 'approval', id: approval.id })
              log(db, { kind: 'approval', id: approval.id }, mr.projectId, actor, `asked to check ${mr.code}`)
              notify(db, actor, pm, 'approval', 'Material request to check', `${mr.code} ${mr.material}, ${num(mr.qty)} ${mr.unit}`, { kind: 'approval', id: approval.id }, mr.projectId)
            }
            if (input.source) postSystem(db, input.source, actor, `made ${mr.code}${input.source.messageId ? ' from this message' : ' in this chat'}`, ref)
            created = mr
          })
          return created
        },

        procurementAccept: (mrId) => {
          const actor = me()
          set((s) => {
            const mr = s.db.materialRequests.find((m) => m.id === mrId)
            if (mr) setMRStage(s.db, mr, 'procurement', actor, 'moved this to the purchase team')
          })
        },

        assignVendor: (mrId, vendorId, expected) => {
          const actor = me()
          set((s) => {
            const db = s.db
            const mr = db.materialRequests.find((m) => m.id === mrId)
            if (!mr) return
            mr.vendorId = vendorId
            mr.expectedDelivery = expected
            const vendor = db.orgs.find((o) => o.id === vendorId)?.name ?? 'supplier'
            setMRStage(db, mr, 'vendor_confirmed', actor, `supplier ${vendor} confirmed, coming ${fmtDate(expected)}`)
            notify(db, actor, mr.createdById, 'material', 'Supplier confirmed', `${mr.code}: ${vendor}, ${fmtDate(expected)}`, { kind: 'material_request', id: mr.id }, mr.projectId)
          })
        },

        createPO: (input) => {
          const actor = me()
          let created!: PurchaseOrder
          set((s) => {
            const db = s.db
            const total = input.lines.reduce((sum, l) => sum + l.qty * (l.unitPrice ?? 0), 0)
            const pm = pmOf(db, input.projectId)
            const approverId = total > EXEC_APPROVAL_LIMIT ? 'u-arvind' : pm
            const selfApproved = approverId === actor
            const po: PurchaseOrder = {
              id: nextId(db, 'po'), code: nextCode(db, 'ORD'), createdById: actor, createdAt: nowISO(), total,
              status: selfApproved ? 'approved' : 'pending', deliveryIds: [], ...input,
            }
            db.purchaseOrders.unshift(po)
            const ref: RecordRef = { kind: 'purchase_order', id: po.id }
            const vendor = db.orgs.find((o) => o.id === po.vendorId)?.name ?? ''
            log(db, ref, po.projectId, actor, `made ${po.code} with ${vendor} for ${inr(total)}`)

            for (const id of po.mrIds) {
              const mr = db.materialRequests.find((m) => m.id === id)
              if (!mr) continue
              mr.poIds.push(po.id)
              mr.vendorId = po.vendorId
              mr.expectedDelivery = po.deliveryDate
              setMRStage(db, mr, 'po_created', actor, `made ${po.code}`)
            }

            if (selfApproved) {
              openDeliveries(db, po, actor)
            } else {
              const line = po.lines[0]
              const approval: Approval = {
                id: nextId(db, 'a'), code: nextCode(db, 'APPR'), type: 'purchase_order',
                title: `Approve ${line.material.toLowerCase()} order`,
                summary: `${num(line.qty)} ${line.unit} of ${line.spec} from ${vendor}.${total > EXEC_APPROVAL_LIMIT ? ' Above ₹10 lakh. Project head must approve.' : ''}`,
                projectId: po.projectId, towerId: po.towerId, requestedById: actor, approverId, amount: total, subject: ref,
                status: 'pending', due: addDays(todayIST(), 1), priority: 'high',
                details: [{ label: 'Supplier', value: vendor }, { label: 'Delivery', value: fmtDate(po.deliveryDate) }],
                related: po.mrIds.map((id) => ({ kind: 'material_request' as const, id })), createdAt: nowISO(),
              }
              db.approvals.unshift(approval)
              notify(db, actor, approverId, 'approval', 'Approval needed', `${po.code}, ${inr(total)}`, { kind: 'approval', id: approval.id }, po.projectId)
            }
            created = po
          })
          return created
        },

        logDelivery: (id, input) => {
          const actor = me()
          set((s) => {
            const db = s.db
            const d = db.deliveries.find((x) => x.id === id)
            if (!d) return
            const ref: RecordRef = { kind: 'delivery', id }
            const before = d.receivedQty
            d.status = input.status
            d.note = input.note || d.note
            d.loggedById = actor
            d.loggedAt = nowISO()
            const mr = db.materialRequests.find((m) => m.id === d.mrId)
            const po = db.purchaseOrders.find((p) => p.id === d.poId)
            const pm = pmOf(db, d.projectId)

            if (input.status === 'delayed' && input.expected) {
              d.expected = input.expected
              const delay = daysBetween(d.originalExpected, d.expected)
              if (mr) mr.expectedDelivery = input.expected
              log(db, ref, d.projectId, actor, `marked ${d.code} late by ${delay} days`)
              notify(db, actor, pm, 'delivery', 'Delivery is late', `${d.code} ${d.material}, now ${fmtDate(d.expected)}`, ref, d.projectId)
              if (mr) notify(db, actor, mr.createdById, 'delivery', 'Delivery is late', `${d.code} ${d.material}, now ${fmtDate(d.expected)}`, ref, d.projectId)
            } else {
              if (input.status === 'received') d.receivedQty = d.qty
              else if (input.receivedQty !== undefined) d.receivedQty = input.receivedQty
              const delta = d.receivedQty - before
              const verb = input.status === 'received' ? 'received in full' : input.status === 'partial' ? 'received in part' : input.status === 'discrepancy' ? 'received, but the count is different' : 'updated'
              log(db, ref, d.projectId, actor, `saved ${d.code} as ${verb}: ${num(d.receivedQty)} of ${num(d.qty)} ${d.unit}`)

              if (delta > 0) {
                const stock = db.stock.find(
                  (x) => x.projectId === d.projectId && d.material.startsWith(x.material) && (!x.towerId || x.towerId === d.towerId),
                )
                if (stock) stock.onHand = Math.round((stock.onHand + toStockUnit(delta, d.unit, stock.unit)) * 10) / 10
              }

              if (mr) {
                mr.receivedQty = latestReceipt(db, mr)
                const full = mr.receivedQty >= mr.qty
                const mrRef: RecordRef = { kind: 'material_request', id: mr.id }
                setMRStage(db, mr, full ? 'fulfilled' : 'delivery', actor, full ? `marked ${mr.code} done` : `${num(mr.receivedQty)} of ${num(mr.qty)} ${mr.unit} received`)
                notify(db, actor, mr.createdById, 'delivery', full ? 'Material request done' : 'Part of delivery received', `${mr.code} ${mr.material}`, mrRef, mr.projectId)
                notify(db, actor, pm, 'delivery', input.status === 'discrepancy' ? 'Count is different' : 'Delivery saved', `${d.code} ${d.material}`, ref, d.projectId)
              }
              if (po) log(db, { kind: 'purchase_order', id: po.id }, po.projectId, actor, `saved delivery ${d.code}: ${num(d.receivedQty)} of ${num(d.qty)} ${d.unit}`)

              for (const t of db.tasks) {
                if (t.status !== 'done' && t.formAction?.form === 'delivery' && t.formAction.prefill?.deliveryId === id) {
                  t.status = 'done'
                  t.completedAt = nowISO()
                  log(db, { kind: 'task', id: t.id }, t.projectId, actor, `done with ${d.code}`)
                }
              }

              const enough = input.status === 'received' || d.receivedQty >= d.qty * 0.8
              if (enough || input.status === 'partial') {
                releaseBlocked(db, ref, actor, `${d.code} ${input.status === 'received' ? 'was received' : 'was received in part'}`)
              }
            }
          })
        },

        decideApproval: (id, decision, note) => {
          const actor = me()
          set((s) => {
            const db = s.db
            const a = db.approvals.find((x) => x.id === id)
            if (!a || a.status !== 'pending') return
            // A pour card cannot be approved with checks still open
            if (decision === 'approved' && a.checklist?.some((c) => !c.done)) return
            a.status = decision
            a.decidedAt = nowISO()
            a.decidedById = actor
            a.decisionNote = note || undefined
            const ref: RecordRef = { kind: 'approval', id }
            const verb = decision === 'approved' ? 'approved' : decision === 'rejected' ? 'rejected' : 'asked for changes on'
            const override = actor !== a.approverId ? ` for ${userName(db, a.approverId)}` : ''
            log(db, ref, a.projectId, actor, `${verb} this${override}${note ? `: "${note}"` : ''}`)
            notify(db, actor, a.requestedById, 'approval', `${decision === 'approved' ? 'Approved' : decision === 'rejected' ? 'Rejected' : 'Changes needed'}`, a.title, ref, a.projectId)

            const subject = a.subject
            if (subject?.kind === 'purchase_order') {
              const po = db.purchaseOrders.find((p) => p.id === subject.id)
              if (po) {
                po.status = decision
                log(db, subject, po.projectId, actor, `${verb} ${po.code}`)
                if (decision === 'approved') openDeliveries(db, po, actor)
              }
            }
            if (subject?.kind === 'material_request') {
              const mr = db.materialRequests.find((m) => m.id === subject.id)
              if (mr) {
                if (decision === 'approved') {
                  setMRStage(db, mr, 'procurement', actor, `approved ${mr.code} and sent it to the purchase team`)
                  notify(db, actor, mr.procurementId, 'material', 'New material request', `${mr.code} ${mr.material}, ${num(mr.qty)} ${mr.unit}`, subject, mr.projectId)
                } else if (decision === 'rejected') {
                  setMRStage(db, mr, 'rejected', actor, `rejected ${mr.code}${note ? `: "${note}"` : ''}`)
                } else {
                  setMRStage(db, mr, 'changes_requested', actor, `asked for changes on ${mr.code}${note ? `: "${note}"` : ''}`)
                }
                notify(db, actor, mr.createdById, 'material', `Material request: ${MR_STAGE_LABEL[mr.stage]}`, `${mr.code} ${mr.material}`, subject, mr.projectId)
              }
            }
            if (subject?.kind === 'document' && decision === 'approved') {
              const doc = db.documents.find((d) => d.id === subject.id)
              if (doc) log(db, subject, doc.projectId, actor, `approved ${doc.name} ${doc.revision ?? ''} for the site`)
            }
            if (a.storePoId) syncStorePO(db, actor, a.storePoId, decision)
            if (decision === 'approved') {
              releaseBlocked(db, ref, actor, `${a.title.replace(/^Approve /, '')} was approved`)
              // Money approved is money promised; extra work also raises the likely cost
              const project = db.projects.find((p) => p.id === a.projectId)
              if (project?.money && a.amount) {
                project.money.committed += a.amount
                if (a.type === 'change_order') project.money.likelyCost += a.amount
              }
            }
          })
        },

        toggleCheck: (approvalId, checkId) => {
          const actor = me()
          set((s) => {
            const db = s.db
            const a = db.approvals.find((x) => x.id === approvalId)
            const c = a?.checklist?.find((x) => x.id === checkId)
            if (!a || !c || a.status !== 'pending') return
            c.done = !c.done
            c.byId = c.done ? actor : undefined
            c.at = c.done ? nowISO() : undefined
            log(db, { kind: 'approval', id: approvalId }, a.projectId, actor, `${c.done ? 'checked' : 'unchecked'} "${c.label}"`)
            if (c.done && a.checklist!.every((x) => x.done)) {
              notify(db, actor, a.approverId, 'approval', 'All checks done', `${a.title} is ready for you`, { kind: 'approval', id: approvalId }, a.projectId)
            }
          })
        },

        saveDPR: (input, draftId) => {
          const actor = me()
          let id = draftId
          set((s) => {
            const db = s.db
            const existing = draftId ? db.dprs.find((d) => d.id === draftId) : undefined
            if (existing) {
              Object.assign(existing, input)
            } else {
              const d: DailyProgressReport = { id: nextId(db, 'dpr'), code: nextCode(db, 'RPT'), status: 'draft', createdById: actor, ...input }
              db.dprs.unshift(d)
              id = d.id
            }
          })
          // Read back from the store: drafts from inside `set` are revoked once it returns
          return get().db.dprs.find((d) => d.id === id)!
        },

        submitDPR: (input, draftId) => {
          const actor = me()
          let id = draftId
          set((s) => {
            const db = s.db
            let d = draftId ? db.dprs.find((x) => x.id === draftId) : undefined
            if (d) {
              Object.assign(d, input)
            } else {
              d = { id: nextId(db, 'dpr'), code: nextCode(db, 'RPT'), status: 'draft', createdById: actor, ...input }
              db.dprs.unshift(d)
            }
            d.status = 'submitted'
            d.submittedAt = nowISO()
            const ref: RecordRef = { kind: 'dpr', id: d.id }
            const project = db.projects.find((p) => p.id === d!.projectId)
            const tower = project?.towers.find((t) => t.id === d!.towerId)
            // One report carries the whole day: progress, workers and photos land where they belong
            for (const u of d.progressUpdates ?? []) {
              const wp = db.workPackages.find((w) => w.id === u.workPackageId)
              if (!wp || wp.progress === u.to) continue
              wp.progress = u.to
              log(db, { kind: 'work_package', id: wp.id }, wp.projectId, actor, `moved ${wp.name} from ${u.from}% to ${u.to}% in ${d.code}`)
            }
            if (d.crews?.length) {
              const trades = d.crews.map((c) => ({ trade: db.orgs.find((o) => o.id === c.contractorId)?.name ?? 'Contractor', count: c.count }))
              db.siteUpdates.unshift({
                id: nextId(db, 'su'), code: nextCode(db, 'UPD'), type: 'workforce', title: `${tower?.name ?? 'Site'} workers, from ${d.code}`,
                note: 'From the daily report.', projectId: d.projectId, towerId: d.towerId, byId: actor, at: nowISO(), trades, total: d.workforce,
              })
            }
            d.photos.forEach((p) => {
              db.documents.unshift({ id: nextId(db, 'doc'), name: p.name, size: p.size, category: 'Photo', projectId: d!.projectId, towerId: d!.towerId, uploadedById: actor, at: nowISO(), ref, thumb: p.thumb })
            })
            log(db, ref, d.projectId, actor, `sent ${d.code} for ${tower?.name ?? project?.shortName}`)
            notify(db, actor, pmOf(db, d.projectId), 'dpr', 'Daily report sent', `${tower?.name ?? project?.shortName} daily report from ${userName(db, actor)}`, ref, d.projectId)
            if (project) project.dprRequestedAt = undefined
            id = d.id
            // Whichever route the report came through, the task asking for it is done
            for (const t of db.tasks) {
              if (t.status !== 'done' && t.assigneeId === actor && t.formAction?.form === 'dpr' && t.projectId === d.projectId && (!t.towerId || t.towerId === d.towerId)) {
                t.status = 'done'
                t.completedAt = nowISO()
                log(db, { kind: 'task', id: t.id }, t.projectId, actor, `done with ${d.code}`)
              }
            }
          })
          return get().db.dprs.find((d) => d.id === id)!
        },

        reviewDPR: (id, note) => {
          const actor = me()
          set((s) => {
            const db = s.db
            const d = db.dprs.find((x) => x.id === id)
            if (!d) return
            d.status = 'reviewed'
            d.reviewedById = actor
            d.reviewedAt = nowISO()
            d.reviewNote = note || undefined
            log(db, { kind: 'dpr', id }, d.projectId, actor, `checked ${d.code}`)
            notify(db, actor, d.createdById, 'dpr', 'Daily report checked', `${d.code}${note ? `: ${note}` : ''}`, { kind: 'dpr', id }, d.projectId)
          })
        },

        requestDPRs: (projectIds) => {
          const actor = me()
          set((s) => {
            const db = s.db
            for (const pid of projectIds) {
              const p = db.projects.find((x) => x.id === pid)
              if (!p) continue
              p.dprRequestedAt = nowISO()
              for (const sm of p.siteManagerIds) {
                const task: Task = {
                  id: nextId(db, 't'), code: nextCode(db, 'TASK'), title: `Send late daily report for ${p.shortName}`,
                  description: 'No daily report for 2 days. Please send it today.',
                  projectId: pid, assigneeId: sm, creatorId: actor, due: todayIST(), priority: 'high', status: 'todo',
                  related: [], createdAt: nowISO(),
                }
                db.tasks.unshift(task)
                log(db, { kind: 'task', id: task.id }, pid, actor, `asked ${userName(db, sm)} for a daily report`)
                notify(db, actor, sm, 'dpr', 'Daily report asked for', p.name, { kind: 'task', id: task.id }, pid)
              }
              notify(db, actor, p.pmId, 'dpr', 'Daily report asked for', `${userName(db, actor)} asked ${p.shortName} for a report`, undefined, pid)
            }
          })
        },

        logProgress: (input) => {
          const actor = me()
          let upd!: SiteUpdate
          set((s) => {
            const db = s.db
            const wp = db.workPackages.find((w) => w.id === input.workPackageId)
            const from = wp?.progress ?? 0
            if (wp) wp.progress = input.progress
            const u: SiteUpdate = {
              id: nextId(db, 'su'), code: nextCode(db, 'UPD'), type: 'progress',
              title: `${wp?.name ?? 'Work'} progress changed`, note: input.note, projectId: input.projectId, towerId: input.towerId,
              workPackageId: input.workPackageId, byId: actor, at: nowISO(), progress: { from, to: input.progress },
            }
            db.siteUpdates.unshift(u)
            log(db, { kind: 'site_update', id: u.id }, u.projectId, actor, `changed ${wp?.name} progress from ${from}% to ${input.progress}%`)
            upd = u
          })
          return upd
        },



        reassignWorkers: ({ fromId, toId, workers, note }) => {
          const actor = me()
          set((s) => {
            const db = s.db
            const from = db.workPackages.find((w) => w.id === fromId)
            const to = db.workPackages.find((w) => w.id === toId)
            if (!from || !to) return
            from.workforce = Math.max(0, from.workforce - workers)
            to.workforce += workers
            const needed = to.slipSource?.workers ?? 0
            if (to.forecastSlipDays && workers >= needed) {
              const project = db.projects.find((p) => p.id === to.projectId)
              if (project) {
                project.plan.likelyFinish = addDays(project.plan.likelyFinish, -to.forecastSlipDays)
                project.status = statusFromPlan(project)
                log(db, undefined, project.id, actor, `brought the likely finish forward by ${to.forecastSlipDays} days`)
              }
              to.forecastSlipDays = undefined
              to.slipSource = undefined
              if (to.status === 'at_risk') to.status = 'on_track'
            }
            const text = `moved ${workers} workers from ${from.name} to ${to.name}${note ? `: "${note}"` : ''}`
            log(db, { kind: 'work_package', id: to.id }, to.projectId, actor, text)
            log(db, { kind: 'work_package', id: from.id }, from.projectId, actor, text)
            notify(db, actor, to.managerId, 'assignment', `${workers} workers moved to ${to.name}`, `From ${from.name}`, { kind: 'work_package', id: to.id }, to.projectId)
            notify(db, actor, from.managerId, 'assignment', `${workers} workers moved from ${from.name}`, `To ${to.name}`, { kind: 'work_package', id: from.id }, from.projectId)
            const pm = pmOf(db, to.projectId)
            notify(db, actor, pm, 'assignment', `${workers} workers moved`, `${from.name} to ${to.name}`, { kind: 'work_package', id: to.id }, to.projectId)
          })
        },

        markInsightHandled: (id) => set((s) => { s.db.handledInsights.push(id) }),

        sendMessage: ({ conversationId, body, replyToId, attachments = [], links = [] }) => {
          const actor = me()
          let msg!: Message
          set((s) => {
            const db = s.db
            const convo = db.conversations.find((c) => c.id === conversationId)
            if (!convo) return
            const members = db.users.filter((u) => convo.memberIds.includes(u.id))
            const mentions = members.filter((u) => body.includes(`@${u.name}`)).map((u) => u.id)
            const m: Message = {
              id: nextId(db, 'm'), conversationId, senderId: actor, body, at: nowISO(), replyToId, attachments, mentions, readBy: [actor], links,
            }
            db.messages.push(m)
            attachments.forEach((a) => {
              if (convo.projectId) {
                const doc: OrbitDocument = { id: nextId(db, 'doc'), name: a.name, size: a.size, category: 'Other', projectId: convo.projectId, uploadedById: actor, at: nowISO() }
                db.documents.unshift(doc)
                const stored = m.attachments.find((x) => x.id === a.id)
                if (stored) stored.docId = doc.id
              }
            })
            mentions.forEach((u) => {
              notify(db, actor, u, 'mention', `${userName(db, actor)} mentioned you`, `In ${convo.kind === 'dm' ? 'a personal chat' : convo.name}`, undefined, convo.projectId, conversationId)
            })
            if (replyToId) {
              const parent = db.messages.find((x) => x.id === replyToId)
              if (parent && !mentions.includes(parent.senderId)) {
                notify(db, actor, parent.senderId, 'comment', `${userName(db, actor)} replied to you`, `In ${convo.kind === 'dm' ? 'a personal chat' : convo.name}`, undefined, convo.projectId, conversationId)
              }
            }
            msg = m
          })
          return msg
        },

        markConversationRead: (id) => {
          const actor = me()
          set((s) => {
            for (const m of s.db.messages) {
              if (m.conversationId === id && !m.readBy.includes(actor)) m.readBy.push(actor)
            }
          })
        },

        createConversation: (input) => {
          const actor = me()
          let id!: ID
          set((s) => {
            const db = s.db
            const memberIds = Array.from(new Set([actor, ...input.memberIds]))
            if (input.kind === 'dm') {
              const existing = db.conversations.find((c) => c.kind === 'dm' && c.memberIds.length === memberIds.length && memberIds.every((m) => c.memberIds.includes(m)))
              if (existing) { id = existing.id; return }
            }
            const c: Conversation = {
              id: nextId(db, 'c'), createdById: actor, createdAt: nowISO(),
              group: input.kind === 'channel' ? (input.projectId ? 'Projects' : 'Company') : undefined,
              ...input, memberIds,
            }
            db.conversations.push(c)
            id = c.id
          })
          return get().db.conversations.find((c) => c.id === id)!
        },

        markNotificationRead: (id) => {
          set((s) => {
            const n = s.db.notifications.find((x) => x.id === id)
            if (n) n.read = true
          })
          void syncMutation('PATCH', `/v1/notifications/${encodeURIComponent(id)}/read`, {}, 'notification.read', { id })
        },

        markAllNotificationsRead: () => {
          const actor = me()
          set((s) => {
            s.db.notifications.forEach((n) => { if (n.userId === actor) n.read = true })
          })
          void syncMutation('POST', '/v1/notifications/read-all', {}, 'notification.read_all', {})
        },

        addAskTurn: (turn) => set((s) => { s.db.ask[s.persona].push(turn) }),

        markAskActionDone: (turnId, actionId, doneLabel, doneRef) => set((s) => {
          const t = s.db.ask[s.persona].find((x) => x.id === turnId)
          const a = t?.actions?.find((x) => x.id === actionId)
          if (a) { a.doneLabel = doneLabel; a.doneRef = doneRef }
        }),

        clearAsk: () => set((s) => { s.db.ask[s.persona] = [] }),

        buildAct: (fn) => {
          const actor = me()
          let out!: ReturnType<typeof fn>
          set((s) => { out = fn(s.db, actor) })
          return out
        },

        editIssue: (id, patch) => {
          const actor = me()
          set((s) => {
            const i = s.db.issues.find((x) => x.id === id)
            if (!i) return
            Object.assign(i, patch)
            log(s.db, { kind: 'issue', id }, i.projectId, actor, `updated details on ${i.code}`)
          })
          void syncMutation('PATCH', `/v1/work/issues/${encodeURIComponent(id)}`, patch as Record<string, unknown>, 'issue.update', { id, ...patch })
        },

        deleteIssue: (id) => {
          const actor = me()
          set((s) => {
            const i = s.db.issues.find((x) => x.id === id)
            if (!i) return
            s.db.issues = s.db.issues.filter((x) => x.id !== id)
            log(s.db, undefined, i.projectId, actor, `deleted issue ${i.code}`)
          })
          void syncMutation('DELETE', `/v1/work/issues/${encodeURIComponent(id)}`, undefined, 'issue.delete', { id })
        },

        editRFI: (id, patch) => {
          const actor = me()
          set((s) => {
            const r = s.db.rfis.find((x) => x.id === id)
            if (!r) return
            Object.assign(r, patch)
            log(s.db, { kind: 'rfi', id }, r.projectId, actor, `edited ${r.code}`)
          })
          void syncMutation('PATCH', `/v1/build/rfis/${encodeURIComponent(id)}`, patch as Record<string, unknown>, 'rfi.update', { id, ...patch })
        },

        deleteRFI: (id) => {
          const actor = me()
          set((s) => {
            const r = s.db.rfis.find((x) => x.id === id)
            if (!r) return
            s.db.rfis = s.db.rfis.filter((x) => x.id !== id)
            log(s.db, undefined, r.projectId, actor, `deleted question ${r.code}`)
          })
          void syncMutation('DELETE', `/v1/build/rfis/${encodeURIComponent(id)}`, undefined, 'rfi.delete', { id })
        },

        createNCR: (input) => {
          const actor = me()
          let created!: NCR
          set((s) => {
            const db = s.db
            if (!db.ncrs) db.ncrs = []
            const ncr: NCR = {
              id: nextId(db, 'ncr'),
              ncrCode: nextCode(db, 'NCR'),
              status: 'open',
              reworkRound: 1,
              raisedById: actor,
              createdAt: nowISO(),
              ...input,
            }
            db.ncrs.unshift(ncr)
            log(db, { kind: 'ncr', id: ncr.id }, ncr.projectId, actor, `raised ${ncr.ncrCode}: ${ncr.title}`)
            notify(db, actor, ncr.assignedToId, 'assignment', `NCR ${ncr.ncrCode} assigned`, ncr.title, { kind: 'ncr', id: ncr.id }, ncr.projectId)
            created = ncr
          })
          void syncMutation('POST', '/v1/work/ncrs', { ...input, id: created.id, ncrCode: created.ncrCode }, 'ncr.create', { ...input, id: created.id, ncrCode: created.ncrCode })
          return created
        },

        updateNCR: (id, patch) => {
          const actor = me()
          set((s) => {
            const db = s.db
            const ncr = db.ncrs?.find((x) => x.id === id)
            if (!ncr) return
            if (patch.status === 'in_rework' && ncr.status === 'awaiting_qc') {
              ncr.reworkRound += 1
            }
            Object.assign(ncr, patch)
            if (patch.status === 'closed') {
              ncr.verifiedById = actor
              ncr.closedAt = nowISO()
            }
            // Bidirectional sync with linked inspection observation
            if (ncr.inspectionId) {
              const insp = db.inspections.find((x) => x.id === ncr.inspectionId)
              if (insp) {
                const obs = insp.observations.find((o) => o.id === ncr.id || o.ncrCode === ncr.ncrCode || o.text === ncr.title)
                if (obs) {
                  if (patch.status === 'closed') {
                    obs.status = 'closed'
                    obs.closedAt = nowISO()
                  } else if (patch.status === 'awaiting_qc') {
                    obs.status = 'fixed'
                    obs.fixedNote = patch.reworkNote ?? obs.fixedNote
                    obs.fixedAt = nowISO()
                  } else if (patch.status === 'in_rework') {
                    obs.status = 'open'
                    obs.fixedNote = patch.verificationNote ?? obs.fixedNote
                  }
                }
              }
            }
            log(db, { kind: 'ncr', id }, ncr.projectId, actor, `updated ${ncr.ncrCode} (${ncr.status})`)
          })
          void syncMutation('PATCH', `/v1/work/ncrs/${encodeURIComponent(id)}`, patch as Record<string, unknown>, 'ncr.update', { id, ...patch })
        },

        deleteNCR: (id) => {
          const actor = me()
          set((s) => {
            const ncr = s.db.ncrs?.find((x) => x.id === id)
            if (!ncr) return
            s.db.ncrs = (s.db.ncrs ?? []).filter((x) => x.id !== id)
            log(s.db, undefined, ncr.projectId, actor, `deleted ${ncr.ncrCode}`)
          })
          void syncMutation('DELETE', `/v1/work/ncrs/${encodeURIComponent(id)}`, undefined, 'ncr.delete', { id })
        },

        createMaterialPass: (input) => {
          const actor = me()
          let created!: MaterialPass
          set((s) => {
            const db = s.db
            if (!db.materialPasses) db.materialPasses = []
            const series = input.passType === 'need_pass' ? 'NEED' : input.passType.startsWith('gate') ? 'GATE' : 'PASS'
            const pass: MaterialPass = {
              id: nextId(db, 'pass'),
              passCode: nextCode(db, series),
              status: 'pending_approval',
              requestedById: actor,
              createdAt: nowISO(),
              ...input,
            }
            db.materialPasses.unshift(pass)
            if (pass.linkedDelayIssueId) {
              const issue = db.issues.find((x) => x.id === pass.linkedDelayIssueId)
              if (issue) issue.linkedPassId = pass.id
            }
            log(db, { kind: 'material_pass', id: pass.id }, pass.projectId, actor, `created ${pass.passCode}: ${pass.title}`)
            notify(db, actor, pmOf(db, pass.projectId), 'material', `Material pass ${pass.passCode}`, pass.title, { kind: 'material_pass', id: pass.id }, pass.projectId)
            created = pass
          })
          void syncMutation('POST', '/v1/passes', { ...input, id: created.id, passCode: created.passCode }, 'pass.create', { ...input, id: created.id, passCode: created.passCode })
          return created
        },

        updateMaterialPass: (id, patch) => {
          const actor = me()
          set((s) => {
            const db = s.db
            const pass = db.materialPasses?.find((x) => x.id === id)
            if (!pass) return
            Object.assign(pass, patch)
            if (patch.status === 'approved' && !pass.approvedById) pass.approvedById = actor
            if (patch.status === 'issued') {
              pass.issuedById = actor
              pass.issuedAt = nowISO()
              // Auto-clear linked Delay Issue and unit waiting hold when issued
              if (pass.linkedDelayIssueId) {
                const issue = db.issues.find((x) => x.id === pass.linkedDelayIssueId)
                if (issue && issue.status !== 'resolved') {
                  issue.status = 'resolved'
                  issue.resolvedAt = nowISO()
                  log(db, { kind: 'issue', id: issue.id }, issue.projectId, actor, `resolved delay via ${pass.passCode}`)
                }
              }
              if (pass.unitId) {
                for (const us of db.unitStages) {
                  if (us.unitId === pass.unitId && us.status === 'waiting') {
                    us.status = 'in_progress'
                    us.waitingFor = undefined
                  }
                }
              }
            }
            if (patch.status === 'gate_verified') pass.gateVerifiedAt = nowISO()
            log(db, { kind: 'material_pass', id }, pass.projectId, actor, `updated ${pass.passCode} (${pass.status})`)
          })
          void syncMutation('PATCH', `/v1/passes/${encodeURIComponent(id)}`, patch as Record<string, unknown>, 'pass.update', { id, ...patch })
        },

        voidMaterialPass: (id, voidReason) => {
          const actor = me()
          set((s) => {
            const pass = s.db.materialPasses?.find((x) => x.id === id)
            if (!pass) return
            pass.status = 'void'
            pass.voidReason = voidReason || 'Voided'
            log(s.db, { kind: 'material_pass', id }, pass.projectId, actor, `voided ${pass.passCode}${voidReason ? `: ${voidReason}` : ''}`)
          })
          void syncMutation('PATCH', `/v1/passes/${encodeURIComponent(id)}`, { status: 'void', voidReason: voidReason || 'Voided' }, 'pass.update', { id, status: 'void', voidReason })
        },

        deleteMaterialPass: (id, voidReason) => {
          const actor = me()
          set((s) => {
            const pass = s.db.materialPasses?.find((x) => x.id === id)
            if (!pass) return
            s.db.materialPasses = (s.db.materialPasses ?? []).filter((x) => x.id !== id)
            log(s.db, undefined, pass.projectId, actor, `deleted ${pass.passCode}${voidReason ? `: ${voidReason}` : ''}`)
          })
          void syncMutation('DELETE', `/v1/passes/${encodeURIComponent(id)}`, undefined, 'pass.delete', { id, voidReason })
        },

        createInvoice: (input) => {
          const actor = me()
          let created!: Invoice
          set((s) => {
            const db = s.db
            if (!db.invoices) db.invoices = []
            const subtotalInr = Math.round(input.lineItems.reduce((sum, l) => sum + l.amountInr, 0))
            const netPayableInr = Math.max(0, subtotalInr + input.gstInr - input.retentionInr - input.recoveryDeductionInr)
            const inv: Invoice = {
              id: nextId(db, 'inv'),
              invoiceCode: nextCode(db, 'INV'),
              subtotalInr,
              netPayableInr,
              submittedById: actor,
              createdAt: nowISO(),
              ...input,
            }
            db.invoices.unshift(inv)
            log(db, { kind: 'invoice', id: inv.id }, inv.projectId, actor, `created ${inv.invoiceCode} (${inv.invoiceNumber})`)
            created = inv
          })
          void syncMutation('POST', '/v1/invoices', { ...input, id: created.id, invoiceCode: created.invoiceCode }, 'invoice.create', { ...input, id: created.id, invoiceCode: created.invoiceCode })
          return created
        },

        updateInvoice: (id, patch) => {
          const actor = me()
          set((s) => {
            const db = s.db
            const inv = db.invoices?.find((x) => x.id === id)
            if (!inv) return
            Object.assign(inv, patch)
            inv.subtotalInr = Math.round(inv.lineItems.reduce((sum, l) => sum + l.amountInr, 0))
            inv.netPayableInr = Math.max(0, inv.subtotalInr + inv.gstInr - inv.retentionInr - inv.recoveryDeductionInr)
            if (patch.status === 'pm_verified' || patch.status === 'commercial_checked') inv.verifiedById = actor
            if (patch.status === 'approved') inv.approvedById = actor
            if (patch.status === 'paid') inv.paidAt = nowISO()
            log(db, { kind: 'invoice', id }, inv.projectId, actor, `updated ${inv.invoiceCode} (${inv.status})`)
          })
          void syncMutation('PATCH', `/v1/invoices/${encodeURIComponent(id)}`, patch as Record<string, unknown>, 'invoice.update', { id, ...patch })
        },

        deleteInvoice: (id) => {
          const actor = me()
          set((s) => {
            const inv = s.db.invoices?.find((x) => x.id === id)
            if (!inv) return
            s.db.invoices = (s.db.invoices ?? []).filter((x) => x.id !== id)
            log(s.db, undefined, inv.projectId, actor, `deleted invoice ${inv.invoiceCode}`)
          })
          void syncMutation('DELETE', `/v1/invoices/${encodeURIComponent(id)}`, undefined, 'invoice.delete', { id })
        },

        addMediaAttachment: (input) => {
          const actor = me()
          let created!: MediaAttachment
          set((s) => {
            if (!s.db.mediaAttachments) s.db.mediaAttachments = []
            const att: MediaAttachment = {
              id: nextId(s.db, 'med'),
              uploadedById: actor,
              createdAt: nowISO(),
              ...input,
            }
            s.db.mediaAttachments.unshift(att)
            created = att
          })
          return created
        },

        updateMediaAttachment: (id, patch) => {
          set((s) => {
            const att = s.db.mediaAttachments?.find((x) => x.id === id)
            if (att) Object.assign(att, patch)
          })
          void syncMutation('PATCH', `/v1/media/${encodeURIComponent(id)}`, patch as Record<string, unknown>, 'media.update', { id, ...patch })
        },

        deleteMediaAttachment: (id) => {
          set((s) => {
            s.db.mediaAttachments = (s.db.mediaAttachments ?? []).filter((x) => x.id !== id)
          })
          void syncMutation('DELETE', `/v1/media/${encodeURIComponent(id)}`, undefined, 'media.delete', { id })
        },

        editMessage: (id, body) => set((s) => {
          const msg = s.db.messages.find((x) => x.id === id)
          if (msg) {
            msg.body = body.trim()
            msg.editedAt = nowISO()
          }
        }),

        deleteMessage: (id) => set((s) => {
          s.db.messages = s.db.messages.filter((x) => x.id !== id)
        }),

        reconcileMessageId: (localId, serverId) => set((s) => {
          if (!serverId || localId === serverId) return
          const msg = s.db.messages.find((x) => x.id === localId)
          if (msg) msg.id = serverId
        }),

        deleteDPR: (id) => {
          set((s) => {
            s.db.dprs = s.db.dprs.filter((x) => x.id !== id)
          })
          void syncMutation('DELETE', `/v1/build/dprs/${encodeURIComponent(id)}`, undefined, 'dpr.delete', { id })
        },
      }
    }),
    {
      name: STORAGE_KEY,
      // Bumped whenever the schema changes shape, so stale cached state is discarded
      version: 17,
      migrate: (persisted, version) => (version < 17 ? (undefined as unknown as OrbitState) : (persisted as OrbitState)),
      storage: safeStorage,
      partialize: (s) => ({ db: s.db, persona: s.persona, activeUserId: s.activeUserId, projectByPersona: s.projectByPersona, seedDate: s.seedDate }) as OrbitState,
      merge: (persisted, current) => {
        const p = persisted as Partial<OrbitState> | undefined
        if (!p?.db) return current
        const today = todayIST()
        const shift = env.dataMode !== 'api' && p.seedDate ? daysBetween(p.seedDate, today) : 0
        const db = shift > 0 ? rollForward(p.db, shift) : p.db
        return {
          ...current,
          ...p,
          projectByPersona: { ...DEFAULT_SELECTION, ...(p.projectByPersona ?? {}) },
          db: env.dataMode === 'api' ? db : withVillaChats(db),
          seedDate: today,
        }
      },
    },
  ),
)

/** Demo data saved before the villa chats existed gets them added, without losing anything else */
function withVillaChats(db: DB): DB {
  const have = new Set(db.conversations.map((c) => c.id))
  const add = seedVillaConversations().filter((c) => !have.has(c.id))
  if (!add.length) return db
  const ids = new Set(add.map((c) => c.id))
  return { ...db, conversations: [...db.conversations, ...add], messages: [...db.messages, ...seedVillaMessages().filter((m) => ids.has(m.conversationId))] }
}

/** A PO that has cleared approval is expected on site */
function openDeliveries(db: DB, po: PurchaseOrder, actor: ID) {
  if (po.deliveryIds.length) return
  const line = po.lines[0]
  if (!line) return
  const qty = po.lines.reduce((sum, l) => sum + l.qty, 0)
  const mr = db.materialRequests.find((m) => po.mrIds.includes(m.id))
  const d: Delivery = {
    id: nextId(db, 'd'), code: nextCode(db, 'DEL'), projectId: po.projectId, towerId: po.towerId, poId: po.id, mrId: mr?.id,
    vendorId: po.vendorId, material: `${line.material}, ${line.spec}`, qty, unit: line.unit, receivedQty: 0,
    expected: po.deliveryDate, originalExpected: po.deliveryDate, status: 'expected',
  }
  db.deliveries.unshift(d)
  po.deliveryIds.push(d.id)
  if (mr) mr.deliveryIds.push(d.id)
  log(db, { kind: 'delivery', id: d.id }, po.projectId, actor, `started ${d.code} for ${po.code}, coming ${fmtDate(d.expected)}`)
}

const FALLBACK_USER: User = {
  id: 'u-loading',
  name: 'Loading…',
  initials: 'OR',
  title: 'Orbit Member',
  role: 'site_engineer',
  department: 'Operations',
  projectIds: [],
}

export function useCurrentUser(): User {
  const persona = useOrbit((s) => s.persona)
  const activeUserId = useOrbit((s) => s.activeUserId)
  const users = useOrbit((s) => s.db.users)
  return (activeUserId ? users.find((u) => u.id === activeUserId) : undefined) ?? users.find((u) => u.id === PERSONA_USER[persona]) ?? users[0] ?? FALLBACK_USER
}

export type { ApprovalType, RecordKind }
