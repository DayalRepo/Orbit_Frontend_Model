import { addDays, todayIST } from '@/data/clock'
import type { AskAction, AskSource, AskTurn, ID, PersonaId, Project, RecordRef } from '@/types'
import { daysBetween, fmtDate, inr, num } from './format'
import { can } from './permissions'
import { summarise } from './records'
import { narrow, type Scope, type ScopedData } from './scope'
import { hasUnits } from '@/features/build/model'
import { villaAnswer } from './mock-ai-villa'
import { isCriticalBlocker, myWork, rank, toWorkItems, type WorkItem } from './work-items'

/**
 * Deterministic question answering over the persona's scoped records. Keyword intents only:
 * no model, no network. Anything it can't match gets an honest "couldn't match" reply.
 */

export type AskAnswer = Pick<AskTurn, 'text' | 'items' | 'sources' | 'actions'>

export const SUGGESTIONS: Record<PersonaId, string[]> = {
  executive: [
    'Which projects need me today?',
    'What has stopped work at Treasor?',
    'Which approvals are waiting for me?',
    'Show the biggest problems in all projects.',
    'What must I decide this week?',
  ],
  project_lead: [
    'Which projects need attention today?',
    'What is holding up villas across projects?',
    'Which approvals and POs are waiting?',
    'Show rework past the fix date.',
  ],
  project_manager: [
    'What is holding up villas?',
    "How is each engineer's week going?",
    'Which materials are short?',
    'Which approvals are waiting for me?',
  ],
  site_engineer: [
    'How is my week going?',
    'What is holding up my villas?',
    'Which materials are short?',
  ],
  stores: [
    'Show my requests to issue.',
    'Which materials are running out?',
    'What is holding up villas?',
  ],
  qc: [
    'Show my inspections waiting.',
    'Which villas have rework or NCRs?',
  ],
  safety: [
    'Show open safety hazards across my sites.',
    'Which Permits-to-Work are active today?',
    'Show open safety NCRs.',
  ],
}

const WORDS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten']
const countWord = (n: number) => WORDS[n] ?? String(n)
const dayWord = (n: number) => (n === 1 ? 'a day' : `${(WORDS[n] ?? String(n)).toLowerCase()} days`)

function findProject(q: string, scope: Scope): { project?: Project; denied?: Project } {
  for (const p of scope.db.projects) {
    const names = [p.shortName.toLowerCase(), p.name.toLowerCase(), p.location.toLowerCase().split(',')[0]]
    if (names.some((n) => q.includes(n))) {
      const permitted = scope.allowed.projects.some((x) => x.id === p.id)
      return permitted ? { project: p } : { denied: p }
    }
  }
  return {}
}

interface Ctx {
  scope: Scope
  data: ScopedData
  items: WorkItem[]
  project?: Project
  q: string
}

let actionSeq = 0
const action = (a: Omit<AskAction, 'id'>): AskAction => ({ id: `act-${Date.now()}-${++actionSeq}`, ...a })

function source(ctx: Ctx, ref: RecordRef): AskSource | null {
  const s = summarise(ctx.scope.allowed, ctx.scope.db, ref)
  return s ? { ref, label: s.code === 'Package' || s.code === 'Doc' ? s.title : `${s.code} ${s.title}` } : null
}

function sources(ctx: Ctx, refs: RecordRef[]): AskSource[] {
  const seen = new Set<string>()
  const out: AskSource[] = []
  for (const r of refs) {
    const k = `${r.kind}:${r.id}`
    if (seen.has(k)) continue
    seen.add(k)
    const s = source(ctx, r)
    if (s) out.push(s)
  }
  return out.slice(0, 8)
}

function reportAction(title: string, text: string, items: AskAnswer['items'], projectId: ID | undefined, ctx: Ctx): AskAction {
  const body = [text, ...(items ?? []).map((i, n) => `${n + 1}. ${i.title}\n   ${i.lines.join('\n   ')}`)].join('\n\n')
  return action({ label: 'Save report', type: 'generate_report', reportTitle: title, reportBody: body, projectId: projectId ?? ctx.project?.id ?? ctx.scope.allowed.projects[0]?.id })
}

function userName(ctx: Ctx, id?: ID) {
  return ctx.scope.db.users.find((u) => u.id === id)?.name ?? 'the team'
}

function placeOf(ctx: Ctx, projectId: ID, towerId?: ID) {
  const p = ctx.scope.db.projects.find((x) => x.id === projectId)
  const t = p?.towers.find((x) => x.id === towerId)
  return { p, t, label: t ? t.name : p?.shortName ?? '' }
}

