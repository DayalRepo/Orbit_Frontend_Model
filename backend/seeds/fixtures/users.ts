import type { Company, Organisation, PersonaId, User } from '@/types'

export const company: Company = { id: 'c-hallmark', name: 'Hallmark Residences', city: 'Hyderabad, Telangana' }

const P = {
  treasor: 'p-treasor',
  skyrena: 'p-skyrena',
  sunnyside: 'p-sunnyside',
  altus: 'p-altus',
  oakshir: 'p-oakshir',
  nature: 'p-nature',
  meadows: 'p-meadows',
}
const ALL = Object.values(P)

function u(
  id: string,
  name: string,
  title: string,
  role: User['role'],
  department: string,
  projectIds: string[],
  extra: Partial<User> = {},
): User {
  const initials = name
    .split(' ')
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
  return { id, name, initials, title, role, department, projectIds, ...extra }
}

/** All names are fictional. */
export const users: User[] = [
  // Demo personas
  u('u-arvind', 'Arvind Rao', 'Executive Director', 'executive', 'Leadership', ALL, {
    phone: '+91 90000 10001',
    responsibility: 'Approvals and problems sent to senior, for the whole company',
  }),
  u('u-project-lead', 'Suresh Varma', 'Project Lead', 'project_lead', 'Projects', ALL, {
    phone: '+91 90000 00050',
    phoneE164: '+919000000050',
    responsibility: 'Portfolio-wide site oversight across all villa & tower projects, 3D progress, stores, passes, QC and approvals',
  }),
  u('u-vikram', 'Vikram Goud', 'Project Manager', 'project_manager', 'Projects', [P.meadows], {
    phone: '+91 90000 10008',
    responsibility: 'Runs Palm Meadows: the site engineers, QC, the store and the contractors',
  }),
  u('u-ravi', 'Ravi Kumar', 'Site Engineer', 'site_engineer', 'Site Operations', [P.treasor], {
    towerIds: ['tw-treasor-a'],
    phone: '+91 90000 10003',
    unitsLabel: '120 flats · Tower A, Floor 1–29',
    responsibility: 'Daily work at Tower A',
  }),

  // Internal team
  u('u-sneha', 'Sneha Iyer', 'Head of Purchase team', 'procurement', 'Purchase team', ALL, {
    phone: '+91 90000 10004',
    responsibility: 'Suppliers and orders',
  }),
  u('u-imran', 'Imran Qureshi', 'Purchase Manager', 'procurement', 'Purchase team', ALL, {
    phone: '+91 90000 10005',
    responsibility: 'Material requests, chasing suppliers and deliveries',
  }),
  u('u-priya', 'Priya Menon', 'Cost and Bills Manager', 'commercial', 'Money', ALL, {
    phone: '+91 90000 10006',
    responsibility: 'Contractor bills, extra work and contractor payments',
  }),
  // Each project has one project manager, who works on that project only
  u('u-karthik', 'Karthik Reddy', 'Senior Project Manager', 'project_manager', 'Projects', [P.treasor], {
    phone: '+91 90000 10002',
    responsibility: 'Work plan, contractors and approvals for Treasor',
  }),
  u('u-nikhil', 'Nikhil Shetty', 'Project Manager', 'project_manager', 'Projects', [P.skyrena], {
    phone: '+91 90000 10040',
    responsibility: 'Work plan, contractors and approvals for Skyrena',
  }),
  u('u-lakshmi', 'Lakshmi Narayana', 'Project Manager', 'project_manager', 'Projects', [P.sunnyside], {
    phone: '+91 90000 10007',
    responsibility: 'Running the work at Sunnyside',
  }),
  u('u-swathi', 'Swathi Desai', 'Project Manager', 'project_manager', 'Projects', [P.altus], {
    phone: '+91 90000 10041',
    responsibility: 'Running the work at Altus',
  }),
  u('u-sanjay', 'Sanjay Kamath', 'Project Manager', 'project_manager', 'Projects', [P.oakshir], {
    phone: '+91 90000 10042',
    responsibility: 'Running the villa work at Oakshir, and Phase 1 handover',
  }),
  u('u-ritu', 'Ritu Agarwal', 'Project Manager', 'project_manager', 'Projects', [P.nature], {
    phone: '+91 90000 10043',
    responsibility: 'Running the villa work at Nature Nest',
  }),
  u('u-anil', 'Anil Varma', 'Structure Manager', 'package_manager', 'Projects', [P.treasor, P.skyrena], {
    phone: '+91 90000 10009',
    responsibility: 'Structure work, shuttering and pours',
  }),
  u('u-deepa', 'Deepa Krishnan', 'Plumbing and Electrical Manager', 'package_manager', 'Projects', [P.treasor, P.skyrena, P.altus], {
    phone: '+91 90000 10010',
    responsibility: 'Plumbing and electrical work',
  }),
  u('u-rahul', 'Rahul Sharma', 'Finishing Manager', 'package_manager', 'Projects', [P.treasor, P.skyrena, P.sunnyside], {
    phone: '+91 90000 10011',
    responsibility: 'Finishing, waterproofing and outer wall',
  }),
  u('u-meena', 'Meena Joshi', 'Safety Officer', 'safety', 'Safety', [P.meadows, P.treasor, P.skyrena], {
    phone: '+91 90000 10012',
    responsibility: 'Site safety inspections, Permits-to-Work (PTW), hazard audits & toolbox talks',
  }),
  u('u-suresh', 'Suresh Babu', 'Site Engineer', 'site_engineer', 'Site Operations', [P.treasor], {
    towerIds: ['tw-treasor-b'],
    phone: '+91 90000 10013',
    unitsLabel: '116 flats · Tower B, Floor 1–29',
    responsibility: 'Daily work at Tower B',
  }),
  u('u-farhan', 'Farhan Ali', 'Site Engineer', 'site_engineer', 'Site Operations', [P.skyrena], {
    phone: '+91 90000 10014',
    unitsLabel: '96 flats · Blocks 1–2',
    responsibility: 'Daily work at Skyrena',
  }),
  u('u-naveen', 'Naveen Chary', 'Site Engineer', 'site_engineer', 'Site Operations', [P.sunnyside], {
    phone: '+91 90000 10015',
    unitsLabel: '72 flats · Block A',
    responsibility: 'Daily work at Sunnyside',
  }),
  u('u-kavya', 'Kavya Pillai', 'Site Engineer', 'site_engineer', 'Site Operations', [P.altus], {
    phone: '+91 90000 10016',
    unitsLabel: '48 residences · Tower 1',
    responsibility: 'Daily work at Altus',
  }),
  u('u-sandeep', 'Sandeep Yadav', 'Site Engineer', 'site_engineer', 'Site Operations', [P.oakshir], {
    phone: '+91 90000 10017',
    unitsLabel: '34 villas · Phase 1',
    responsibility: 'Daily work at Oakshir',
  }),
  u('u-harish', 'Harish Patil', 'Site Engineer', 'site_engineer', 'Site Operations', [P.nature], {
    phone: '+91 90000 10018',
    unitsLabel: '28 villas · Clusters A–B',
    responsibility: 'Daily work at Nature Nest',
  }),

  // Palm Meadows: site engineers own a run of villas each; QC and survey serve the whole site
  u('u-mahesh', 'Mahesh Chowdary', 'Site Engineer', 'site_engineer', 'Site Operations', [P.meadows], {
    towerIds: ['tw-mea-1'],
    phone: '+91 90000 10021',
    unitsLabel: '80 villas · Villas 101–180',
    responsibility: 'Villas 101 to 180, roads 6 to 9',
  }),
  u('u-srinivas', 'Srinivas Pothula', 'Site Engineer', 'site_engineer', 'Site Operations', [P.meadows], {
    towerIds: ['tw-mea-1'], phone: '+91 90000 10022', unitsLabel: '100 villas · Villas 1–100', responsibility: 'Villas 1 to 100, roads 1 to 5',
  }),
  u('u-ajay', 'Ajay Bandari', 'Site Engineer', 'site_engineer', 'Site Operations', [P.meadows], {
    towerIds: ['tw-mea-1', 'tw-mea-2'], phone: '+91 90000 10023', unitsLabel: '80 villas · Villas 181–260', responsibility: 'Villas 181 to 260, roads 10 to 13',
  }),
  u('u-praveen', 'Praveen Naik', 'Site Engineer', 'site_engineer', 'Site Operations', [P.meadows], {
    towerIds: ['tw-mea-2'], phone: '+91 90000 10024', unitsLabel: '70 villas · Villas 261–330', responsibility: 'Villas 261 to 330, roads 14 to 17',
  }),
  u('u-saiteja', 'Sai Teja', 'Site Engineer', 'site_engineer', 'Site Operations', [P.meadows], {
    towerIds: ['tw-mea-2'], phone: '+91 90000 10025', unitsLabel: '70 villas · Villas 331–400', responsibility: 'Villas 331 to 400, roads 17 to 20',
  }),
  u('u-anitha', 'Anitha Reddy', 'Quality Manager (QA/QC)', 'qc', 'Quality', [P.meadows], {
    phone: '+91 90000 10026', responsibility: 'Leads QA/QC inspections, rework clearance, NCR verification and QC team workload at Palm Meadows.',
  }),
  // Each QC team works on one project only
  u('u-farida', 'Farida Begum', 'QC Engineer', 'qc', 'Quality', [P.treasor], {
    phone: '+91 90000 10030', responsibility: 'Pour checks and stage inspections at Treasor, Towers A and B',
  }),
  u('u-kiran', 'Kiran Rao', 'QC Engineer', 'qc', 'Quality', [P.skyrena], {
    phone: '+91 90000 10031', responsibility: 'Stage inspections at Skyrena, Blocks 1 and 2',
  }),
  u('u-rajesh', 'Rajesh Gowda', 'QC Inspector', 'qc', 'Quality', [P.meadows], {
    phone: '+91 90000 10027', responsibility: 'Inspections at Palm Meadows',
  }),
  u('u-naresh', 'Naresh Kumar', 'Stores In-charge', 'stores', 'Stores', [P.meadows], {
    phone: '+91 90000 10029', responsibility: 'Site warehouse: issues, receipts and indents against the BOQ',
  }),
  u('u-bhaskar', 'Bhaskar Sastry', 'Surveyor', 'survey', 'Survey', [P.meadows, P.oakshir, P.nature], {
    phone: '+91 90000 10028', responsibility: 'Setting out and level marking',
  }),

  // External
  u('u-venkat', 'Venkat Naidu', 'Project Lead', 'contractor', 'Contractor', [P.treasor, P.skyrena, P.meadows], {
    orgId: 'o-balaji',
    responsibility: 'Concrete structure and shuttering',
  }),
  u('u-mohan', 'Mohan Das', 'Site Lead', 'contractor', 'Contractor', [P.treasor, P.skyrena, P.altus], {
    orgId: 'o-volta',
    responsibility: 'Plumbing and electrical fitting',
  }),
  u('u-gopal', 'Gopal Rathod', 'Site Lead', 'contractor', 'Contractor', [P.treasor, P.skyrena], {
    orgId: 'o-aquaseal',
    responsibility: 'Waterproofing',
  }),
  u('u-rafiq', 'Rafiq Ahmed', 'Project Lead', 'contractor', 'Contractor', [P.treasor, P.altus], {
    orgId: 'o-deccanfacade',
    responsibility: 'Outer wall and glass',
  }),
  u('u-dinesh', 'Dinesh Kulkarni', 'Project Lead', 'contractor', 'Contractor', [P.treasor, P.skyrena, P.sunnyside, P.oakshir, P.nature, P.meadows], {
    orgId: 'o-pinnacle',
    responsibility: 'Plaster, tiling and finishes',
  }),
  u('u-shalini', 'Shalini Bhat', 'Chief Structure Designer', 'consultant', 'Design team', ALL, {
    orgId: 'o-arc',
    responsibility: 'Structure design and drawing changes',
  }),
  u('u-ramesh', 'Ramesh Iyengar', 'Plumbing and Electrical Designer', 'consultant', 'Design team', [P.treasor, P.skyrena, P.altus], {
    orgId: 'o-ensemble',
    responsibility: 'Plumbing and electrical design check',
  }),
  u('u-tara', 'Tara Mehta', 'Project Architect', 'consultant', 'Design team', ALL, {
    orgId: 'o-meridian',
    responsibility: 'Building design details, waterproofing and outer wall design',
  }),
]

