import { useEffect, useLayoutEffect, useMemo, useRef, useState, type DragEvent, type KeyboardEvent, type ReactNode } from 'react'
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Clock, Columns3, Download, ExternalLink, Files, LayoutGrid, List, Plus, Search, Upload, X } from 'lucide-react'
import { Button, IconButton, Input } from '@/components/ui/controls'
import { Avatar, Empty } from '@/components/ui/display'
import { CATEGORY_GLYPH, FileIcon, FolderIcon } from '@/components/ui/file-icons'
import { useRecord } from '@/components/records/useRecord'
import { useOrbit } from '@/store/useOrbitStore'
import { apiUploadMedia } from '@/services/apiClient'
import { env } from '@/services/env'
import { toast } from '@/store/ui'
import { todayIST } from '@/data/clock'
import { cn, daysBetween, fileSize, fmtDate, toISTDate } from '@/utils/format'
import { downloadDocument } from '@/utils/download'
import { summarise } from '@/utils/records'
import type { Scope, ScopedData } from '@/utils/scope'
import type { DocumentCategory, OrbitDocument, Project } from '@/types'

const DOC_ORDER: DocumentCategory[] = ['Drawing', 'Cost list', 'Site report', 'Order', 'Contract', 'Question attachment', 'Photo', 'Other']

const FOLDER_NAME: Record<DocumentCategory, string> = {
  Drawing: 'Drawings',
  'Cost list': 'Cost lists',
  'Site report': 'Site reports',
  Order: 'Orders',
  Contract: 'Contracts',
  'Question attachment': 'Question files',
  Photo: 'Photos',
  Other: 'Other',
}

const KIND_NAME: Record<DocumentCategory, string> = {
  Drawing: 'Drawing',
  'Cost list': 'Cost list',
  'Site report': 'Site report',
  Order: 'Order',
  Contract: 'Contract',
  'Question attachment': 'Question file',
  Photo: 'Photo',
  Other: 'Other file',
}

const RECENT_DAYS = 14
/** Tower dots use the blue, teal, green and amber person hues: never red or violet, which already mean something */
const TOWER_HUES = [0, 5, 1, 2]

type Loc = 'root' | 'recent' | `folder:${DocumentCategory}` | `tower:${string}`
type View = 'icons' | 'list' | 'columns'
type SortKey = 'name' | 'date' | 'size' | 'kind'
type Sort = { key: SortKey; dir: 1 | -1 }

