import { todayIST } from '@/data/clock'
import type { FormKind, ID, RecordRef } from '@/types'
import { daysBetween, num } from './format'
import { can } from './permissions'
import type { Scope } from './scope'

export type InsightAction =
  | { type: 'form'; label: string; form: FormKind; prefill?: Record<string, unknown> }
  | { type: 'followup'; label: string; title: string; description: string; assigneeId: ID; projectId: ID; towerId?: ID; workPackageId?: ID; related: RecordRef[]; done: string }
  | { type: 'escalate_rfi'; label: string; rfiId: ID; toId?: ID; note: string; done: string }
  | { type: 'request_dprs'; label: string; projectIds: ID[]; done: string }
  | { type: 'notify_pm'; label: string; conversationId: ID; body: string; links: RecordRef[]; done: string }
  | { type: 'open_chat'; label: string; conversationId: ID }
  | { type: 'open_record'; label: string; ref: RecordRef }

export interface Insight {
  id: string
  projectId?: ID
  severity: 'critical' | 'warning'
  finding: string
  suggestion: string
  sources: RecordRef[]
  actions: InsightAction[]
}

/** Key recording that one action on an insight has been taken */
export function actionKey(insightId: string, label: string) {
  return `${insightId}#${label}`
}

/**
 * Rules over live state. Nothing here is stored: fix the record and the insight disappears.
 * Reads only the persona's scoped data, so nobody is told about records they can't open.
 */
