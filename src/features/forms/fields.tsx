import { useRef, useState, type ReactNode } from 'react'
import { CalendarDays, ImagePlus, Paperclip, PenLine, Search, X } from 'lucide-react'
import { MarkBadge, PhotoMarkup } from '@/components/photos/marks'
import { Button, ChoiceGroup, Field, Input, type Choice } from '@/components/ui/controls'
import { Avatar } from '@/components/ui/display'
import { Sheet } from '@/components/ui/overlays'
import { addDays, todayIST } from '@/data/clock'
import { cn, fileSize } from '@/utils/format'
import { useScope } from '@/utils/scope'
import { isNativePlatform } from '@/platform/runtime'
import { pickNativePhoto } from '@/platform/media'
import type { Attachment, ID, Photo, User } from '@/types'

export function FormSheet({
  title, subtitle, onClose, onSubmit, submitLabel, children, secondary, wide, submitting,
}: {
  title: string
  subtitle?: string
  onClose: () => void
  onSubmit: () => void
  submitLabel: string
  children: ReactNode
  secondary?: ReactNode
  wide?: boolean
  submitting?: boolean
}) {
  return (
    <Sheet
      title={title}
      subtitle={subtitle}
      onClose={onClose}
      wide={wide}
      footer={
        <>
          {secondary ?? <Button onClick={onClose}>Cancel</Button>}
          <Button variant="primary" loading={submitting} onClick={onSubmit}>
            {submitLabel}
          </Button>
        </>
      }
    >
      <form
        className="flex flex-col gap-5"
        onSubmit={(e) => {
          e.preventDefault()
          onSubmit()
        }}
        noValidate
      >
        {children}
        <button type="submit" hidden aria-hidden tabIndex={-1} />
      </form>
    </Sheet>
  )
}

export function Row2({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">{children}</div>
}

export function offsetDate(days: unknown, fallback = 2): string {
  return addDays(todayIST(), typeof days === 'number' ? days : fallback)
}

export type Errors<K extends string> = Partial<Record<K, string>>

/* ── Date chips: tap a day instead of typing one ─────────────────── */

const dayName = (iso: string) => new Intl.DateTimeFormat('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' }).format(new Date(`${iso}T00:00:00+05:30`))

export function DueChips({ value, onChange, offsets = [0, 1, 2, 3, 7] }: { value: string; onChange: (v: string) => void; offsets?: number[] }) {
  const today = todayIST()
  const LABELS: Record<number, string> = { 0: 'Today', 1: 'Tomorrow', 2: 'In 2 days', 3: 'In 3 days', 5: 'In 5 days', 7: 'In 7 days' }
  const options = offsets.map((n) => ({ value: addDays(today, n), label: LABELS[n] ?? `In ${n} days` }))
  const matched = options.some((o) => o.value === value)
  const [custom, setCustom] = useState(!matched && !!value)
  return (
    <div className="flex flex-wrap items-center gap-2">
      {options.map((o) => {
        const active = !custom && value === o.value
        return (
          <button
            key={o.value}
            type="button"
            aria-pressed={active}
            onClick={() => {
              setCustom(false)
              onChange(o.value)
            }}
            className={cn(
              'flex min-h-10 flex-col items-center justify-center rounded-control border px-3 py-1 transition-all active:scale-[0.97] max-md:min-h-11',
              active ? 'border-tint bg-tint-soft text-tint' : 'border-line-strong bg-surface text-ink hover:bg-subtle',
            )}
          >
            <span className="text-label font-semibold leading-4">{o.label}</span>
            <span className={cn('text-micro leading-3', active ? 'opacity-70' : 'text-ink-3')}>{dayName(o.value)}</span>
          </button>
        )
      })}
      {custom ? (
        <input
          type="date"
          aria-label="Choose a date"
          autoFocus
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="h-10 rounded-control border border-tint bg-tint-soft px-2.5 text-label font-semibold text-tint outline-none max-md:h-11"
        />
      ) : (
        <button
          type="button"
          onClick={() => setCustom(true)}
          className={cn(
            'flex min-h-10 items-center gap-1.5 rounded-control border px-3 text-label font-semibold transition-all active:scale-[0.97] max-md:min-h-11',
            !matched && value ? 'border-tint bg-tint-soft text-tint' : 'border-line-strong bg-surface text-ink hover:bg-subtle',
          )}
        >
          <CalendarDays size={14} />
          {!matched && value ? dayName(value) : 'Choose date'}
        </button>
      )}
    </div>
  )
}