/** Blockers grouped by their cause, so one late truck is one line rather than five */
function collectBlockers(ctx: Ctx) {
  const { data, scope } = ctx
  const { db, user } = scope
  const list: { title: string; lines: string[]; ref: RecordRef; ownerId?: ID; projectId: ID; next: string; causeRef: RecordRef; escalatable?: boolean }[] = []
  const today = todayIST()
  const seenIssues = new Set<ID>()

  for (const d of data.deliveries.filter((x) => x.status === 'delayed')) {
    const delay = daysBetween(d.originalExpected, d.expected)
    const blocked = data.tasks.filter((t) => t.status === 'blocked' && t.blockedBy?.some((b) => b.kind === 'delivery' && b.id === d.id))
    data.issues.filter((i) => i.related.some((r) => r.kind === 'delivery' && r.id === d.id)).forEach((i) => seenIssues.add(i.id))
    if (!blocked.length) continue
    const mr = db.materialRequests.find((m) => m.id === d.mrId)
    const { label } = placeOf(ctx, d.projectId, d.towerId)
    list.push({
      title: `${label} — ${blocked[0].title.replace(/^Fix /, '')}`,
      lines: [`${d.material.split(',')[0]} delivery is ${dayWord(delay)} late.`, 'Who will do it: Purchase team.', 'Next: Find another supplier.'],
      ref: { kind: 'delivery', id: d.id }, ownerId: mr?.procurementId, projectId: d.projectId, next: 'Find another supplier', causeRef: { kind: 'delivery', id: d.id },
    })
  }

  for (const r of data.rfis.filter((x) => x.status === 'open')) {
    const blocked = data.tasks.filter((t) => t.status === 'blocked' && t.blockedBy?.some((b) => b.kind === 'rfi' && b.id === r.id))
    if (!blocked.length) continue
    const days = daysBetween(r.raisedOn, today)
    const { label } = placeOf(ctx, r.projectId, r.towerId)
    const wp = db.workPackages.find((w) => w.id === r.workPackageId)
    const owner = db.users.find((u) => u.id === r.ownerId)
    list.push({
      title: `${label} — ${r.subject.includes('Balcony') ? 'Balcony waterproofing' : wp?.name ?? r.subject}`,
      lines: [`Design team has not answered for ${dayWord(days)}.`, `Who will do it: ${owner?.id === user.id ? 'You' : owner?.title ?? 'Project manager'}.`, r.escalated ? 'Next: Ask the senior again.' : 'Next: Send question to senior.'],
      ref: { kind: 'rfi', id: r.id }, ownerId: r.ownerId, projectId: r.projectId, next: 'Send question to senior', causeRef: { kind: 'rfi', id: r.id }, escalatable: !r.escalated,
    })
  }

  for (const i of data.issues.filter((x) => x.status === 'blocked' && !seenIssues.has(x.id))) {
    const { label } = placeOf(ctx, i.projectId, i.towerId)
    const owner = db.users.find((u) => u.id === i.ownerId)
    list.push({
      title: `${label} — ${i.title}`,
      lines: [`${i.category} problem open for ${dayWord(daysBetween(i.createdAt.slice(0, 10), today))}.`, `Who will do it: ${owner?.id === user.id ? 'You' : owner?.name}.`, i.escalated ? `Next: ${userName(ctx, i.escalated.toId)} will decide.` : 'Next: Send problem to senior.'],
      ref: { kind: 'issue', id: i.id }, ownerId: i.ownerId, projectId: i.projectId, next: 'Fix the problem', causeRef: { kind: 'issue', id: i.id }, escalatable: !i.escalated,
    })
  }

  for (const a of data.approvals.filter((x) => x.status === 'pending')) {
    const blocked = data.tasks.filter((t) => t.status === 'blocked' && t.blockedBy?.some((b) => b.kind === 'approval' && b.id === a.id))
    if (!blocked.length) continue
    const { label } = placeOf(ctx, a.projectId, a.towerId)
    list.push({
      title: `${label} — ${blocked[0].title}`,
      lines: [`Waiting for "${a.title}".`, `Who will do it: ${a.approverId === user.id ? 'You' : userName(ctx, a.approverId)}.`, 'Next: Give approval.'],
      ref: { kind: 'approval', id: a.id }, ownerId: a.approverId, projectId: a.projectId, next: 'Give approval', causeRef: { kind: 'approval', id: a.id },
    })
  }
  return list
}

