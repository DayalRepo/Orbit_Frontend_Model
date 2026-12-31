export type ID = string
/** Calendar date, YYYY-MM-DD, in Asia/Kolkata */
export type ISODate = string
/** Full ISO timestamp */
export type ISOTime = string

export type PersonaId = 'executive' | 'project_lead' | 'project_manager' | 'site_engineer' | 'qc' | 'safety' | 'stores'
export type RoleKey =
  | 'super_admin'
  | 'executive'
  | 'project_lead'
  | 'project_manager'
  | 'site_engineer'
  | 'qc'
  | 'survey'
  | 'stores'
  | 'procurement'
  | 'commercial'
  | 'package_manager'
  | 'safety'
  | 'contractor'
  | 'consultant'

export type Priority = 'critical' | 'high' | 'medium' | 'low'

export type RecordKind =
  | 'task'
  | 'approval'
  | 'rfi'
  | 'issue'
  | 'material_request'
  | 'purchase_order'
  | 'delivery'
  | 'dpr'
  | 'site_update'
  | 'document'
  | 'work_package'
  | 'inspection'
  | 'store_request'
  | 'ncr'
  | 'material_pass'
  | 'invoice'

export interface RecordRef {
  kind: RecordKind
  id: ID
}

export interface MessageSource {
  conversationId: ID
  /** Absent when the record was started from the composer, not a specific message */
  messageId?: ID
}

export interface Company {
  id: ID
  name: string
  city: string
  slug?: string
  status?: 'active' | 'trial' | 'suspended'
  planTier?: string
}

export interface User {
  id: ID
  name: string
  initials: string
  title: string
  role: RoleKey
  department: string
  orgId?: ID
  projectIds: ID[]
  towerIds?: ID[]
  phone?: string
  phoneE164?: string
  email?: string
  isActive?: boolean
  isDemoAccount?: boolean
  responsibility?: string
  /** Site engineers: the units they answer for, e.g. "120 flats · Floor 1–29" */
  unitsLabel?: string
}

export type OrgType = 'contractor' | 'consultant' | 'vendor'

export interface Organisation {
  id: ID
  type: OrgType
  name: string
  discipline: string
  contactId?: ID
  contactName: string
  phone: string
}

export interface Tower {
  id: ID
  name: string
  currentLevel: string
  /** Days to build one floor: the plan, and what the site is doing now */
  cycle?: { plan: number; actual: number }
}

export type ProjectStatus = 'on_track' | 'at_risk' | 'delayed'
export type ProjectForm = 'tower' | 'midrise' | 'villa'

export interface Project {
  id: ID
  code: string
  name: string
  shortName: string
  location: string
  type: string
  floors: number
  form: ProjectForm
  towers: Tower[]
  stage: string
  status: ProjectStatus
  progress: number
  pmId: ID
  siteManagerIds: ID[]
  orgIds: ID[]
  units: string
  dprRequestedAt?: ISOTime
  /** Dates promised to buyers, and where the work is heading now. Status is worked out from these. */
  plan: { start: ISODate; plannedFinish: ISODate; likelyFinish: ISODate }
  /** Construction money, in rupees. Never sent to roles without money access. */
  money?: { budget: number; spent: number; committed: number; likelyCost: number; billsWaiting: number }
  homes: { total: number; sold: number }
  /** Days since the last accident that stopped work */
  safeDays: number
  /** Project cover photo URL/key hydrated from Cloudflare D1/R2 */
  photoUrl?: string
}

export type WorkPackageStatus = 'on_track' | 'at_risk' | 'blocked' | 'delayed' | 'not_started'

export interface WorkPackage {
  id: ID
  projectId: ID
  name: string
  managerId: ID
  contractorId: ID
  status: WorkPackageStatus
  progress: number
  due: ISODate
  towerIds: ID[]
  workforce: number
  nextActivity: string
  forecastSlipDays?: number
  slipSource?: { fromWorkPackageId: ID; workers: number }
}