/* ── Project / tower / package chips ─────────────────────────────── */

export function useProjectFields(prefill: Record<string, unknown>) {
  const { allowed, selection, user } = useScope()
  const isSite = user.role === 'site_engineer'
  const initial = (prefill.projectId as ID) ?? (selection !== 'all' ? selection : allowed.projects[0]?.id ?? '')
  const [projectId, setProjectId] = useState<ID>(initial)
  const [towerId, setTowerId] = useState<ID>((prefill.towerId as ID) ?? (isSite ? user.towerIds?.[0] ?? '' : ''))
  const [workPackageId, setWorkPackageId] = useState<ID>((prefill.workPackageId as ID) ?? '')
  const project = allowed.projects.find((p) => p.id === projectId)
  const towers = (project?.towers ?? []).filter((t) => !isSite || user.towerIds?.includes(t.id))
  const packages = allowed.workPackages.filter((w) => w.projectId === projectId)

  const fields = (error?: string, opts?: { noPackage?: boolean; requireTower?: boolean; towerError?: string }) => (
    <>
      {allowed.projects.length > 1 && (
        <Field label="Which project?" required error={error}>
          {() => (
            <ChoiceGroup
              value={projectId}
              onChange={(v) => {
                setProjectId(v)
                setTowerId('')
                setWorkPackageId('')
              }}
              options={allowed.projects.map((p) => ({ value: p.id, label: p.shortName ?? p.name }))}
            />
          )}
        </Field>
      )}
      {towers.length > 0 && !isSite && (
        <Field label="Which tower?" required={opts?.requireTower} error={opts?.towerError}>
          {() => (
            <ChoiceGroup
              value={towerId}
              onChange={setTowerId}
              options={([{ value: '', label: 'Whole project' }, ...towers.map((t) => ({ value: t.id, label: t.name }))]) as Choice<ID>[]}
            />
          )}
        </Field>
      )}
      {!opts?.noPackage && packages.length > 0 && (
        <Field label="Work type">
          {() => (
            <ChoiceGroup
              value={workPackageId}
              onChange={setWorkPackageId}
              allowEmpty
              options={packages.map((w) => ({ value: w.id, label: w.name }))}
            />
          )}
        </Field>
      )}
    </>
  )

  return {
    projectId,
    towerId: towerId || undefined,
    workPackageId: workPackageId || undefined,
    fields,
  }
}

/* ── People as tappable chips with faces ─────────────────────────── */