export function computeInsights(scope: Scope): Insight[] {
  const { user, db, view } = scope
  const out: Insight[] = []
  const today = todayIST()
  const projectName = (id: ID) => db.projects.find((p) => p.id === id)?.name ?? ''
  const isSite = user.role === 'site_engineer'
  const isPM = user.role === 'project_manager'

  // Delayed delivery holding up work
  for (const d of view.deliveries) {
    if (d.status !== 'delayed') continue
    const delay = daysBetween(d.originalExpected, d.expected)
    const mr = db.materialRequests.find((m) => m.id === d.mrId)
    const blocked = view.tasks.filter((t) => t.status === 'blocked' && t.blockedBy?.some((b) => b.kind === 'delivery' && b.id === d.id))
    const sources: RecordRef[] = [{ kind: 'delivery', id: d.id }]
    if (d.poId) sources.push({ kind: 'purchase_order', id: d.poId })
    if (mr) sources.push({ kind: 'material_request', id: mr.id })
    blocked.slice(0, 1).forEach((t) => sources.push({ kind: 'task', id: t.id }))
    // A late delivery holding nothing up is already in the summary; it isn't an insight
    if (!blocked.length) continue
    const followUp = {
      type: 'followup' as const,
      title: `Follow up with purchase team: ${d.code} ${d.material}`,
      description: `${d.material} on ${d.code} is ${delay} days late. Get a sure sending time or find another supplier.`,
      assigneeId: mr?.procurementId ?? 'u-imran',
      projectId: d.projectId, towerId: d.towerId, workPackageId: mr?.workPackageId,
      related: sources,
    }
    const isSteelA = d.id === 'd-5021'

    if (isSite) {
      out.push({
        id: `delivery-${d.id}`, projectId: d.projectId, severity: 'critical',
        finding: isSteelA ? `Steel for Floor 13 columns is ${delay} days late.` : `${d.material.split(',')[0]} delivery is ${delay} days late.`,
        suggestion: 'Move the crew to other work. Tell the project manager. Follow up with the purchase team.',
        sources,
        actions: [
          { type: 'form', label: 'Change work plan', form: 'task', prefill: { projectId: d.projectId, towerId: d.towerId, workPackageId: mr?.workPackageId, title: 'Move crew while steel is late', description: `Move shuttering and steel crews to other work until ${d.code} comes.`, assigneeId: user.id, priority: 'high', dueOffset: 0 } },
          { type: 'notify_pm', label: 'Tell project manager', conversationId: 'c-site-a', body: `${d.code} is ${delay} days late. Stock is enough for today only. Moving the crew to other work.`, links: [{ kind: 'delivery', id: d.id }], done: 'Project manager told in Site — Tower A' },
          { ...followUp, label: 'Follow up', done: 'Follow-up given to purchase team' },
        ],
      })
    } else if (isPM && isSteelA) {
      out.push({
        id: `delivery-${d.id}`, projectId: d.projectId, severity: 'critical',
        finding: "Tower A slab work has stopped. Steel has not come.",
        suggestion: `${d.code} is ${delay} days late. Stock is enough for today only. Get a sure date or order part from another supplier.`,
        sources,
        actions: [
          { type: 'open_chat', label: 'Call purchase team', conversationId: 'dm-karthik-imran' },
          { ...followUp, label: 'Give follow-up', done: 'Follow-up given to Imran Qureshi' },
          { type: 'open_record', label: 'See other suppliers', ref: { kind: 'delivery', id: d.id } },
        ],
      })
    } else {
      out.push({
        id: `delivery-${d.id}`, projectId: d.projectId, severity: 'critical',
        finding: `${d.material.split(',')[0]} delivery for ${projectName(d.projectId)} is ${delay} days late. ${blocked.length} ${blocked.length === 1 ? 'task is' : 'tasks are'} stopped.`,
        suggestion: 'Give a follow-up to the purchase team. Get a sure date.',
        sources,
        actions: [{ ...followUp, label: 'Give follow-up', done: 'Follow-up given to purchase team' }],
      })
    }
  }

  // Stock running out with nothing on order
  for (const s of view.stock) {
    const runway = s.dailyBurn > 0 ? Math.floor(s.onHand / s.dailyBurn) : Infinity
    if (runway > 5) continue
    const openMR = db.materialRequests.some(
      (m) =>
        m.projectId === s.projectId &&
        m.material === s.material &&
        (s.towerId ? m.towerId === s.towerId : true) &&
        m.stage !== 'fulfilled' &&
        m.stage !== 'rejected',
    )
    if (openMR) continue
    const words = ['zero', 'one', 'two', 'three', 'four', 'five']
    const qty = s.unit === 'bags' ? 2000 : Math.ceil(s.dailyBurn * 14)
    out.push({
      id: `stock-${s.id}`, projectId: s.projectId, severity: 'warning',
      finding: `${s.material} stock at ${projectName(s.projectId).replace('Hallmark ', '')} will finish in ${words[runway] ?? runway} days.`,
      suggestion: `${num(s.onHand)} ${s.unit} in stock. About ${num(s.dailyBurn)} ${s.unit} used per day. No request yet. Ask for material.`,
      sources: s.workPackageId ? [{ kind: 'work_package', id: s.workPackageId }] : [],
      actions: can(user, 'mr.create')
        ? [{
            type: 'form', label: 'Ask for material', form: 'material_request',
            prefill: { projectId: s.projectId, towerId: s.towerId ?? (isSite ? user.towerIds?.[0] : undefined), workPackageId: s.workPackageId, material: s.material, spec: s.spec, qty, unit: s.unit, urgency: 'urgent', reason: `Stock left for about ${runway} days.`, requiredByOffset: Math.max(runway - 1, 1) },
          }]
        : [],
    })
  }

  // RFI pending too long
  if (!isSite) {
    for (const r of view.rfis) {
      if (r.status !== 'open' || r.escalated) continue
      const pending = daysBetween(r.raisedOn, today)
      if (pending < 5) continue
      const consultant = db.users.find((u) => u.id === r.sentToId)
      const blocked = view.tasks.filter((t) => t.status === 'blocked' && t.blockedBy?.some((b) => b.kind === 'rfi' && b.id === r.id))
      out.push({
        id: `rfi-${r.id}`, projectId: r.projectId, severity: 'warning',
        finding: `${r.code} is with ${consultant?.name ?? 'the design team'} for ${pending} days.`,
        suggestion: `${r.subject}${blocked.length ? ' has stopped site work' : ''}. Send to a senior.`,
        sources: [{ kind: 'rfi', id: r.id }, ...blocked.map((t) => ({ kind: 'task' as const, id: t.id }))],
        actions: [{ type: 'escalate_rfi', label: 'Send to senior', rfiId: r.id, toId: r.sentToId, note: `Waiting for ${pending} days. Please answer within 24 hours.`, done: `Sent to senior of ${consultant?.name ?? 'design team'}` }],
      })
    }
  }

  // Projects gone quiet
  if (!isSite) {
    const quiet = view.projects.filter((p) => {
      if (p.dprRequestedAt) return false
      const dates = db.dprs.filter((d) => d.projectId === p.id && d.status !== 'draft').map((d) => d.submittedAt ?? d.date)
      if (!dates.length) return false
      const last = dates.sort().at(-1)!
      return Date.now() - Date.parse(last) > 48 * 3_600_000
    })
    if (quiet.length) {
      const names = quiet.map((p) => p.shortName).join(' and ')
      const count = quiet.length === 1 ? 'One project has' : quiet.length === 2 ? 'Two projects have' : `${quiet.length} projects have`
      out.push({
        id: `dpr-quiet-${quiet.map((p) => p.id).join('-')}`, severity: 'warning',
        finding: `${count} not sent daily reports for 2 days.`,
        suggestion: `${names}. Ask the site engineers for reports.`,
        sources: quiet.flatMap((p) => {
          const last = db.dprs.filter((d) => d.projectId === p.id).sort((a, b) => a.date.localeCompare(b.date)).at(-1)
          return last ? [{ kind: 'dpr' as const, id: last.id }] : []
        }),
        actions: [{ type: 'request_dprs', label: 'Ask for reports', projectIds: quiet.map((p) => p.id), done: 'Reports asked from site engineers' }],
      })
    }
  }

  // Forecast slip that a reallocation can recover
  if (can(user, 'workers.reassign')) {
    for (const w of view.workPackages) {
      if (!w.forecastSlipDays || !w.slipSource) continue
      const from = db.workPackages.find((x) => x.id === w.slipSource!.fromWorkPackageId)
      out.push({
        id: `slip-${w.id}`, projectId: w.projectId, severity: 'critical',
        finding: `${w.name} work at ${projectName(w.projectId)} will likely be ${w.forecastSlipDays} days late.`,
        suggestion: `Move ${w.slipSource.workers} workers from ${from?.name ?? 'other work'}.`,
        sources: [{ kind: 'work_package', id: w.id }, ...view.issues.filter((i) => i.workPackageId === w.id && i.status !== 'resolved').map((i) => ({ kind: 'issue' as const, id: i.id }))],
        actions: [{ type: 'form', label: 'Move workers', form: 'reassign_workers', prefill: { toWorkPackageId: w.id, fromWorkPackageId: w.slipSource.fromWorkPackageId, workers: w.slipSource.workers } }],
      })
    }
  }

  return out
    .filter((i) => !db.handledInsights.includes(i.id))
    .sort((a, b) => (a.severity === b.severity ? 0 : a.severity === 'critical' ? -1 : 1))
}