export interface Milestone {
  id: ID
  projectId: ID
  workPackageId?: ID
  towerId?: ID
  name: string
  due: ISODate
  status: 'upcoming' | 'delayed' | 'done'
  delayDays?: number
}

export type FormKind =
  | 'task'
  | 'issue'
  | 'rfi'
  | 'material_request'
  | 'purchase_order'
  | 'dpr'
  | 'progress'
  | 'reassign_workers'
  | 'delivery'
  | 'assign_vendor'

export type TaskStatus = 'todo' | 'in_progress' | 'blocked' | 'done'

export interface Task {
  id: ID
  code: string
  title: string
  description: string
  projectId: ID
  towerId?: ID
  workPackageId?: ID
  assigneeId: ID
  creatorId: ID
  due: ISODate
  priority: Priority
  status: TaskStatus
  blockedBy?: RecordRef[]
  blockedReason?: string
  related: RecordRef[]
  source?: MessageSource
  /** A task that is finished by completing a form rather than ticking it */
  formAction?: { form: FormKind; prefill?: Record<string, unknown> }
  createdAt: ISOTime
  completedAt?: ISOTime
}

export type IssueStatus = 'open' | 'in_progress' | 'blocked' | 'resolved'
export type IssueCategory = 'Safety' | 'Quality' | 'Contractor' | 'Design' | 'Material' | 'Money' | 'Delay'
export type DelayCause = 'Material' | 'Labour' | 'Design' | 'Approval' | 'Equipment' | 'Weather' | 'Contractor'

export interface Escalation {
  toId: ID
  byId: ID
  at: ISOTime
  note: string
}

export interface Issue {
  id: ID
  code: string
  title: string
  category: IssueCategory
  description: string
  projectId: ID
  towerId?: ID
  unitId?: ID
  workPackageId?: ID
  location: string
  priority: Priority
  ownerId: ID
  creatorId: ID
  due: ISODate
  status: IssueStatus
  isDelayIssue?: boolean
  delayCause?: DelayCause
  delayDays?: number
  linkedPassId?: ID
  escalated?: Escalation
  financialImpact?: number
  related: RecordRef[]
  source?: MessageSource
  createdAt: ISOTime
  resolvedAt?: ISOTime
}

export type RFIStatus = 'open' | 'answered' | 'closed'

export interface RFI {
  id: ID
  code: string
  subject: string
  question: string
  projectId: ID
  towerId?: ID
  workPackageId?: ID
  drawingRef: string
  raisedById: ID
  /** Internal person chasing the answer */
  ownerId: ID
  /** Consultant the question is with */
  sentToId: ID
  raisedOn: ISODate
  responseBy: ISODate
  response?: { body: string; byId: ID; at: ISOTime }
  status: RFIStatus
  priority: Priority
  escalated?: Escalation
  related: RecordRef[]
  source?: MessageSource
  createdAt: ISOTime
}

export type MRStage =
  | 'pm_review'
  | 'procurement'
  | 'vendor_confirmed'
  | 'po_created'
  | 'delivery'
  | 'fulfilled'
  | 'changes_requested'
  | 'rejected'

export type Urgency = 'normal' | 'urgent' | 'critical'

export interface MaterialRequest {
  id: ID
  code: string
  projectId: ID
  towerId?: ID
  workPackageId?: ID
  material: string
  spec: string
  qty: number
  unit: string
  requiredBy: ISODate
  urgency: Urgency
  reason: string
  stage: MRStage
  createdById: ID
  procurementId: ID
  vendorId?: ID
  expectedDelivery?: ISODate
  poIds: ID[]
  deliveryIds: ID[]
  receivedQty: number
  stageTimes: Partial<Record<MRStage | 'submitted', ISOTime>>
  related: RecordRef[]
  source?: MessageSource
  createdAt: ISOTime
}

export type POStatus = 'pending' | 'approved' | 'rejected' | 'changes_requested'

export interface POLine {
  material: string
  spec: string
  qty: number
  unit: string
  /** Absent when the viewer has no financial visibility */
  unitPrice?: number
}

