import { addDays, nowISO, todayIST } from '@/data/clock'
import { buildIndex, currentOf } from '@/features/build/model'
import { addFlow, headcountTotal, projectFlow, type Flow } from '@/store/flow'
import type { DB, ID, Project, ReportMetrics, ReportSnapshot } from '@/types'
import { fmtDate, inr, num } from './format'
import { delayDays, finishText, floorsDone, moneyOf, budgetText, timeUsedPct } from './project'
import type { Scope } from './scope'
import { isCriticalBlocker, toWorkItems, type WorkItem } from './work-items'

/**
 * The project report people forward to owners and head office: a few plain summary
 * lines, the key numbers with how each moved since the last report, what happened
 * since then, what needs attention and what is next. Built only from what the viewer
 * may see; money only for those with money access.
 */

export type Tone = 'good' | 'bad' | 'neutral'

export interface Kpi {
  label: string
  value: string
  sub?: string
  /** How it moved since the last report */
  delta?: { text: string; tone: Tone }
}

export interface Change {
  tone: Tone
  text: string
  detail?: string
}

export interface ListItem { text: string; meta?: string }

export interface ProjectReport {
  project: Project
  status: { label: string; tone: Tone }
  summary: string[]
  kpis: Kpi[]
  since?: { at: string; by: string }
  changes: Change[]
  stopped: ListItem[]
  decisions: ListItem[]
  next: ListItem[]
  /** Towers and their floors, or how the villas stand */
  site: ListItem[]
}

export interface WeeklyReport {
  title: string
  subtitle: string
  generatedAt: string
  by: string
  projects: ProjectReport[]
}

/* ── The numbers a project stands at now ── */

export function metricsOf(db: DB, p: Project, items: WorkItem[]): ReportMetrics {
  const mine = items.filter((i) => i.projectId === p.id)
  const m: ReportMetrics = {
    progress: p.progress,
    likelyFinish: p.plan.likelyFinish,
    delay: delayDays(p),
    money: p.money ? { spent: p.money.spent, committed: p.money.committed, likelyCost: p.money.likelyCost, billsWaiting: p.money.billsWaiting } : undefined,
    sold: p.homes.sold,
    stopped: mine.filter(isCriticalBlocker).length,
    decisions: mine.filter((i) => i.kind === 'approval' && !i.isDone).length,
    safeDays: p.safeDays,
  }
  if (db.units.some((u) => u.projectId === p.id)) {
    const ix = buildIndex(db, p.id)
    const states = ix.units.map((u) => currentOf(ix, u)?.state)
    m.build = {
      units: ix.units.length,
      finished: ix.units.filter((u) => u.doneThrough >= ix.stages.length).length,
      stagesApproved: ix.units.reduce((s, u) => s + u.doneThrough, 0),
      rework: states.filter((x) => x === 'rework' || x === 'ncr').length,
      ncrs: ix.inspections.flatMap((i) => i.observations).filter((o) => o.ncrCode && o.status !== 'closed').length,
      waiting: states.filter((x) => x === 'waiting').length,
      withQC: ix.inspections.filter((i) => i.status === 'requested').length,
    }
    const days = [...new Set(db.headcounts.filter((h) => h.projectId === p.id).map((h) => h.date))].sort()
    const last = days.at(-1)
    if (last) m.workers = db.headcounts.filter((h) => h.projectId === p.id && h.date === last).reduce((s, h) => s + headcountTotal(h), 0)
  } else {
    const wps = db.workPackages.filter((w) => w.projectId === p.id)
    if (wps.length) m.workers = wps.reduce((s, w) => s + w.workforce, 0)
  }
  if (db.boq.some((b) => b.projectId === p.id)) {
    const zero: Flow = { issued: 0, used: 0, rework: 0, wasted: 0, returned: 0, returning: 0, lost: 0, atSite: 0 }
    const v = projectFlow(db, p.id).reduce((s, x) => addFlow(s, Object.fromEntries(Object.entries(x.total).map(([k, n]) => [k, n * x.item.rate])) as unknown as Flow), zero)
    const put = v.used + v.rework + v.wasted + v.lost
    if (put > 0) m.wastePct = Math.round(((v.wasted + v.lost) / put) * 1000) / 10
  }
  return m
}

