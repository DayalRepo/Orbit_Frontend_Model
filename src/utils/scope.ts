import { useMemo } from 'react'
import { useOrbit, useCurrentUser } from '@/store/useOrbitStore'
import type {
  Activity, Approval, Comment, Conversation, DailyProgressReport, DB, Delivery, ID, Inspection, Invoice, Issue,
  MaterialPass, MaterialRequest, MaterialStock, Message, Milestone, NCR, OrbitDocument, OrbitNotification, Project,
  PurchaseOrder, RecordRef, RFI, SiteUpdate, StoreRequest, Task, User, WorkPackage,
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
  ncrs?: NCR[]
  materialPasses?: MaterialPass[]
  invoices?: Invoice[]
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
  const canFinance = can(user, 'finance.view')
  const isGlobal =
    user.role === 'executive' ||
    user.role === 'project_lead' ||
    user.role === 'procurement' ||
    user.role === 'commercial'
  const inProject = (x: { projectId: ID }) => isGlobal || user.projectIds.includes(x.projectId)

  if (isGlobal) {
    return {
      projects: canFinance ? db.projects : db.projects.map(stripProject),
      workPackages: db.workPackages,
      milestones: db.milestones,
      tasks: db.tasks,
      issues: canFinance ? db.issues : db.issues.map(stripIssue),
      rfis: db.rfis,
      materialRequests: db.materialRequests,
      purchaseOrders: canFinance ? db.purchaseOrders : db.purchaseOrders.map(stripPO),
      deliveries: db.deliveries,
      stock: db.stock,
      dprs: db.dprs,
      siteUpdates: db.siteUpdates,
      documents: canFinance ? db.documents : db.documents.filter((d) => !d.financial),
      approvals: canFinance ? db.approvals : db.approvals.map(stripApproval),
      inspections: db.inspections,
      storeRequests: db.storeRequests,
      ncrs: db.ncrs ?? [],
      materialPasses: db.materialPasses ?? [],
      invoices: canFinance ? (db.invoices ?? []) : [],
      activity: db.activity,
    }
  }

  const mine = db.projects.filter((p) => user.projectIds.includes(p.id))
  const projects = canFinance ? mine : mine.map(stripProject)

  let data: ScopedData
  if (user.role === 'site_engineer') {
    const towers = user.towerIds ?? []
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
      ncrs: (db.ncrs ?? []).filter(inProject),
      materialPasses: (db.materialPasses ?? []).filter(inProject),
      invoices: [],
      activity: [],
    }
  } else {
    const rawIssues = db.issues.filter(inProject)
    const rawPOs = db.purchaseOrders.filter(inProject)
    const rawApprovals = db.approvals.filter(inProject)
    const rawDocs = db.documents.filter(inProject)
    data = {
      projects,
      workPackages: db.workPackages.filter(inProject),
      milestones: db.milestones.filter(inProject),
      tasks: db.tasks.filter(inProject),
      issues: canFinance ? rawIssues : rawIssues.map(stripIssue),
      rfis: db.rfis.filter(inProject),
      materialRequests: db.materialRequests.filter(inProject),
      purchaseOrders: canFinance ? rawPOs : rawPOs.map(stripPO),
      deliveries: db.deliveries.filter(inProject),
      stock: db.stock.filter(inProject),
      dprs: db.dprs.filter(inProject),
      siteUpdates: db.siteUpdates.filter(inProject),
      documents: canFinance ? rawDocs : rawDocs.filter((d) => !d.financial),
      approvals: canFinance ? rawApprovals : rawApprovals.map(stripApproval),
      inspections: db.inspections.filter((i) => inProject(i) && (user.role !== 'qc' || i.inspectorId === user.id)),
      storeRequests: db.storeRequests.filter((r) => inProject(r) && user.role !== 'qc'),
      ncrs: (db.ncrs ?? []).filter(inProject),
      materialPasses: (db.materialPasses ?? []).filter(inProject),
      invoices: canFinance ? (db.invoices ?? []).filter(inProject) : [],
      activity: [],
    }
  }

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
    ncrs: (data.ncrs ?? []).filter(inP),
    materialPasses: (data.materialPasses ?? []).filter(inP),
    invoices: (data.invoices ?? []).filter(inP),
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
    case 'ncr': return (data.ncrs ?? []).find((x) => x.id === ref.id)
    case 'material_pass': return (data.materialPasses ?? []).find((x) => x.id === ref.id)
    case 'invoice': return (data.invoices ?? []).find((x) => x.id === ref.id)
  }
}

const WORTH_A_PING: OrbitNotification['kind'][] = [
  'approval', 'assignment', 'escalation', 'delivery', 'rfi', 'material',
]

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
    notifications: db.notifications.filter(
      (n) => n.userId === user.id && (WORTH_A_PING.includes(n.kind) || (n.kind === 'material' && user.role === 'site_engineer')),
    ),
  }
}

export function useScope(): Scope {
  const db = useOrbit((s) => s.db)
  const selection = useOrbit((s) => s.projectByPersona[s.persona])
  const user = useCurrentUser()
  return useMemo(() => buildScope(db, user, selection), [db, user, selection])
}
