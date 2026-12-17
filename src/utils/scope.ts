import { useMemo } from 'react'
import { useOrbit, useCurrentUser } from '@/store/useOrbitStore'
import type {
  Activity, Approval, Comment, Conversation, DailyProgressReport, DB, Delivery, ID, Inspection, Issue, MaterialRequest,
  MaterialStock, Message, Milestone, OrbitDocument, OrbitNotification, Project, PurchaseOrder, RecordRef, RFI,
  SiteUpdate, StoreRequest, Task, User, WorkPackage,
} from '@/types'
import { can } from './permissions'

export interface ScopedData {
  projects: Project[]
  workPackages: WorkPackage[]
  milestones: Milestone[]
  tasks: Task[]
  issues: Issue[]
  rfis: RFI[]
  materialRequests: MaterialRequest[]
  purchaseOrders: PurchaseOrder[]
  deliveries: Delivery[]
  stock: MaterialStock[]
  dprs: DailyProgressReport[]
  siteUpdates: SiteUpdate[]
  documents: OrbitDocument[]
  approvals: Approval[]
  inspections: Inspection[]
  storeRequests: StoreRequest[]
  activity: Activity[]
}

export interface Scope {
  user: User
  db: DB
  canSeeFinance: boolean
  /** Selected project id or 'all' */
  selection: string
  selected?: Project
  /** Everything this persona may see */
  allowed: ScopedData
  /** `allowed`, narrowed to the selected project */
  view: ScopedData
  conversations: Conversation[]
  messages: Message[]
  comments: Comment[]
  notifications: OrbitNotification[]
}

/** Remove commercial values so they cannot reach the screen, whatever the component does */
function stripPO(po: PurchaseOrder): PurchaseOrder {
  return { ...po, total: undefined, lines: po.lines.map((l) => ({ ...l, unitPrice: undefined })) }
}
function stripApproval(a: Approval): Approval {
  return { ...a, amount: undefined, priceCheck: undefined }
}
function stripProject(p: Project): Project {
  return { ...p, money: undefined }
}
function stripIssue(i: Issue): Issue {
  return { ...i, financialImpact: undefined }
}

export function buildAllowed(db: DB, user: User): ScopedData {
  const inProject = (x: { projectId: ID }) => user.projectIds.includes(x.projectId)

  if (user.role === 'executive') {
    return {
      projects: db.projects, workPackages: db.workPackages, milestones: db.milestones, tasks: db.tasks,
      issues: db.issues, rfis: db.rfis, materialRequests: db.materialRequests, purchaseOrders: db.purchaseOrders,
      deliveries: db.deliveries, stock: db.stock, dprs: db.dprs, siteUpdates: db.siteUpdates,
      documents: db.documents, approvals: db.approvals, inspections: db.inspections,
      storeRequests: db.storeRequests, activity: db.activity,
    }
  }

  const mine = db.projects.filter((p) => user.projectIds.includes(p.id))
  const projects = can(user, 'finance.view') ? mine : mine.map(stripProject)

  let data: ScopedData
  if (user.role === 'site_engineer') {
    const towers = user.towerIds ?? []
    // Some engineers cover a whole project and have no tower assignment. A
    // missing tower list must not hide every record on their project.
    const inTower = (x: { towerId?: ID; projectId: ID }) => inProject(x) && (!towers.length || !x.towerId || towers.includes(x.towerId))
    const atTower = (x: { towerId?: ID; projectId: ID }) => inProject(x) && (!towers.length || (!!x.towerId && towers.includes(x.towerId)))

    data = {
      projects,
      workPackages: db.workPackages.filter((w) => inProject(w) && (!towers.length || w.towerIds.some((t) => towers.includes(t)))),
      milestones: db.milestones.filter(atTower),
      tasks: db.tasks.filter((t) => t.assigneeId === user.id || t.creatorId === user.id || atTower(t)),
      issues: db.issues.filter((i) => i.ownerId === user.id || i.creatorId === user.id || atTower(i)).map(stripIssue),
      rfis: db.rfis.filter(atTower),
      materialRequests: db.materialRequests.filter(atTower),
      purchaseOrders: db.purchaseOrders.filter(atTower).map(stripPO),
      deliveries: db.deliveries.filter(atTower),
      stock: db.stock.filter(inTower),
      dprs: db.dprs.filter(atTower),
      siteUpdates: db.siteUpdates.filter(atTower),
      documents: db.documents.filter((d) => !d.financial && inTower(d)),
      approvals: db.approvals.filter((a) => a.requestedById === user.id || a.approverId === user.id).map(stripApproval),
      inspections: db.inspections.filter((i) => inProject(i) && (i.requestedById === user.id || db.units.find((u) => u.id === i.unitId)?.engineerId === user.id)),
      storeRequests: db.storeRequests.filter((r) => inProject(r) && r.requestedById === user.id),
      activity: [],
    }
  } else {
    data = {
      projects,
      workPackages: db.workPackages.filter(inProject),
      milestones: db.milestones.filter(inProject),
      tasks: db.tasks.filter(inProject),
      issues: db.issues.filter(inProject),
      rfis: db.rfis.filter(inProject),
      materialRequests: db.materialRequests.filter(inProject),
      purchaseOrders: db.purchaseOrders.filter(inProject),
      deliveries: db.deliveries.filter(inProject),
      stock: db.stock.filter(inProject),
      dprs: db.dprs.filter(inProject),
      siteUpdates: db.siteUpdates.filter(inProject),
      documents: db.documents.filter(inProject),
      approvals: db.approvals.filter(inProject),
      inspections: db.inspections.filter((i) => inProject(i) && (user.role !== 'qc' || i.inspectorId === user.id)),
      storeRequests: db.storeRequests.filter((r) => inProject(r) && user.role !== 'qc'),
      activity: [],
    }
  }

  // Activity follows the records: nothing about a record the persona cannot open
  data.activity = db.activity.filter((a) => {
    if (a.ref) return !!findIn(data, a.ref)
    return !!a.projectId && user.projectIds.includes(a.projectId)
  })
  return data
}

