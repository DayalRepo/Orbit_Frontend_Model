import { useMemo, useState } from 'react'
import { Building2, Pencil, Phone, Plus, Search, Shield, Trash2, UserPlus, Users } from 'lucide-react'
import { Button, IconButton } from '@/components/ui/controls'
import { Avatar, Empty, Panel, Status, Tabs } from '@/components/ui/display'
import { Sheet } from '@/components/ui/overlays'
import { useOrbit } from '@/store/useOrbitStore'
import { useScope } from '@/utils/scope'
import { normalizePhoneE164 } from '@/store/auth'
import { sanitizeMobileInput } from '@/features/auth/LoginPage'
import { toast } from '@/store/ui'
import type { OrgType, Organisation, RoleKey, User } from '@/types'

// Phase 1 active site-execution roles only (remaining roles deferred per docs/ROLES_ROADMAP.md)
const ROLE_OPTIONS: { value: RoleKey; label: string }[] = [
  { value: 'executive', label: 'Executive Director' },
  { value: 'project_lead', label: 'Project Lead (All Projects)' },
  { value: 'project_manager', label: 'Project Manager' },
  { value: 'qc', label: 'QA/QC Team' },
  { value: 'safety', label: 'Safety Officer' },
  { value: 'site_engineer', label: 'Site Engineer' },
  { value: 'stores', label: 'Store In-charge' },
]