function blockerAnswer(ctx: Ctx): AskAnswer {
  const blockers = collectBlockers(ctx)
  const where = ctx.project?.shortName ?? 'your projects'
  if (!blockers.length) {
    return { text: `Nothing has stopped work at ${where} right now. No stopped tasks, late deliveries or waiting questions.` }
  }
  const text = blockers.length === 1 ? `One work item at ${where} needs you:` : `${countWord(blockers.length)} work items at ${where} need you:`
  const items = blockers.map((b) => ({ title: b.title, lines: b.lines, ref: b.ref }))
  const first = blockers[0]
  const actions: AskAction[] = [
    action({ label: 'Follow up', type: 'create_followup', title: `Follow up: ${first.title}`, projectId: first.projectId, assigneeId: first.ownerId, ref: first.causeRef }),
  ]
  if (can(ctx.scope.user, 'task.create')) {
    actions.push(action({ label: 'Give task', type: 'open_form', form: 'task', prefill: { projectId: first.projectId, title: first.next, description: first.lines.join(' '), related: [first.causeRef], dueOffset: 1 } }))
  }
  const esc = blockers.find((b) => b.escalatable)
  if (esc && can(ctx.scope.user, 'issue.escalate') && (esc.causeRef.kind === 'issue' || ctx.scope.user.role !== 'site_engineer')) {
    actions.push(action({ label: esc.causeRef.kind === 'rfi' ? 'Send question to senior' : 'Send problem to senior', type: 'escalate', ref: esc.causeRef }))
  }
  actions.push(reportAction(`Work stopped, ${where}`, text, items, first.projectId, ctx))
  return { text, items, sources: sources(ctx, blockers.map((b) => b.causeRef)), actions }
}

function slabAnswer(ctx: Ctx): AskAnswer {
  const { data } = ctx
  const pour = data.approvals.find((a) => a.type === 'pour_card' && a.status === 'pending')
  const steel = data.deliveries.find((d) => d.status === 'delayed' && d.material.startsWith('Steel'))
  const task = data.tasks.find((t) => t.title.toLowerCase().includes('top mat') && t.status !== 'done')
  const shutter = data.tasks.find((t) => t.title.toLowerCase().includes('shuttering') && t.status !== 'done')
  const milestone = data.milestones.filter((m) => /slab pour/i.test(m.name) && m.status !== 'done').sort((a, b) => a.due.localeCompare(b.due))[0]
  const stock = data.stock.find((s) => s.material === 'Steel' && s.towerId === steel?.towerId)

  if (!pour && !steel && !task) return { text: 'Nothing is stopping a slab pour.' }

  const items: AskAnswer['items'] = []
  if (steel) {
    items.push({
      title: 'Steel has not come',
      lines: [
        `${steel.code} is ${dayWord(daysBetween(steel.originalExpected, steel.expected))} late. Now coming ${fmtDate(steel.expected)}.`,
        ...(stock ? [`In stock: ${num(stock.onHand)} ${stock.unit}. Needed: ${num(steel.qty)} ${steel.unit}.`] : []),
        'Who will do it: Purchase team. Next: Find another supplier.',
      ],
      ref: { kind: 'delivery', id: steel.id },
    })
  }
  if (shutter) items.push({ title: 'Shuttering is not finished', lines: [`${shutter.title}, due ${fmtDate(shutter.due)}.`, `Who will do it: ${userName(ctx, shutter.assigneeId)}.`], ref: { kind: 'task', id: shutter.id } })
  if (pour) items.push({ title: 'Pour card needs approval', lines: [`${pour.title}. ${pour.details.find((d) => d.label === 'Open check')?.value ?? ''} is still to check.`, `Who will do it: ${pour.approverId === ctx.scope.user.id ? 'You' : userName(ctx, pour.approverId)}.`], ref: { kind: 'approval', id: pour.id } })

  const text = milestone ? `The next pour is ${milestone.name.replace(/:.*$/, '')} Floor 12, target ${fmtDate(milestone.due)}. ${countWord(items.length)} things are stopping it:` : `${countWord(items.length)} things are stopping the pour:`
  const refs: RecordRef[] = [...(steel ? [{ kind: 'delivery' as const, id: steel.id }] : []), ...(steel?.poId ? [{ kind: 'purchase_order' as const, id: steel.poId }] : []), ...(pour ? [{ kind: 'approval' as const, id: pour.id }] : []), ...(task ? [{ kind: 'task' as const, id: task.id }] : [])]
  const projectId = (steel ?? pour ?? task)!.projectId
  return {
    text,
    items,
    sources: sources(ctx, refs),
    actions: [
      action({ label: 'Follow up', type: 'create_followup', title: 'Confirm steel supply for Floor 12 pour', projectId, assigneeId: 'u-imran', ref: steel ? { kind: 'delivery', id: steel.id } : undefined }),
      reportAction('Next slab pour', text, items, projectId, ctx),
    ],
  }
}

function attentionAnswer(ctx: Ctx): AskAnswer {
  const { data, items } = ctx
  const rows = data.projects
    .map((p) => {
      const own = items.filter((i) => i.projectId === p.id)
      const blockers = own.filter(isCriticalBlocker)
      const overdue = own.filter((i) => i.isOverdue && !i.isDone)
      const mine = own.filter((i) => !i.isDone && i.responsibleId === ctx.scope.user.id)
      return { p, blockers, overdue, mine, score: blockers.length * 3 + mine.length * 2 + overdue.length }
    })
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 4)
  if (!rows.length) return { text: 'No project needs you today.' }
  const list = rows.map((r) => ({
    title: r.p.name,
    lines: [
      r.blockers[0] ? `Main stopped work: ${r.blockers[0].title}.` : `${r.overdue.length} late items.`,
      `${r.blockers.length} very urgent stopped, ${r.overdue.length} late, ${r.mine.length} waiting for you.`,
    ],
    ref: (r.blockers[0] ?? r.mine[0] ?? r.overdue[0])?.ref,
  }))
  const text = `${countWord(rows.length)} ${rows.length === 1 ? 'project needs' : 'projects need'} you today. Most urgent first:`
  return {
    text,
    items: list,
    sources: sources(ctx, rows.flatMap((r) => r.blockers.slice(0, 2).map((b) => b.ref))),
    actions: [reportAction('Projects that need you', text, list, rows[0].p.id, ctx)],
  }
}

