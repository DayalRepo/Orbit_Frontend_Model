import type { Approval, Delivery, MaterialRequest, MaterialStock, PurchaseOrder } from '@/types'
import { D, H, T } from '../../../src/data/clock'

export function seedMaterialRequests(): MaterialRequest[] {
  return [
    {
      id: 'mr-2041', code: 'REQ-2041', projectId: 'p-treasor', towerId: 'tw-treasor-a', workPackageId: 'wp-tr-structure',
      material: 'Steel', spec: 'Fe500D, 12 mm and 16 mm', qty: 18, unit: 'tons', requiredBy: D(-1), urgency: 'critical',
      reason: 'Tower A Floor 12 slab top mat and Floor 13 column starter bars.', stage: 'po_created', createdById: 'u-ravi', procurementId: 'u-imran', vendorId: 'v-deccansteel', expectedDelivery: D(1),
      poIds: ['po-3107'], deliveryIds: ['d-5021'], receivedQty: 0,
      stageTimes: { submitted: T(-8, '09:20'), pm_review: T(-8, '09:20'), procurement: T(-7, '11:00'), vendor_confirmed: T(-6, '15:30'), po_created: T(-5, '10:45') },
      related: [{ kind: 'task', id: 't-a-rebar' }, { kind: 'issue', id: 'i-steel-block' }], createdAt: T(-8, '09:20'),
    },
    {
      id: 'mr-2044', code: 'REQ-2044', projectId: 'p-treasor', towerId: 'tw-treasor-a', workPackageId: 'wp-tr-structure',
      material: 'Ready concrete', spec: 'M40, 12 mm aggregate', qty: 42, unit: 'cubic m', requiredBy: D(0), urgency: 'normal',
      reason: 'Tower A Floor 12 column bases and walls.', stage: 'po_created', createdById: 'u-ravi', procurementId: 'u-imran', vendorId: 'v-vajra', expectedDelivery: D(0),
      poIds: ['po-3109'], deliveryIds: ['d-5025'], receivedQty: 0,
      stageTimes: { submitted: T(-5, '10:00'), pm_review: T(-5, '10:00'), procurement: T(-4, '12:30'), vendor_confirmed: T(-3, '11:15'), po_created: T(-3, '16:10') },
      related: [{ kind: 'task', id: 't-ravi-4' }], createdAt: T(-5, '10:00'),
    },
    {
      id: 'mr-2046', code: 'REQ-2046', projectId: 'p-treasor', towerId: 'tw-treasor-a', workPackageId: 'wp-tr-structure',
      material: 'Shuttering plywood', spec: '12 mm BWP film-faced', qty: 220, unit: 'Sheets', requiredBy: D(4), urgency: 'normal',
      reason: 'New sheets for old worn ones before Floor 13.', stage: 'pm_review', createdById: 'u-ravi', procurementId: 'u-imran',
      poIds: [], deliveryIds: [], receivedQty: 0, stageTimes: { submitted: H(26), pm_review: H(26) },
      related: [{ kind: 'approval', id: 'a-mr-2046' }], createdAt: H(26),
    },
    {
      id: 'mr-2047', code: 'REQ-2047', projectId: 'p-treasor', towerId: 'tw-treasor-b', workPackageId: 'wp-tr-waterproofing',
      material: 'Polyurea membrane', spec: '2 mm spray-applied', qty: 3400, unit: 'Sq.ft', requiredBy: D(9), urgency: 'normal',
      reason: 'Tower B balconies Floor 8 to 12.', stage: 'procurement', createdById: 'u-suresh', procurementId: 'u-imran',
      poIds: [], deliveryIds: [], receivedQty: 0, stageTimes: { submitted: T(-3, '12:00'), pm_review: T(-3, '12:00'), procurement: T(-2, '10:20') },
      related: [], createdAt: T(-3, '12:00'),
    },
    {
      id: 'mr-2039', code: 'REQ-2039', projectId: 'p-treasor', towerId: 'tw-treasor-a', workPackageId: 'wp-tr-mep',
      material: 'MS fire riser pipe', spec: '150 mm, C class', qty: 480, unit: 'running m', requiredBy: D(7), urgency: 'normal',
      reason: 'Tower A fire pipe shaft up to Floor 12.', stage: 'vendor_confirmed', createdById: 'u-ravi', procurementId: 'u-imran', vendorId: 'v-pipeline', expectedDelivery: D(6),
      poIds: [], deliveryIds: [], receivedQty: 0, stageTimes: { submitted: T(-6, '11:20'), pm_review: T(-6, '11:20'), procurement: T(-5, '10:00'), vendor_confirmed: T(-1, '15:00') },
      related: [], createdAt: T(-6, '11:20'),
    },
    {
      id: 'mr-2028', code: 'REQ-2028', projectId: 'p-treasor', towerId: 'tw-treasor-a', workPackageId: 'wp-tr-structure',
      material: 'Steel', spec: 'Fe500D, 8 mm and 10 mm', qty: 9, unit: 'tons', requiredBy: D(-11), urgency: 'normal',
      reason: 'Tower A Floor 11 slab distribution steel.', stage: 'fulfilled', createdById: 'u-ravi', procurementId: 'u-imran', vendorId: 'v-deccansteel', expectedDelivery: D(-11),
      poIds: ['po-3098'], deliveryIds: ['d-5009'], receivedQty: 9,
      stageTimes: { submitted: T(-20, '10:00'), pm_review: T(-20, '10:00'), procurement: T(-19, '10:00'), vendor_confirmed: T(-17, '10:00'), po_created: T(-16, '10:00'), delivery: T(-11, '11:40'), fulfilled: T(-11, '11:40') },
      related: [], createdAt: T(-20, '10:00'),
    },
    {
      id: 'mr-2042', code: 'REQ-2042', projectId: 'p-skyrena', towerId: 'tw-sky-1', workPackageId: 'wp-sk-finishing',
      material: 'Cement', spec: 'OPC 53 grade', qty: 320, unit: 'tons', requiredBy: D(5), urgency: 'urgent',
      reason: 'Plaster and blockwork for Blocks 1 and 2 for the next 8 weeks.', stage: 'po_created', createdById: 'u-farhan', procurementId: 'u-sneha', vendorId: 'v-krishna', expectedDelivery: D(4),
      poIds: ['po-3112'], deliveryIds: [], receivedQty: 0,
      stageTimes: { submitted: T(-5, '11:00'), pm_review: T(-5, '11:00'), procurement: T(-4, '10:30'), vendor_confirmed: T(-2, '16:00'), po_created: T(-1, '11:30') },
      related: [{ kind: 'approval', id: 'a-po-3112' }], createdAt: T(-5, '11:00'),
    },
    {
      id: 'mr-2048', code: 'REQ-2048', projectId: 'p-skyrena', towerId: 'tw-sky-1', workPackageId: 'wp-sk-mep',
      material: 'FR copper cable', spec: '4 core, 16 sq.mm', qty: 2200, unit: 'running m', requiredBy: D(8), urgency: 'urgent',
      reason: 'Block 1 main power cables, Floor 8 to 14.', stage: 'pm_review', createdById: 'u-farhan', procurementId: 'u-imran',
      poIds: [], deliveryIds: [], receivedQty: 0, stageTimes: { submitted: H(18), pm_review: H(18) },
      related: [{ kind: 'approval', id: 'a-mr-2048' }], createdAt: H(18),
    },
    {
      id: 'mr-2035', code: 'REQ-2035', projectId: 'p-sunnyside', towerId: 'tw-sun-a', workPackageId: 'wp-su-finishing',
      material: 'Vitrified tiles', spec: '800 x 800 mm, matt', qty: 18500, unit: 'Sq.ft', requiredBy: D(-2), urgency: 'urgent',
      reason: 'Flat tiling Floor 2 to 4.', stage: 'po_created', createdById: 'u-naveen', procurementId: 'u-imran', vendorId: 'v-stonecraft', expectedDelivery: D(2),
      poIds: ['po-3102'], deliveryIds: ['d-5030'], receivedQty: 0,
      stageTimes: { submitted: T(-15, '10:00'), pm_review: T(-15, '10:00'), procurement: T(-14, '10:00'), vendor_confirmed: T(-11, '10:00'), po_created: T(-10, '12:00') },
      related: [{ kind: 'task', id: 't-su-3' }], createdAt: T(-15, '10:00'),
    },
    {
      id: 'mr-2049', code: 'REQ-2049', projectId: 'p-altus', towerId: 'tw-alt-1', workPackageId: 'wp-al-interiors',
      material: 'Veneer plywood', spec: '19 mm BWP, teak', qty: 640, unit: 'Sheets', requiredBy: D(14), urgency: 'normal',
      reason: 'Apartment wardrobes, Floor 18 to 20.', stage: 'procurement', createdById: 'u-kavya', procurementId: 'u-imran',
      poIds: [], deliveryIds: [], receivedQty: 0, stageTimes: { submitted: T(-2, '10:00'), pm_review: T(-2, '10:00'), procurement: T(-1, '11:00') },
      related: [], createdAt: T(-2, '10:00'),
    },
    {
      id: 'mr-2038', code: 'REQ-2038', projectId: 'p-oakshir', towerId: 'tw-oak-1', workPackageId: 'wp-oa-finishing',
      material: 'Exterior emulsion', spec: 'Weatherproof, 20 L', qty: 180, unit: 'Drums', requiredBy: D(1), urgency: 'urgent',
      reason: 'Phase 1 fault fixing and repainting.', stage: 'po_created', createdById: 'u-sandeep', procurementId: 'u-imran', vendorId: 'v-stonecraft', expectedDelivery: D(1),
      poIds: ['po-3110'], deliveryIds: ['d-5033'], receivedQty: 0,
      stageTimes: { submitted: T(-6, '10:00'), pm_review: T(-6, '10:00'), procurement: T(-5, '10:00'), vendor_confirmed: T(-4, '10:00'), po_created: T(-3, '10:00') },
      related: [], createdAt: T(-6, '10:00'),
    },
    {
      id: 'mr-2050', code: 'REQ-2050', projectId: 'p-nature', towerId: 'tw-nat-a', workPackageId: 'wp-na-structure',
      material: 'Steel', spec: 'Fe500D, 10 mm and 12 mm', qty: 14, unit: 'tons', requiredBy: D(6), urgency: 'normal',
      reason: 'Cluster A second floor slabs, villas 5 to 9.', stage: 'procurement', createdById: 'u-harish', procurementId: 'u-imran',
      poIds: [], deliveryIds: [], receivedQty: 0, stageTimes: { submitted: T(-2, '13:00'), pm_review: T(-2, '13:00'), procurement: T(-1, '10:00') },
      related: [], createdAt: T(-2, '13:00'),
    },
  ]
}