export function narrow(data: ScopedData, selection: string): ScopedData {
  if (selection === 'all') return data
  const inP = <T extends { projectId?: ID }>(x: T) => x.projectId === selection
  return {
    projects: data.projects.filter((p) => p.id === selection),
    workPackages: data.workPackages.filter(inP),
    milestones: data.milestones.filter(inP),
    tasks: data.tasks.filter(inP),
    issues: data.issues.filter(inP),
    rfis: data.rfis.filter(inP),
    materialRequests: data.materialRequests.filter(inP),
    purchaseOrders: data.purchaseOrders.filter(inP),
    deliveries: data.deliveries.filter(inP),
    stock: data.stock.filter(inP),
    dprs: data.dprs.filter(inP),
    siteUpdates: data.siteUpdates.filter(inP),
    documents: data.documents.filter(inP),
    approvals: data.approvals.filter(inP),
    inspections: data.inspections.filter(inP),
    storeRequests: data.storeRequests.filter(inP),
    activity: data.activity.filter(inP),
  }
}

export function findIn(data: ScopedData, ref: RecordRef) {
  switch (ref.kind) {
    case 'task': return data.tasks.find((x) => x.id === ref.id)
    case 'issue': return data.issues.find((x) => x.id === ref.id)
    case 'rfi': return data.rfis.find((x) => x.id === ref.id)
    case 'approval': return data.approvals.find((x) => x.id === ref.id)
    case 'material_request': return data.materialRequests.find((x) => x.id === ref.id)
    case 'purchase_order': return data.purchaseOrders.find((x) => x.id === ref.id)
    case 'delivery': return data.deliveries.find((x) => x.id === ref.id)
    case 'dpr': return data.dprs.find((x) => x.id === ref.id)
    case 'site_update': return data.siteUpdates.find((x) => x.id === ref.id)
    case 'document': return data.documents.find((x) => x.id === ref.id)
    case 'work_package': return data.workPackages.find((x) => x.id === ref.id)
    case 'inspection': return data.inspections.find((x) => x.id === ref.id)
    case 'store_request': return data.storeRequests.find((x) => x.id === ref.id)
  }
}

/**
 * Only what needs a person: decisions, work given to you, things sent up to you,
 * late deliveries and answers that unblock work. Chat has its own badge.
 */
const WORTH_A_PING: OrbitNotification['kind'][] = ['approval', 'assignment', 'escalation', 'delivery', 'rfi']

export function buildScope(db: DB, user: User, selection: string): Scope {
  const allowed = buildAllowed(db, user)
  const valid = selection === 'all' || allowed.projects.some((p) => p.id === selection)
  const sel = valid ? selection : allowed.projects[0]?.id ?? 'all'
  const conversations = db.conversations.filter((c) => c.memberIds.includes(user.id))
  const convIds = new Set(conversations.map((c) => c.id))
  return {
    user,
    db,
    canSeeFinance: can(user, 'finance.view'),
    selection: sel,
    selected: allowed.projects.find((p) => p.id === sel),
    allowed,
    view: narrow(allowed, sel),
    conversations,
    messages: db.messages.filter((m) => convIds.has(m.conversationId)),
    comments: db.comments.filter((c) => !!findIn(allowed, c.ref)),
    // Engineers wait on the store, so issued or turned-down material is worth a ping to them
    notifications: db.notifications.filter((n) => n.userId === user.id && (WORTH_A_PING.includes(n.kind) || (n.kind === 'material' && user.role === 'site_engineer'))),
  }
}

export function useScope(): Scope {
  const db = useOrbit((s) => s.db)
  const selection = useOrbit((s) => s.projectByPersona[s.persona])
  const user = useCurrentUser()
  return useMemo(() => buildScope(db, user, selection), [db, user, selection])
}