function approvalsAnswer(ctx: Ctx): AskAnswer {
  const { user } = ctx.scope
  const pending = ctx.items.filter((i) => i.kind === 'approval' && !i.isDone && i.responsibleId === user.id).sort(rank)
  if (user.role === 'site_engineer') {
    const mine = ctx.items.filter((i) => i.kind === 'approval' && !i.isDone && i.creatorId === user.id)
    if (!mine.length) return { text: 'No requests are waiting for approval. Site engineers ask. They do not approve.' }
    return {
      text: `${countWord(mine.length)} ${mine.length === 1 ? 'request is' : 'requests are'} waiting for approval:`,
      items: mine.map((a) => ({ title: a.title, lines: [`With ${userName(ctx, a.responsibleId)}. ${a.due ? `Needed by ${fmtDate(a.due)}.` : ''}`], ref: a.ref })),
      sources: sources(ctx, mine.map((a) => a.ref)),
    }
  }
  if (!pending.length) return { text: 'Nothing is waiting for you. All your approvals are done.' }
  const total = pending.reduce((s, a) => s + (a.amount ?? 0), 0)
  const list = pending.map((a) => ({
    title: a.title,
    lines: [`${ctx.scope.db.projects.find((p) => p.id === a.projectId)?.shortName}${a.amount ? `, ${inr(a.amount)}` : ''}. Asked by ${userName(ctx, a.creatorId)}.`, `Needed by ${fmtDate(a.due)}.`],
    ref: a.ref,
  }))
  const text = `${countWord(pending.length)} ${pending.length === 1 ? 'approval is' : 'approvals are'} waiting for you${total ? `, ${inr(total)} in all` : ''}:`
  return { text, items: list, sources: sources(ctx, pending.map((a) => a.ref)), actions: [reportAction('Approvals waiting', text, list, pending[0].projectId, ctx)] }
}

function risksAnswer(ctx: Ctx): AskAnswer {
  const blockers = ctx.items.filter(isCriticalBlocker).sort(rank)
  const slips = ctx.data.workPackages.filter((w) => w.forecastSlipDays)
  const late = ctx.data.milestones.filter((m) => m.status === 'delayed')
  const list: NonNullable<AskAnswer['items']> = [
    ...blockers.slice(0, 5).map((b) => ({
      title: b.title,
      lines: [`${ctx.scope.db.projects.find((p) => p.id === b.projectId)?.shortName}${b.amount ? `, ${inr(b.amount)} at risk` : ''}. ${b.status}.`, `Who will do it: ${userName(ctx, b.responsibleId)}.`],
      ref: b.ref,
    })),
    ...slips.map((w) => ({
      title: `${ctx.scope.db.projects.find((p) => p.id === w.projectId)?.shortName} ${w.name} will be ${w.forecastSlipDays} days late`,
      lines: [`Move ${w.slipSource?.workers ?? 0} workers here to catch up.`, `Who will do it: ${userName(ctx, w.managerId)}.`],
      ref: { kind: 'work_package' as const, id: w.id },
    })),
    ...late.map((m) => ({ title: `${m.name} is ${m.delayDays} days late`, lines: [`${ctx.scope.db.projects.find((p) => p.id === m.projectId)?.shortName}.`], ref: m.workPackageId ? { kind: 'work_package' as const, id: m.workPackageId } : undefined })),
  ]
  if (!list.length) return { text: 'No big problems found.' }
  const text = `${countWord(list.length)} big problems in ${ctx.project?.shortName ?? 'your projects'}:`
  return {
    text,
    items: list,
    sources: sources(ctx, list.flatMap((l) => (l.ref ? [l.ref] : []))),
    actions: [reportAction('Big problems', text, list, ctx.project?.id, ctx)],
  }
}

function decisionsAnswer(ctx: Ctx): AskAnswer {
  const horizon = addDays(todayIST(), 7)
  const mine = myWork(ctx.items, ctx.scope.user).filter((i) => (!i.due || i.due <= horizon) && (i.kind === 'approval' || i.isEscalated || i.priority === 'critical' || i.priority === 'high'))
  if (!mine.length) return { text: 'Nothing to decide this week.' }
  const list = mine.slice(0, 6).map((i) => ({
    title: i.title,
    lines: [`${ctx.scope.db.projects.find((p) => p.id === i.projectId)?.shortName}${i.amount ? `, ${inr(i.amount)}` : ''}. Needed by ${i.due ? fmtDate(i.due) : 'this week'}.`],
    ref: i.ref,
  }))
  const text = `${list.length} things to decide this week. Most urgent first:`
  return { text, items: list, sources: sources(ctx, mine.slice(0, 6).map((i) => i.ref)), actions: [reportAction('To decide this week', text, list, mine[0].projectId, ctx)] }
}