/** Last week's report for each project, so the first report a demo opens has something to compare with */
export function seedReportSnapshots(db: DB): ReportSnapshot[] {
  const items = toWorkItems(db, db, true)
  const at = `${addDays(todayIST(), -7)}T18:00:00+05:30`
  return db.projects.map((p) => {
    const now = metricsOf(db, p, items)
    // What changed since: worked back from the records, and a believable week for the rest
    const approvedSince = db.inspections.filter((i) => i.projectId === p.id && i.status === 'approved' && i.kind !== 'before' && (i.decidedAt ?? '') > at).length
    // Rework sent back this week is new; most of last week's was fixed and passed
    const reworkSince = db.inspections.filter((i) => i.projectId === p.id && i.status === 'rework' && (i.decidedAt ?? '') > at).length
    const slip = p.status === 'delayed' ? 5 : p.status === 'at_risk' ? 3 : 0
    const budget = p.money?.budget ?? 0
    const metrics: ReportMetrics = {
      ...now,
      progress: Math.max(0, now.progress - (p.progress > 90 ? 1 : 2)),
      likelyFinish: addDays(now.likelyFinish, -slip),
      delay: now.delay - slip,
      money: now.money && { spent: now.money.spent - Math.round(budget * 0.011), committed: now.money.committed - Math.round(budget * 0.004), likelyCost: now.money.likelyCost - Math.round(budget * (slip ? 0.003 : 0)), billsWaiting: Math.round(now.money.billsWaiting * 0.8) },
      sold: Math.max(0, now.sold - (p.homes.total - p.homes.sold > 4 ? 3 : 0)),
      stopped: Math.max(0, now.stopped - 1),
      decisions: now.decisions + 1,
      safeDays: now.safeDays >= 7 ? now.safeDays - 7 : 46,
      build: now.build && { ...now.build, stagesApproved: now.build.stagesApproved - approvedSince, rework: Math.max(0, now.build.rework - reworkSince + Math.round(reworkSince * 0.8)), ncrs: Math.max(0, now.build.ncrs - 1), waiting: now.build.waiting + 2 },
      workers: now.workers && Math.round(now.workers * 0.95),
      wastePct: now.wastePct && Math.round((now.wastePct - 0.3) * 10) / 10,
    }
    return { id: `rs-${p.id}`, projectId: p.id, at, byId: p.pmId, metrics }
  })
}

/* ── Building the report ── */

const plural = (n: number, one: string, many = `${one}s`) => `${num(n)} ${n === 1 ? one : many}`
const signed = (n: number, unit = '') => `${n > 0 ? '+' : n < 0 ? '−' : ''}${num(Math.abs(n))}${unit}`
/** "A; B; C and 4 more". Repeats are folded into a count: "OPC cement ×2" */
const listOf = (all: string[], max = 3) => {
  const n = new Map<string, number>()
  all.forEach((x) => n.set(x, (n.get(x) ?? 0) + 1))
  const names = [...n.entries()].map(([x, c]) => (c > 1 ? `${x} ×${c}` : x))
  return names.length <= max ? names.join('; ') : `${names.slice(0, max).join('; ')} and ${names.length - max} more`
}

/** Fewer is good for counts like stopped work; more is good for progress */
function delta(now: number, then: number | undefined, opts: { up: Tone; unit?: string; fmt?: (n: number) => string }): Kpi['delta'] {
  if (then === undefined) return undefined
  const d = Math.round((now - then) * 10) / 10
  // Only moves are shown: a tile with no change stays quiet
  if (d === 0) return undefined
  const tone: Tone = opts.up === 'neutral' ? 'neutral' : (d > 0) === (opts.up === 'good') ? 'good' : 'bad'
  return { text: opts.fmt ? `${d > 0 ? '+' : '−'}${opts.fmt(Math.abs(d))}` : signed(d, opts.unit), tone }
}

