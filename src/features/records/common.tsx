import { Children, Fragment, isValidElement, useRef, useState, type ReactElement, type ReactNode } from 'react'
import { ChevronDown, ChevronRight, Download, MoreHorizontal, Paperclip, Send } from 'lucide-react'
import { Link } from 'react-router-dom'
import { IconButton, Input, InlineSelect } from '@/components/ui/controls'
import { Avatar, PropertyRow } from '@/components/ui/display'
import { MenuItem, Popover } from '@/components/ui/overlays'
import { useRecord } from '@/components/records/useRecord'
import { useOrbit } from '@/store/useOrbitStore'
import { toast } from '@/store/ui'
import { cn, fileSize, timeAgo } from '@/utils/format'
import { downloadDocument } from '@/utils/download'
import { summarise } from '@/utils/records'
import { useScope } from '@/utils/scope'
import type { ID, MessageSource, RecordRef, User } from '@/types'

export function DetailSection({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <section className="border-t border-line px-5 py-4">
      <div className="mb-2 flex min-h-6 items-center justify-between gap-2">
        <h3 className="text-label font-semibold">{title}</h3>
        {action}
      </div>
      {children}
    </section>
  )
}

/** Buttons passed as children, with fragments opened up, so they can be counted */
function flatButtons(children: ReactNode): ReactElement<{ onClick?: () => void; disabled?: boolean; children?: ReactNode }>[] {
  return Children.toArray(children).flatMap((c) => {
    if (!isValidElement(c)) return []
    if (c.type === Fragment) return flatButtons((c.props as { children?: ReactNode }).children)
    return [c as ReactElement<{ onClick?: () => void; disabled?: boolean; children?: ReactNode }>]
  })
}

/**
 * Title, one status line, and at most two buttons. Anything more goes in the
 * ⋯ menu, so the next step is always obvious.
 */
export function Header({ title, status, children }: { title: string; status?: ReactNode; children?: ReactNode }) {
  const buttons = flatButtons(children)
  const shown = buttons.slice(0, 2)
  const extra = buttons.slice(2)
  return (
    <div className="px-5 pb-4 pt-1">
      <h2 className="text-title font-semibold">{title}</h2>
      {status && <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">{status}</div>}
      {buttons.length > 0 && (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          {shown}
          {extra.length > 0 && (
            <Popover
              align="left"
              width={240}
              trigger={(p) => (
                <IconButton {...p} label="More actions" className="shadow-[0_0_0_1px_var(--color-line-strong)] max-md:!size-11">
                  <MoreHorizontal size={16} />
                </IconButton>
              )}
            >
              {(close) =>
                extra.map((b, i) => (
                  <MenuItem
                    key={i}
                    disabled={b.props.disabled}
                    onClick={() => {
                      close()
                      b.props.onClick?.()
                    }}
                  >
                    {b.props.children}
                  </MenuItem>
                ))
              }
            </Popover>
          )}
        </div>
      )}
    </div>
  )
}

export function Description({ children }: { children: ReactNode }) {
  return <p className="whitespace-pre-line px-5 pb-4 text-body text-ink">{children}</p>
}

/**
 * Facts in two columns. The first few are the ones people act on; the rest
 * wait behind "More details".
 */
export function Properties({ children, show = 4 }: { children: ReactNode; show?: number }) {
  const [all, setAll] = useState(false)
  const rows = Children.toArray(children)
  const hidden = rows.length - show
  return (
    <div className="border-t border-line px-5 py-4">
      <dl className="grid grid-cols-2 gap-x-5 gap-y-3.5">{all || hidden <= 0 ? rows : rows.slice(0, show)}</dl>
      {hidden > 0 && (
        <button
          onClick={() => setAll(!all)}
          aria-expanded={all}
          className="mt-3.5 inline-flex items-center gap-1 text-label font-medium text-ink-2 hover:text-ink max-md:min-h-10"
        >
          {all ? 'Fewer details' : `More details (${hidden})`}
          <ChevronDown size={14} className={cn('transition-transform', all && 'rotate-180')} />
        </button>
      )}
    </div>
  )
}

export function WorkPackageProperty({ id }: { id?: ID }) {
  const { db } = useScope()
  const { open } = useRecord()
  const w = db.workPackages.find((x) => x.id === id)
  if (!w) return null
  return (
    <PropertyRow label="Work type">
      <button onClick={() => open({ kind: 'work_package', id: w.id })} className="underline decoration-line underline-offset-2 hover:decoration-ink">
        {w.name}
      </button>
    </PropertyRow>
  )
}

export function Person({ id, sub }: { id?: ID; sub?: boolean }) {
  const { db } = useScope()
  const u = db.users.find((x) => x.id === id)
  if (!u) return <span className="text-ink-2">Nobody yet</span>
  const org = db.orgs.find((o) => o.id === u.orgId)
  return (
    <span className="inline-flex min-w-0 max-w-full items-center gap-2">
      <Avatar user={u} size={sub !== false ? 26 : 22} />
      <span className="min-w-0">
        <span className="block truncate">{u.name}</span>
        {sub !== false && <span className="block truncate text-meta text-ink-3">{org?.name ?? u.department}</span>}
      </span>
    </span>
  )
}

export function peopleFor(users: User[], projectId: ID): User[] {
  return users.filter((u) => u.projectIds.includes(projectId) && u.role !== 'consultant')
}

export function PersonSelect({ value, projectId, onChange, disabled }: { value: ID; projectId: ID; onChange: (id: ID) => void; disabled?: boolean }) {
  const { db } = useScope()
  const options = peopleFor(db.users, projectId)
  return (
    <InlineSelect value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)} aria-label="Given to">
      {!options.some((o) => o.id === value) && <option value={value}>{db.users.find((u) => u.id === value)?.name}</option>}
      {options.map((u) => (
        <option key={u.id} value={u.id}>
          {u.name}, {u.title}
        </option>
      ))}
    </InlineSelect>
  )
}