function overdueAnswer(ctx: Ctx): AskAnswer {
  const overdue = ctx.items.filter((i) => i.kind === 'task' && i.isOverdue).sort(rank)
  const where = ctx.project?.shortName ?? 'your projects'
  if (!overdue.length) return { text: `No tasks are late in ${where}.` }
  const list = overdue.map((t) => ({
    title: t.title,
    lines: [`${userName(ctx, t.responsibleId)}, ${dayWord(Math.abs(daysBetween(todayIST(), t.due!)))} late. ${t.status}.`],
    ref: t.ref,
  }))
  const first = overdue[0]
  return {
    text: `${countWord(list.length)} ${list.length === 1 ? 'task is' : 'tasks are'} late in ${where}:`,
    items: list,
    sources: sources(ctx, overdue.map((t) => t.ref)),
    actions: [
      action({ label: 'Follow up', type: 'create_followup', title: `Ask about late task: ${first.title}`, projectId: first.projectId, assigneeId: first.responsibleId, ref: first.ref }),
      reportAction(`Late tasks, ${where}`, `${list.length} late`, list, first.projectId, ctx),
    ],
  }
}

function rfiAnswer(ctx: Ctx): AskAnswer {
  const open = ctx.data.rfis.filter((r) => r.status === 'open').sort((a, b) => a.raisedOn.localeCompare(b.raisedOn))
  if (!open.length) return { text: 'No questions are waiting with the design team.' }
  const today = todayIST()
  const list = open.map((r) => ({
    title: `${r.code} ${r.subject}`,
    lines: [`With ${userName(ctx, r.sentToId)} for ${dayWord(daysBetween(r.raisedOn, today))}.${r.responseBy < today ? ' Answer date is over.' : ''}${r.escalated ? ' Sent to senior.' : ''}`, `${ctx.scope.db.projects.find((p) => p.id === r.projectId)?.shortName}, ${r.drawingRef}.`],
    ref: { kind: 'rfi' as const, id: r.id },
  }))
  const oldest = open.find((r) => !r.escalated)
  const actions: AskAction[] = []
  if (oldest && can(ctx.scope.user, 'rfi.manage')) actions.push(action({ label: `Send ${oldest.code} to senior`, type: 'escalate', ref: { kind: 'rfi', id: oldest.id } }))
  actions.push(reportAction('Questions with design team', `${open.length} waiting`, list, open[0].projectId, ctx))
  return { text: `${countWord(open.length)} ${open.length === 1 ? 'question is' : 'questions are'} with the design team. Oldest first:`, items: list, sources: sources(ctx, open.map((r) => ({ kind: 'rfi' as const, id: r.id }))), actions }
}

function dprAnswer(ctx: Ctx): AskAnswer {
  const submitted = ctx.data.dprs.filter((d) => d.status !== 'draft').sort((a, b) => b.date.localeCompare(a.date))
  const wantsThree = /last|three|3|recent/.test(ctx.q)
  const yesterday = addDays(todayIST(), -1)
  const selected = wantsThree ? submitted.slice(0, 3) : submitted.filter((d) => d.date === yesterday)
  const use = selected.length ? selected : submitted.slice(0, 3)
  if (!use.length) return { text: 'No daily reports found.' }
  const list = use.map((d) => {
    const { label } = placeOf(ctx, d.projectId, d.towerId)
    return {
      title: `${label}, ${fmtDate(d.date)}`,
      lines: [d.workCompleted, `Workers: ${d.workforce}.${d.blockers && d.blockers !== 'None.' ? ` Work stopped: ${d.blockers}` : ''}`],
      ref: { kind: 'dpr' as const, id: d.id },
    }
  })
  const text = wantsThree ? `The last ${use.length} daily reports:` : selected.length ? `Work done yesterday, from ${use.length} ${use.length === 1 ? 'report' : 'reports'}:` : 'No report for yesterday. The latest ones:'
  return { text, items: list, sources: sources(ctx, use.map((d) => ({ kind: 'dpr' as const, id: d.id }))), actions: [reportAction('Work done', text, list, use[0].projectId, ctx)] }
}