function changesSince(db: DB, p: Project, at: string, money: boolean): Change[] {
  const out: Change[] = []
  const unitName = (id: ID) => db.units.find((u) => u.id === id)?.name ?? ''
  const stageName = (id: ID) => db.sequences[p.id]?.find((s) => s.id === id)?.name.toLowerCase() ?? ''
  const insp = db.inspections.filter((i) => i.projectId === p.id && (i.decidedAt ?? '') > at)
  const approved = insp.filter((i) => i.status === 'approved' && i.kind !== 'before')
  if (approved.length) out.push({ tone: 'good', text: `${plural(approved.length, 'stage')} approved by QC`, detail: listOf(approved.map((i) => `${unitName(i.unitId)} ${stageName(i.stageId)}`)) })
  const rework = insp.filter((i) => i.status === 'rework')
  if (rework.length) out.push({ tone: 'bad', text: `${plural(rework.length, 'stage')} sent back for rework`, detail: listOf(rework.map((i) => `${unitName(i.unitId)} ${stageName(i.stageId)}`)) })
  const ncrs = db.inspections.filter((i) => i.projectId === p.id).flatMap((i) => i.observations.filter((o) => o.ncrCode && o.raisedAt > at).map((o) => `${o.ncrCode}, ${unitName(i.unitId)}: ${o.text}`))
  if (ncrs.length) out.push({ tone: 'bad', text: `${plural(ncrs.length, 'NCR')} raised for major faults`, detail: listOf(ncrs, 2) })

  const opened = db.issues.filter((i) => i.projectId === p.id && i.createdAt > at)
  const closed = db.issues.filter((i) => i.projectId === p.id && i.resolvedAt && i.resolvedAt > at)
  if (opened.length) out.push({ tone: 'bad', text: `${plural(opened.length, 'new problem')} reported`, detail: listOf(opened.map((i) => i.title), 2) })
  if (closed.length) out.push({ tone: 'good', text: `${plural(closed.length, 'problem')} solved`, detail: listOf(closed.map((i) => i.title), 2) })

  const decided = db.approvals.filter((a) => a.projectId === p.id && a.decidedAt && a.decidedAt > at)
  const yes = decided.filter((a) => a.status === 'approved')
  if (yes.length) out.push({ tone: 'neutral', text: `${plural(yes.length, 'approval')} given`, detail: listOf(yes.map((a) => `${a.title.replace(/^Approve /, '')}${money && a.amount ? `, ${inr(a.amount)}` : ''}`), 2) })

  const pos = db.storePOs.filter((x) => x.projectId === p.id && x.createdAt > at)
  if (pos.length) out.push({ tone: 'neutral', text: `${plural(pos.length, 'purchase order')} made`, detail: listOf(pos.map((x) => `${x.code}, ${db.boq.find((b) => b.id === x.lines[0]?.itemId)?.name ?? ''}`)) })
  const grns = db.grns.filter((g) => g.projectId === p.id && g.at > at)
  const deliveries = db.deliveries.filter((d) => d.projectId === p.id && d.loggedAt && d.loggedAt > at && d.receivedQty > 0)
  if (grns.length + deliveries.length) out.push({ tone: 'good', text: `${plural(grns.length + deliveries.length, 'delivery', 'deliveries')} received`, detail: listOf([...grns.map((g) => db.boq.find((b) => b.id === g.lines[0]?.itemId)?.name ?? g.code), ...deliveries.map((d) => d.material)]) })
  // Only orders that went past their date since the last report are news
  const late = db.storePOs.filter((x) => x.projectId === p.id && (x.status === 'approved' || x.status === 'part_received') && x.deliveryBy < todayIST() && x.deliveryBy >= at.slice(0, 10))
  if (late.length) out.push({ tone: 'bad', text: `${plural(late.length, 'order')} went past the delivery date`, detail: listOf(late.map((x) => `${x.code}, ${db.orgs.find((o) => o.id === x.vendorId)?.name ?? ''}`)) })
  return out
}

