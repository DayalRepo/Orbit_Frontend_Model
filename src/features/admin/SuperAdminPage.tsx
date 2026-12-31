import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Boxes,
  Building2,
  CheckCircle2,
  Cloud,
  Cpu,
  FolderKanban,
  ListChecks,
  Phone,
  Plus,
  RefreshCw,
  Shield,
  Sparkles,
  UserPlus,
  Users,
} from 'lucide-react'
import { Button } from '@/components/ui/controls'
import { Empty, Panel, Status, Tabs } from '@/components/ui/display'
import { Sheet } from '@/components/ui/overlays'
import { apiRequest } from '@/services/apiClient'
import { sanitizeMobileInput } from '@/features/auth/LoginPage'
import { useScope } from '@/utils/scope'
import { toast } from '@/store/ui'
import { cn } from '@/utils/format'
import type { RoleKey } from '@/types'

interface OverviewData {
  counts: {
    organizations: number
    projects: number
    activeUsers: number
    openTasks: number
    openIssues: number
  }
  ai: {
    configured: boolean
    model: string
    globalCapInr: number
    totalSpendInr: number
    monthSpendInr: number
    todaySpendInr: number
    totalCalls: number
    monthCalls: number
    todayCalls: number
  }
  storage: {
    r2Enabled: boolean
    mode: string
  }
}

interface CompanyRow {
  id: string
  name: string
  slug: string | null
  city: string
  country_code: string
  currency: string
  status: string
  plan_tier: string
  ai_monthly_budget_inr: number
  ai_enabled: number
  projectCount: number
  userCount: number
  aiMonthSpendInr: number
  aiMonthCalls: number
}

interface ProjectRow {
  id: string
  company_id: string
  code: string
  name: string
  short_name: string
  location: string
  form: 'villa' | 'tower' | 'midrise'
  floors: number
  status: string
  progress: number
  units_summary: string
  unitCount: number
  openTaskCount: number
  openIssueCount: number
}

interface TenantUserRow {
  id: string
  name: string
  title: string
  role: RoleKey
  department: string
  phone_e164: string
  units_label: string | null
  isActive: boolean
  isDemoAccount: boolean
  projectIds: string[]
}

interface WorkTaskRow {
  id: string
  code: string
  title: string
  project_id: string
  assignee_id: string
  status: string
  priority: string
  due_date: string
}

interface WorkIssueRow {
  id: string
  code: string
  title: string
  category: string
  project_id: string
  owner_id: string
  status: string
  priority: string
  due_date: string
}

const ROLE_OPTIONS: { value: RoleKey; label: string }[] = [
  { value: 'executive', label: 'Executive Director' },
  { value: 'project_lead', label: 'Project Lead (All Projects)' },
  { value: 'project_manager', label: 'Project Manager' },
  { value: 'qc', label: 'QA/QC Manager & Team' },
  { value: 'safety', label: 'Safety Officer' },
  { value: 'site_engineer', label: 'Site Engineer' },
  { value: 'stores', label: 'Store In-charge' },
]