export interface PurchaseOrder {
  id: ID
  code: string
  vendorId: ID
  projectId: ID
  towerId?: ID
  lines: POLine[]
  /** Absent when the viewer has no financial visibility */
  total?: number
  status: POStatus
  deliveryDate: ISODate
  mrIds: ID[]
  deliveryIds: ID[]
  createdById: ID
  createdAt: ISOTime
}

export type DeliveryStatus = 'expected' | 'delayed' | 'received' | 'partial' | 'discrepancy'

export interface Delivery {
  id: ID
  code: string
  projectId: ID
  towerId?: ID
  poId?: ID
  mrId?: ID
  vendorId: ID
  material: string
  qty: number
  unit: string
  receivedQty: number
  expected: ISODate
  originalExpected: ISODate
  status: DeliveryStatus
  note?: string
  loggedById?: ID
  loggedAt?: ISOTime
}

export interface MaterialStock {
  id: ID
  projectId: ID
  towerId?: ID
  workPackageId?: ID
  material: string
  spec: string
  unit: string
  onHand: number
  dailyBurn: number
}

export type DPRStatus = 'draft' | 'submitted' | 'reviewed'

export interface Photo {
  id: ID
  name: string
  size: number
  thumb?: string
  /** Marks drawn on the photo, each with an optional comment */
  marks?: PhotoMark[]
}

export type MarkTool = 'pin' | 'arrow' | 'circle' | 'pen'
export type MarkColour = 'red' | 'yellow' | 'blue'

/** One mark on a photo. Points are fractions of the photo's width and height, so marks fit any size. */
export interface PhotoMark {
  id: ID
  tool: MarkTool
  colour: MarkColour
  points: [number, number][]
  comment?: string
  byId: ID
  at: ISOTime
}

export interface DailyProgressReport {
  id: ID
  code: string
  projectId: ID
  towerId?: ID
  location: string
  date: ISODate
  workCompleted: string
  quantities: string
  workforce: number
  equipment: string
  blockers: string
  safety: string
  photos: Photo[]
  /** Workers by contractor; their bills depend on it */
  crews?: { contractorId: ID; count: number }[]
  /** Work types that moved ahead today */
  progressUpdates?: { workPackageId: ID; from: number; to: number }[]
  status: DPRStatus
  createdById: ID
  submittedAt?: ISOTime
  reviewedById?: ID
  reviewedAt?: ISOTime
  reviewNote?: string
}

export type SiteUpdateType = 'progress' | 'workforce' | 'photos'

export interface SiteUpdate {
  id: ID
  code: string
  type: SiteUpdateType
  title: string
  note: string
  projectId: ID
  towerId?: ID
  workPackageId?: ID
  byId: ID
  at: ISOTime
  progress?: { from: number; to: number }
  trades?: { trade: string; count: number }[]
  total?: number
  photos?: Photo[]
}

export type DocumentCategory =
  | 'Drawing'
  | 'Cost list'
  | 'Site report'
  | 'Order'
  | 'Contract'
  | 'Question attachment'
  | 'Photo'
  | 'Other'

export interface OrbitDocument {
  id: ID
  name: string
  category: DocumentCategory
  projectId: ID
  towerId?: ID
  revision?: string
  uploadedById: ID
  at: ISOTime
  size: number
  /** Commercial documents: not visible without financial access */
  financial?: boolean
  ref?: RecordRef
  summary?: string
  thumb?: string
}

export type ApprovalType =
  | 'purchase_order'
  | 'material_request'
  | 'vendor_selection'
  | 'drawing_revision'
  | 'change_order'
  | 'pour_card'

export type ApprovalStatus = 'pending' | 'approved' | 'rejected' | 'changes_requested'