export function AdminPage() {
  const scope = useScope()
  const companyName = useOrbit((s) => s.db.company?.name || 'Internal Organization')
  const users = useOrbit((s) => s.db.users)
  const orgs = useOrbit((s) => s.db.orgs)
  const projects = useOrbit((s) => s.db.projects)
  const createUser = useOrbit((s) => s.createUser)
  const updateUser = useOrbit((s) => s.updateUser)
  const deleteUser = useOrbit((s) => s.deleteUser)
  const createOrg = useOrbit((s) => s.createOrg)
  const updateOrg = useOrbit((s) => s.updateOrg)
  const deleteOrg = useOrbit((s) => s.deleteOrg)

  const [tab, setTab] = useState<'users' | 'orgs'>('users')
  const [query, setQuery] = useState('')
  const [editUser, setEditUser] = useState<User | 'new' | null>(null)
  const [editOrg, setEditOrg] = useState<Organisation | 'new' | null>(null)
  const [confirmDeleteUser, setConfirmDeleteUser] = useState<User | null>(null)
  const [confirmDeleteOrg, setConfirmDeleteOrg] = useState<Organisation | null>(null)

  const canManage = scope.user.role === 'executive' || scope.user.role === 'project_manager'

  const filteredUsers = useMemo(() => {
    const q = query.trim().toLowerCase()
    return users.filter(
      (u) =>
        u.isActive !== false &&
        (!q ||
          u.name.toLowerCase().includes(q) ||
          u.title.toLowerCase().includes(q) ||
          u.role.toLowerCase().includes(q) ||
          (u.phoneE164 || u.phone || '').toLowerCase().includes(q)),
    )
  }, [users, query])

  const filteredOrgs = useMemo(() => {
    const q = query.trim().toLowerCase()
    return orgs.filter(
      (o) =>
        !q ||
        o.name.toLowerCase().includes(q) ||
        o.discipline.toLowerCase().includes(q) ||
        o.contactName.toLowerCase().includes(q),
    )
  }, [orgs, query])

  if (!canManage) {
    return (
      <div className="mx-auto max-w-[820px] px-4 py-12">
        <Empty text="Only Executives and Project Managers can manage team members and organizations." />
      </div>
    )
  }

  return (
    <div className="mx-auto w-full max-w-[1040px] px-4 py-5 max-md:pb-28 md:px-8 md:py-7">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-title font-semibold text-ink">Team & Organizations</h1>
          <p className="mt-0.5 text-meta text-ink-2">
            Add mobile numbers directly to onboard staff for instant OTP login, and manage contractors, consultants, and suppliers.
          </p>
        </div>
        <div className="flex gap-2">
          {tab === 'users' ? (
            <Button variant="primary" size="sm" icon={<UserPlus size={15} />} onClick={() => setEditUser('new')}>
              Add person
            </Button>
          ) : (
            <Button variant="primary" size="sm" icon={<Plus size={15} />} onClick={() => setEditOrg('new')}>
              Add organization
            </Button>
          )}
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <Tabs
          tabs={[
            { value: 'users', label: 'People & Mobile Auth', count: filteredUsers.length },
            { value: 'orgs', label: 'Organizations', count: filteredOrgs.length },
          ]}
          value={tab}
          onChange={(v) => setTab(v as 'users' | 'orgs')}
        />
        <div className="relative w-full sm:w-64">
          <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-3" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={tab === 'users' ? 'Search name, role, phone…' : 'Search organization…'}
            className="h-9 w-full rounded-control border border-line-strong bg-surface pl-8 pr-3 text-label text-ink placeholder:text-ink-3 focus:border-tint focus:outline-none max-md:h-12"
          />
        </div>
      </div>

      {tab === 'users' ? (
        <Panel className="mt-4 divide-y divide-line">
          {filteredUsers.map((u) => (
            <div key={u.id} className="flex items-center gap-3 px-4 py-3">
              <Avatar user={u} size="lg" />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-body font-medium leading-snug text-ink">{u.name}</p>
                  <Status tone={u.role === 'executive' ? 'ai' : u.role === 'project_manager' ? 'tint' : 'neutral'}>
                    {ROLE_OPTIONS.find((r) => r.value === u.role)?.label ?? u.role}
                  </Status>
                </div>
                <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-meta text-ink-2">
                  <span>{u.title}</span>
                  <span className="inline-flex items-center gap-1 font-code text-ink">
                    <Phone size={11} className="text-ink-3" />
                    {u.phoneE164 || u.phone || 'No mobile'}
                  </span>
                  <span>
                    {u.projectIds.length} {u.projectIds.length === 1 ? 'project' : 'projects'}
                  </span>
                  {u.unitsLabel && <span>· {u.unitsLabel}</span>}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <IconButton label={`Edit ${u.name}`} onClick={() => setEditUser(u)}>
                  <Pencil size={15} />
                </IconButton>
                {u.id !== scope.user.id && (
                  <IconButton label={`Remove ${u.name}`} onClick={() => setConfirmDeleteUser(u)}>
                    <Trash2 size={15} className="text-bad" />
                  </IconButton>
                )}
              </div>
            </div>
          ))}
          {filteredUsers.length === 0 && (
            <div className="py-10 text-center text-label text-ink-2">No people match your search.</div>
          )}
        </Panel>
      ) : (
        <Panel className="mt-4 divide-y divide-line">
          {filteredOrgs.map((o) => (
            <div key={o.id} className="flex items-center gap-3 px-4 py-3">
              <div className="flex size-9 shrink-0 items-center justify-center rounded-control bg-subtle text-ink-2">
                <Building2 size={17} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="truncate text-body font-medium text-ink">{o.name}</p>
                  <Status tone="neutral">{o.type}</Status>
                </div>
                <p className="mt-0.5 text-meta text-ink-2">
                  {o.discipline} · {o.contactName} · <span className="font-code">{o.phone}</span>
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <IconButton label={`Edit ${o.name}`} onClick={() => setEditOrg(o)}>
                  <Pencil size={15} />
                </IconButton>
                <IconButton label={`Delete ${o.name}`} onClick={() => setConfirmDeleteOrg(o)}>
                  <Trash2 size={15} className="text-bad" />
                </IconButton>
              </div>
            </div>
          ))}
        </Panel>
      )}

      {editUser && (
        <UserFormSheet
          initial={editUser === 'new' ? undefined : editUser}
          companyName={companyName}
          projects={projects}
          orgs={orgs}
          onClose={() => setEditUser(null)}
          onSave={(payload) => {
            if (editUser === 'new') {
              createUser(payload)
              toast(`${payload.name} onboarded (${payload.phoneE164})`)
            } else {
              updateUser(editUser.id, payload)
              toast(`Updated ${payload.name}`)
            }
            setEditUser(null)
          }}
        />
      )}

      {editOrg && (
        <OrgFormSheet
          initial={editOrg === 'new' ? undefined : editOrg}
          onClose={() => setEditOrg(null)}
          onSave={(payload) => {
            if (editOrg === 'new') {
              createOrg(payload)
              toast(`Added ${payload.name}`)
            } else {
              updateOrg(editOrg.id, payload)
              toast(`Updated ${payload.name}`)
            }
            setEditOrg(null)
          }}
        />
      )}

      {confirmDeleteUser && (
        <Sheet
          title={`Remove ${confirmDeleteUser.name}?`}
          onClose={() => setConfirmDeleteUser(null)}
          footer={
            <>
              <Button onClick={() => setConfirmDeleteUser(null)}>Cancel</Button>
              <Button
                variant="danger"
                onClick={() => {
                  deleteUser(confirmDeleteUser.id)
                  toast(`Removed ${confirmDeleteUser.name}`)
                  setConfirmDeleteUser(null)
                }}
              >
                Remove person
              </Button>
            </>
          }
        >
          <p className="text-body text-ink-2">
            They will immediately lose mobile OTP login access. Their past site records stay intact for audit history.
          </p>
        </Sheet>
      )}

      {confirmDeleteOrg && (
        <Sheet
          title={`Delete ${confirmDeleteOrg.name}?`}
          onClose={() => setConfirmDeleteOrg(null)}
          footer={
            <>
              <Button onClick={() => setConfirmDeleteOrg(null)}>Cancel</Button>
              <Button
                variant="danger"
                onClick={() => {
                  deleteOrg(confirmDeleteOrg.id)
                  toast(`Deleted ${confirmDeleteOrg.name}`)
                  setConfirmDeleteOrg(null)
                }}
              >
                Delete organization
              </Button>
            </>
          }
        >
          <p className="text-body text-ink-2">This organization will be removed from active selection lists.</p>
        </Sheet>
      )}
    </div>
  )
}