export function RecordLink({ refTo }: { refTo: RecordRef }) {
  const { allowed, db } = useScope()
  const { open } = useRecord()
  const s = summarise(allowed, db, refTo)
  if (!s) return null
  return (
    <button onClick={() => open(refTo)} className="flex w-full items-center gap-2.5 rounded-control py-2 text-left hover:bg-hover md:-mx-2 md:w-[calc(100%+16px)] md:px-2">
      <span className="w-24 shrink-0 truncate text-meta text-ink-2">{s.kindLabel}</span>
      <span className="min-w-0 flex-1 truncate text-label">
        <span className="font-code font-medium">{s.code}</span> <span className="text-ink-2">{s.title}</span>
      </span>
      <ChevronRight size={14} className="shrink-0 text-ink-3" />
    </button>
  )
}

export function Related({ refs }: { refs: RecordRef[] }) {
  const { allowed, db } = useScope()
  const visible = refs.filter((r) => !!summarise(allowed, db, r))
  if (!visible.length) return null
  return (
    <DetailSection title="Linked">
      {visible.map((r) => (
        <RecordLink key={`${r.kind}-${r.id}`} refTo={r} />
      ))}
    </DetailSection>
  )
}

const same = (a: RecordRef | undefined, b: RecordRef) => !!a && a.kind === b.kind && a.id === b.id

/**
 * The bottom of every item: what it is linked to (items, chats, files) in one
 * list, then one activity feed where comments and changes sit together, newest
 * first, with the comment box on top.
 */