export function seedPurchaseOrders(): PurchaseOrder[] {
  const line = (material: string, spec: string, qty: number, unit: string, unitPrice: number) => ({ material, spec, qty, unit, unitPrice })
  return [
    {
      id: 'po-3107', code: 'ORD-3107', vendorId: 'v-deccansteel', projectId: 'p-treasor', towerId: 'tw-treasor-a',
      lines: [line('Steel', 'Fe500D, 12 mm', 8, 'tons', 62500), line('Steel', 'Fe500D, 16 mm', 10, 'tons', 61800)],
      total: 1118000, status: 'approved', deliveryDate: D(-1), mrIds: ['mr-2041'], deliveryIds: ['d-5021'], createdById: 'u-imran', createdAt: T(-5, '10:45'),
    },
    {
      id: 'po-3109', code: 'ORD-3109', vendorId: 'v-vajra', projectId: 'p-treasor', towerId: 'tw-treasor-a',
      lines: [line('Ready concrete', 'M40, 12 mm aggregate', 42, 'cubic m', 6450)],
      total: 270900, status: 'approved', deliveryDate: D(0), mrIds: ['mr-2044'], deliveryIds: ['d-5025'], createdById: 'u-imran', createdAt: T(-3, '16:10'),
    },
    {
      id: 'po-3098', code: 'ORD-3098', vendorId: 'v-deccansteel', projectId: 'p-treasor', towerId: 'tw-treasor-a',
      lines: [line('Steel', 'Fe500D, 8 mm and 10 mm', 9, 'tons', 63200)],
      total: 568800, status: 'approved', deliveryDate: D(-11), mrIds: ['mr-2028'], deliveryIds: ['d-5009'], createdById: 'u-imran', createdAt: T(-16, '10:00'),
    },
    {
      id: 'po-3112', code: 'ORD-3112', vendorId: 'v-krishna', projectId: 'p-skyrena', towerId: 'tw-sky-1',
      lines: [line('Cement', 'OPC 53 grade', 320, 'tons', 7250)],
      total: 2320000, status: 'pending', deliveryDate: D(4), mrIds: ['mr-2042'], deliveryIds: [], createdById: 'u-sneha', createdAt: T(-1, '11:30'),
    },
    {
      id: 'po-3113', code: 'ORD-3113', vendorId: 'v-nexa', projectId: 'p-treasor', towerId: 'tw-treasor-b',
      lines: [line('PVC conduit', '25 mm heavy duty', 6000, 'running m', 58)],
      total: 348000, status: 'pending', deliveryDate: D(6), mrIds: [], deliveryIds: [], createdById: 'u-imran', createdAt: H(30),
    },
    {
      id: 'po-3102', code: 'ORD-3102', vendorId: 'v-stonecraft', projectId: 'p-sunnyside', towerId: 'tw-sun-a',
      lines: [line('Vitrified tiles', '800 x 800 mm, matt', 18500, 'Sq.ft', 62)],
      total: 1147000, status: 'approved', deliveryDate: D(-2), mrIds: ['mr-2035'], deliveryIds: ['d-5030'], createdById: 'u-imran', createdAt: T(-10, '12:00'),
    },
    {
      id: 'po-3110', code: 'ORD-3110', vendorId: 'v-stonecraft', projectId: 'p-oakshir', towerId: 'tw-oak-1',
      lines: [line('Exterior emulsion', 'Weatherproof, 20 L', 180, 'Drums', 4200)],
      total: 756000, status: 'approved', deliveryDate: D(1), mrIds: ['mr-2038'], deliveryIds: ['d-5033'], createdById: 'u-imran', createdAt: T(-3, '10:00'),
    },
    {
      id: 'po-3104', code: 'ORD-3104', vendorId: 'v-godavari', projectId: 'p-skyrena', towerId: 'tw-sky-2',
      lines: [line('M-sand', 'Plastering grade', 240, 'tons', 1150)],
      total: 276000, status: 'approved', deliveryDate: D(-3), mrIds: [], deliveryIds: ['d-5028'], createdById: 'u-imran', createdAt: T(-9, '10:00'),
    },
  ]
}