function UserFormSheet({
  initial,
  companyName,
  projects,
  orgs,
  onClose,
  onSave,
}: {
  initial?: User
  companyName: string
  projects: { id: string; name: string }[]
  orgs: Organisation[]
  onClose: () => void
  onSave: (data: {
    name: string
    phoneE164: string
    title: string
    role: RoleKey
    department: string
    orgId?: string
    unitsLabel?: string
    projectIds: string[]
    isDemoAccount: boolean
  }) => void
}) {
  const [name, setName] = useState(initial?.name ?? '')
  const [countryCode, setCountryCode] = useState('+91')
  const [phoneDigits, setPhoneDigits] = useState(() =>
    sanitizeMobileInput(initial?.phoneE164 || initial?.phone || '', '+91', 10),
  )
  const [title, setTitle] = useState(initial?.title ?? '')
  const [role, setRole] = useState<RoleKey>(initial?.role ?? 'site_engineer')
  const [department, setDepartment] = useState(initial?.department ?? 'Site Operations')
  const [orgId, setOrgId] = useState(initial?.orgId ?? '')
  const [unitsLabel, setUnitsLabel] = useState(initial?.unitsLabel ?? '')
  const [projectIds, setProjectIds] = useState<string[]>(initial?.projectIds ?? [projects[0]?.id ?? 'p-meadows'])
  const [isDemoAccount, setIsDemoAccount] = useState(initial?.isDemoAccount ?? true)
  const [error, setError] = useState<string | null>(null)

  function toggleProject(id: string) {
    setProjectIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))
  }

  function submit() {
    if (name.trim().length < 2) return setError('Enter the person’s full name.')
    if (phoneDigits.length !== 10) return setError('Enter an exact 10-digit mobile number.')
    const normalized = normalizePhoneE164(`${countryCode}${phoneDigits}`)
    if (!normalized) return setError('Enter a valid 10-digit mobile number.')
    if (title.trim().length < 2) return setError('Enter a job title.')
    if (projectIds.length === 0) return setError('Select at least one project.')
    onSave({
      name: name.trim(),
      phoneE164: normalized,
      title: title.trim(),
      role,
      department: department.trim() || 'Operations',
      orgId: orgId || undefined,
      unitsLabel: unitsLabel.trim() || undefined,
      projectIds,
      isDemoAccount,
    })
  }

  return (
    <Sheet
      title={initial ? `Edit ${initial.name}` : 'Onboard new team member'}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={submit}>
            {initial ? 'Save changes' : 'Add & enable OTP login'}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="text-label font-medium text-ink">Full name</span>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Kiran Varma"
              className="mt-1 h-10 w-full rounded-control border border-line-strong bg-surface px-3 text-body max-md:h-12"
            />
          </label>
          <div className="block">
            <div className="flex items-center justify-between">
              <span className="text-label font-medium text-ink">Mobile number (10 digits)</span>
              <span className="font-code text-micro text-ink-3">{phoneDigits.length}/10</span>
            </div>
            <div className="mt-1 flex gap-1.5">
              <select
                aria-label="Country code"
                value={countryCode}
                onChange={(e) => setCountryCode(e.target.value)}
                className="h-10 w-20 rounded-control border border-line-strong bg-canvas px-1.5 text-label max-md:h-12"
              >
                <option value="+91">+91</option>
                <option value="+1">+1</option>
                <option value="+44">+44</option>
                <option value="+971">+971</option>
                <option value="+966">+966</option>
                <option value="+61">+61</option>
              </select>
              <input
                type="tel"
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={10}
                value={phoneDigits}
                onChange={(e) => setPhoneDigits(sanitizeMobileInput(e.target.value, countryCode, 10))}
                placeholder="9848012345"
                className="h-10 flex-1 rounded-control border border-line-strong bg-surface px-3 font-code text-body max-md:h-12"
              />
            </div>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="text-label font-medium text-ink">Role</span>
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as RoleKey)}
              className="mt-1 h-10 w-full rounded-control border border-line-strong bg-surface px-3 text-label max-md:h-12"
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
              placeholder="e.g. Senior Site Engineer"
              className="mt-1 h-10 w-full rounded-control border border-line-strong bg-surface px-3 text-body max-md:h-12"
            />
          </label>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="text-label font-medium text-ink">Department</span>
            <input
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
              className="mt-1 h-10 w-full rounded-control border border-line-strong bg-surface px-3 text-body max-md:h-12"
            />
          </label>
          <label className="block">
            <span className="text-label font-medium text-ink">Organization (optional)</span>
            <select
              value={orgId}
              onChange={(e) => setOrgId(e.target.value)}
              className="mt-1 h-10 w-full rounded-control border border-line-strong bg-surface px-3 text-label max-md:h-12"
            >
              <option value="">Internal ({companyName})</option>
              {orgs.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name} ({o.type})
                </option>
              ))}
            </select>
          </label>
        </div>

        <label className="block">
          <span className="text-label font-medium text-ink">Assigned units / custody label</span>
          <input
            value={unitsLabel}
            onChange={(e) => setUnitsLabel(e.target.value)}
            placeholder="e.g. Villas 101–180 · Roads 6–9"
            className="mt-1 h-10 w-full rounded-control border border-line-strong bg-surface px-3 text-body"
          />
        </label>

        <div>
          <span className="text-label font-medium text-ink">Assigned projects</span>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {projects.map((p) => {
              const active = projectIds.includes(p.id)
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => toggleProject(p.id)}
                  className={
                    active
                      ? 'rounded-full bg-tint px-3 py-1 text-label font-medium text-on-tint'
                      : 'rounded-full border border-line-strong bg-surface px-3 py-1 text-label text-ink-2'
                  }
                >
                  {p.name}
                </button>
              )
            })}
          </div>
        </div>

        <label className="flex items-center gap-2.5 rounded-control bg-subtle px-3 py-2 text-label text-ink">
          <input
            type="checkbox"
            checked={isDemoAccount}
            onChange={(e) => setIsDemoAccount(e.target.checked)}
            className="size-4 accent-tint"
          />
          <Shield size={15} className="text-tint" />
          <span>Allow test OTP (123456) for single-device QA on this number</span>
        </label>

        {error && <p className="text-label text-bad">{error}</p>}
      </div>
    </Sheet>
  )
}