function projectReport(scope: Scope, p: Project, items: WorkItem[]): ProjectReport {
  const { db, canSeeFinance } = scope
  const snap = db.reportSnapshots.filter((s) => s.projectId === p.id).sort((a, b) => b.at.localeCompare(a.at))[0]
  const then = snap?.metrics
  const now = metricsOf(db, p, items)
  const mine = items.filter((i) => i.projectId === p.id)
  const money = canSeeFinance ? moneyOf(p) : undefined
  const words = p.form === 'villa' ? { one: 'villa', many: 'villas' } : { one: 'floor', many: 'floors' }

  /* Summary: three or four sentences anyone can read */
  const slip = then ? now.delay - then.delay : 0
  const summary: string[] = []
  summary.push(`${p.progress}% done with ${timeUsedPct(p)}% of the time used${then && now.progress !== then.progress ? `, up ${now.progress - then.progress} points since the last report` : ''}.`)
  summary.push(`Likely finish ${fmtDate(p.plan.likelyFinish)}, ${finishText(p).toLowerCase()}${slip > 0 ? `. That is ${plural(slip, 'day')} later than last report` : slip < 0 ? `. That is ${plural(-slip, 'day')} sooner than last report` : ''}.`)
  if (money) summary.push(`${inr(money.spent)} spent of ${inr(money.budget)}; likely cost ${inr(money.likelyCost)}, ${budgetText(money).toLowerCase()}.`)
  const attention = [
    now.stopped ? plural(now.stopped, 'job') + ' stopped' : '',
    now.decisions ? plural(now.decisions, 'decision') + ' waiting' : '',
    now.build?.rework ? `${plural(now.build.rework, words.one, words.many)} in rework` : '',
  ].filter(Boolean)
  summary.push(attention.length ? `Needs attention: ${attention.join(', ')}.` : 'Nothing is stopped and no decision is waiting.')

  /* Key numbers, each with its move since the last report */
  const kpis: Kpi[] = [
    { label: 'Progress', value: `${p.progress}%`, sub: `${timeUsedPct(p)}% of time used`, delta: delta(now.progress, then?.progress, { up: 'good', unit: ' pts' }) },
    { label: 'Likely finish', value: fmtDate(p.plan.likelyFinish), sub: finishText(p), delta: then && slip !== 0 ? ({ text: `${plural(Math.abs(slip), 'day')} ${slip > 0 ? 'later' : 'sooner'}`, tone: slip > 0 ? 'bad' : 'good' }) : undefined },
  ]
  if (money && now.money) {
    kpis.push({ label: 'Spent', value: inr(money.spent), sub: `of ${inr(money.budget)} budget`, delta: delta(now.money.spent, then?.money?.spent, { up: 'neutral', fmt: inr }) })
    kpis.push({ label: 'Likely cost', value: inr(money.likelyCost), sub: budgetText(money), delta: delta(now.money.likelyCost, then?.money?.likelyCost, { up: 'bad', fmt: inr }) })
  }
  if (now.build) {
    const b = now.build
    kpis.push({ label: 'Stages approved', value: num(b.stagesApproved), sub: `${num(b.finished)} of ${num(b.units)} ${words.many} finished`, delta: delta(b.stagesApproved, then?.build?.stagesApproved, { up: 'good' }) })
    kpis.push({ label: `${words.many[0].toUpperCase()}${words.many.slice(1)} in rework`, value: num(b.rework), sub: `${plural(b.ncrs, 'NCR')} open`, delta: delta(b.rework, then?.build?.rework, { up: 'bad' }) })
  }
  kpis.push({ label: 'Homes sold', value: `${num(p.homes.sold)}`, sub: `of ${num(p.homes.total)}`, delta: delta(now.sold, then?.sold, { up: 'good' }) })
  kpis.push({ label: 'Work stopped', value: num(now.stopped), sub: `${plural(now.decisions, 'decision')} waiting`, delta: delta(now.stopped, then?.stopped, { up: 'bad' }) })
  if (now.workers !== undefined) kpis.push({ label: 'Workers on site', value: num(now.workers), sub: now.build ? 'at the last headcount' : 'across work types', delta: delta(now.workers, then?.workers, { up: 'neutral' }) })
  if (now.wastePct !== undefined) kpis.push({ label: 'Material wasted', value: `${now.wastePct}%`, sub: 'of material put in, by value', delta: delta(now.wastePct, then?.wastePct, { up: 'bad', unit: ' pts' }) })
  kpis.push({ label: 'Safe days', value: num(p.safeDays), sub: 'without an accident', delta: then && now.safeDays < then.safeDays ? { text: 'Accident since', tone: 'bad' } : undefined })

  /* What happened since the last report, from the records */
  const since = snap?.at ?? `${addDays(todayIST(), -7)}T00:00:00+05:30`
  const changes = changesSince(db, p, since, !!money)
  if (then && now.safeDays < then.safeDays) changes.push({ tone: 'bad', text: 'An accident stopped work', detail: `${plural(p.safeDays, 'day')} ago` })

  const stopped = mine.filter(isCriticalBlocker).slice(0, 5).map((i) => ({ text: i.title, meta: [i.code, i.meta].filter(Boolean).join(' · ') || undefined }))
  const decisions = mine.filter((i) => i.kind === 'approval' && !i.isDone).slice(0, 5).map((i) => ({ text: i.title, meta: [money && i.amount ? inr(i.amount) : '', i.due ? `due ${fmtDate(i.due)}` : ''].filter(Boolean).join(' · ') || undefined }))
  const next = scope.allowed.milestones.filter((m) => m.projectId === p.id && m.status !== 'done').sort((a, b) => a.due.localeCompare(b.due)).slice(0, 4)
    .map((m) => ({ text: m.name, meta: m.status === 'delayed' ? `${plural(m.delayDays ?? 0, 'day')} late` : fmtDate(m.due) }))

  const site: ListItem[] = now.build
    ? [
        { text: `${num(now.build.finished)} of ${num(now.build.units)} ${words.many} finished`, meta: `${num(now.build.stagesApproved)} stages approved` },
        { text: `${num(now.build.withQC)} waiting for QC`, meta: `${num(now.build.rework)} in rework` },
        { text: `${num(now.build.waiting)} held for material` },
      ]
    : p.towers.map((t) => {
        const f = floorsDone(t)
        return { text: t.name, meta: f !== undefined ? `Floor ${f} of ${p.floors}` : t.currentLevel }
      })

  const status: ProjectReport['status'] = now.delay > 30 ? { label: 'Late', tone: 'bad' } : now.delay > 0 ? { label: 'May be late', tone: 'bad' } : { label: 'On time', tone: 'good' }
  return {
    project: p, status, summary, kpis, changes, stopped, decisions, next, site,
    since: snap ? { at: snap.at, by: db.users.find((u) => u.id === snap.byId)?.name ?? 'someone' } : undefined,
  }
}