export function seedDeliveries(): Delivery[] {
  return [
    {
      id: 'd-5021', code: 'DEL-5021', projectId: 'p-treasor', towerId: 'tw-treasor-a', poId: 'po-3107', mrId: 'mr-2041', vendorId: 'v-deccansteel',
      material: 'Steel, Fe500D', qty: 18, unit: 'tons', receivedQty: 0, expected: D(1), originalExpected: D(-1), status: 'delayed',
      note: 'Supplier says the steel mill is behind. They will send it tomorrow morning.', loggedById: 'u-imran', loggedAt: H(5),
    },
    {
      id: 'd-5025', code: 'DEL-5025', projectId: 'p-treasor', towerId: 'tw-treasor-a', poId: 'po-3109', mrId: 'mr-2044', vendorId: 'v-vajra',
      material: 'Ready concrete, M40', qty: 42, unit: 'cubic m', receivedQty: 0, expected: D(0), originalExpected: D(0), status: 'expected',
    },
    {
      id: 'd-5009', code: 'DEL-5009', projectId: 'p-treasor', towerId: 'tw-treasor-a', poId: 'po-3098', mrId: 'mr-2028', vendorId: 'v-deccansteel',
      material: 'Steel, Fe500D', qty: 9, unit: 'tons', receivedQty: 9, expected: D(-11), originalExpected: D(-11), status: 'received', loggedById: 'u-ravi', loggedAt: T(-11, '11:40'),
    },
    {
      id: 'd-5030', code: 'DEL-5030', projectId: 'p-sunnyside', towerId: 'tw-sun-a', poId: 'po-3102', mrId: 'mr-2035', vendorId: 'v-stonecraft',
      material: 'Vitrified tiles, 800 x 800 mm', qty: 18500, unit: 'Sq.ft', receivedQty: 0, expected: D(2), originalExpected: D(-2), status: 'delayed',
      note: 'Tiles are being made again for colour. Supplier gave a new sending date.', loggedById: 'u-imran', loggedAt: T(-1, '12:40'),
    },
    {
      id: 'd-5033', code: 'DEL-5033', projectId: 'p-oakshir', towerId: 'tw-oak-1', poId: 'po-3110', mrId: 'mr-2038', vendorId: 'v-stonecraft',
      material: 'Exterior emulsion, 20 L', qty: 180, unit: 'Drums', receivedQty: 0, expected: D(1), originalExpected: D(1), status: 'expected',
    },
    {
      id: 'd-5028', code: 'DEL-5028', projectId: 'p-skyrena', towerId: 'tw-sky-2', poId: 'po-3104', vendorId: 'v-godavari',
      material: 'M-sand, plastering grade', qty: 240, unit: 'tons', receivedQty: 228, expected: D(-3), originalExpected: D(-3), status: 'discrepancy',
      note: 'Weighing machine shows 12 tons less than the delivery slip. Supplier told.', loggedById: 'u-farhan', loggedAt: T(-3, '14:15'),
    },
  ]
}