export interface Approval {
  id: ID
  code: string
  type: ApprovalType
  title: string
  summary: string
  projectId: ID
  towerId?: ID
  workPackageId?: ID
  requestedById: ID
  approverId: ID
  /** Absent when the viewer has no financial visibility */
  amount?: number
  subject?: RecordRef
  /** A site-store purchase order this approval decides */
  storePoId?: ID
  status: ApprovalStatus
  due: ISODate
  priority: Priority
  details: { label: string; value: string }[]
  /** What we paid last time for the same thing, and how many prices were compared */
  priceCheck?: { lastRate: number; rate: number; unit: string; quotes: number }
  /** Checks that must all be done before this can be approved, e.g. a pour card */
  checklist?: ChecklistItem[]
  related: RecordRef[]
  decidedAt?: ISOTime
  decidedById?: ID
  decisionNote?: string
  createdAt: ISOTime
}

export interface ChecklistItem {
  id: ID
  label: string
  done: boolean
  byId?: ID
  at?: ISOTime
}

export interface Comment {
  id: ID
  ref: RecordRef
  authorId: ID
  body: string
  at: ISOTime
}

export interface Activity {
  id: ID
  ref?: RecordRef
  projectId?: ID
  actorId: ID
  text: string
  at: ISOTime
}

export type NotificationKind =
  | 'approval'
  | 'assignment'
  | 'comment'
  | 'delivery'
  | 'escalation'
  | 'rfi'
  | 'dpr'
  | 'mention'
  | 'material'

export interface OrbitNotification {
  id: ID
  userId: ID
  kind: NotificationKind
  title: string
  body: string
  ref?: RecordRef
  conversationId?: ID
  projectId?: ID
  at: ISOTime
  read: boolean
}

export interface Attachment {
  id: ID
  name: string
  size: number
  docId?: ID
  /** Small JPEG data-URI for image attachments, e.g. photos sent in chat */
  thumb?: string
}

export interface Conversation {
  id: ID
  kind: 'channel' | 'dm'
  name: string
  topic?: string
  projectId?: ID
  memberIds: ID[]
  createdById: ID
  createdAt: ISOTime
  /** Grouping in the conversation list */
  group?: 'Company' | 'Projects' | 'Site'
}

export interface Message {
  id: ID
  conversationId: ID
  senderId: ID
  body: string
  at: ISOTime
  replyToId?: ID
  attachments: Attachment[]
  mentions: ID[]
  readBy: ID[]
  links: RecordRef[]
  /** System lines, e.g. "created a task from this message" */
  system?: boolean
  editedAt?: ISOTime
}

export interface AskSource {
  ref: RecordRef
  label: string
}

export type AskActionType =
  | 'create_followup'
  | 'assign_task'
  | 'escalate'
  | 'generate_report'
  | 'open_form'

export interface AskAction {
  id: string
  label: string
  type: AskActionType
  ref?: RecordRef
  projectId?: ID
  title?: string
  assigneeId?: ID
  reportTitle?: string
  reportBody?: string
  form?: FormKind
  prefill?: Record<string, unknown>
  doneLabel?: string
  doneRef?: RecordRef
}

export interface AskTurn {
  id: ID
  role: 'user' | 'orbit'
  text: string
  at: ISOTime
  items?: { title: string; lines: string[]; ref?: RecordRef }[]
  sources?: AskSource[]
  actions?: AskAction[]
}