export function buildWeeklyReport(scope: Scope, projectIds: ID[]): WeeklyReport {
  const { allowed, db, canSeeFinance, user } = scope
  const items = toWorkItems(allowed, db, canSeeFinance)
  const projects = allowed.projects.filter((p) => projectIds.includes(p.id))
  const one = projects.length === 1
  return {
    title: one ? projects[0].name : 'All projects',
    subtitle: `Project report · ${fmtDate(todayIST())}`,
    generatedAt: nowISO(),
    by: user.name,
    projects: projects.map((p) => projectReport(scope, p, items)),
  }
}

/** What is saved when a report goes out: the next one shows changes from here */
export function snapshotsFor(scope: Scope, projectIds: ID[]): ReportSnapshot[] {
  const items = toWorkItems(scope.allowed, scope.db, true)
  return scope.allowed.projects.filter((p) => projectIds.includes(p.id)).map((p) => ({
    id: `rs-${p.id}-${Date.now()}`, projectId: p.id, at: nowISO(), byId: scope.user.id, metrics: metricsOf(scope.db, p, items),
  }))
}

/* ── WhatsApp text ── */

const ARROW: Record<Tone, string> = { good: '▲', bad: '▼', neutral: '•' }

export function reportText(r: WeeklyReport): string {
  const out: string[] = [`*${r.title}: project report*`, fmtDate(r.generatedAt), '']
  for (const p of r.projects) {
    if (r.projects.length > 1) out.push(`*${p.project.name}* (${p.status.label})`)
    out.push(...p.summary, '')
    if (p.changes.length) {
      out.push(`*Since the last report${p.since ? ` (${fmtDate(p.since.at)})` : ''}*`)
      p.changes.forEach((c) => out.push(`${ARROW[c.tone]} ${c.text}${c.detail ? `: ${c.detail}` : ''}`))
      out.push('')
    }
    if (p.stopped.length) { out.push('*Stopped*'); p.stopped.forEach((s) => out.push(`- ${s.text}`)); out.push('') }
    if (p.decisions.length) { out.push('*Waiting for a decision*'); p.decisions.forEach((s) => out.push(`- ${s.text}${s.meta ? ` (${s.meta})` : ''}`)); out.push('') }
    if (p.next.length) { out.push('*Next targets*'); p.next.forEach((s) => out.push(`- ${s.text}, ${s.meta}`)); out.push('') }
  }
  return out.join('\n').trim()
}