export function PersonField({
  label, value, onChange, projectId, error, users, preferredIds,
}: {
  label: string
  value: ID
  onChange: (v: ID) => void
  projectId: ID
  error?: string
  users?: User[]
  preferredIds?: ID[]
}) {
  const { db } = useScope()
  const preferred = new Map(preferredIds?.map((id, index) => [id, index]))
  const options = [...(users ?? db.users.filter((u) => u.projectIds.includes(projectId) && u.role !== 'consultant'))]
    .sort((a, b) => (preferred.get(a.id) ?? Number.MAX_SAFE_INTEGER) - (preferred.get(b.id) ?? Number.MAX_SAFE_INTEGER))
  const [query, setQuery] = useState('')
  const [expanded, setExpanded] = useState(false)
  const [choosing, setChoosing] = useState(!value)
  const selected = options.find((u) => u.id === value)
  const matches = options.filter((u) => `${u.name} ${u.title} ${u.department}`.toLowerCase().includes(query.trim().toLowerCase()))
  const shown = query ? matches.slice(0, 10) : expanded || options.length <= 5 ? options : options.slice(0, 5)
  return (
    <Field label={label} required error={error}>
      {() => (
        selected && !choosing ? <button type="button" onClick={() => setChoosing(true)} className="flex min-h-11 w-full items-center gap-3 rounded-control border border-tint bg-tint-soft px-2.5 text-left hover:brightness-95">
          <Avatar user={selected} size={32} />
          <span className="min-w-0 flex-1"><span className="block truncate text-label font-semibold text-ink">{selected.name}</span><span className="block truncate text-meta text-ink-2">{selected.title}</span></span>
          <span className="text-meta font-semibold text-tint">Change</span>
        </button> : <div>
          {options.length > 5 && <div className="relative mb-2">
            <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-3" />
            <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search name or role" aria-label={`Search ${label.toLowerCase()}`} className="pl-9" />
          </div>}
          <div role="radiogroup" className={options.length > 5 ? 'divide-y divide-line rounded-control border border-line' : 'flex flex-wrap gap-2'}>
          {shown.map((u) => {
            const active = value === u.id
            return (
              <button
                key={u.id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => { onChange(u.id); setChoosing(false); setQuery('') }}
                className={cn(
                  'flex min-h-10 items-center gap-2 py-1 pl-1 pr-3 text-left transition-colors active:bg-subtle',
                  options.length > 5 ? 'w-full rounded-control px-2' : 'rounded-full border',
                  active ? 'border-tint bg-tint-soft' : options.length > 5 ? 'hover:bg-hover' : 'border-line-strong bg-surface hover:bg-subtle',
                )}
              >
                <Avatar user={u} size={32} />
                <span className="min-w-0 text-left">
                  <span className={cn('block truncate text-label font-semibold leading-4', active && 'text-tint')}>{u.name}</span>
                  <span className={cn('block truncate text-micro leading-3', active ? 'text-tint opacity-70' : 'text-ink-3')}>{u.title}</span>
                </span>
              </button>
            )
          })}
          </div>
          {matches.length === 0 && <p className="py-3 text-center text-meta text-ink-2">No one matches this search.</p>}
          {!query && !expanded && options.length > 5 && <button type="button" onClick={() => setExpanded(true)} className="mt-2 text-meta font-semibold text-tint hover:underline">Show all {options.length} people</button>}
        </div>
      )}
    </Field>
  )
}

/* ── Attachments and photos ──────────────────────────────────────── */

export function AttachmentInput({ value, onChange }: { value: Attachment[]; onChange: (v: Attachment[]) => void }) {
  const input = useRef<HTMLInputElement>(null)
  return (
    <div>
      <p className="mb-1.5 text-label font-semibold">Files</p>
      <input
        ref={input}
        type="file"
        multiple
        hidden
        onChange={(e) => {
          const files = Array.from(e.target.files ?? [])
          onChange([...value, ...files.map((f, i) => ({ id: `att-${Date.now()}-${i}`, name: f.name, size: f.size }))])
          e.target.value = ''
        }}
      />
      <div className="flex flex-col gap-1.5">
        {value.map((a) => (
          <div key={a.id} className="flex items-center gap-2 rounded-control bg-subtle px-2.5 py-1.5 text-meta">
            <Paperclip size={13} className="shrink-0 text-ink-3" />
            <span className="min-w-0 flex-1 truncate font-medium">{a.name}</span>
            <span className="text-ink-3">{fileSize(a.size)}</span>
            <button type="button" aria-label={`Remove ${a.name}`} onClick={() => onChange(value.filter((x) => x.id !== a.id))} className="text-ink-3 hover:text-ink">
              <X size={14} />
            </button>
          </div>
        ))}
        <div>
          <Button size="sm" icon={<Paperclip size={13} />} onClick={() => input.current?.click()} >
            Add file
          </Button>
        </div>
      </div>
    </div>
  )
}

