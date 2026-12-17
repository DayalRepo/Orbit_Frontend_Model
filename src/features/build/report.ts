import { printOrShareHtml } from '@/platform/files'
import type { DB, Inspection, Photo } from '@/types'
import { aspectOf, marksSvg, photoSrc } from '@/components/photos/marks'
import { fmtDate, fmtTime } from '@/utils/format'
import { KIND_LABEL } from './model'

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)

/**
 * The QC report on the company letterhead, ready to save as PDF.
 * Replaces typing over photos and pasting them into a Word document.
 */
export async function printInspection(db: DB, i: Inspection): Promise<boolean> {
  const project = db.projects.find((p) => p.id === i.projectId)
  const unit = db.units.find((u) => u.id === i.unitId)
  const stage = db.sequences[i.projectId]?.find((s) => s.id === i.stageId)
  const who = (id: string) => db.users.find((u) => u.id === id)?.name ?? ''
  const zone = db.zones.find((z) => z.id === unit?.zoneId)
  const result = i.status === 'approved' ? 'Approved' : i.status === 'rework' ? 'Sent back for rework' : 'Inspection open'
  const mark = { ok: 'OK', fault: 'Not OK', na: 'Not needed' } as const

  // A marked-up photo keeps its own shape so the circles land where QC drew them; its comments go underneath
  const photo = (p?: Photo) => {
    if (!p) return ''
    if (!p.thumb) return `<div class="ph">${esc(p.name)}</div>`
    if (!p.marks?.length) return `<img src="${p.thumb}" alt="">`
    const src = photoSrc(p)
    const a = aspectOf(src)
    const { svg, comments } = marksSvg(p.marks, a)
    return `<div class="mk"><div class="mkimg" style="aspect-ratio:1/${a}"><img src="${src}" alt="">${svg}</div>${comments ? `<ol>${comments}</ol>` : ''}</div>`
  }

  const html = `<!doctype html><html><head><meta charset="utf-8"><title>${esc(i.code)} ${esc(unit?.name ?? '')}</title>
<style>
  @page { size: A4; margin: 16mm 14mm; }
  * { box-sizing: border-box; }
  body { font: 12px/1.5 -apple-system, 'Segoe UI', Inter, sans-serif; color: #1b1a18; margin: 0; padding: 24px; }
  .head { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 2px solid #1b1a18; padding-bottom: 10px; }
  .co { font-size: 18px; font-weight: 700; letter-spacing: -0.01em; }
  .sub { color: #66625b; }
  h1 { font-size: 16px; margin: 18px 0 4px; }
  table { width: 100%; border-collapse: collapse; margin-top: 10px; }
  td, th { border: 1px solid #d6d2ca; padding: 6px 8px; text-align: left; vertical-align: top; }
  th { background: #f0eeea; font-weight: 600; width: 28%; }
  .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 0; }
  .res { font-weight: 700; }
  .bad { color: #cc3a2c; } .ok { color: #1d8348; }
  .obs { border: 1px solid #d6d2ca; border-radius: 6px; padding: 10px; margin-top: 10px; display: grid; grid-template-columns: 1fr 140px; gap: 12px; page-break-inside: avoid; }
  .obs img, .ph { width: 140px; height: 105px; object-fit: cover; border-radius: 4px; background: #f0eeea; display: flex; align-items: center; justify-content: center; font-size: 10px; color: #66625b; text-align: center; padding: 4px; }
  .tag { display: inline-block; font-size: 10px; font-weight: 700; padding: 1px 6px; border-radius: 4px; background: #fcebe8; color: #cc3a2c; margin-right: 6px; }
  .mk { width: 220px; } .mkimg { position: relative; width: 220px; } .mkimg img { width: 100%; height: 100%; object-fit: fill; border-radius: 4px; display: block; }
  .mk ol { margin: 6px 0 0; padding-left: 16px; font-size: 10.5px; } .mk li { margin: 1px 0; list-style: none; text-indent: -16px; }
  .obs.wide { grid-template-columns: 1fr 220px; }
  .tag.minor { background: #fbf3dc; color: #996a00; }
  .sign { display: grid; grid-template-columns: 1fr 1fr; gap: 40px; margin-top: 40px; }
  .sign div { border-top: 1px solid #1b1a18; padding-top: 6px; }
  .foot { margin-top: 28px; color: #9e9a92; font-size: 10px; }
  @media print { body { padding: 0; } }
</style></head><body>
<div class="head">
  <div><div class="co">${esc(db.company.name)}</div><div class="sub">${esc(project?.name ?? '')}, ${esc(project?.location ?? '')}</div></div>
  <div style="text-align:right"><div style="font-weight:700">Quality control</div><div class="sub">${esc(i.code)} · Round ${i.round}</div></div>
</div>
<h1>${esc(KIND_LABEL[i.kind])}: ${esc(unit?.name ?? '')}, ${esc(stage?.name ?? '')}</h1>
<table>
  <tr><th>Villa</th><td>${esc(unit?.name ?? '')}, ${esc(zone?.name ?? '')}, ${esc(unit?.typology ?? '')}</td></tr>
  <tr><th>Stage</th><td>${esc(stage?.name ?? '')}</td></tr>
  <tr><th>Asked by</th><td>${esc(who(i.requestedById))}, ${fmtDate(i.requestedAt)} ${fmtTime(i.requestedAt)}</td></tr>
  <tr><th>Inspected by</th><td>${esc(who(i.inspectorId))}${i.decidedAt ? `, ${fmtDate(i.decidedAt)} ${fmtTime(i.decidedAt)}` : ''}</td></tr>
  <tr><th>Result</th><td class="res ${i.status === 'approved' ? 'ok' : i.status === 'rework' ? 'bad' : ''}">${result}</td></tr>
</table>
${i.photos.some((p) => p.marks?.length) ? `<h1>Photos marked up</h1><div style="display:flex;flex-wrap:wrap;gap:14px;margin-top:8px">${i.photos.filter((p) => p.marks?.length).map((p) => photo(p)).join('')}</div>` : ''}
<h1>Checklist</h1>
<table>${i.checks.map((c) => `<tr><td>${esc(c.label)}</td><td style="width:22%" class="${c.result === 'fault' ? 'bad' : c.result === 'ok' ? 'ok' : ''}">${c.result ? mark[c.result] : 'Not checked'}</td></tr>`).join('')}</table>
${i.observations.length ? `<h1>Faults found</h1>${i.observations.map((o, n) => `
<div class="obs${o.photo?.marks?.length ? ' wide' : ''}"><div>
  <div><span class="tag ${o.severity}">${o.severity === 'major' ? `MAJOR · ${esc(o.ncrCode ?? '')}` : 'MINOR'}</span><b>${n + 1}. ${esc(o.text)}</b></div>
  <div class="sub" style="margin-top:4px">Fix by ${fmtDate(o.fixBy)} · ${o.status === 'closed' ? 'Closed' : o.status === 'fixed' ? 'Fixed, to be checked' : 'Open'}</div>
  ${o.fixedNote ? `<div style="margin-top:6px">Site: ${esc(o.fixedNote)}</div>` : ''}
</div>${photo(o.photo)}</div>`).join('')}` : ''}
<div class="sign"><div>Site engineer<br><span class="sub">${esc(who(i.requestedById))}</span></div><div>QC engineer<br><span class="sub">${esc(who(i.inspectorId))}</span></div></div>
<p class="foot">Made in Orbit. Orbit demo file with fictional content.</p>
<script>window.onload = () => setTimeout(() => window.print(), 300)</script>
</body></html>`

  return printOrShareHtml(`${i.code}_QC_report.html`, `${i.code} QC Report`, html)
}