/** All organisations are fictional. */
export const orgs: Organisation[] = [
  { id: 'o-balaji', type: 'contractor', name: 'Sri Balaji Structures', discipline: 'Concrete and shuttering', contactId: 'u-venkat', contactName: 'Venkat Naidu', phone: '+91 90000 20001' },
  { id: 'o-volta', type: 'contractor', name: 'Volta MEP Services', discipline: 'Plumbing and electrical', contactId: 'u-mohan', contactName: 'Mohan Das', phone: '+91 90000 20002' },
  { id: 'o-flowline', type: 'contractor', name: 'Flowline Plumbing Works', discipline: 'Plumbing', contactName: 'Yusuf Khan', phone: '+91 90000 20003' },
  { id: 'o-aquaseal', type: 'contractor', name: 'AquaSeal Waterproofing', discipline: 'Waterproofing', contactId: 'u-gopal', contactName: 'Gopal Rathod', phone: '+91 90000 20004' },
  { id: 'o-deccanfacade', type: 'contractor', name: 'Deccan Facade Systems', discipline: 'Outer wall and glass', contactId: 'u-rafiq', contactName: 'Rafiq Ahmed', phone: '+91 90000 20005' },
  { id: 'o-pinnacle', type: 'contractor', name: 'Pinnacle Finishes', discipline: 'Plaster, tiling, painting', contactId: 'u-dinesh', contactName: 'Dinesh Kulkarni', phone: '+91 90000 20006' },
  { id: 'o-greenscape', type: 'contractor', name: 'Greenscape Infra', discipline: 'Roads and landscape', contactName: 'Pavan Reddy', phone: '+91 90000 20007' },

  { id: 'o-arc', type: 'consultant', name: 'Arc Structural Consultants', discipline: 'Structure design', contactId: 'u-shalini', contactName: 'Shalini Bhat', phone: '+91 90000 30001' },
  { id: 'o-ensemble', type: 'consultant', name: 'Ensemble MEP Consultants', discipline: 'Plumbing and electrical design', contactId: 'u-ramesh', contactName: 'Ramesh Iyengar', phone: '+91 90000 30002' },
  { id: 'o-meridian', type: 'consultant', name: 'Studio Meridian Architects', discipline: 'Building design', contactId: 'u-tara', contactName: 'Tara Mehta', phone: '+91 90000 30003' },

  { id: 'v-deccansteel', type: 'vendor', name: 'Deccan Steel Traders', discipline: 'Steel bars', contactName: 'Manoj Agarwal', phone: '+91 90000 40001' },
  { id: 'v-nizam', type: 'vendor', name: 'Nizam Steel Agencies', discipline: 'Steel bars', contactName: 'Salim Baig', phone: '+91 90000 40002' },
  { id: 'v-krishna', type: 'vendor', name: 'Krishna Cement Agencies', discipline: 'Cement', contactName: 'Srinivas Rao', phone: '+91 90000 40003' },
  { id: 'v-vajra', type: 'vendor', name: 'Vajra Ready Mix', discipline: 'Ready concrete', contactName: 'Prakash Gupta', phone: '+91 90000 40004' },
  { id: 'v-godavari', type: 'vendor', name: 'Godavari Aggregates', discipline: 'Sand and stone chips', contactName: 'Ramana Murthy', phone: '+91 90000 40005' },
  { id: 'v-nexa', type: 'vendor', name: 'Nexa Electricals Supply', discipline: 'Cables and wire pipes', contactName: 'Ajay Jain', phone: '+91 90000 40006' },
  { id: 'v-pipeline', type: 'vendor', name: 'Hitech Pipes and Fittings', discipline: 'CPVC and UPVC', contactName: 'Faisal Shaikh', phone: '+91 90000 40007' },
  { id: 'v-stonecraft', type: 'vendor', name: 'Stonecraft Tiles and Marble', discipline: 'Tiles and stone', contactName: 'Nitin Shah', phone: '+91 90000 40008' },
  { id: 'v-liftline', type: 'vendor', name: 'Liftline Elevators', discipline: 'Lifts', contactName: 'Kiran Desai', phone: '+91 90000 40009' },
  { id: 'v-sriblocks', type: 'vendor', name: 'Sri Lakshmi Blocks', discipline: 'Blocks and sand', contactName: 'Ramesh Goud', phone: '+91 90000 40011' },
  { id: 'v-colourhub', type: 'vendor', name: 'Colour Hub Paints', discipline: 'Putty, primer and paint', contactName: 'Vinod Jain', phone: '+91 90000 40012' },
  { id: 'v-apex', type: 'vendor', name: 'Apex Vertical Systems', discipline: 'Lifts', contactName: 'Rohit Bansal', phone: '+91 90000 40010' },
]

export const PERSONA_USER: Record<PersonaId, string> = {
  executive: 'u-arvind',
  project_lead: 'u-project-lead',
  project_manager: 'u-vikram',
  site_engineer: 'u-mahesh',
  qc: 'u-anitha',
  safety: 'u-meena',
  stores: 'u-naresh',
}

export const PERSONA_LABEL: Record<PersonaId, string> = {
  executive: 'Executive Director',
  project_lead: 'Project Lead',
  project_manager: 'Project Manager',
  site_engineer: 'Site Engineer',
  qc: 'QA/QC Manager',
  safety: 'Safety Officer',
  stores: 'Stores In-charge',
}