/** Small JPEG thumbnail, so photos survive in localStorage without filling it */
export function makeThumb(file: File): Promise<string | undefined> {
  return new Promise((resolve) => {
    if (!file.type.startsWith('image/')) return resolve(undefined)
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      // Big enough to mark up a fault on, small enough for local storage
      const scale = 640 / Math.max(img.width, img.height)
      const c = document.createElement('canvas')
      c.width = Math.round(img.width * Math.min(1, scale))
      c.height = Math.round(img.height * Math.min(1, scale))
      c.getContext('2d')?.drawImage(img, 0, 0, c.width, c.height)
      URL.revokeObjectURL(url)
      resolve(c.toDataURL('image/jpeg', 0.6))
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      resolve(undefined)
    }
    img.src = url
  })
}

export function PhotoInput({ value, onChange, markup = true }: { value: Photo[]; onChange: (v: Photo[]) => void; markup?: boolean }) {
  const input = useRef<HTMLInputElement>(null)
  const { user } = useScope()
  const [marking, setMarking] = useState<Photo | null>(null)
  return (
    <div>
      <input
        ref={input}
        type="file"
        accept="image/*"
        multiple
        hidden
        onChange={async (e) => {
          const files = Array.from(e.target.files ?? []).slice(0, 6)
          const photos = await Promise.all(
            files.map(async (f, i) => ({ id: `ph-${Date.now()}-${i}`, name: f.name, size: f.size, thumb: await makeThumb(f) })),
          )
          onChange([...value, ...photos].slice(0, 6))
          e.target.value = ''
        }}
      />
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
        {value.map((p) => (
          <div key={p.id} className="relative">
            {p.thumb ? (
              markup ? (
                <button type="button" onClick={() => setMarking(p)} aria-label={`Mark up ${p.name}`} className="relative block w-full overflow-hidden rounded-control">
                  <img src={p.thumb} alt={p.name} className="aspect-square w-full object-cover" />
                  {p.marks?.length ? <MarkBadge n={p.marks.length} /> : <span className="pointer-events-none absolute bottom-1 left-1 inline-flex h-5 items-center gap-0.5 rounded-full bg-black/55 px-1.5 text-micro font-semibold text-white"><PenLine size={10} />Mark</span>}
                </button>
              ) : (
                <img src={p.thumb} alt={p.name} className="aspect-square w-full rounded-control object-cover" />
              )
            ) : (
              <div className="flex aspect-square w-full items-center justify-center rounded-control bg-subtle p-1 text-center text-micro text-ink-2">{p.name}</div>
            )}
            <button
              type="button"
              aria-label={`Remove ${p.name}`}
              onClick={() => onChange(value.filter((x) => x.id !== p.id))}
              className="absolute right-1 top-1 flex size-6 items-center justify-center rounded-full bg-black/60 text-white"
            >
              <X size={13} />
            </button>
          </div>
        ))}
        {value.length < 6 && (
          <button
            type="button"
            onClick={async () => {
              if (isNativePlatform()) {
                const nativePhoto = await pickNativePhoto('prompt')
                if (nativePhoto) onChange([...value, nativePhoto].slice(0, 6))
                return
              }
              input.current?.click()
            }}
            className="flex aspect-square w-full flex-col items-center justify-center gap-1 rounded-control border-2 border-dashed border-line text-tint transition-colors hover:bg-tint-soft"
          >
            <ImagePlus size={22} strokeWidth={1.6} />
            <span className="text-micro font-semibold">Add photo</span>
          </button>
        )}
      </div>
      {markup && value.some((p) => p.thumb) && <p className="mt-1.5 text-meta text-ink-2">Tap a photo to circle the problem and comment on it.</p>}
      {marking && (
        <PhotoMarkup photo={marking} me={user.id} onClose={() => setMarking(null)} onSave={(marks) => onChange(value.map((x) => (x.id === marking.id ? { ...x, marks: marks.length ? marks : undefined } : x)))} />
      )}
    </div>
  )
}