/* ── Print and PDF ── */

const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const TONE_HEX: Record<Tone, string> = { good: '#1d8348', bad: '#cc3a2c', neutral: '#66625b' }
const TONE_BG: Record<Tone, string> = { good: '#e8f4ec', bad: '#fcebe8', neutral: '#f0eeea' }

function projectHtml(p: ProjectReport, company: string, many: boolean) {
  const list = (title: string, rows: ListItem[], empty?: string) => rows.length || empty
    ? `<div class="box"><h3>${esc(title)}</h3>${rows.length ? `<ul>${rows.map((r) => `<li><span>${esc(r.text)}</span>${r.meta ? `<em>${esc(r.meta)}</em>` : ''}</li>`).join('')}</ul>` : `<p class="muted">${esc(empty!)}</p>`}</div>`
    : ''
  return `<section class="proj">
  <header class="ph">
    <div><div class="eyebrow">${esc(many ? company : 'Project report')}</div><h2>${esc(p.project.name)}</h2><div class="muted">${esc(p.project.location)} · ${esc(p.project.type)}</div></div>
    <span class="pill" style="color:${TONE_HEX[p.status.tone]};background:${TONE_BG[p.status.tone]}">${esc(p.status.label)}</span>
  </header>
  <div class="summary"><h3>Summary</h3>${p.summary.map((s) => `<p>${esc(s)}</p>`).join('')}</div>
  <div class="kpis">${p.kpis.map((k) => `<div class="kpi"><div class="kl">${esc(k.label)}</div><div class="kv">${esc(k.value)}</div>${k.sub ? `<div class="ks">${esc(k.sub)}</div>` : ''}${k.delta ? `<div class="kd" style="color:${TONE_HEX[k.delta.tone]}">${k.delta.tone === 'good' ? '▲' : k.delta.tone === 'bad' ? '▼' : ''} ${esc(k.delta.text)}</div>` : ''}</div>`).join('')}</div>
  <div class="changes"><h3>Changes since the last report${p.since ? ` <span class="muted">· ${esc(fmtDate(p.since.at))}, sent by ${esc(p.since.by)}</span>` : ''}</h3>
    ${p.changes.length ? `<ul>${p.changes.map((c) => `<li><i style="background:${TONE_HEX[c.tone]}"></i><div><b>${esc(c.text)}</b>${c.detail ? `<div class="muted">${esc(c.detail)}</div>` : ''}</div></li>`).join('')}</ul>` : '<p class="muted">Nothing recorded since the last report.</p>'}
  </div>
  <div class="grid">${list('Work stopped', p.stopped, 'No work is stopped.')}${list('Waiting for a decision', p.decisions, 'Nothing is waiting.')}${list('Next targets', p.next)}${list(p.project.form === 'villa' ? 'Villas' : 'Towers', p.site)}</div>
</section>`
}