export interface DB {
  company: Company
  users: User[]
  orgs: Organisation[]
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
  comments: Comment[]
  activity: Activity[]
  notifications: OrbitNotification[]
  conversations: Conversation[]
  messages: Message[]
  ask: Record<PersonaId, AskTurn[]>
  /** Unit-by-stage building: the sequence of work, the units, and QC */
  sequences: Record<ID, StageDef[]>
  zones: Zone[]
  units: Unit[]
  unitStages: UnitStage[]
  inspections: Inspection[]
  weekPlans: WeekPlan[]
  /** Site stores, BOQ-bound: the RealX replacement */
  boq: BOQItem[]
  storeRequests: StoreRequest[]
  issueNotes: IssueNote[]
  indents: Indent[]
  storePOs: StorePO[]
  grns: GoodsReceipt[]
  /** Where issued material went at each unit, and leftovers sent back */
  materialUses: MaterialUse[]
  materialReturns: MaterialReturn[]
  /** Daily worker counts by site engineer */
  headcounts: Headcount[]
  /** The numbers each project report was sent with, so the next one can show what changed */
  reportSnapshots: ReportSnapshot[]
  reconciliations: Reconciliation[]
  realxImports: { projectId: ID; at: ISOTime; byId: ID; file: string; rows: number }[]
  /** Insights handled or dismissed, by insight id */
  handledInsights: string[]
  /** First-class Non-Conformance Reports (standalone & inspection-linked) */
  ncrs?: NCR[]
  /** First-class Material / Need / Gate Passes with edit & delete/void */
  materialPasses?: MaterialPass[]
  /** First-class Invoices & Contractor RA Bills (finance-gated) */
  invoices?: Invoice[]
  /** First-class Safety Inspections, Permits-to-Work (PTW) & Toolbox Talks */
  safetyInspections?: SafetyInspection[]
  /** Unified R2/local attachments (images, videos, documents) with descriptions */
  mediaAttachments?: MediaAttachment[]
  counters: Record<string, number>
}

export type SafetyInspectionKind = 'inspection' | 'ptw' | 'toolbox_talk' | 'hazard_audit'
export type SafetyInspectionStatus = 'open' | 'active' | 'action_required' | 'closed' | 'revoked'

export interface SafetyCheckItem {
  label: string
  result?: 'ok' | 'fault' | 'na'
  note?: string
}

export interface SafetyInspection {
  id: ID
  code: string
  projectId: ID
  unitId?: ID
  kind: SafetyInspectionKind
  title: string
  location: string
  status: SafetyInspectionStatus
  severity: Priority
  permitType?: string
  permitValidUntil?: string
  attendeesCount: number
  checklist: SafetyCheckItem[]
  notes: string
  photos: Photo[]
  conductedById: ID
  assignedToId?: ID
  linkedIssueId?: ID
  linkedNcrId?: ID
  createdAt: ISOTime
  updatedAt?: ISOTime
}

export type MediaType = 'image' | 'video' | 'document'

export interface MediaAttachment {
  id: ID
  projectId?: ID
  entityKind: RecordKind | 'project' | 'unit' | 'message'
  entityId: ID
  mediaType: MediaType
  category: string
  title: string
  description: string
  fileName: string
  url: string
  thumbUrl?: string
  mimeType: string
  sizeBytes: number
  durationSec?: number
  marks?: PhotoMark[]
  isFinancial?: boolean
  uploadedById: ID
  createdAt: ISOTime
}

export type NCRStatus = 'open' | 'in_rework' | 'awaiting_qc' | 'closed' | 'void'
export type NCRSeverity = 'minor' | 'major' | 'critical'

export interface NCR {
  id: ID
  ncrCode: string
  projectId: ID
  unitId?: ID
  stageId?: ID
  inspectionId?: ID
  title: string
  description: string
  severity: NCRSeverity
  location: string
  rootCause: string
  capaAction: string
  status: NCRStatus
  reworkRound: number
  raisedById: ID
  assignedToId: ID
  verifiedById?: ID
  fixBy: ISODate
  reworkNote?: string
  verificationNote?: string
  voidReason?: string
  createdAt: ISOTime
  closedAt?: ISOTime
}

export type MaterialPassType = 'need_pass' | 'material_issue' | 'gate_out' | 'gate_in' | 'transfer' | 'return'
export type MaterialPassStatus = 'draft' | 'pending_approval' | 'approved' | 'issued' | 'gate_verified' | 'completed' | 'void'

export interface MaterialPassItem {
  itemId?: ID
  name: string
  spec?: string
  qty: number
  unit: string
  issuedQty?: number
}