type Entry =
  | { type: 'folder'; id: string; category: DocumentCategory; name: string; at: string; size: number; kind: string; count: number }
  | { type: 'file'; id: string; doc: OrbitDocument; name: string; at: string; size: number; kind: string; count: 1 }

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`
const totalSize = (docs: { size: number }[]) => docs.reduce((sum, d) => sum + d.size, 0)
const newestFirst = (a: OrbitDocument, b: OrbitDocument) => Date.parse(b.at) - Date.parse(a.at)

function fileEntry(doc: OrbitDocument): Entry {
  return { type: 'file', id: doc.id, doc, name: doc.name, at: doc.at, size: doc.size, kind: KIND_NAME[doc.category], count: 1 }
}

function folderEntries(docs: OrbitDocument[]): Entry[] {
  return DOC_ORDER.flatMap((category) => {
    const inside = docs.filter((d) => d.category === category)
    if (!inside.length) return []
    const entry: Entry = {
      type: 'folder',
      id: `folder-${category}`,
      category,
      name: FOLDER_NAME[category],
      at: [...inside].sort(newestFirst)[0].at,
      size: totalSize(inside),
      kind: 'Folder',
      count: inside.length,
    }
    return [entry]
  })
}

function sortEntries(entries: Entry[], sort: Sort | null): Entry[] {
  if (!sort) return entries
  const by = (e: Entry) => (e.type === 'file' && e.doc.revision ? `${e.name} ${e.doc.revision}` : e.name)
  const compare: Record<SortKey, (a: Entry, b: Entry) => number> = {
    name: (a, b) => by(a).localeCompare(by(b), 'en', { numeric: true, sensitivity: 'base' }),
    date: (a, b) => Date.parse(a.at) - Date.parse(b.at),
    size: (a, b) => a.size - b.size,
    kind: (a, b) => a.kind.localeCompare(b.kind),
  }
  return [...entries].sort((a, b) => compare[sort.key](a, b) * sort.dir)
}

function useWidth() {
  const ref = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(1000)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    setWidth(el.getBoundingClientRect().width)
    const observer = new ResizeObserver(([e]) => setWidth(e.contentRect.width))
    observer.observe(el)
    return () => observer.disconnect()
  }, [])
  return [ref, width] as const
}

/** Survives switching project tabs, the way a Finder window keeps its view */
let lastView: View = 'list'

export function FilesBrowser({ project, data, scope }: { project: Project; data: ScopedData; scope: Scope }) {
  const { open } = useRecord()
  const addDocument = useOrbit((s) => s.addDocument)

  const [windowRef, width] = useWidth()
  const hasSidebar = width >= 680
  const hasPreview = width >= 920
  const compact = width < 560

  const [history, setHistory] = useState<{ stack: Loc[]; at: number }>({ stack: ['root'], at: 0 })
  const loc = history.stack[history.at]
  const [chosenView, setChosenView] = useState<View>(lastView)
  const view: View = chosenView === 'columns' && !hasPreview ? 'list' : chosenView
  const [chosenSort, setChosenSort] = useState<Sort | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [dragging, setDragging] = useState(false)
  const paneRef = useRef<HTMLDivElement>(null)

  const docs = data.documents
  const folders = useMemo(() => folderEntries(docs), [docs])
  const recent = useMemo(() => docs.filter((d) => daysBetween(toISTDate(d.at), todayIST()) <= RECENT_DAYS), [docs])
  const towers = useMemo(
    () => project.towers.map((t) => ({ ...t, count: docs.filter((d) => d.towerId === t.id).length })).filter((t) => t.count > 0),
    [project.towers, docs],
  )

  const category = loc.startsWith('folder:') ? (loc.slice(7) as DocumentCategory) : undefined
  const tower = loc.startsWith('tower:') ? towers.find((t) => t.id === loc.slice(6)) : undefined
  const title = category ? FOLDER_NAME[category] : tower ? tower.name : loc === 'recent' ? 'Recent' : 'All files'

  const here = useMemo(() => {
    if (category) return docs.filter((d) => d.category === category)
    if (tower) return docs.filter((d) => d.towerId === tower.id)
    if (loc === 'recent') return recent
    return docs
  }, [category, tower, loc, docs, recent])

  const q = query.trim().toLowerCase()
  const showFolders = loc === 'root' && !q && view !== 'columns'
  const sort: Sort | null = chosenSort ?? (showFolders ? null : loc === 'recent' ? { key: 'date', dir: -1 } : { key: 'name', dir: 1 })

  const entries = useMemo(() => {
    if (showFolders) return sortEntries(folders, sort)
    const matched = q
      ? here.filter((d) => [d.name, d.revision, scope.db.users.find((u) => u.id === d.uploadedById)?.name].some((t) => t?.toLowerCase().includes(q)))
      : here
    return sortEntries(matched.map(fileEntry), sort)
  }, [showFolders, folders, here, q, sort, scope.db.users])

  const files = entries.filter((e): e is Extract<Entry, { type: 'file' }> => e.type === 'file')
  const selected = files.find((e) => e.id === selectedId)?.doc ?? null

  const go = (next: Loc) => {
    if (next === loc && !q) return
    setHistory((h) => ({ stack: [...h.stack.slice(0, h.at + 1), next], at: h.at + 1 }))
    setSelectedId(null)
    setQuery('')
    setChosenSort(null)
  }
  const step = (by: 1 | -1) => {
    setHistory((h) => ({ ...h, at: h.at + by }))
    setSelectedId(null)
    setQuery('')
    setChosenSort(null)
  }
  const setView = (v: View) => {
    lastView = v
    setChosenView(v)
  }
  const toggleSort = (key: SortKey) => {
    setChosenSort(() => (sort?.key === key ? { key, dir: sort.dir === 1 ? -1 : 1 } : { key, dir: key === 'date' || key === 'size' ? -1 : 1 }))
  }

  const openEntry = (e: Entry) => (e.type === 'folder' ? go(`folder:${e.category}`) : open({ kind: 'document', id: e.id }))
  // Folders open on one click. Files select first when there is a preview to show them in.
  const pick = (e: Entry) => (e.type === 'file' && hasPreview ? setSelectedId(e.id) : openEntry(e))
  const save = (d: OrbitDocument) => {
    void downloadDocument(d, scope.db)
    toast('File download started')
  }

  const addFiles = (list: File[]) => {
    if (!list.length) return
    list.forEach((f) => {
      const cat = category ?? (f.type.startsWith('image/') ? 'Photo' : 'Other')
      const doc = addDocument({
        name: f.name,
        size: f.size,
        category: cat,
        projectId: project.id,
        towerId: tower?.id ?? scope.user.towerIds?.[0],
      })
      if (env.dataMode === 'api' && env.apiBaseUrl) {
        const fd = new FormData()
        fd.append('file', f)
        fd.append('entityKind', 'document')
        fd.append('entityId', doc.id)
        fd.append('projectId', project.id)
        fd.append('title', f.name)
        fd.append('category', cat)
        void apiUploadMedia(fd).catch(() => {})
      }
    })
    toast(list.length === 1 ? `Added ${list[0].name}` : `Added ${list.length} files`)
  }

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!hasPreview || !files.length) return
    if ((e.key === 'Enter' || e.key === ' ') && selected) {
      e.preventDefault()
      open({ kind: 'document', id: selected.id })
      return
    }
    const grid = paneRef.current?.querySelector('[data-grid]')
    const across = grid ? getComputedStyle(grid).gridTemplateColumns.split(' ').length : 1
    const move: Record<string, number> = view === 'icons' ? { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -across, ArrowDown: across } : { ArrowUp: -1, ArrowDown: 1 }
    const by = move[e.key]
    if (!by) return
    e.preventDefault()
    const now = files.findIndex((x) => x.id === selectedId)
    const next = now < 0 ? 0 : Math.min(files.length - 1, Math.max(0, now + by))
    setSelectedId(files[next].id)
  }

  useEffect(() => {
    paneRef.current?.querySelector('[data-selected="true"]')?.scrollIntoView({ block: 'nearest' })
  }, [selectedId])

  const isFileDrag = (e: DragEvent) => Array.from(e.dataTransfer.types).includes('Files')
  const rows: RowProps = { selectedId, tabbable: !hasPreview, pick, openEntry, save }
  const showKind = !category

  const body = docs.length === 0 ? (
    <Empty className="flex-1 py-16" illustration={<FolderIcon size={72} />} text="No files yet. Add the first one." />
  ) : entries.length === 0 ? (
    <Empty className="flex-1 py-16" illustration={<FolderIcon size={72} />} text={q ? `No files match "${query.trim()}".` : 'This folder is empty.'} />
  ) : view === 'icons' ? (
    <IconsView entries={entries} rows={rows} />
  ) : view === 'columns' ? (
    <ColumnsView folders={folders} activeCategory={category} entries={entries} rows={rows} onFolder={(c) => go(`folder:${c}`)} />
  ) : (
    <ListView entries={entries} rows={rows} sort={sort} onSort={toggleSort} showKind={showKind} compact={compact} />
  )

  return (
    <div
      ref={windowRef}
      onDragEnter={(e) => isFileDrag(e) && setDragging(true)}
      onDragOver={(e) => isFileDrag(e) && e.preventDefault()}
      onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget as Node | null) && setDragging(false)}
      onDrop={(e) => {
        e.preventDefault()
        setDragging(false)
        addFiles(Array.from(e.dataTransfer.files))
      }}
      className={cn('relative flex overflow-hidden rounded-panel bg-surface shadow-card', hasSidebar && 'h-[max(540px,calc(100dvh-290px))]')}
    >
      {hasSidebar && (
        <nav aria-label="File folders" className="flex w-[200px] shrink-0 flex-col gap-4 overflow-y-auto border-r border-line bg-subtle/50 p-2.5">
          <SideGroup>
            <SideItem icon={<Files size={15} />} label="All files" count={docs.length} active={loc === 'root'} onClick={() => go('root')} />
            <SideItem icon={<Clock size={15} />} label="Recent" count={recent.length} active={loc === 'recent'} onClick={() => go('recent')} />
          </SideGroup>
          {folders.length > 0 && (
            <SideGroup title="Folders">
              {folders.map((f) => {
                if (f.type !== 'folder') return null
                const Glyph = CATEGORY_GLYPH[f.category]
                return <SideItem key={f.id} icon={<Glyph size={15} />} label={f.name} count={f.count} active={category === f.category} onClick={() => go(`folder:${f.category}`)} />
              })}
            </SideGroup>
          )}
          {towers.length > 0 && (
            <SideGroup title="Towers">
              {towers.map((t, i) => (
                <SideItem
                  key={t.id}
                  icon={<span className="size-2.5 rounded-full" style={{ background: `var(--av-${TOWER_HUES[i % TOWER_HUES.length]}-fg)` }} />}
                  label={t.name}
                  count={t.count}
                  active={tower?.id === t.id}
                  onClick={() => go(`tower:${t.id}`)}
                />
              ))}
            </SideGroup>
          )}
        </nav>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <div className={cn('flex items-center gap-2 border-b border-line px-3', compact ? 'flex-wrap py-2' : 'h-[52px]')}>
          <div className="flex shrink-0 items-center empty:hidden">
            {(!compact || history.at > 0) && (
              <IconButton label="Back" disabled={history.at === 0} onClick={() => step(-1)} className="disabled:opacity-35 disabled:hover:bg-transparent">
                <ChevronLeft size={18} />
              </IconButton>
            )}
            {!compact && (
              <IconButton label="Forward" disabled={history.at === history.stack.length - 1} onClick={() => step(1)} className="disabled:opacity-35 disabled:hover:bg-transparent">
                <ChevronRight size={18} />
              </IconButton>
            )}
          </div>
          <h2 className="min-w-0 flex-1 truncate text-[15px] font-semibold leading-[22px]">{title}</h2>
          {compact && <div className="order-9 basis-full" />}
          <ViewSwitch value={view} onChange={setView} withColumns={hasPreview} className={cn(compact && 'order-11')} />
          <div className={cn('relative', compact ? 'order-10 min-w-0 flex-1' : width >= 800 ? 'w-[184px]' : 'w-[136px]')}>
            <Search size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-3" />
            <Input
              aria-label={`Search ${title}`}
              placeholder="Search files"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value)
                setSelectedId(null)
              }}
              className="h-8 pl-8 pr-7 text-label max-md:h-11"
            />
            {query && (
              <button type="button" aria-label="Clear search" onClick={() => setQuery('')} className="absolute right-1.5 top-1/2 flex size-5 -translate-y-1/2 items-center justify-center rounded-full text-ink-3 hover:text-ink">
                <X size={13} />
              </button>
            )}
          </div>
          <label className="inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-control bg-tint px-3 text-label font-semibold text-on-tint shadow-[inset_0_1px_0_rgb(255_255_255/0.14)] hover:bg-tint-press max-md:h-11">
            <Plus size={15} />
            <span className={cn(width < 800 && 'sr-only')}>Add file</span>
            <input
              type="file"
              multiple
              hidden
              onChange={(e) => {
                addFiles(Array.from(e.target.files ?? []))
                e.target.value = ''
              }}
            />
          </label>
        </div>

        <div className="flex min-h-0 flex-1">
          <div
            ref={paneRef}
            role="group"
            aria-label={`${title} files`}
            tabIndex={hasPreview ? 0 : undefined}
            onKeyDown={onKeyDown}
            onClick={() => setSelectedId(null)}
            className={cn('flex min-w-0 flex-1 flex-col outline-none focus-visible:rounded-none focus-visible:shadow-[inset_0_0_0_2px_var(--color-tint-line)]', hasSidebar && 'overflow-y-auto')}
          >
            {body}
          </div>
          {hasPreview && <Preview doc={selected} title={title} category={category} docs={here} data={data} scope={scope} onOpen={(ref) => open(ref)} onSave={save} />}
        </div>

        {hasSidebar && (
          <div className="flex h-8 shrink-0 items-center gap-3 border-t border-line bg-subtle/50 px-3 text-meta text-ink-2">
            <div className="flex min-w-0 flex-1 items-center gap-1">
              <Crumb onClick={loc === 'root' ? undefined : () => go('root')} icon={<FolderIcon size={14} />}>{project.name}</Crumb>
              {loc !== 'root' && (
                <>
                  <ChevronRight size={12} className="shrink-0 text-ink-3" />
                  <Crumb icon={<FolderIcon size={14} />}>{title}</Crumb>
                </>
              )}
              {selected && (
                <>
                  <ChevronRight size={12} className="shrink-0 text-ink-3" />
                  <Crumb icon={<FileIcon category={selected.category} name={selected.name} size={14} />}>{selected.name}</Crumb>
                </>
              )}
            </div>
            <span className="shrink-0 tnum text-ink-3">
              {plural(entries.length, showFolders ? 'folder' : 'file')} · {fileSize(totalSize(entries))}
            </span>
          </div>
        )}
      </div>

      {dragging && (
        <div className="pointer-events-none absolute inset-2 z-20 flex animate-fade flex-col items-center justify-center gap-2 rounded-[10px] border-2 border-dashed border-tint bg-tint-soft/90 text-label font-semibold text-tint">
          <Upload size={22} />
          Drop to add to {title === 'All files' || tower || loc === 'recent' ? project.name : title}
        </div>
      )}
    </div>
  )
}

/* ── Chrome ───────────────────────────────────────────────────────── */

function SideGroup({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <div>
      {title && <h3 className="mb-1 px-2 text-micro font-semibold tracking-normal text-ink-3">{title}</h3>}
      <div className="flex flex-col gap-px">{children}</div>
    </div>
  )
}

function SideItem({ icon, label, count, active, onClick }: { icon: ReactNode; label: string; count: number; active: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-current={active ? 'page' : undefined}
      onClick={onClick}
      className={cn('flex h-[30px] items-center gap-2 rounded-[6px] px-2 text-left text-label transition-colors', active ? 'bg-ink/[0.085] font-medium text-ink' : 'text-ink hover:bg-ink/[0.04]')}
    >
      <span className="flex w-4 shrink-0 items-center justify-center text-tint">{icon}</span>
      <span className="min-w-0 flex-1 truncate">{label}</span>
      <span className="shrink-0 text-meta tnum text-ink-3">{count}</span>
    </button>
  )
}

function ViewSwitch({ value, onChange, withColumns, className }: { value: View; onChange: (v: View) => void; withColumns: boolean; className?: string }) {
  const options: { v: View; label: string; icon: ReactNode }[] = [
    { v: 'icons', label: 'Show as icons', icon: <LayoutGrid size={15} /> },
    { v: 'list', label: 'Show as list', icon: <List size={16} /> },
    ...(withColumns ? [{ v: 'columns' as View, label: 'Show as columns', icon: <Columns3 size={15} /> }] : []),
  ]
  return (
    <div role="radiogroup" aria-label="View" className={cn('inline-flex shrink-0 rounded-control bg-subtle p-[3px]', className)}>
      {options.map((o) => (
        <button
          key={o.v}
          type="button"
          role="radio"
          aria-checked={value === o.v}
          aria-label={o.label}
          title={o.label}
          onClick={() => onChange(o.v)}
          className={cn(
            'flex h-[26px] w-8 items-center justify-center rounded-[6px] transition-all max-md:h-[38px] max-md:w-10',
            value === o.v ? 'bg-raised text-ink shadow-[0_0_0_1px_var(--color-line-strong),0_1px_2px_rgb(0_0_0/0.06)]' : 'text-ink-2 hover:text-ink',
          )}
        >
          {o.icon}
        </button>
      ))}
    </div>
  )
}

function Crumb({ icon, onClick, children }: { icon: ReactNode; onClick?: () => void; children: ReactNode }) {
  const inner = (
    <>
      {icon}
      <span className="truncate">{children}</span>
    </>
  )
  if (!onClick) return <span className="flex min-w-0 items-center gap-1">{inner}</span>
  return (
    <button type="button" onClick={onClick} className="flex min-w-0 items-center gap-1 rounded hover:text-ink">
      {inner}
    </button>
  )
}

/* ── Views ────────────────────────────────────────────────────────── */

interface RowProps {
  selectedId: string | null
  /** With no preview, a click opens the file, so each row is its own tab stop */
  tabbable: boolean
  pick: (e: Entry) => void
  openEntry: (e: Entry) => void
  save: (d: OrbitDocument) => void
}

function EntryIcon({ entry, size }: { entry: Entry; size: number }) {
  if (entry.type === 'folder') return <FolderIcon category={entry.category} size={size} />
  if (entry.doc.thumb && size >= 40) return <img src={entry.doc.thumb} alt="" style={{ width: size, height: size }} className="shrink-0 rounded-[6px] object-cover ring-1 ring-line" />
  return <FileIcon category={entry.doc.category} name={entry.doc.name} size={size} />
}

function EntryName({ entry, selected }: { entry: Entry; selected: boolean }) {
  const revision = entry.type === 'file' ? entry.doc.revision : undefined
  return (
    <span className="flex min-w-0 items-baseline gap-1.5">
      <span className="truncate">{entry.name}</span>
      {revision && <span className={cn('shrink-0 font-normal', selected ? 'text-on-tint/75' : 'text-ink-2')}>{revision}</span>}
    </span>
  )
}

/** Every row and tile is built from this: one click picks, two open, and clicks don't fall through to the pane */
function pressProps(entry: Entry, rows: RowProps) {
  return {
    type: 'button' as const,
    tabIndex: entry.type === 'file' && !rows.tabbable ? -1 : undefined,
    onClick: (e: { stopPropagation: () => void }) => {
      e.stopPropagation()
      rows.pick(entry)
    },
    onDoubleClick: () => entry.type === 'file' && rows.openEntry(entry),
  }
}

function SaveButton({ entry, rows, selected, className }: { entry: Extract<Entry, { type: 'file' }>; rows: RowProps; selected: boolean; className?: string }) {
  return (
    <IconButton
      label={`Save ${entry.name}`}
      onClick={(e) => {
        e.stopPropagation()
        rows.save(entry.doc)
      }}
      className={cn(selected && 'text-on-tint/85 hover:bg-white/15 hover:text-on-tint', className)}
    >
      <Download size={15} />
    </IconButton>
  )
}

function ListView({ entries, rows, sort, onSort, showKind, compact }: { entries: Entry[]; rows: RowProps; sort: Sort | null; onSort: (k: SortKey) => void; showKind: boolean; compact: boolean }) {
  const columns = `minmax(0,1fr) 112px 84px ${showKind ? '112px ' : ''}36px`

  if (compact) {
    return (
      <div className="flex flex-col p-1.5">
        {entries.map((entry) => (
          <div key={entry.id} className="flex items-center rounded-[8px] hover:bg-hover">
            <button {...pressProps(entry, rows)} className="flex min-h-[60px] min-w-0 flex-1 items-center gap-3 px-2 py-2 text-left">
              <EntryIcon entry={entry} size={36} />
              <span className="min-w-0 flex-1">
                <span className="block text-label font-medium"><EntryName entry={entry} selected={false} /></span>
                <span className="block truncate text-meta text-ink-2">
                  {entry.type === 'folder' ? plural(entry.count, 'file') : fmtDate(entry.at)} · {fileSize(entry.size)}
                </span>
              </span>
              {entry.type === 'folder' && <ChevronRight size={16} className="shrink-0 text-ink-3" />}
            </button>
            {entry.type === 'file' && <SaveButton entry={entry} rows={rows} selected={false} />}
          </div>
        ))}
      </div>
    )
  }

  const Header = ({ label, k, right }: { label: string; k: SortKey; right?: boolean }) => (
    <button type="button" onClick={(e) => { e.stopPropagation(); onSort(k) }} className={cn('flex h-full min-w-0 items-center gap-1 px-2 hover:text-ink', right && 'justify-end', k !== 'name' && 'border-l border-line', sort?.key === k && 'text-ink')}>
      <span className="truncate">{label}</span>
      {sort?.key === k && (sort.dir === 1 ? <ChevronUp size={12} className="shrink-0" /> : <ChevronDown size={12} className="shrink-0" />)}
    </button>
  )

  return (
    <div>
      <div className="sticky top-0 z-10 mx-1.5 grid h-7 items-center border-b border-line bg-surface text-meta font-medium text-ink-2" style={{ gridTemplateColumns: columns }}>
        <Header label="Name" k="name" />
        <Header label="Date added" k="date" />
        <Header label="Size" k="size" right />
        {showKind && <Header label="Kind" k="kind" />}
        <span />
      </div>
      <div className="flex flex-col p-1.5">
        {entries.map((entry, i) => {
          const selected = entry.id === rows.selectedId
          const muted = selected ? 'text-on-tint/85' : 'text-ink-2'
          return (
            <div
              key={entry.id}
              data-selected={selected}
              className={cn('group grid scroll-mt-8 items-center rounded-[6px]', selected ? 'bg-tint text-on-tint' : cn(i % 2 === 1 && 'bg-hover', 'hover:bg-subtle'))}
              style={{ gridTemplateColumns: columns }}
            >
              <button {...pressProps(entry, rows)} className="grid h-9 items-center text-left text-label outline-none [grid-column:1/-2]" style={{ gridTemplateColumns: 'subgrid' }}>
                <span className="flex min-w-0 items-center gap-2.5 px-2 font-medium">
                  <EntryIcon entry={entry} size={22} />
                  <EntryName entry={entry} selected={selected} />
                </span>
                <span className={cn('truncate px-2 tnum', muted)}>{fmtDate(entry.at)}</span>
                <span className={cn('truncate px-2 text-right tnum', muted)}>{fileSize(entry.size)}</span>
                {showKind && <span className={cn('truncate px-2', muted)}>{entry.kind}</span>}
              </button>
              {entry.type === 'file' ? (
                <SaveButton entry={entry} rows={rows} selected={selected} className={cn('!size-7 opacity-0 group-hover:opacity-100 focus-visible:opacity-100', selected && 'opacity-100')} />
              ) : (
                <ChevronRight size={14} className="justify-self-center text-ink-3" />
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}

function IconsView({ entries, rows }: { entries: Entry[]; rows: RowProps }) {
  return (
    <div data-grid className="grid gap-1 p-3" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(116px, 1fr))' }}>
      {entries.map((entry) => {
        const selected = entry.id === rows.selectedId
        const meta = entry.type === 'folder' ? plural(entry.count, 'file') : entry.doc.revision ?? fileSize(entry.size)
        return (
          <button
            key={entry.id}
            {...pressProps(entry, rows)}
            data-selected={selected}
            className="group flex min-w-0 scroll-my-2 flex-col items-center gap-1 rounded-[10px] px-1.5 pb-2 pt-2.5 outline-none"
          >
            <span className={cn('flex items-center justify-center rounded-[10px] p-1.5 transition-colors', selected ? 'bg-ink/[0.09]' : 'group-hover:bg-hover')}>
              <EntryIcon entry={entry} size={60} />
            </span>
            <span className={cn('line-clamp-2 max-w-full rounded-[5px] px-1.5 text-center text-meta font-medium', selected ? 'bg-tint text-on-tint' : 'text-ink')}>{entry.name}</span>
            <span className="text-micro tnum text-ink-3">{meta}</span>
          </button>
        )
      })}
    </div>
  )
}

function ColumnsView({ folders, activeCategory, entries, rows, onFolder }: { folders: Entry[]; activeCategory?: DocumentCategory; entries: Entry[]; rows: RowProps; onFolder: (c: DocumentCategory) => void }) {
  return (
    <div className="flex min-h-0 flex-1">
      <div className="flex w-[196px] shrink-0 flex-col gap-px overflow-y-auto border-r border-line p-1.5">
        {folders.map((f) => {
          if (f.type !== 'folder') return null
          const active = f.category === activeCategory
          return (
            <button
              key={f.id}
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                onFolder(f.category)
              }}
              className={cn('flex h-8 shrink-0 items-center gap-2 rounded-[6px] px-2 text-left text-label', active ? 'bg-ink/[0.085] font-medium' : 'hover:bg-hover')}
            >
              <FolderIcon size={18} />
              <span className="min-w-0 flex-1 truncate">{f.name}</span>
              <ChevronRight size={13} className="shrink-0 text-ink-3" />
            </button>
          )
        })}
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-px overflow-y-auto p-1.5">
        {entries.map((entry) => {
          const selected = entry.id === rows.selectedId
          return (
            <button
              key={entry.id}
              {...pressProps(entry, rows)}
              data-selected={selected}
              className={cn('flex h-8 shrink-0 items-center gap-2 rounded-[6px] px-2 text-left text-label font-medium outline-none', selected ? 'bg-tint text-on-tint' : 'hover:bg-hover')}
            >
              <EntryIcon entry={entry} size={18} />
              <EntryName entry={entry} selected={selected} />
            </button>
          )
        })}
      </div>
    </div>
  )
}

/* ── Preview pane ─────────────────────────────────────────────────── */

function Info({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3 py-2">
      <dt className="shrink-0 text-meta text-ink-2">{label}</dt>
      <dd className="min-w-0 text-right text-meta font-medium text-ink">{children}</dd>
    </div>
  )
}

function Preview({
  doc,
  title,
  category,
  docs,
  data,
  scope,
  onOpen,
  onSave,
}: {
  doc: OrbitDocument | null
  title: string
  category?: DocumentCategory
  docs: OrbitDocument[]
  data: ScopedData
  scope: Scope
  onOpen: (ref: { kind: 'document'; id: string } | NonNullable<OrbitDocument['ref']>) => void
  onSave: (d: OrbitDocument) => void
}) {
  const hero = 'flex flex-col items-center gap-3 px-5 pb-4 pt-7 text-center'
  const shell = 'flex w-[264px] shrink-0 flex-col overflow-y-auto border-l border-line'

  if (!doc) {
    const newest = [...docs].sort(newestFirst)[0]
    const by = newest && scope.db.users.find((u) => u.id === newest.uploadedById)
    return (
      <aside aria-label="Folder details" className={shell}>
        <div className={hero}>
          <FolderIcon category={category} size={96} />
          <div>
            <h3 className="text-body font-semibold">{title}</h3>
            <p className="mt-0.5 text-meta tnum text-ink-2">{plural(docs.length, 'file')} · {fileSize(totalSize(docs))}</p>
          </div>
        </div>
        {newest && (
          <dl className="mx-4 divide-y divide-line border-t border-line">
            <Info label="Last added">{fmtDate(newest.at)}</Info>
            {by && <Info label="Added by">{by.name}</Info>}
          </dl>
        )}
        <p className="mt-auto px-5 pb-5 pt-4 text-center text-meta text-ink-3">Click a file to see it here.</p>
      </aside>
    )
  }

  const by = scope.db.users.find((u) => u.id === doc.uploadedById)
  const tower = doc.towerId ? data.projects.flatMap((p) => p.towers).find((t) => t.id === doc.towerId) : undefined
  const linked = doc.ref ? summarise(data, scope.db, doc.ref) : null

  return (
    <aside aria-label="File details" className={shell}>
      <div key={doc.id} className={cn(hero, 'animate-fade')}>
        {doc.thumb ? (
          <img src={doc.thumb} alt={doc.name} className="max-h-40 w-full rounded-control object-cover ring-1 ring-line" />
        ) : (
          <FileIcon category={doc.category} name={doc.name} size={104} />
        )}
        <div className="min-w-0">
          <h3 className="break-words text-body font-semibold">{doc.name}</h3>
          <p className="mt-0.5 text-meta tnum text-ink-2">{KIND_NAME[doc.category]}{doc.revision ? ` · ${doc.revision}` : ''} · {fileSize(doc.size)}</p>
        </div>
      </div>
      <div className="flex gap-2 px-4 pb-4">
        <Button variant="primary" size="sm" icon={<ExternalLink size={14} />} className="flex-1" onClick={() => onOpen({ kind: 'document', id: doc.id })}>Open</Button>
        <Button size="sm" icon={<Download size={14} />} className="flex-1" onClick={() => onSave(doc)}>Save</Button>
      </div>
      <dl className="mx-4 divide-y divide-line border-t border-line">
        {by && (
          <Info label="Added by">
            <span className="inline-flex items-center gap-1.5">
              <Avatar user={by} size={18} />
              <span className="truncate">{by.name}</span>
            </span>
          </Info>
        )}
        <Info label="Date added">{fmtDate(doc.at)}</Info>
        {tower && <Info label="Tower">{tower.name}</Info>}
        {linked && doc.ref && (
          <Info label="Linked to">
            <button type="button" onClick={() => onOpen(doc.ref!)} className="text-right font-medium text-tint hover:underline">{linked.title}</button>
          </Info>
        )}
      </dl>
      {doc.summary && (
        <div className="mx-4 mt-1 border-t border-line py-3">
          <h4 className="text-meta font-medium text-ink-2">Notes</h4>
          <p className="mt-1 text-meta text-ink">{doc.summary}</p>
        </div>
      )}
    </aside>
  )
}