function followUpAnswer(ctx: Ctx): AskAnswer {
  const { user } = ctx.scope
  const assigned = ctx.items.filter((i) => !i.isDone && i.creatorId === user.id && i.responsibleId !== user.id && (i.isOverdue || i.priority === 'critical' || i.priority === 'high'))
  const mine = myWork(ctx.items, user).filter((i) => i.isOverdue || i.due === todayIST()).slice(0, 5)
  const rows = [...mine, ...assigned].slice(0, 7)
  if (!rows.length) return { text: 'Nothing to follow up today.' }
  const list = rows.map((i) => ({
    title: i.title,
    lines: [`${i.responsibleId === user.id ? 'With you' : `With ${userName(ctx, i.responsibleId)}`}. ${i.isOverdue ? 'Late.' : i.due === todayIST() ? 'Needed today.' : ''}`],
    ref: i.ref,
  }))
  const first = rows[0]
  return {
    text: `${countWord(rows.length)} things to follow up today:`,
    items: list,
    sources: sources(ctx, rows.map((r) => r.ref)),
    actions: [
      action({ label: 'Follow up', type: 'create_followup', title: `Follow up: ${first.title}`, projectId: first.projectId, assigneeId: first.responsibleId, ref: first.ref }),
      reportAction('Follow up today', 'Things to follow up', list, first.projectId, ctx),
    ],
  }
}

function scheduleAnswer(ctx: Ctx): AskAnswer {
  const today = todayIST()
  const towerMatch = ctx.q.match(/tower\s+([ab])/i)
  const towerLabel = towerMatch ? `Tower ${towerMatch[1].toUpperCase()}` : undefined
  const towerIds = towerLabel ? ctx.scope.db.projects.flatMap((p) => p.towers).filter((t) => t.name === towerLabel).map((t) => t.id) : undefined

  // A site engineer asking about a tower they don't run
  if (towerIds && ctx.scope.user.towerIds && !towerIds.some((id) => ctx.scope.user.towerIds?.includes(id))) {
    return { text: `${towerLabel} is not yours. Ask me about ${ctx.scope.db.projects.flatMap((p) => p.towers).find((t) => t.id === ctx.scope.user.towerIds?.[0])?.name}.` }
  }

  const tasks = ctx.data.tasks.filter((t) => t.status !== 'done' && t.due <= today && (!towerIds || (t.towerId && towerIds.includes(t.towerId))))
  const deliveries = ctx.data.deliveries.filter((d) => d.expected === today && d.status !== 'received' && (!towerIds || (d.towerId && towerIds.includes(d.towerId))))
  if (!tasks.length && !deliveries.length) return { text: `No work planned for ${towerLabel ?? 'today'}.` }
  const items = [
    ...deliveries.map((d) => ({ title: `Delivery: ${d.material}`, lines: [`${num(d.qty)} ${d.unit} from ${ctx.scope.db.orgs.find((o) => o.id === d.vendorId)?.name}. Check it and save it.`], ref: { kind: 'delivery' as const, id: d.id } })),
    ...tasks.map((t) => ({ title: t.title, lines: [`${userName(ctx, t.assigneeId)}. ${t.status === 'blocked' ? `Work stopped: ${t.blockedReason}.` : t.due < today ? 'Late.' : 'Needed today.'}`], ref: { kind: 'task' as const, id: t.id } })),
  ]
  const text = `Planned for ${towerLabel ?? 'today'}: ${countWord(tasks.length).toLowerCase()} ${tasks.length === 1 ? 'task' : 'tasks'}${deliveries.length ? ` and ${countWord(deliveries.length).toLowerCase()} ${deliveries.length === 1 ? 'delivery' : 'deliveries'}` : ''}.`
  return { text, items, sources: sources(ctx, items.map((i) => i.ref)), actions: [reportAction(`${towerLabel ?? 'Site'} work plan today`, text, items, ctx.data.projects[0]?.id, ctx)] }
}

function materialsAnswer(ctx: Ctx): AskAnswer {
  const horizon = addDays(todayIST(), 7)
  const open = ctx.data.materialRequests.filter((m) => m.stage !== 'fulfilled' && m.stage !== 'rejected' && m.requiredBy <= horizon).sort((a, b) => a.requiredBy.localeCompare(b.requiredBy))
  const low = ctx.data.stock
    .map((s) => ({ s, days: s.dailyBurn ? Math.floor(s.onHand / s.dailyBurn) : 99 }))
    .filter((x) => x.days <= 5)
  const list = [
    ...open.map((m) => {
      const delay = ctx.scope.db.deliveries.find((d) => m.deliveryIds.includes(d.id) && d.status === 'delayed')
      return {
        title: `${m.material}, ${num(m.qty)} ${m.unit}`,
        lines: [`Needed by ${fmtDate(m.requiredBy)}. ${m.code} is at ${delay ? 'late delivery' : m.stage.replace('_', ' ')}.`, m.reason],
        ref: { kind: 'material_request' as const, id: m.id },
      }
    }),
    ...low
      .filter((x) => !open.some((m) => m.material === x.s.material))
      .map((x) => ({ title: `${x.s.material} stock is low`, lines: [`${num(x.s.onHand)} ${x.s.unit} in stock. About ${x.days} days left. No request yet.`], ref: undefined })),
  ]
  if (!list.length) return { text: 'No materials needed this week.' }
  const first = open[0]
  const lowItem = low.find((x) => !open.some((m) => m.material === x.s.material))
  const actions: AskAction[] = []
  if (lowItem) {
    actions.push(action({ label: `Ask for ${lowItem.s.material.toLowerCase()}`, type: 'open_form', form: 'material_request', prefill: { projectId: lowItem.s.projectId, workPackageId: lowItem.s.workPackageId, towerId: lowItem.s.towerId, material: lowItem.s.material, spec: lowItem.s.spec, qty: lowItem.s.unit === 'bags' ? 2000 : Math.ceil(lowItem.s.dailyBurn * 14), unit: lowItem.s.unit, urgency: 'urgent', reason: 'Stock is low.', requiredByOffset: 4 } }))
  }
  if (first) actions.push(action({ label: 'Follow up', type: 'create_followup', title: `Follow up: ${first.code} ${first.material}`, projectId: first.projectId, assigneeId: first.procurementId, ref: { kind: 'material_request', id: first.id } }))
  return {
    text: `${countWord(list.length)} materials needed this week:`,
    items: list,
    sources: sources(ctx, open.map((m) => ({ kind: 'material_request' as const, id: m.id }))),
    actions,
  }
}