export interface MaterialPass {
  id: ID
  passCode: string
  projectId: ID
  unitId?: ID
  zoneId?: ID
  passType: MaterialPassType
  title: string
  description: string
  urgency: Urgency
  status: MaterialPassStatus
  linkedDelayIssueId?: ID
  linkedStoreRequestId?: ID
  items: MaterialPassItem[]
  requestedById: ID
  approvedById?: ID
  issuedById?: ID
  neededBy: ISODate
  takenByName: string
  takenByPhone?: string
  vehicleNumber?: string
  securityGateNote?: string
  voidReason?: string
  createdAt: ISOTime
  issuedAt?: ISOTime
  gateVerifiedAt?: ISOTime
}

export type InvoiceType = 'ra_bill' | 'vendor_invoice' | 'advance' | 'retention_release'
export type InvoiceStatus =
  | 'draft'
  | 'submitted'
  | 'pm_verified'
  | 'commercial_checked'
  | 'approved'
  | 'rework_requested'
  | 'rejected'
  | 'paid'
  | 'void'

export interface InvoiceLineItem {
  description: string
  qty: number
  unit: string
  rateInr: number
  amountInr: number
}

export interface Invoice {
  id: ID
  invoiceCode: string
  projectId: ID
  orgId: ID
  poId?: ID
  reconciliationId?: ID
  invoiceType: InvoiceType
  invoiceNumber: string
  title: string
  description: string
  invoiceDate: ISODate
  dueDate: ISODate
  lineItems: InvoiceLineItem[]
  subtotalInr: number
  gstInr: number
  retentionInr: number
  recoveryDeductionInr: number
  netPayableInr: number
  status: InvoiceStatus
  submittedById: ID
  verifiedById?: ID
  approvedById?: ID
  decisionNote?: string
  createdAt: ISOTime
  paidAt?: ISOTime
}

/* ── Building unit by unit: sequence of work, QC and the week plan ── */

/** Who does a stage: the contractor's crew, or the survey team marking the ground */
export type StageBy = 'contractor' | 'survey'

/** One step of the sequence of work. Every unit of a project walks the same steps. */
export interface StageDef {
  id: ID
  name: string
  /** Two or three letters for the progress grid header */
  short: string
  group: 'Foundation' | 'Structure' | 'Walls and services' | 'Finishes'
  by: StageBy
  /** QC must check before the work starts, e.g. steel and shuttering before a pour */
  checkBefore?: boolean
  /** What QC checks when the work is done */
  checklist: string[]
  /** Checked before the work starts, when checkBefore is set */
  beforeChecklist?: string[]
  /** Contractor that does this stage */
  contractorId?: ID
}

/** A road of villas, or a tower */
export interface Zone {
  id: ID
  projectId: ID
  name: string
  kind: 'road' | 'tower'
  /** For a tower zone: the tower it stands for */
  towerId?: ID
}

/** A villa, or one floor of a tower: the thing that goes through the stages */
export interface Unit {
  id: ID
  projectId: ID
  zoneId: ID
  code: string
  name: string
  typology: string
  engineerId: ID
  /** Stages 0..doneThrough-1 are approved by QC */
  doneThrough: number
  /** For a floor of a tower: which floor, 1 up */
  floor?: number
  /** e.g. buyer asked to turn a 3BHK into a 4BHK */
  change?: string
}

export type UnitStageStatus =
  | 'waiting'        // cannot start: material, survey or an earlier stage
  | 'survey'         // the survey team has been asked to mark
  | 'check_before'   // QC asked to check before work starts
  | 'in_progress'
  | 'qc'             // work done, QC asked to inspect
  | 'rework'         // QC found faults; fix by the date, then ask again
  | 'approved'

/** Live state of one stage on one unit. Stages with no record are worked out from doneThrough. */
export interface UnitStage {
  id: ID
  projectId: ID
  unitId: ID
  stageId: ID
  status: UnitStageStatus
  waitingFor?: string
  startedAt?: ISOTime
  approvedAt?: ISOTime
  photos: Photo[]
  inspectionIds: ID[]
}

export type InspectionKind = 'before' | 'after' | 'survey'
export type InspectionStatus = 'requested' | 'rework' | 'approved'
export type CheckResult = 'ok' | 'fault' | 'na'