/** Opens the print dialog, where people can also save it as a PDF */
export async function printReport(r: WeeklyReport, company: string) {
  const many = r.projects.length > 1
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>${esc(r.title)} project report ${esc(fmtDate(r.generatedAt))}</title><style>
  @page { size: A4; margin: 14mm 13mm; }
  * { box-sizing: border-box; }
  body { font: 11.5px/1.5 -apple-system, 'Segoe UI', Inter, system-ui, sans-serif; color: #1b1a18; margin: 0; padding: 28px; }
  .top { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 2px solid #1b1a18; padding-bottom: 10px; margin-bottom: 18px; }
  .co { font-size: 17px; font-weight: 700; letter-spacing: -.01em; } .muted { color: #66625b; font-weight: 400; }
  .eyebrow { font-size: 10px; letter-spacing: .08em; text-transform: uppercase; color: #9e9a92; }
  h2 { font-size: 20px; margin: 2px 0; letter-spacing: -.015em; } h3 { font-size: 12.5px; margin: 0 0 8px; }
  .proj { break-before: page; } .proj:first-of-type { break-before: auto; }
  .ph { display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; margin-bottom: 14px; }
  .pill { font-size: 11px; font-weight: 700; padding: 3px 10px; border-radius: 99px; white-space: nowrap; }
  .summary { background: #f7f6f3; border-radius: 10px; padding: 12px 14px; margin-bottom: 14px; } .summary p { margin: 2px 0; font-size: 12.5px; }
  .kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-bottom: 16px; }
  .kpi { border: 1px solid #e8e5df; border-radius: 10px; padding: 9px 11px; break-inside: avoid; }
  .kl { font-size: 10.5px; color: #66625b; } .kv { font-size: 17px; font-weight: 650; letter-spacing: -.01em; margin-top: 1px; font-variant-numeric: tabular-nums; }
  .ks { font-size: 10.5px; color: #9e9a92; } .kd { font-size: 10.5px; font-weight: 600; margin-top: 3px; }
  .changes { border: 1px solid #e8e5df; border-radius: 10px; padding: 12px 14px; margin-bottom: 14px; break-inside: avoid; }
  .changes ul { list-style: none; margin: 0; padding: 0; } .changes li { display: flex; gap: 10px; padding: 6px 0; border-top: 1px solid #f0eeea; } .changes li:first-child { border-top: 0; }
  .changes i { width: 7px; height: 7px; border-radius: 99px; margin-top: 5px; flex-shrink: 0; }
  .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
  .box { border: 1px solid #e8e5df; border-radius: 10px; padding: 11px 13px; break-inside: avoid; }
  .box ul { list-style: none; margin: 0; padding: 0; } .box li { display: flex; justify-content: space-between; gap: 10px; padding: 4px 0; border-top: 1px solid #f0eeea; } .box li:first-child { border-top: 0; }
  .box em { font-style: normal; color: #66625b; white-space: nowrap; }
  .foot { margin-top: 22px; color: #9e9a92; font-size: 10px; }
  @media print { body { padding: 0; } }
</style></head><body>
<div class="top"><div><div class="co">${esc(company)}</div><div class="muted">${esc(r.title)} · project report</div></div><div style="text-align:right"><b>${esc(fmtDate(r.generatedAt))}</b><div class="muted">Prepared by ${esc(r.by)}</div></div></div>
${r.projects.map((p) => projectHtml(p, company, many)).join('')}
<p class="foot">Made in Orbit from the project's own records. Orbit demo file with fictional content.</p>
</body></html>`

  if (typeof window !== 'undefined' && (await import('@/platform/runtime')).isNativePlatform()) {
    const { printOrShareHtml } = await import('@/platform/files')
    await printOrShareHtml(`${r.title.replace(/[^\w.-]+/g, '_')}_report.html`, `${r.title} project report`, html)
    return
  }

  const frame = document.createElement('iframe')
  frame.setAttribute('aria-hidden', 'true')
  frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0'
  document.body.appendChild(frame)
  const doc = frame.contentDocument!
  doc.open()
  doc.write(html)
  doc.close()
  setTimeout(() => {
    frame.contentWindow?.focus()
    frame.contentWindow?.print()
    setTimeout(() => frame.remove(), 1000)
  }, 100)
}

/** WhatsApp's own share link: the person picks the chat and presses send themselves */
export function shareOnWhatsApp(text: string) {
  void import('@/platform/links').then(({ shareWhatsAppText }) => shareWhatsAppText(text))
}