function myTasksAnswer(ctx: Ctx): AskAnswer {
  const mine = myWork(ctx.items, ctx.scope.user).filter((i) => i.kind !== 'approval')
  if (!mine.length) return { text: 'You have no tasks.' }
  const list = mine.slice(0, 8).map((i) => ({ title: i.title, lines: [`${i.status}${i.due ? `, needed by ${fmtDate(i.due)}` : ''}${i.isOverdue ? '. Late.' : '.'}`], ref: i.ref }))
  return { text: `You have ${countWord(mine.length).toLowerCase()} ${mine.length === 1 ? 'task' : 'tasks'}. Most urgent first:`, items: list, sources: sources(ctx, mine.slice(0, 8).map((i) => i.ref)) }
}

function workforceAnswer(ctx: Ctx): AskAnswer {
  const latest = new Map<string, ScopedData['siteUpdates'][number]>()
  ctx.data.siteUpdates
    .filter((u) => u.type === 'workforce')
    .sort((a, b) => a.at.localeCompare(b.at))
    .forEach((u) => latest.set(`${u.projectId}${u.towerId}`, u))
  const rows = Array.from(latest.values())
  if (!rows.length) return { text: 'No worker counts found.' }
  const total = rows.reduce((s, u) => s + (u.total ?? 0), 0)
  const items = rows.map((u) => ({
    title: `${placeOf(ctx, u.projectId, u.towerId).label}, ${u.total} on site`,
    lines: [u.trades?.map((t) => `${t.trade} ${t.count}`).join(', ') ?? ''],
    ref: { kind: 'site_update' as const, id: u.id },
  }))
  return { text: `${num(total)} people on site, from the latest attendance:`, items, sources: sources(ctx, items.map((i) => i.ref)) }
}

function raiseSteelAnswer(ctx: Ctx): AskAnswer {
  const { user } = ctx.scope
  if (!can(user, 'mr.create')) return { text: "You cannot ask for material." }
  const material = /cement/.test(ctx.q) ? 'Cement' : /concrete|rmc/.test(ctx.q) ? 'Ready concrete' : /steel|rebar/.test(ctx.q) ? 'Steel' : ''
  const task = ctx.data.tasks.find((t) => t.formAction?.form === 'material_request' && t.status !== 'done' && t.assigneeId === user.id)
  const useTask = material === 'Steel' && task
  const prefill = useTask
    ? task.formAction!.prefill
    : {
        projectId: ctx.project?.id ?? ctx.scope.selected?.id,
        towerId: user.towerIds?.[0],
        material,
        spec: material === 'Steel' ? 'Fe500D' : material === 'Cement' ? 'OPC 53 grade' : '',
        unit: material === 'Cement' ? 'bags' : material === 'Ready concrete' ? 'cubic m' : 'tons',
        urgency: 'urgent',
      }
  const text = useTask
    ? 'You have a task for this. I filled the request: 12 tons of Fe500D for Tower A Floor 13 column cages. Check it and send.'
    : `I filled a ${material ? material.toLowerCase() : 'material'} request. Add how much and why. Then send.`
  return {
    text,
    sources: useTask ? sources(ctx, [{ kind: 'task', id: task!.id }]) : undefined,
    actions: [action({ label: 'Open request', type: 'open_form', form: 'material_request', prefill: useTask ? { ...prefill, completesTaskId: task!.id } : prefill })],
  }
}