export function SuperAdminPage() {
  const { user } = useScope()
  const [overview, setOverview] = useState<OverviewData | null>(null)
  const [companies, setCompanies] = useState<CompanyRow[]>([])
  const [selectedCompanyId, setSelectedCompanyId] = useState<string>('')
  const [projects, setProjects] = useState<ProjectRow[]>([])
  const [users, setUsers] = useState<TenantUserRow[]>([])
  const [tasks, setTasks] = useState<WorkTaskRow[]>([])
  const [issues, setIssues] = useState<WorkIssueRow[]>([])
  const [tab, setTab] = useState<'orgs' | 'projects' | 'users' | 'work'>('orgs')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [newOrgOpen, setNewOrgOpen] = useState(false)
  const [newProjectOpen, setNewProjectOpen] = useState(false)
  const [newUserOpen, setNewUserOpen] = useState(false)
  const [newWorkOpen, setNewWorkOpen] = useState(false)

  const loadPlatform = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const [ov, co] = await Promise.all([
        apiRequest<OverviewData>('/v1/super-admin/overview'),
        apiRequest<{ companies: CompanyRow[] }>('/v1/super-admin/companies'),
      ])
      setOverview(ov)
      setCompanies(co.companies)
      setSelectedCompanyId((prev) => {
        if (prev && co.companies.some((c) => c.id === prev)) return prev
        return co.companies[0]?.id || ''
      })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load Super-Admin console.')
    } finally {
      setLoading(false)
    }
  }, [])

  const loadCompanyDetails = useCallback(async (companyId: string) => {
    if (!companyId) return
    try {
      const [pRes, uRes, wRes] = await Promise.all([
        apiRequest<{ projects: ProjectRow[] }>(`/v1/super-admin/companies/${companyId}/projects`),
        apiRequest<{ users: TenantUserRow[] }>(`/v1/super-admin/companies/${companyId}/users`),
        apiRequest<{ tasks: WorkTaskRow[]; issues: WorkIssueRow[] }>(`/v1/super-admin/companies/${companyId}/work`),
      ])
      setProjects(pRes.projects)
      setUsers(uRes.users)
      setTasks(wRes.tasks)
      setIssues(wRes.issues)
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to load organization details')
    }
  }, [])

  useEffect(() => {
    if (user.role !== 'super_admin') return
    void loadPlatform()
  }, [user.role, loadPlatform])

  useEffect(() => {
    if (user.role !== 'super_admin' || !selectedCompanyId) return
    void loadCompanyDetails(selectedCompanyId)
  }, [user.role, selectedCompanyId, loadCompanyDetails])

  const selectedCompany = useMemo(
    () => companies.find((c) => c.id === selectedCompanyId),
    [companies, selectedCompanyId],
  )

  if (user.role !== 'super_admin') {
    return (
      <div className="mx-auto max-w-[820px] px-4 py-12">
        <Empty text="Only Orbit Platform Super-Admins can onboard organizations, projects, and 3D configurations." />
      </div>
    )
  }

  return (
    <div className="mx-auto w-full max-w-[1040px] px-4 py-5 max-md:pb-28 md:px-8 md:py-7">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h1 className="text-title font-semibold text-ink">Orbit Super-Admin Onboarding</h1>
            <Status tone="ai">Multi-Tenant</Status>
          </div>
          <p className="mt-1 text-meta text-ink-2">
            Organization → Projects & 3D Config → Assigned Users (10-digit OTP) → Assigned Work (Tasks & Issues)
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button size="sm" variant="secondary" icon={<RefreshCw size={14} />} onClick={() => void loadPlatform()}>
            Refresh
          </Button>
          {tab === 'orgs' && (
            <Button size="sm" variant="primary" icon={<Plus size={15} />} onClick={() => setNewOrgOpen(true)}>
              New org
            </Button>
          )}
          {tab === 'projects' && selectedCompany && (
            <Button size="sm" variant="primary" icon={<Boxes size={15} />} onClick={() => setNewProjectOpen(true)}>
              New project + 3D
            </Button>
          )}
          {tab === 'users' && selectedCompany && (
            <Button size="sm" variant="primary" icon={<UserPlus size={15} />} onClick={() => setNewUserOpen(true)}>
              Onboard user
            </Button>
          )}
          {tab === 'work' && selectedCompany && (
            <Button size="sm" variant="primary" icon={<ListChecks size={15} />} onClick={() => setNewWorkOpen(true)}>
              Assign work
            </Button>
          )}
        </div>
      </div>

      {/* Single-line 4-column Platform KPI strip */}
      <div className="mt-4 grid grid-cols-4 gap-2 sm:gap-3">
        <div className="rounded-panel bg-surface px-3 py-2.5 shadow-card">
          <p className="text-[11px] font-medium text-ink-2">Orgs</p>
          <p className="mt-0.5 text-[20px] font-semibold leading-tight tnum text-ink">
            {overview?.counts.organizations ?? companies.length}
          </p>
        </div>
        <div className="rounded-panel bg-surface px-3 py-2.5 shadow-card">
          <p className="text-[11px] font-medium text-ink-2">Projects</p>
          <p className="mt-0.5 text-[20px] font-semibold leading-tight tnum text-ink">
            {overview?.counts.projects ?? 0}
          </p>
        </div>
        <div className="rounded-panel bg-surface px-3 py-2.5 shadow-card">
          <p className="text-[11px] font-medium text-ink-2">Users</p>
          <p className="mt-0.5 text-[20px] font-semibold leading-tight tnum text-ink">
            {overview?.counts.activeUsers ?? 0}
          </p>
        </div>
        <div className="rounded-panel bg-surface px-3 py-2.5 shadow-card">
          <p className="text-[11px] font-medium text-ink-2">AI Spend</p>
          <p className="mt-0.5 text-[18px] font-semibold leading-tight tnum text-tint">
            ₹{(overview?.ai.totalSpendInr ?? 0).toFixed(2)}
            <span className="text-[11px] font-normal text-ink-3">/{overview?.ai.globalCapInr ?? 850}</span>
          </p>
        </div>
      </div>

      {/* Runtime Infrastructure & AI Guard Strip */}
      {overview && (
        <div className="mt-3 flex flex-wrap items-center gap-2 rounded-panel bg-surface px-3.5 py-2.5 text-meta shadow-card">
          <span className="inline-flex items-center gap-1.5 font-medium text-ink">
            <Sparkles size={14} className="text-tint" />
            Gemini AI: {overview.ai.configured ? 'Live' : 'Grounded Fallback (set GEMINI_API_KEY secret)'}
          </span>
          <span className="text-ink-3">·</span>
          <span className="inline-flex items-center gap-1 text-ink-2">
            <Cpu size={13} /> {overview.ai.model} ({overview.ai.todayCalls} today)
          </span>
          <span className="text-ink-3">·</span>
          <span className="inline-flex items-center gap-1 text-ink-2">
            <Cloud size={13} /> Storage: {overview.storage.r2Enabled ? 'Cloudflare R2' : 'D1 Fallback (enable R2 in CF Dashboard)'}
          </span>
        </div>
      )}

      {/* Selected Organization Context Selector */}
      {companies.length > 0 && (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <span className="text-meta font-medium text-ink-2">Active tenant:</span>
          <div className="flex flex-wrap gap-1.5">
            {companies.map((co) => (
              <button
                key={co.id}
                type="button"
                onClick={() => setSelectedCompanyId(co.id)}
                className={cn(
                  'rounded-full px-3 py-1.5 text-label font-medium transition-colors',
                  co.id === selectedCompanyId
                    ? 'bg-tint text-on-tint'
                    : 'bg-surface text-ink-2 shadow-[inset_0_0_0_1px_var(--color-line-strong)] hover:text-ink',
                )}
              >
                {co.name}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="mt-4">
        <Tabs
          tabs={[
            { value: 'orgs', label: '1. Organizations', count: companies.length },
            { value: 'projects', label: '2. Projects & 3D', count: projects.length },
            { value: 'users', label: '3. Assigned Users', count: users.length },
            { value: 'work', label: '4. Assigned Work', count: tasks.length + issues.length },
          ]}
          value={tab}
          onChange={(v) => setTab(v as typeof tab)}
        />
      </div>

      {error && (
        <div role="alert" className="mt-4 rounded-control bg-bad-soft px-3.5 py-2.5 text-label text-bad">
          {error}
        </div>
      )}

      {loading ? (
        <div className="mt-6 text-label text-ink-2">Loading Orbit platform directory…</div>
      ) : tab === 'orgs' ? (
        <Panel className="mt-4 divide-y divide-line">
          {companies.map((co) => (
            <div key={co.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5">
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex size-10 shrink-0 items-center justify-center rounded-control bg-tint-soft text-tint">
                  <Building2 size={18} />
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-body font-semibold text-ink">{co.name}</p>
                    <Status tone={co.status === 'active' ? 'ok' : 'warn'}>{co.status}</Status>
                    <Status tone="neutral">{co.plan_tier}</Status>
                  </div>
                  <p className="mt-0.5 text-meta text-ink-2">
                    {co.city} ({co.country_code}) · {co.projectCount} projects · {co.userCount} users · AI: ₹
                    {co.aiMonthSpendInr.toFixed(2)} / ₹{co.ai_monthly_budget_inr}
                  </p>
                </div>
              </div>
              <Button
                size="sm"
                variant={co.id === selectedCompanyId ? 'primary' : 'secondary'}
                onClick={() => {
                  setSelectedCompanyId(co.id)
                  setTab('projects')
                }}
              >
                Manage projects
              </Button>
            </div>
          ))}
          {companies.length === 0 && (
            <div className="py-10 text-center text-label text-ink-2">No organizations onboarded yet.</div>
          )}
        </Panel>
      ) : tab === 'projects' ? (
        <Panel className="mt-4 divide-y divide-line">
          {projects.map((p) => (
            <div key={p.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5">
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex size-10 shrink-0 items-center justify-center rounded-control bg-subtle text-ink-2">
                  <FolderKanban size={18} />
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-body font-semibold text-ink">{p.name}</p>
                    <Status tone="tint">{p.form}</Status>
                    <span className="font-code text-micro text-ink-3">{p.code}</span>
                  </div>
                  <p className="mt-0.5 text-meta text-ink-2">
                    {p.location} · {p.units_summary || `${p.unitCount} units`} · {p.openTaskCount} tasks · {p.openIssueCount} issues
                  </p>
                </div>
              </div>
              <Button size="sm" variant="secondary" onClick={() => setTab('users')}>
                Assign users
              </Button>
            </div>
          ))}
          {projects.length === 0 && (
            <div className="py-10 text-center text-label text-ink-2">
              No projects under {selectedCompany?.name}. Tap “New project + 3D” to provision one.
            </div>
          )}
        </Panel>
      ) : tab === 'users' ? (
        <Panel className="mt-4 divide-y divide-line">
          {users.map((u) => (
            <div key={u.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-subtle text-label font-semibold text-ink">
                  {u.name.split(' ').map((x) => x[0]).slice(0, 2).join('').toUpperCase()}
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-body font-medium text-ink">{u.name}</p>
                    <Status tone={u.role === 'executive' ? 'ai' : 'neutral'}>
                      {ROLE_OPTIONS.find((r) => r.value === u.role)?.label ?? u.role}
                    </Status>
                  </div>
                  <p className="mt-0.5 flex flex-wrap items-center gap-x-3 text-meta text-ink-2">
                    <span>{u.title}</span>
                    <span className="inline-flex items-center gap-1 font-code text-ink">
                      <Phone size={11} className="text-ink-3" /> {u.phone_e164}
                    </span>
                    <span>{u.projectIds.length} assigned projects</span>
                  </p>
                </div>
              </div>
              <Status tone={u.isActive ? 'ok' : 'bad'}>{u.isActive ? 'Active' : 'Disabled'}</Status>
            </div>
          ))}
          {users.length === 0 && (
            <div className="py-10 text-center text-label text-ink-2">
              No users onboarded for {selectedCompany?.name} yet.
            </div>
          )}
        </Panel>
      ) : (
        <div className="mt-4 space-y-4">
          <Panel className="divide-y divide-line">
            <div className="flex items-center justify-between px-4 py-2.5 text-label font-semibold text-ink">
              <span>Assigned Tasks ({tasks.length})</span>
            </div>
            {tasks.slice(0, 20).map((t) => (
              <div key={t.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
                <div className="min-w-0">
                  <p className="truncate text-body font-medium text-ink">
                    <span className="mr-1.5 font-code text-micro text-ink-3">{t.code}</span>
                    {t.title}
                  </p>
                  <p className="text-meta text-ink-2">
                    {projects.find((p) => p.id === t.project_id)?.short_name || t.project_id} ·{' '}
                    {users.find((u) => u.id === t.assignee_id)?.name || t.assignee_id} · Due {t.due_date}
                  </p>
                </div>
                <Status tone={t.status === 'done' ? 'ok' : t.status === 'blocked' ? 'bad' : 'neutral'}>{t.status}</Status>
              </div>
            ))}
            {tasks.length === 0 && <div className="px-4 py-6 text-center text-label text-ink-2">No tasks yet.</div>}
          </Panel>

          <Panel className="divide-y divide-line">
            <div className="flex items-center justify-between px-4 py-2.5 text-label font-semibold text-ink">
              <span>Assigned Issues ({issues.length})</span>
            </div>
            {issues.slice(0, 20).map((i) => (
              <div key={i.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
                <div className="min-w-0">
                  <p className="truncate text-body font-medium text-ink">
                    <span className="mr-1.5 font-code text-micro text-ink-3">{i.code}</span>
                    {i.title}
                  </p>
                  <p className="text-meta text-ink-2">
                    {projects.find((p) => p.id === i.project_id)?.short_name || i.project_id} · {i.category} ·{' '}
                    {users.find((u) => u.id === i.owner_id)?.name || i.owner_id}
                  </p>
                </div>
                <Status tone={i.status === 'resolved' ? 'ok' : 'warn'}>{i.status}</Status>
              </div>
            ))}
            {issues.length === 0 && <div className="px-4 py-6 text-center text-label text-ink-2">No issues yet.</div>}
          </Panel>
        </div>
      )}

      {newOrgOpen && (
        <NewCompanySheet
          onClose={() => setNewOrgOpen(false)}
          onCreated={async (id) => {
            setNewOrgOpen(false)
            await loadPlatform()
            setSelectedCompanyId(id)
            setTab('projects')
          }}
        />
      )}

      {newProjectOpen && selectedCompany && (
        <NewProject3DSheet
          company={selectedCompany}
          onClose={() => setNewProjectOpen(false)}
          onCreated={async () => {
            setNewProjectOpen(false)
            await Promise.all([loadPlatform(), loadCompanyDetails(selectedCompany.id)])
          }}
        />
      )}

      {newUserOpen && selectedCompany && (
        <OnboardUserSheet
          company={selectedCompany}
          projects={projects}
          onClose={() => setNewUserOpen(false)}
          onCreated={async () => {
            setNewUserOpen(false)
            await Promise.all([loadPlatform(), loadCompanyDetails(selectedCompany.id)])
          }}
        />
      )}

      {newWorkOpen && selectedCompany && (
        <AssignWorkSheet
          company={selectedCompany}
          projects={projects}
          users={users}
          onClose={() => setNewWorkOpen(false)}
          onCreated={async () => {
            setNewWorkOpen(false)
            await Promise.all([loadPlatform(), loadCompanyDetails(selectedCompany.id)])
          }}
        />
      )}
    </div>
  )
}

function NewCompanySheet({ onClose, onCreated }: { onClose: () => void; onCreated: (id: string) => Promise<void> }) {
  const [name, setName] = useState('')
  const [city, setCity] = useState('Hyderabad')
  const [countryCode, setCountryCode] = useState('IN')
  const [currency, setCurrency] = useState('INR')
  const [planTier, setPlanTier] = useState<'starter' | 'growth' | 'enterprise'>('growth')
  const [aiBudget, setAiBudget] = useState('200')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit() {
    if (name.trim().length < 2) return setError('Enter organization name.')
    setBusy(true)
    setError(null)
    try {
      const res = await apiRequest<{ id: string }>('/v1/super-admin/companies', {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim(),
          city: city.trim() || 'Hyderabad',
          countryCode,
          currency,
          planTier,
          aiMonthlyBudgetInr: Math.max(0, Number(aiBudget) || 200),
          aiEnabled: true,
        }),
      })
      toast(`Onboarded organization ${name.trim()}`)
      await onCreated(res.id)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create organization')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet
      title="Onboard new organization"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" loading={busy} onClick={() => void submit()}>
            Create organization
          </Button>
        </>
      }
    >
      <div className="space-y-3.5">
        <label className="block">
          <span className="text-label font-medium text-ink">Organization name</span>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Apex Builders"
            className="mt-1 h-11 w-full rounded-control border border-line-strong bg-surface px-3 text-body"
          />
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="text-label font-medium text-ink">City</span>
            <input
              value={city}
              onChange={(e) => setCity(e.target.value)}
              className="mt-1 h-11 w-full rounded-control border border-line-strong bg-surface px-3 text-body"
            />
          </label>
          <label className="block">
            <span className="text-label font-medium text-ink">Country / Currency</span>
            <select
              value={`${countryCode}:${currency}`}
              onChange={(e) => {
                const [cc, cur] = e.target.value.split(':')
                setCountryCode(cc)
                setCurrency(cur)
              }}
              className="mt-1 h-11 w-full rounded-control border border-line-strong bg-surface px-3 text-label"
            >
              <option value="IN:INR">India (INR)</option>
              <option value="AE:AED">UAE (AED)</option>
              <option value="SA:SAR">Saudi Arabia (SAR)</option>
              <option value="GB:GBP">United Kingdom (GBP)</option>
              <option value="US:USD">USA (USD)</option>
              <option value="CA:CAD">Canada (CAD)</option>
              <option value="AU:AUD">Australia (AUD)</option>
            </select>
          </label>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="text-label font-medium text-ink">Plan tier</span>
            <select
              value={planTier}
              onChange={(e) => setPlanTier(e.target.value as 'starter' | 'growth' | 'enterprise')}
              className="mt-1 h-11 w-full rounded-control border border-line-strong bg-surface px-3 text-label"
            >
              <option value="starter">Starter</option>
              <option value="growth">Growth</option>
              <option value="enterprise">Enterprise</option>
            </select>
          </label>
          <label className="block">
            <span className="text-label font-medium text-ink">Monthly AI Budget Cap (₹)</span>
            <input
              type="number"
              inputMode="numeric"
              min={0}
              max={900}
              value={aiBudget}
              onChange={(e) => setAiBudget(e.target.value)}
              className="mt-1 h-11 w-full rounded-control border border-line-strong bg-surface px-3 font-code text-body"
            />
          </label>
        </div>
        {error && <p className="text-label text-bad">{error}</p>}
      </div>
    </Sheet>
  )
}

function NewProject3DSheet({
  company,
  onClose,
  onCreated,
}: {
  company: CompanyRow
  onClose: () => void
  onCreated: () => Promise<void>
}) {
  const [name, setName] = useState('')
  const [location, setLocation] = useState(company.city)
  const [form, setForm] = useState<'villa' | 'tower' | 'midrise'>('villa')
  const [preset, setPreset] = useState<'day' | 'golden' | 'overcast'>('day')
  const [vegetation, setVegetation] = useState<'tropical_palms' | 'urban_avenue' | 'coastal_greens' | 'arid_modern'>('tropical_palms')
  const [roadCount, setRoadCount] = useState('2')
  const [villasPerRoad, setVillasPerRoad] = useState('8')
  const [towerCount, setTowerCount] = useState('2')
  const [floorsPerTower, setFloorsPerTower] = useState('12')
  const [elevation, setElevation] = useState('540')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit() {
    if (name.trim().length < 2) return setError('Enter project name.')
    setBusy(true)
    setError(null)
    try {
      const res = await apiRequest<{ createdUnits: number; stageCount: number }>(
        `/v1/super-admin/companies/${company.id}/projects`,
        {
          method: 'POST',
          body: JSON.stringify({
            name: name.trim(),
            location: location.trim() || company.city,
            form,
            floors: form === 'villa' ? 2 : Number(floorsPerTower) || 12,
            site3dConfig: {
              defaultPreset: preset,
              vegetationTheme: vegetation,
              elevationMeters: Number(elevation) || 540,
              roadCount: Math.min(20, Math.max(1, Number(roadCount) || 2)),
              villasPerRoad: Math.min(24, Math.max(2, Number(villasPerRoad) || 8)),
              towerCount: Math.min(8, Math.max(1, Number(towerCount) || 2)),
              floorsPerTower: Math.min(45, Math.max(2, Number(floorsPerTower) || 12)),
              flatsPerFloor: 6,
            },
            autoProvision3dUnits: true,
          }),
        },
      )
      toast(`Project provisioned (${res.createdUnits} 3D units · ${res.stageCount} QC stages)`)
      await onCreated()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create project')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet
      title={`New project + 3D site (${company.name})`}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" loading={busy} onClick={() => void submit()}>
            Provision project & 3D
          </Button>
        </>
      }
    >
      <div className="space-y-3.5">
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="text-label font-medium text-ink">Project name</span>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Crestview Villas"
              className="mt-1 h-11 w-full rounded-control border border-line-strong bg-surface px-3 text-body"
            />
          </label>
          <label className="block">
            <span className="text-label font-medium text-ink">Location</span>
            <input
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              className="mt-1 h-11 w-full rounded-control border border-line-strong bg-surface px-3 text-body"
            />
          </label>
        </div>

        <div>
          <span className="text-label font-medium text-ink">3D Architecture Form</span>
          <div className="mt-1.5 flex gap-2">
            {(['villa', 'tower', 'midrise'] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setForm(f)}
                className={cn(
                  'rounded-full px-3.5 py-1.5 text-label font-medium capitalize',
                  form === f ? 'bg-tint text-on-tint' : 'border border-line-strong bg-surface text-ink-2',
                )}
              >
                {f}
              </button>
            ))}
          </div>
        </div>

        {form === 'villa' ? (
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="text-label font-medium text-ink">Roads (1–20)</span>
              <input
                type="number"
                inputMode="numeric"
                value={roadCount}
                onChange={(e) => setRoadCount(e.target.value)}
                className="mt-1 h-11 w-full rounded-control border border-line-strong bg-surface px-3 font-code text-body"
              />
            </label>
            <label className="block">
              <span className="text-label font-medium text-ink">Villas per road</span>
              <input
                type="number"
                inputMode="numeric"
                value={villasPerRoad}
                onChange={(e) => setVillasPerRoad(e.target.value)}
                className="mt-1 h-11 w-full rounded-control border border-line-strong bg-surface px-3 font-code text-body"
              />
            </label>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="text-label font-medium text-ink">Towers (1–8)</span>
              <input
                type="number"
                inputMode="numeric"
                value={towerCount}
                onChange={(e) => setTowerCount(e.target.value)}
                className="mt-1 h-11 w-full rounded-control border border-line-strong bg-surface px-3 font-code text-body"
              />
            </label>
            <label className="block">
              <span className="text-label font-medium text-ink">Floors per tower</span>
              <input
                type="number"
                inputMode="numeric"
                value={floorsPerTower}
                onChange={(e) => setFloorsPerTower(e.target.value)}
                className="mt-1 h-11 w-full rounded-control border border-line-strong bg-surface px-3 font-code text-body"
              />
            </label>
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-3">
          <label className="block">
            <span className="text-label font-medium text-ink">3D Climate</span>
            <select
              value={preset}
              onChange={(e) => setPreset(e.target.value as 'day' | 'golden' | 'overcast')}
              className="mt-1 h-11 w-full rounded-control border border-line-strong bg-surface px-2.5 text-label"
            >
              <option value="day">Clear Daylight</option>
              <option value="golden">Golden Hour</option>
              <option value="overcast">Soft Overcast</option>
            </select>
          </label>
          <label className="block">
            <span className="text-label font-medium text-ink">Environment</span>
            <select
              value={vegetation}
              onChange={(e) => setVegetation(e.target.value as typeof vegetation)}
              className="mt-1 h-11 w-full rounded-control border border-line-strong bg-surface px-2.5 text-label"
            >
              <option value="tropical_palms">Tropical Palms</option>
              <option value="urban_avenue">Urban Avenue</option>
              <option value="coastal_greens">Coastal Greens</option>
              <option value="arid_modern">Arid Modern</option>
            </select>
          </label>
          <label className="block">
            <span className="text-label font-medium text-ink">Elevation (m)</span>
            <input
              type="number"
              inputMode="numeric"
              value={elevation}
              onChange={(e) => setElevation(e.target.value)}
              className="mt-1 h-11 w-full rounded-control border border-line-strong bg-surface px-3 font-code text-body"
            />
          </label>
        </div>

        <p className="flex items-center gap-1.5 rounded-control bg-subtle px-3 py-2 text-meta text-ink-2">
          <CheckCircle2 size={14} className="shrink-0 text-ok" />
          Auto-provisions 3D zones, plots/floors, and full QC stage sequence inside Cloudflare D1.
        </p>
        {error && <p className="text-label text-bad">{error}</p>}
      </div>
    </Sheet>
  )
}

function OnboardUserSheet({
  company,
  projects,
  onClose,
  onCreated,
}: {
  company: CompanyRow
  projects: ProjectRow[]
  onClose: () => void
  onCreated: () => Promise<void>
}) {
  const [name, setName] = useState('')
  const [countryCode, setCountryCode] = useState('+91')
  const [localDigits, setLocalDigits] = useState('')
  const [role, setRole] = useState<RoleKey>('site_engineer')
  const [title, setTitle] = useState('Site Engineer')
  const [projectIds, setProjectIds] = useState<string[]>(projects[0] ? [projects[0].id] : [])
  const [isDemoAccount, setIsDemoAccount] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit() {
    if (name.trim().length < 2) return setError('Enter full name.')
    if (localDigits.length !== 10) return setError('Enter an exact 10-digit mobile number.')
    setBusy(true)
    setError(null)
    try {
      await apiRequest(`/v1/super-admin/companies/${company.id}/users`, {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim(),
          phone: `${countryCode}${localDigits}`,
          role,
          title: title.trim() || role,
          projectIds,
          isDemoAccount,
        }),
      })
      toast(`Onboarded ${name.trim()} (${countryCode}${localDigits})`)
      await onCreated()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to onboard user')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet
      title={`Onboard user (${company.name})`}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" loading={busy} disabled={localDigits.length !== 10} onClick={() => void submit()}>
            Onboard & enable OTP
          </Button>
        </>
      }
    >
      <div className="space-y-3.5">
        <label className="block">
          <span className="text-label font-medium text-ink">Full name</span>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Rohan Sharma"
            className="mt-1 h-11 w-full rounded-control border border-line-strong bg-surface px-3 text-body"
          />
        </label>
        <div>
          <div className="flex items-center justify-between">
            <span className="text-label font-medium text-ink">Mobile number (10 digits)</span>
            <span className="font-code text-micro text-ink-3">{localDigits.length}/10</span>
          </div>
          <div className="mt-1 flex gap-2">
            <select
              value={countryCode}
              onChange={(e) => setCountryCode(e.target.value)}
              className="h-11 w-24 rounded-control border border-line-strong bg-canvas px-2 text-label font-medium"
            >
              <option value="+91">+91 IN</option>
              <option value="+1">+1 US</option>
              <option value="+44">+44 UK</option>
              <option value="+971">+971 AE</option>
              <option value="+966">+966 SA</option>
              <option value="+61">+61 AU</option>
            </select>
            <input
              type="tel"
              inputMode="numeric"
              pattern="[0-9]*"
              maxLength={10}
              value={localDigits}
              onChange={(e) => setLocalDigits(sanitizeMobileInput(e.target.value, countryCode, 10))}
              placeholder="9848012345"
              className="h-11 flex-1 rounded-control border border-line-strong bg-surface px-3 font-code text-body"
            />
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="text-label font-medium text-ink">Role</span>
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as RoleKey)}
              className="mt-1 h-11 w-full rounded-control border border-line-strong bg-surface px-3 text-label"
            >
              {ROLE_OPTIONS.map((r) => (
                <option key={r.value} value={r.value}>
                  {r.label}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="text-label font-medium text-ink">Job title</span>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="mt-1 h-11 w-full rounded-control border border-line-strong bg-surface px-3 text-body"
            />
          </label>
        </div>
        <div>
          <span className="text-label font-medium text-ink">Assigned projects</span>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {projects.map((p) => {
              const active = projectIds.includes(p.id)
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() =>
                    setProjectIds((prev) => (prev.includes(p.id) ? prev.filter((x) => x !== p.id) : [...prev, p.id]))
                  }
                  className={cn(
                    'rounded-full px-3 py-1 text-label font-medium',
                    active ? 'bg-tint text-on-tint' : 'border border-line-strong bg-surface text-ink-2',
                  )}
                >
                  {p.short_name || p.name}
                </button>
              )
            })}
            {projects.length === 0 && <span className="text-meta text-ink-3">Create a project first.</span>}
          </div>
        </div>
        <label className="flex items-center gap-2 rounded-control bg-subtle px-3 py-2 text-label">
          <input type="checkbox" checked={isDemoAccount} onChange={(e) => setIsDemoAccount(e.target.checked)} className="size-4 accent-tint" />
          <Shield size={14} className="text-tint" />
          <span>Allow test OTP (123456) for quick device testing</span>
        </label>
        {error && <p className="text-label text-bad">{error}</p>}
      </div>
    </Sheet>
  )
}

function AssignWorkSheet({
  company,
  projects,
  users,
  onClose,
  onCreated,
}: {
  company: CompanyRow
  projects: ProjectRow[]
  users: TenantUserRow[]
  onClose: () => void
  onCreated: () => Promise<void>
}) {
  const [kind, setKind] = useState<'task' | 'issue'>('task')
  const [projectId, setProjectId] = useState(projects[0]?.id || '')
  const [assigneeId, setAssigneeId] = useState(users[0]?.id || '')
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [priority, setPriority] = useState<'high' | 'medium' | 'critical' | 'low'>('high')
  const [dueDate, setDueDate] = useState(() => new Date(Date.now() + 3 * 86400_000).toISOString().slice(0, 10))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit() {
    if (!projectId) return setError('Select a project.')
    if (!assigneeId) return setError('Select an assigned user.')
    if (title.trim().length < 2) return setError('Enter a work title.')
    setBusy(true)
    setError(null)
    try {
      await apiRequest(`/v1/super-admin/companies/${company.id}/work`, {
        method: 'POST',
        body: JSON.stringify({
          kind,
          projectId,
          assigneeId,
          title: title.trim(),
          description: description.trim(),
          priority,
          dueDate,
        }),
      })
      toast(`Assigned ${kind} to user`)
      await onCreated()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to assign work')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet
      title={`Assign work (${company.name})`}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" loading={busy} onClick={() => void submit()}>
            Assign {kind}
          </Button>
        </>
      }
    >
      <div className="space-y-3.5">
        <div className="flex gap-2">
          {(['task', 'issue'] as const).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setKind(k)}
              className={cn(
                'rounded-full px-3.5 py-1.5 text-label font-medium capitalize',
                kind === k ? 'bg-tint text-on-tint' : 'border border-line-strong bg-surface text-ink-2',
              )}
            >
              {k}
            </button>
          ))}
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="text-label font-medium text-ink">Project</span>
            <select
              value={projectId}
              onChange={(e) => setProjectId(e.target.value)}
              className="mt-1 h-11 w-full rounded-control border border-line-strong bg-surface px-3 text-label"
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="text-label font-medium text-ink">Assigned user</span>
            <select
              value={assigneeId}
              onChange={(e) => setAssigneeId(e.target.value)}
              className="mt-1 h-11 w-full rounded-control border border-line-strong bg-surface px-3 text-label"
            >
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name} ({u.role})
                </option>
              ))}
            </select>
          </label>
        </div>
        <label className="block">
          <span className="text-label font-medium text-ink">Title</span>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Complete Road 1 footing inspection"
            className="mt-1 h-11 w-full rounded-control border border-line-strong bg-surface px-3 text-body"
          />
        </label>
        <label className="block">
          <span className="text-label font-medium text-ink">Description</span>
          <textarea
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="mt-1 w-full rounded-control border border-line-strong bg-surface p-3 text-body"
          />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="block">
            <span className="text-label font-medium text-ink">Priority</span>
            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value as typeof priority)}
              className="mt-1 h-11 w-full rounded-control border border-line-strong bg-surface px-3 text-label"
            >
              <option value="critical">Critical</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>
          </label>
          <label className="block">
            <span className="text-label font-medium text-ink">Due date</span>
            <input
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="mt-1 h-11 w-full rounded-control border border-line-strong bg-surface px-3 font-code text-body"
            />
          </label>
        </div>
        {error && <p className="text-label text-bad">{error}</p>}
      </div>
    </Sheet>
  )
}

export { Users }