export interface Observation {
  id: ID
  text: string
  severity: 'minor' | 'major'
  /** Major faults become a non-conformance report */
  ncrCode?: string
  photo?: Photo
  fixBy: ISODate
  status: 'open' | 'fixed' | 'closed'
  fixedNote?: string
  fixedPhoto?: Photo
  fixedAt?: ISOTime
  closedAt?: ISOTime
  raisedAt: ISOTime
}

/** Request for inspection: the site asks, QC checks, approves or sends it back */
export interface Inspection {
  id: ID
  code: string
  projectId: ID
  unitId: ID
  stageId: ID
  unitStageId: ID
  kind: InspectionKind
  status: InspectionStatus
  requestedById: ID
  requestedAt: ISOTime
  note?: string
  photos: Photo[]
  inspectorId: ID
  /** 1 for the first visit, 2 and up for reinspections */
  round: number
  checks: { label: string; result?: CheckResult }[]
  observations: Observation[]
  decidedAt?: ISOTime
}

export interface PlanLine {
  id: ID
  unitId?: ID
  stageId?: ID
  /** Work that is not on a unit, e.g. avenue plants on Road 15 */
  text?: string
  zoneId?: ID
  waitingFor?: string
  /** Only for free-text lines: units are done when QC approves them */
  done?: boolean
}

/** What a site engineer commits to on Monday */
export interface WeekPlan {
  id: ID
  projectId: ID
  engineerId: ID
  /** Monday of the week */
  weekOf: ISODate
  postedAt: ISOTime
  lines: PlanLine[]
}

/* ── Site stores: every quantity is held to the BOQ ── */

export interface BOQItem {
  id: ID
  projectId: ID
  code: string
  name: string
  group: string
  unit: string
  /** Total the BOQ allows for the project */
  boqQty: number
  /** BOQ rate in rupees per unit */
  rate: number
  /** What one unit should use, by typology, e.g. { '3BHK': 2.4, '4BHK': 2.8 } */
  perUnit?: Record<string, number>
  /** Stages this material goes into */
  stageIds?: ID[]
  /** Totals carried over from RealX before Orbit took over */
  carried: { ordered: number; received: number; issued: number; byContractor?: Record<ID, number> }
  /** Wastage the contract allows before material is recovered, in percent */
  wastagePct?: number
}

export type StoreRequestStatus = 'open' | 'part_issued' | 'issued' | 'rejected'

/** Material requisition: a site engineer asks the site store for material for a unit and stage */
export interface StoreRequest {
  id: ID
  code: string
  projectId: ID
  itemId: ID
  qty: number
  unitId?: ID
  stageId?: ID
  zoneId?: ID
  requestedById: ID
  requestedAt: ISOTime
  neededBy: ISODate
  note?: string
  status: StoreRequestStatus
  issuedQty: number
  rejectNote?: string
}

/** Material issue note: what left the store, to whom, for which unit */
export interface IssueNote {
  id: ID
  code: string
  projectId: ID
  requestId?: ID
  itemId: ID
  qty: number
  unitId?: ID
  stageId?: ID
  contractorId?: ID
  /** Site engineer the material was issued to */
  engineerId?: ID
  issuedById: ID
  takenBy: string
  at: ISOTime
}

/**
 * Site engineer's account of material at a unit: what went into the work, into rework,
 * was wasted, went back to the store, or moved to another unit. What is not accounted
 * for stays at the unit as leftover.
 */
export interface MaterialUse {
  id: ID
  code: string
  projectId: ID
  itemId: ID
  unitId: ID
  stageId?: ID
  engineerId: ID
  used: number
  rework: number
  wasted: number
  returned: number
  moved: number
  movedToUnitId?: ID
  /** The QC inspection whose faults the rework fixed */
  reworkInspectionId?: ID
  /** Return note made for what went back */
  returnId?: ID
  note?: string
  at: ISOTime
}

export type ReturnStatus = 'pending' | 'received'

