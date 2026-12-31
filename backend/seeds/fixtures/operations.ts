import { D, T } from '../../../src/data/clock'
import type { DB, Invoice, MaterialPass, MediaAttachment, NCR } from '@/types'

export const DEMO_PHONE_MAP: Record<string, string> = {
  'u-arvind': '+919000000001',
  'u-vikram': '+919000000002',
  'u-mahesh': '+919000000003',
  'u-anitha': '+919000000004',
  'u-naresh': '+919000000005',
  'u-sneha': '+919000000006',
  'u-priya': '+919000000007',
  'u-meena': '+919000000008',
  'u-venkat': '+919000000009',
  'u-karthik': '+919000000010',
  'u-ravi': '+919000000011',
  'u-farida': '+919000000012',
  'u-project-lead': '+919000000050',
}

export function attachDemoPhones(db: DB): void {
  let seq = 13
  db.users = db.users.map((user) => {
    const phoneE164 = user.phoneE164 || DEMO_PHONE_MAP[user.id] || `+9190000000${String(seq++).padStart(2, '0')}`
    return {
      ...user,
      phoneE164,
      phone: phoneE164,
      isActive: user.isActive ?? true,
      isDemoAccount: user.isDemoAccount ?? true,
    }
  })
}

export function seedNCRs(db: DB): NCR[] {
  const out: NCR[] = []
  const seen = new Set<string>()
  for (const ins of db.inspections) {
    for (const obs of ins.observations) {
      if (obs.severity !== 'major' || !obs.ncrCode || seen.has(obs.ncrCode)) continue
      seen.add(obs.ncrCode)
      const unit = db.units.find((u) => u.id === ins.unitId)
      out.push({
        id: `ncr-${obs.id}`,
        ncrCode: obs.ncrCode,
        projectId: ins.projectId,
        unitId: ins.unitId,
        stageId: ins.stageId,
        inspectionId: ins.id,
        title: obs.text,
        description: `Major non-conformance raised during ${ins.code} on ${unit?.name ?? ins.unitId}. Requires documented root-cause analysis, corrective action, and QC verification.`,
        severity: 'major',
        location: unit?.name ?? ins.unitId,
        rootCause: 'Workmanship tolerance variance detected during stage hold-point check.',
        capaAction: 'Rectify defect per IS specification, attach after-fix evidence photos, and request QC re-check.',
        status: obs.status === 'closed' ? 'closed' : obs.status === 'fixed' ? 'awaiting_qc' : 'open',
        reworkRound: ins.round,
        raisedById: ins.inspectorId,
        assignedToId: ins.requestedById,
        fixBy: obs.fixBy,
        reworkNote: obs.fixedNote,
        createdAt: obs.raisedAt,
        closedAt: obs.closedAt,
      })
    }
  }
  return out
}

