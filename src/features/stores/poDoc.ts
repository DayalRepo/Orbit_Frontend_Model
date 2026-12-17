import { printOrShareHtml } from '@/platform/files'
import type { DB, StorePO } from '@/types'
import { fmtQty } from '@/store/stores'
import { fmtDate, inrFull } from '@/utils/format'

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)

/**
 * The purchase order as a document for the supplier, on the company letterhead, ready
 * to save as PDF. Until head office approves it, it is marked as a draft. Rates and
 * totals are left out for anyone who cannot see money.
 */
export async function printPO(db: DB, po: StorePO, money: boolean): Promise<boolean> {
  const project = db.projects.find((p) => p.id === po.projectId)
  const vendor = db.orgs.find((o) => o.id === po.vendorId)
  const who = (id?: string) => db.users.find((u) => u.id === id)?.name ?? ''
  const indents = db.indents.filter((i) => po.indentIds.includes(i.id))
  const total = po.lines.reduce((s, l) => s + l.qty * l.rate, 0)
  const draft = po.status === 'pending'
  const gst = Math.round(total * 0.18)

  const rows = po.lines.map((l, n) => {
    const it = db.boq.find((b) => b.id === l.itemId)!
    return `<tr><td>${n + 1}</td><td><b>${esc(it.name)}</b><div class="sub">${esc(it.code)} · BOQ ${esc(it.group)}</div></td><td class="r">${esc(fmtQty(l.qty, it.unit))}</td>${money ? `<td class="r">${inrFull(l.rate)}</td><td class="r">${inrFull(l.qty * l.rate)}</td>` : ''}</tr>`
  }).join('')

  const html = `<!doctype html><html><head><meta charset="utf-8"><title>${esc(po.code)} ${esc(vendor?.name ?? '')}</title>
<style>
  @page { size: A4; margin: 16mm 14mm; }
  * { box-sizing: border-box; }
  body { font: 12px/1.5 -apple-system, 'Segoe UI', Inter, sans-serif; color: #1b1a18; margin: 0; padding: 24px; position: relative; }
  .head { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 2px solid #1b1a18; padding-bottom: 10px; }
  .co { font-size: 18px; font-weight: 700; letter-spacing: -0.01em; }
  .sub { color: #66625b; font-size: 11px; }
  h1 { font-size: 20px; margin: 18px 0 2px; letter-spacing: -0.01em; }
  .two { display: grid; grid-template-columns: 1fr 1fr; gap: 24px; margin-top: 14px; }
  .box { border: 1px solid #d6d2ca; border-radius: 6px; padding: 10px 12px; }
  .lbl { font-size: 10px; text-transform: uppercase; letter-spacing: .06em; color: #9e9a92; margin-bottom: 4px; }
  table { width: 100%; border-collapse: collapse; margin-top: 16px; }
  td, th { border-bottom: 1px solid #e8e5df; padding: 8px; text-align: left; vertical-align: top; }
  th { background: #f0eeea; font-weight: 600; font-size: 11px; }
  .r { text-align: right; white-space: nowrap; }
  .tot td { border: 0; padding: 4px 8px; }
  .tot .big td { font-size: 14px; font-weight: 700; border-top: 2px solid #1b1a18; padding-top: 8px; }
  .terms { margin-top: 18px; font-size: 11px; color: #66625b; }
  .terms li { margin: 2px 0; }
  .sign { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 32px; margin-top: 44px; }
  .sign div { border-top: 1px solid #1b1a18; padding-top: 6px; }
  .draft { position: fixed; top: 38%; left: 0; right: 0; text-align: center; font-size: 96px; font-weight: 800; color: rgba(204,58,44,.10); transform: rotate(-18deg); pointer-events: none; }
  .foot { margin-top: 28px; color: #9e9a92; font-size: 10px; }
  @media print { body { padding: 0; } }
</style></head><body>
${draft ? '<div class="draft">DRAFT</div>' : ''}
<div class="head">
  <div><div class="co">${esc(db.company.name)}</div><div class="sub">${esc(db.company.city)}</div></div>
  <div style="text-align:right"><div style="font-weight:700">Purchase order</div><div class="sub">${esc(po.code)} · ${fmtDate(po.createdAt)}</div></div>
</div>
<h1>${esc(po.code)}${draft ? ' <span class="sub">(waiting for approval)</span>' : ''}</h1>
<div class="sub">${indents.length ? `Against store indent${indents.length > 1 ? 's' : ''} ${indents.map((i) => esc(i.code)).join(', ')}` : ''}</div>
<div class="two">
  <div class="box"><div class="lbl">Supplier</div><b>${esc(vendor?.name ?? '')}</b><div>${esc(vendor?.discipline ?? '')}</div><div class="sub">${esc(vendor?.contactName ?? '')} · ${esc(vendor?.phone ?? '')}</div></div>
  <div class="box"><div class="lbl">Deliver to</div><b>${esc(project?.name ?? '')} site store</b><div>${esc(project?.location ?? '')}</div><div class="sub">By ${fmtDate(po.deliveryBy)} · receiving: ${esc(db.users.filter((u) => u.role === 'stores' && u.projectIds.includes(po.projectId)).map((u) => u.name).join(', '))}</div></div>
</div>
<table>
  <tr><th style="width:28px">#</th><th>Material</th><th class="r">Quantity</th>${money ? '<th class="r">Rate</th><th class="r">Amount</th>' : ''}</tr>
  ${rows}
</table>
${money ? `<table class="tot" style="width:46%;margin-left:auto">
  <tr><td>Sub-total</td><td class="r">${inrFull(total)}</td></tr>
  <tr><td>GST at 18%</td><td class="r">${inrFull(gst)}</td></tr>
  <tr class="big"><td>Total</td><td class="r">${inrFull(total + gst)}</td></tr>
</table>` : ''}
<ul class="terms">
  <li>Quote ${esc(po.code)} on the delivery challan and invoice. Material is checked at the gate; what fails is sent back.</li>
  <li>Quantities are held to the project BOQ. Deliveries above the order are not accepted.</li>
  <li>Payment as per agreed terms after the goods receipt note.</li>
</ul>
<div class="sign">
  <div>Made by<br><span class="sub">${esc(who(po.createdById))}, project manager</span></div>
  <div>Approved by<br><span class="sub">${po.decidedById ? `${esc(who(po.decidedById))}, ${fmtDate(po.decidedAt)}` : 'Waiting'}</span></div>
  <div>Supplier acceptance<br><span class="sub">&nbsp;</span></div>
</div>
<p class="foot">Made in Orbit. Orbit demo file with fictional content.</p>
<script>window.onload = () => setTimeout(() => window.print(), 300)</script>
</body></html>`

  return printOrShareHtml(`${po.code}_order.html`, `Order ${po.code}`, html)
}