function OrgFormSheet({
  initial,
  onClose,
  onSave,
}: {
  initial?: Organisation
  onClose: () => void
  onSave: (data: { type: OrgType; name: string; discipline: string; contactName: string; phone: string }) => void
}) {
  const [type, setType] = useState<OrgType>(initial?.type ?? 'contractor')
  const [name, setName] = useState(initial?.name ?? '')
  const [discipline, setDiscipline] = useState(initial?.discipline ?? '')
  const [contactName, setContactName] = useState(initial?.contactName ?? '')
  const [phone, setPhone] = useState(initial?.phone ?? '+91 ')
  const [error, setError] = useState<string | null>(null)

  function submit() {
    if (name.trim().length < 2) return setError('Enter the organization name.')
    onSave({
      type,
      name: name.trim(),
      discipline: discipline.trim() || 'General works',
      contactName: contactName.trim() || 'Primary Contact',
      phone: phone.trim(),
    })
  }

  return (
    <Sheet
      title={initial ? `Edit ${initial.name}` : 'Add organization'}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={submit}>
            {initial ? 'Save changes' : 'Add organization'}
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <div className="flex gap-2">
          {(['contractor', 'vendor', 'consultant'] as OrgType[]).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setType(t)}
              className={
                type === t
                  ? 'rounded-full bg-tint px-3.5 py-1.5 text-label font-medium capitalize text-on-tint'
                  : 'rounded-full border border-line-strong bg-surface px-3.5 py-1.5 text-label capitalize text-ink-2'
              }
            >
              {t}
            </button>
          ))}
        </div>
        <label className="block">
          <span className="text-label font-medium text-ink">Organization name</span>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Deccan Concrete Works"
            className="mt-1 h-10 w-full rounded-control border border-line-strong bg-surface px-3 text-body"
          />
        </label>
        <label className="block">
          <span className="text-label font-medium text-ink">Trade / Discipline</span>
          <input
            value={discipline}
            onChange={(e) => setDiscipline(e.target.value)}
            placeholder="e.g. Shuttering, Steel, Electrical"
            className="mt-1 h-10 w-full rounded-control border border-line-strong bg-surface px-3 text-body"
          />
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="text-label font-medium text-ink">Contact person</span>
            <input
              value={contactName}
              onChange={(e) => setContactName(e.target.value)}
              className="mt-1 h-10 w-full rounded-control border border-line-strong bg-surface px-3 text-body max-md:h-12"
            />
          </label>
          <label className="block">
            <span className="text-label font-medium text-ink">Phone</span>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="mt-1 h-10 w-full rounded-control border border-line-strong bg-surface px-3 font-code text-body max-md:h-12"
            />
          </label>
        </div>
        {error && <p className="text-label text-bad">{error}</p>}
      </div>
    </Sheet>
  )
}

export { Users }