export function seedMaterialPasses(): MaterialPass[] {
  return [
    {
      id: 'pass-seed-need-1',
      passCode: 'NEED-4012',
      projectId: 'p-meadows',
      unitId: 'un-120',
      passType: 'need_pass',
      title: 'Urgent 12mm Fe500D Steel Need Pass — Road 7 Slab Pour',
      description: 'Priority material need pass linked to Delay Issue DLY-2041 for Villas 120–124 first floor slab reinforcement.',
      urgency: 'critical',
      status: 'approved',
      linkedDelayIssueId: 'i-dly-meadows-1',
      items: [
        { itemId: 'b-stl12', name: 'TMT Steel 12mm Fe500D', spec: 'IS 1786 Fe500D', qty: 4.5, unit: 'MT' },
        { itemId: 'b-wire', name: 'Binding Wire 18G', spec: 'Annealed GI', qty: 45, unit: 'kg' },
      ],
      requestedById: 'u-mahesh',
      approvedById: 'u-vikram',
      neededBy: D(1),
      takenByName: 'Raju (Sri Balaji Supervisor)',
      takenByPhone: '+91 98480 11223',
      vehicleNumber: 'TS-07-UJ-4419',
      securityGateNote: 'Priority release cleared by PM for Road 7 slab casting.',
      createdAt: T(-1, '10:15'),
    },
    {
      id: 'pass-seed-gate-2',
      passCode: 'GATE-4018',
      projectId: 'p-meadows',
      unitId: 'un-142',
      passType: 'material_issue',
      title: 'OPC 53 Cement & AAC Blocks Issue Pass — Road 8 Masonry',
      description: 'Scheduled material pass for internal partition blockwork and plastering across Villas 140–145.',
      urgency: 'normal',
      status: 'issued',
      items: [
        { itemId: 'b-cem', name: 'OPC 53 Grade Cement', spec: '50 kg bags', qty: 180, unit: 'bags', issuedQty: 180 },
        { itemId: 'b-aac', name: 'AAC Blocks 200mm', spec: '600x200x200mm', qty: 420, unit: 'nos', issuedQty: 420 },
      ],
      requestedById: 'u-mahesh',
      approvedById: 'u-naresh',
      issuedById: 'u-naresh',
      neededBy: D(0),
      takenByName: 'Kiran (Pinnacle Finishes)',
      takenByPhone: '+91 98480 99881',
      vehicleNumber: 'TS-08-EQ-8821',
      securityGateNote: 'Verified at Main Store Gate 2 — quantity matches challan.',
      createdAt: T(-1, '08:30'),
      issuedAt: T(0, '09:05'),
    },
    {
      id: 'pass-seed-ret-3',
      passCode: 'PASS-4025',
      projectId: 'p-treasor',
      passType: 'gate_out',
      title: 'Surplus Shuttering Props Transfer Gate Pass — Treasor Tower B',
      description: 'Returnable gate pass for shifting 120 telescopic steel props from Tower B Floor 18 to Skyrena Block 2.',
      urgency: 'normal',
      status: 'pending_approval',
      items: [{ name: 'Telescopic Steel Props (3m)', spec: 'Heavy duty painted', qty: 120, unit: 'nos' }],
      requestedById: 'u-suresh',
      neededBy: D(2),
      takenByName: 'Venkat Rao (Transport)',
      takenByPhone: '+91 90001 12233',
      vehicleNumber: 'TS-09-UB-3104',
      securityGateNote: 'Awaiting PM approval and gate security sign-off.',
      createdAt: T(0, '11:20'),
    },
  ]
}