/** Leftover material sent back to the store from a villa/unit, task, or issue; the store checks it in */
export interface MaterialReturn {
  id: ID
  code: string
  projectId: ID
  itemId: ID
  unitId?: ID
  linkedTaskId?: ID
  linkedIssueId?: ID
  engineerId: ID
  qty: number
  reason?: string
  conditionNote?: string
  status: ReturnStatus
  receivedQty?: number
  receivedById?: ID
  receivedAt?: ISOTime
  at: ISOTime
}

/* ── Project reports ── */

/** The numbers a project stood at when a report went out */
export interface ReportMetrics {
  progress: number
  likelyFinish: ISODate
  /** Days the likely finish is behind the promised date */
  delay: number
  money?: { spent: number; committed: number; likelyCost: number; billsWaiting: number }
  sold: number
  stopped: number
  decisions: number
  safeDays: number
  /** Villa and floor-by-floor projects */
  build?: { units: number; finished: number; stagesApproved: number; rework: number; ncrs: number; waiting: number; withQC: number }
  workers?: number
  /** Share of material put in that was wasted, by value */
  wastePct?: number
}

export interface ReportSnapshot {
  id: ID
  projectId: ID
  at: ISOTime
  byId: ID
  metrics: ReportMetrics
}

/* ── Daily headcount ── */

export interface HeadcountTeam {
  team: string
  count: number
}

/** A site engineer's morning count of workers, by contractor and by team */
export interface Headcount {
  id: ID
  projectId: ID
  engineerId: ID
  date: ISODate
  contractors: { contractorId: ID; teams: HeadcountTeam[] }[]
  note?: string
  at: ISOTime
}

export type IndentStatus = 'pending' | 'ordered' | 'rejected'

/** Purchase indent: the site store asks the project manager to buy, within the BOQ balance */
export interface Indent {
  id: ID
  code: string
  projectId: ID
  itemId: ID
  qty: number
  raisedById: ID
  raisedAt: ISOTime
  neededBy: ISODate
  reason: string
  status: IndentStatus
  poId?: ID
}

export type StorePOStatus = 'pending' | 'approved' | 'rejected' | 'part_received' | 'received'

export interface StorePOLine { itemId: ID; qty: number; rate: number }

/** Purchase order the project manager makes from the store's indents; head office approves it */
export interface StorePO {
  id: ID
  code: string
  projectId: ID
  vendorId: ID
  lines: StorePOLine[]
  indentIds: ID[]
  createdById: ID
  createdAt: ISOTime
  deliveryBy: ISODate
  status: StorePOStatus
  approvalId?: ID
  decidedById?: ID
  decidedAt?: ISOTime
}

/** Goods receipt note: what came in at the gate against a PO */
export interface GoodsReceipt {
  id: ID
  code: string
  projectId: ID
  poId: ID
  lines: { itemId: ID; received: number; accepted: number }[]
  challan: string
  vehicle?: string
  note?: string
  receivedById: ID
  at: ISOTime
}

/* ── Contractor material reconciliation ── */

export interface ReconLine {
  itemId: ID
  /** Issued to the contractor, before and after the move from RealX */
  issued: number
  /** What QC-approved work should have used, by the BOQ per-unit quantities */
  due: number
  wastagePct: number
  /** Allowance for work started but not yet approved */
  inHand: number
  /** Issued beyond due + wastage + in hand, since the start */
  over: number
  /** Of that, already charged back in earlier reconciliations */
  recovered: number
  /** Charged back this time */
  recoverQty: number
  /** Rupees per unit charged back: BOQ rate plus handling */
  rate: number
  recovery: number
  /** Units whose approved work is counted */
  units: number
}

export type ReconStatus = 'draft' | 'shared' | 'agreed' | 'disputed' | 'to_billing'

/** A saved reconciliation for one contractor, frozen at the day it was made */
export interface Reconciliation {
  id: ID
  code: string
  projectId: ID
  contractorId: ID
  asOf: ISODate
  preparedById: ID
  preparedAt: ISOTime
  lines: ReconLine[]
  status: ReconStatus
  note?: string
  history: { at: ISOTime; byId: ID; text: string }[]
}