export function seedStock(): MaterialStock[] {
  return [
    { id: 's-tr-cement', projectId: 'p-treasor', workPackageId: 'wp-tr-structure', material: 'Cement', spec: 'OPC 53 grade', unit: 'bags', onHand: 540, dailyBurn: 108 },
    { id: 's-tr-steel-a', projectId: 'p-treasor', towerId: 'tw-treasor-a', workPackageId: 'wp-tr-structure', material: 'Steel', spec: 'Fe500D', unit: 'tons', onHand: 3.2, dailyBurn: 3 },
    { id: 's-tr-steel-b', projectId: 'p-treasor', towerId: 'tw-treasor-b', workPackageId: 'wp-tr-structure', material: 'Steel', spec: 'Fe500D', unit: 'tons', onHand: 34, dailyBurn: 3 },
    { id: 's-tr-ply', projectId: 'p-treasor', towerId: 'tw-treasor-a', workPackageId: 'wp-tr-structure', material: 'Shuttering plywood', spec: '12 mm BWP', unit: 'Sheets', onHand: 460, dailyBurn: 12 },
    { id: 's-sk-sand', projectId: 'p-skyrena', towerId: 'tw-sky-2', workPackageId: 'wp-sk-finishing', material: 'M-sand', spec: 'Plastering grade', unit: 'tons', onHand: 228, dailyBurn: 14 },
    { id: 's-sk-cement', projectId: 'p-skyrena', workPackageId: 'wp-sk-finishing', material: 'Cement', spec: 'OPC 53 grade', unit: 'bags', onHand: 1860, dailyBurn: 210 },
    { id: 's-su-cement', projectId: 'p-sunnyside', workPackageId: 'wp-su-plaster', material: 'Cement', spec: 'PPC', unit: 'bags', onHand: 900, dailyBurn: 60 },
    { id: 's-oa-paint', projectId: 'p-oakshir', towerId: 'tw-oak-1', workPackageId: 'wp-oa-finishing', material: 'Exterior emulsion', spec: '20 L', unit: 'Drums', onHand: 44, dailyBurn: 6 },
    { id: 's-na-steel', projectId: 'p-nature', towerId: 'tw-nat-a', workPackageId: 'wp-na-structure', material: 'Steel', spec: 'Fe500D', unit: 'tons', onHand: 26, dailyBurn: 2 },
  ]
}