function moneyAnswer(ctx: Ctx): AskAnswer {
  if (!ctx.scope.canSeeFinance) {
    return { text: "Costs are not shown for your role. Ask me about quantity, deliveries or tasks." }
  }
  const pending = ctx.data.approvals.filter((a) => a.status === 'pending' && a.amount)
  const total = pending.reduce((s, a) => s + (a.amount ?? 0), 0)
  const list = pending.sort((a, b) => (b.amount ?? 0) - (a.amount ?? 0)).map((a) => ({ title: a.title, lines: [`${inr(a.amount)}, ${ctx.scope.db.projects.find((p) => p.id === a.projectId)?.shortName}. With ${userName(ctx, a.approverId)}.`], ref: { kind: 'approval' as const, id: a.id } }))
  if (!list.length) return { text: 'No money approvals are waiting.' }
  return { text: `${inr(total)} is waiting for approval, in ${countWord(list.length).toLowerCase()} requests:`, items: list, sources: sources(ctx, list.map((l) => l.ref)) }
}

function statusAnswer(ctx: Ctx): AskAnswer {
  const p = ctx.project ?? ctx.scope.selected
  if (!p) return attentionAnswer(ctx)
  const own = ctx.items.filter((i) => i.projectId === p.id)
  const blockers = own.filter(isCriticalBlocker)
  const next = ctx.data.milestones.filter((m) => m.projectId === p.id && m.status !== 'done').sort((a, b) => a.due.localeCompare(b.due))[0]
  return {
    text: `${p.name} is at ${p.stage.toLowerCase()}, ${p.progress}% done. ${countWord(blockers.length)} very urgent stopped ${blockers.length === 1 ? 'item' : 'items'}.${next ? ` Next target: ${next.name}, ${fmtDate(next.due)}.` : ''}`,
    items: blockers.slice(0, 4).map((b) => ({ title: b.title, lines: [`Who will do it: ${userName(ctx, b.responsibleId)}.`], ref: b.ref })),
    sources: sources(ctx, blockers.slice(0, 4).map((b) => b.ref)),
  }
}

export function answer(query: string, scope: Scope): AskAnswer {
  const q = query.toLowerCase()
  const { project, denied } = findProject(q, scope)
  if (denied) {
    return { text: `${denied.name} is not your project. I cannot answer. You can ask about ${scope.allowed.projects.map((p) => p.shortName).join(' and ')}.` }
  }

  const focus = project?.id ?? scope.selection
  const data = narrow(scope.allowed, focus)
  const ctx: Ctx = { scope, data, project: project ?? scope.selected, q, items: toWorkItems(data, scope.db, scope.canSeeFinance) }

  // Villa sites run on week plans, inspections and the site store: read those first
  if (ctx.project && hasUnits(scope.db, ctx.project.id) && !/approv|sign.?off|cost|budget|₹|lakh|crore|question|design team/.test(q)) {
    const villa = villaAnswer(q, scope, ctx.project)
    if (villa) return villa
  }

  if (/(raise|create|new|make|need|submit|ask for).*(material|steel|rebar|cement|concrete)|material request/.test(q)) return raiseSteelAnswer(ctx)
  if (/slab|pour/.test(q)) return slabAnswer(ctx)
  if (/approv|sign.?off/.test(q)) return approvalsAnswer(ctx)
  if (/decision|decide/.test(q)) return decisionsAnswer(ctx)
  if (/biggest problem|big problem/.test(q)) return risksAnswer(ctx)
  if (/block|holding|stuck|stopp|delaying|problem|work stopped|stopping/.test(q)) return blockerAnswer(ctx)
  if (/attention|need.*today|priorit|should i look/.test(q)) return attentionAnswer(ctx)
  if (/risk|critical/.test(q)) return risksAnswer(ctx)
  if (/overdue|behind/.test(q) || (/\blate\b/.test(q) && !/material|steel|cement|concrete|deliver|supplier|order|question|design team/.test(q))) return overdueAnswer(ctx)
  if (/rfi|consultant|clarification|question|design team/.test(q)) return rfiAnswer(ctx)
  if (/dpr|daily report|report|progress|yesterday|work done/.test(q)) return dprAnswer(ctx)
  if (/follow.?up|chase/.test(q)) return followUpAnswer(ctx)
  if (/my (pending )?(task|work|item)|assigned to me|pending task|to.?do/.test(q)) return myTasksAnswer(ctx)
  if (/schedul|plan|what.*today|happening/.test(q)) return scheduleAnswer(ctx)
  if (/workforce|manpower|labou?r|headcount|workers|on site|attendance|muster/.test(q)) return workforceAnswer(ctx)
  if (/cost|budget|value|amount|price|spend|lakh|crore|₹/.test(q)) return moneyAnswer(ctx)
  if (/material|steel|cement|stock|deliver|rebar|shortage|concrete|supplier|order/.test(q)) return materialsAnswer(ctx)
  if (/status|how is|update on|summary|summarise|summarize/.test(q)) return statusAnswer(ctx)

  return {
    text: "I could not understand that. Ask about work stopped, approvals, questions, materials, deliveries, late tasks, daily reports or workers. Or tap one below.",
  }
}