export function seedInvoices(): Invoice[] {
  return [
    {
      id: 'inv-seed-1',
      invoiceCode: 'INV-5011',
      projectId: 'p-meadows',
      orgId: 'o-balaji',
      invoiceType: 'ra_bill',
      invoiceNumber: 'SBS/PLM/RA-14',
      title: 'Sri Balaji Structures — RA Bill 14 (Road 6–9 Superstructure)',
      description: 'Running account bill for RCC slab & column casting across 24 villas on Roads 6 to 9, after 5% retention and steel wastage recovery.',
      invoiceDate: D(-5),
      dueDate: D(7),
      lineItems: [
        { description: 'RCC M25 Slab & Beam Concreting (Roads 6–9)', qty: 420, unit: 'cum', rateInr: 6800, amountInr: 2856000 },
        { description: 'Shuttering & Reinforcement Fabrication', qty: 1850, unit: 'sqm', rateInr: 540, amountInr: 999000 },
      ],
      subtotalInr: 3855000,
      gstInr: 693900,
      retentionInr: 192750,
      recoveryDeductionInr: 84500,
      netPayableInr: 4271650,
      status: 'commercial_checked',
      submittedById: 'u-vikram',
      verifiedById: 'u-priya',
      createdAt: T(-5, '16:40'),
    },
    {
      id: 'inv-seed-2',
      invoiceCode: 'INV-5012',
      projectId: 'p-treasor',
      orgId: 'v-deccansteel',
      invoiceType: 'vendor_invoice',
      invoiceNumber: 'DST/26-27/0892',
      title: 'Deccan Steel Traders — 60 MT Fe500D Supply Invoice',
      description: 'Tax invoice against Tower A & B reinforcement steel delivery with weighbridge slips and mill test certificates attached.',
      invoiceDate: D(-3),
      dueDate: D(12),
      lineItems: [{ description: 'Fe500D TMT Bars (12mm, 16mm, 20mm)', qty: 60, unit: 'MT', rateInr: 58500, amountInr: 3510000 }],
      subtotalInr: 3510000,
      gstInr: 631800,
      retentionInr: 0,
      recoveryDeductionInr: 0,
      netPayableInr: 4141800,
      status: 'submitted',
      submittedById: 'u-imran',
      createdAt: T(-3, '14:15'),
    },
    {
      id: 'inv-seed-3',
      invoiceCode: 'INV-5013',
      projectId: 'p-sunnyside',
      orgId: 'o-pinnacle',
      invoiceType: 'ra_bill',
      invoiceNumber: 'PF/SUN/RA-06',
      title: 'Pinnacle Finishes — RA Bill 6 (Internal Plaster & Tiling)',
      description: 'Contractor bill under rework verification pending rectification of plaster undulation faults on Floors 4 and 5.',
      invoiceDate: D(-8),
      dueDate: D(5),
      lineItems: [{ description: 'Internal Gypsum Plaster & Vitrified Tiling', qty: 2400, unit: 'sqm', rateInr: 720, amountInr: 1728000 }],
      subtotalInr: 1728000,
      gstInr: 311040,
      retentionInr: 86400,
      recoveryDeductionInr: 42000,
      netPayableInr: 1910640,
      status: 'rework_requested',
      submittedById: 'u-lakshmi',
      verifiedById: 'u-priya',
      decisionNote: 'Hold payout until QC clears Floor 4–5 plaster rework.',
      createdAt: T(-8, '17:10'),
    },
  ]
}

export function seedMediaAttachments(): MediaAttachment[] {
  return [
    {
      id: 'med-seed-1',
      projectId: 'p-meadows',
      entityKind: 'material_pass',
      entityId: 'pass-seed-need-1',
      mediaType: 'image',
      category: 'Photo',
      title: 'Road 7 Slab Steel Bar Inventory Check',
      description: 'TMT 12mm Fe500D bundles verified at Palm Meadows central steel yard prior to loading.',
      fileName: 'rebar-slab.jpg',
      url: '/stock/rebar-slab.jpg',
      thumbUrl: '/stock/rebar-slab-sm.jpg',
      mimeType: 'image/jpeg',
      sizeBytes: 516720,
      uploadedById: 'u-naresh',
      createdAt: T(-1, '10:20'),
    },
    {
      id: 'med-seed-2',
      projectId: 'p-meadows',
      entityKind: 'material_pass',
      entityId: 'pass-seed-gate-2',
      mediaType: 'image',
      category: 'Photo',
      title: 'OPC 53 Cement Pallet Batch Tag',
      description: 'FIFO cement bay stack cleared for Villas 140–145 masonry work.',
      fileName: 'store-cement.jpg',
      url: '/stock/store-cement.jpg',
      thumbUrl: '/stock/store-cement-sm.jpg',
      mimeType: 'image/jpeg',
      sizeBytes: 312400,
      uploadedById: 'u-naresh',
      createdAt: T(0, '08:55'),
    },
    {
      id: 'med-seed-3',
      projectId: 'p-meadows',
      entityKind: 'invoice',
      entityId: 'inv-seed-1',
      mediaType: 'image',
      category: 'Contract',
      title: 'RA Bill 14 Pour Verification & M-Book Proof',
      description: 'Signed joint measurement book and slab pour proof verifying 420 cum concrete & 1,850 sqm shuttering across Roads 6–9.',
      fileName: 'SBS-PLM-RA14-PourProof.jpg',
      url: '/stock/concrete-pour.jpg',
      thumbUrl: '/stock/concrete-pour-sm.jpg',
      mimeType: 'image/jpeg',
      sizeBytes: 628400,
      isFinancial: true,
      uploadedById: 'u-vikram',
      createdAt: T(-5, '16:42'),
    },
  ]
}