export function seedApprovals(): Approval[] {
  return [
    // Arvind Rao
    {
      id: 'a-po-3112', code: 'APPR-601', type: 'purchase_order', title: 'Approve cement order',
      summary: '320 tons OPC 53 for Skyrena plaster and blockwork. Orders above ₹10 lakh need your approval. Stock left: 8 days.',
      projectId: 'p-skyrena', towerId: 'tw-sky-1', workPackageId: 'wp-sk-finishing', requestedById: 'u-sneha', approverId: 'u-arvind', amount: 2320000, subject: { kind: 'purchase_order', id: 'po-3112' },
      status: 'pending', due: D(0), priority: 'high',
      details: [{ label: 'Supplier', value: 'Krishna Cement Agencies' }, { label: 'Rate', value: '₹7,250 per ton' }, { label: 'Prices compared', value: '3, lowest price chosen' }],
      priceCheck: { rate: 7250, lastRate: 7100, unit: 'ton', quotes: 3 },
      related: [{ kind: 'material_request', id: 'mr-2042' }], createdAt: T(-1, '11:30'),
    },
    {
      id: 'a-co-014', code: 'APPR-602', type: 'change_order', title: 'Approve extra work: penthouse lobby stone',
      summary: 'EXTRA-014 changes the Floor 24 penthouse lobby from Indian granite to imported marble. Sales asked for it for buyers. It costs ₹38.50 lakh more and adds 10 days.',
      projectId: 'p-altus', towerId: 'tw-alt-1', workPackageId: 'wp-al-interiors', requestedById: 'u-swathi', approverId: 'u-arvind', amount: 3850000,
      status: 'pending', due: D(1), priority: 'high',
      details: [{ label: 'Extra work', value: 'EXTRA-014' }, { label: 'Extra time', value: '10 more days for lobby' }, { label: 'Work size', value: '2,150 Sq.ft, 30 mm stone' }, { label: 'Buyers pay', value: 'Buyers pay ₹22 lakh extra' }],
      related: [{ kind: 'task', id: 't-al-1' }, { kind: 'rfi', id: 'r-0155' }], createdAt: T(-2, '16:00'),
    },
    {
      id: 'a-vendor-lift', code: 'APPR-603', type: 'vendor_selection', title: 'Choose lift supplier for Skyrena',
      summary: 'Two suppliers for 6 passenger lifts and 2 service lifts. Liftline costs less. Apex is 5 weeks faster.',
      projectId: 'p-skyrena', workPackageId: 'wp-sk-mep', requestedById: 'u-sneha', approverId: 'u-arvind', amount: 18400000,
      status: 'pending', due: D(3), priority: 'medium',
      details: [{ label: 'Best choice', value: 'Liftline Elevators, ₹1.84 crore, 22 weeks' }, { label: 'Other choice', value: 'Apex Vertical Systems, ₹1.97 crore, 17 weeks' }, { label: 'Service', value: 'Both give 2 years free service' }],
      related: [], createdAt: T(-1, '15:20'),
    },

    // Karthik Reddy
    {
      id: 'a-pour-l12', code: 'APPR-604', type: 'pour_card', title: 'Approve Tower A Floor 12 slab pour',
      summary: 'Pour card for 186 cubic m of M40. Shuttering, electrical and plumbing checks are being finished. Top mat steel needs DEL-5021.',
      projectId: 'p-treasor', towerId: 'tw-treasor-a', workPackageId: 'wp-tr-structure', requestedById: 'u-ravi', approverId: 'u-karthik',
      status: 'pending', due: D(0), priority: 'critical',
      details: [{ label: 'Volume', value: '186 cubic m, M40' }, { label: 'Planned pour', value: 'Day after tomorrow, 6 am' }, { label: 'Pump', value: '46 m boom pump booked' }],
      checklist: [
        { id: 'ck-1', label: 'Shuttering level and strong', done: true, byId: 'u-ravi', at: H(6) },
        { id: 'ck-2', label: 'Cover blocks in place', done: true, byId: 'u-ravi', at: H(6) },
        { id: 'ck-3', label: 'Electrical pipes checked', done: true, byId: 'u-deepa', at: H(5) },
        { id: 'ck-4', label: 'Plumbing sleeves checked', done: false },
        { id: 'ck-5', label: 'Top mat steel fixed as per drawing', done: false },
        { id: 'ck-6', label: 'Edge safety rails fixed', done: false },
        { id: 'ck-7', label: 'Concrete and pump booked', done: true, byId: 'u-ravi', at: H(4) },
      ],
      related: [{ kind: 'delivery', id: 'd-5021' }, { kind: 'task', id: 't-a-rebar' }, { kind: 'task', id: 't-ravi-6' }], createdAt: H(9),
    },
    {
      id: 'a-dwg-1204', code: 'APPR-605', type: 'drawing_revision', title: 'Approve new structure drawing ST-A-1204 Rev C',
      summary: 'Adds 2 bars of 25 mm at column C7 and moves the overlap. Anil has checked it. Send to site once approved.',
      projectId: 'p-treasor', towerId: 'tw-treasor-a', workPackageId: 'wp-tr-structure', requestedById: 'u-anil', approverId: 'u-karthik', subject: { kind: 'document', id: 'doc-st-1204c' },
      status: 'pending', due: D(0), priority: 'high',
      details: [{ label: 'Drawing', value: 'ST-A-1204' }, { label: 'Change', value: 'Rev B to Rev C' }, { label: 'Made by', value: 'Arc Structural Consultants' }],
      related: [{ kind: 'document', id: 'doc-st-1204c' }], createdAt: T(-1, '17:10'),
    },
    {
      id: 'a-mr-2046', code: 'APPR-606', type: 'material_request', title: 'Check shuttering plywood request',
      summary: '220 sheets of 12 mm film-faced plywood for Tower A Floor 13.',
      projectId: 'p-treasor', towerId: 'tw-treasor-a', workPackageId: 'wp-tr-structure', requestedById: 'u-ravi', approverId: 'u-karthik', amount: 396000, subject: { kind: 'material_request', id: 'mr-2046' },
      status: 'pending', due: D(1), priority: 'medium',
      details: [{ label: 'Quantity', value: '220 Sheets' }, { label: 'Needed by', value: 'In 4 days' }],
      related: [], createdAt: H(26),
    },
    {
      id: 'a-po-3113', code: 'APPR-607', type: 'purchase_order', title: 'Approve PVC wire pipe order',
      summary: '6,000 running m of 25 mm wire pipe for Tower B slabs. Within your approval limit.',
      projectId: 'p-treasor', towerId: 'tw-treasor-b', workPackageId: 'wp-tr-electrical', requestedById: 'u-imran', approverId: 'u-karthik', amount: 348000, subject: { kind: 'purchase_order', id: 'po-3113' },
      status: 'pending', due: D(2), priority: 'low',
      details: [{ label: 'Supplier', value: 'Nexa Electricals Supply' }, { label: 'Rate', value: '₹58 per running m' }],
      priceCheck: { rate: 58, lastRate: 61, unit: 'running m', quotes: 2 },
      related: [], createdAt: H(30),
    },
    {
      id: 'a-mr-2048', code: 'APPR-608', type: 'material_request', title: 'Check cable request for Block 1',
      summary: '2,200 running m of 4 core 16 sq.mm cable for Block 1 main power lines.',
      projectId: 'p-skyrena', towerId: 'tw-sky-1', workPackageId: 'wp-sk-mep', requestedById: 'u-farhan', approverId: 'u-nikhil', amount: 572000, subject: { kind: 'material_request', id: 'mr-2048' },
      status: 'pending', due: D(1), priority: 'high',
      details: [{ label: 'Quantity', value: '2,200 running m' }, { label: 'Needed by', value: 'In 8 days' }],
      related: [], createdAt: H(18),
    },

    // Done, for history
    {
      id: 'a-po-3107', code: 'APPR-595', type: 'purchase_order', title: 'Approve steel order',
      summary: '18 tons Fe500D for Tower A Floor 12 and 13 starter bars.',
      projectId: 'p-treasor', towerId: 'tw-treasor-a', workPackageId: 'wp-tr-structure', requestedById: 'u-imran', approverId: 'u-arvind', amount: 1118000, subject: { kind: 'purchase_order', id: 'po-3107' },
      status: 'approved', due: D(-5), priority: 'high', decidedAt: T(-5, '12:30'), decidedById: 'u-arvind', decisionNote: 'Approved. Make sure the supplier keeps the date.',
      details: [{ label: 'Supplier', value: 'Deccan Steel Traders' }], related: [], createdAt: T(-5, '10:45'),
    },
    {
      id: 'a-su-grooves', code: 'APPR-590', type: 'drawing_revision', title: 'Approve new Block A outer wall design',
      summary: 'New groove design on the outside plaster.',
      projectId: 'p-sunnyside', towerId: 'tw-sun-a', workPackageId: 'wp-su-plaster', requestedById: 'u-rahul', approverId: 'u-lakshmi',
      status: 'approved', due: D(-8), priority: 'low', decidedAt: T(-8, '15:40'), decidedById: 'u-lakshmi',
      details: [], related: [], createdAt: T(-9, '11:00'),
    },
  ]
}