export function RecordFooter({
  refTo,
  projectId,
  towerId,
  related = [],
  source,
  canAttach = true,
}: {
  refTo: RecordRef
  projectId: ID
  towerId?: ID
  related?: RecordRef[]
  source?: MessageSource
  canAttach?: boolean
}) {
  const { allowed, db, comments, messages, conversations } = useScope()
  const { open } = useRecord()
  const addDocument = useOrbit((s) => s.addDocument)
  const addComment = useOrbit((s) => s.addComment)
  const fileInput = useRef<HTMLInputElement>(null)
  const [body, setBody] = useState('')
  const [all, setAll] = useState(false)

  // Linked: other items, chats where it was talked about, files
  const seen = new Set<string>()
  const items = related.filter((r) => {
    const k = `${r.kind}:${r.id}`
    if (seen.has(k) || !summarise(allowed, db, r)) return false
    seen.add(k)
    return true
  })
  const chatIds = new Set(messages.filter((m) => !m.system && m.links.some((l) => same(l, refTo))).map((m) => m.conversationId))
  if (source) chatIds.add(source.conversationId)
  const chats = conversations.filter((c) => chatIds.has(c.id))
  // A file already listed as a linked item is not listed twice
  const files = allowed.documents.filter((d) => same(d.ref, refTo) && !seen.has(`document:${d.id}`))

  // Activity: comments and changes together
  const feed = [
    ...comments.filter((c) => same(c.ref, refTo)).map((c) => ({ key: c.id, at: c.at, who: c.authorId, comment: c.body })),
    ...db.activity
      .filter((a) => same(a.ref, refTo) && a.text !== 'added a comment')
      .map((a) => ({ key: a.id, at: a.at, who: a.actorId, change: a.text })),
  ].sort((a, b) => b.at.localeCompare(a.at))
  const shown = all ? feed : feed.slice(0, 4)

  const send = () => {
    if (!body.trim()) return
    addComment(refTo, projectId, body.trim())
    setBody('')
    toast('Comment sent')
  }

  return (
    <>
      {items.length + chats.length + files.length > 0 && (
        <DetailSection title="Linked">
          <div className="flex flex-col">
            {items.map((r) => <RecordLink key={`${r.kind}-${r.id}`} refTo={r} />)}
            {chats.map((c) => (
              <Link
                key={c.id}
                to={`/chat/${c.id}${source?.conversationId === c.id && source.messageId ? `?msg=${source.messageId}` : ''}`}
                className="flex items-center gap-2.5 rounded-control py-2 text-label hover:bg-hover md:-mx-2 md:px-2"
              >
                <span className="w-24 shrink-0 text-meta text-ink-2">Chat</span>
                <span className="min-w-0 flex-1 truncate">{c.name}</span>
                {source?.conversationId === c.id && <span className="text-meta text-ink-3">Started here</span>}
                <ChevronRight size={14} className="shrink-0 text-ink-3" />
              </Link>
            ))}
            {files.map((d) => (
              <div key={d.id} className="flex items-center gap-2.5 rounded-control py-1 md:-mx-2 md:px-2">
                <span className="w-24 shrink-0 text-meta text-ink-2">File</span>
                <button onClick={() => open({ kind: 'document', id: d.id })} className="min-w-0 flex-1 truncate text-left text-label hover:underline">
                  {d.name}
                  {d.revision && <span className="text-ink-2"> {d.revision}</span>}
                  <span className="text-ink-3"> · {fileSize(d.size)}</span>
                </button>
                <IconButton label={`Download ${d.name}`} className="!size-8 max-md:!size-10" onClick={() => downloadDocument(d, db)}>
                  <Download size={14} />
                </IconButton>
              </div>
            ))}
          </div>
        </DetailSection>
      )}

      <DetailSection title="Activity">
        <form
          className="flex items-center gap-1.5"
          onSubmit={(e) => {
            e.preventDefault()
            send()
          }}
        >
          <Input value={body} onChange={(e) => setBody(e.target.value)} placeholder="Write a comment" aria-label="Write a comment" />
          {canAttach && (
            <>
              <input
                ref={fileInput}
                type="file"
                multiple
                hidden
                onChange={(e) => {
                  const list = Array.from(e.target.files ?? [])
                  list.forEach((f) =>
                    addDocument({ name: f.name, size: f.size, category: refTo.kind === 'rfi' ? 'Question attachment' : 'Other', projectId, towerId, ref: refTo }),
                  )
                  if (list.length) toast(list.length === 1 ? `Added ${list[0].name}` : `Added ${list.length} files`)
                  e.target.value = ''
                }}
              />
              <IconButton label="Add file" onClick={() => fileInput.current?.click()} className="shrink-0">
                <Paperclip size={16} />
              </IconButton>
            </>
          )}
          <IconButton label="Send comment" type="submit" disabled={!body.trim()} className={cn('shrink-0', body.trim() ? 'text-tint hover:text-tint' : 'opacity-40')}>
            <Send size={16} />
          </IconButton>
        </form>

        {feed.length > 0 && (
          <ol className="mt-4 flex flex-col gap-3.5">
            {shown.map((e) => {
              const u = db.users.find((x) => x.id === e.who)
              return 'comment' in e ? (
                <li key={e.key} className="flex gap-2.5">
                  <Avatar user={u} size={24} />
                  <div className="min-w-0 flex-1">
                    <p className="text-meta">
                      <span className="font-medium text-ink">{u?.name}</span> <span className="text-ink-3">{timeAgo(e.at)}</span>
                    </p>
                    <p className="mt-0.5 text-body">{e.comment}</p>
                  </div>
                </li>
              ) : (
                <li key={e.key} className="flex items-start gap-2.5 text-label">
                  <span className="flex w-6 shrink-0 justify-center pt-[7px]"><span className="size-1.5 rounded-full bg-line-strong" /></span>
                  <p className="min-w-0 flex-1 text-ink-2">
                    <span className="font-medium text-ink">{u?.name ?? 'Orbit'}</span> {e.change}
                    <span className="text-meta text-ink-3"> · {timeAgo(e.at)}</span>
                  </p>
                </li>
              )
            })}
          </ol>
        )}
        {feed.length > 4 && (
          <button onClick={() => setAll(!all)} className="mt-3 text-label font-medium text-ink-2 hover:text-ink max-md:min-h-10">
            {all ? 'Show less' : `Show all ${feed.length}`}
          </button>
        )}
      </DetailSection>
    </>
  )
}

export function EscalationNote({ esc }: { esc?: { toId: ID; byId: ID; at: string; note: string } }) {
  const { db } = useScope()
  if (!esc) return null
  const by = db.users.find((u) => u.id === esc.byId)
  const to = db.users.find((u) => u.id === esc.toId)
  return (
    <div className="mx-5 mb-4 rounded-control border border-line bg-canvas px-3 py-2.5">
      <p className="text-meta font-medium text-accent">
        Sent to senior {to?.name} by {by?.name}, {timeAgo(esc.at).toLowerCase()}
      </p>
      <p className="mt-1 text-label">{esc.note}</p>
    </div>
  )
}
