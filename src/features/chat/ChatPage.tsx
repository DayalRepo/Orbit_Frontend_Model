import { useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react'
import { ArrowLeft, Camera, Check, CheckCheck, ChevronDown, ChevronUp, FileQuestion, FileText, ImagePlus, Link2, ListChecks, Package, Plus, Search, Send, ShieldAlert, SquarePen, X } from 'lucide-react'
import { OrbitByline, OrbitMark } from '@/components/ui/orbit'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Button, Field, IconButton, Input, Segmented, Select } from '@/components/ui/controls'
import { Avatar, Chip, Empty } from '@/components/ui/display'
import { ActionSheet, Drawer, Sheet } from '@/components/ui/overlays'
import { useRecord } from '@/components/records/useRecord'
import { useOrbit } from '@/store/useOrbitStore'
import { openForm, toast } from '@/store/ui'
import { chatDay, chatTime, cn, fileSize, timeAgo, toISTDate } from '@/utils/format'
import { downloadText } from '@/utils/download'
import { can } from '@/utils/permissions'
import { summarise, type RecordSummary } from '@/utils/records'
import { useScope, type Scope } from '@/utils/scope'
import { makeThumb } from '@/features/forms/fields'
import { isNativePlatform } from '@/platform/runtime'
import { pickNativePhoto } from '@/platform/media'
import { openStoreForm } from '@/features/stores/ui'
import { projectImage, projectImagePosition, stock, type StockName } from '@/data/stock'
import type { Attachment, Conversation, ID, Message, RecordRef, User } from '@/types'

function title(c: Conversation, me: ID, users: User[]) {
  if (c.kind !== 'dm') return c.name
  const others = c.memberIds.filter((id) => id !== me).map((id) => users.find((u) => u.id === id)?.name ?? '')
  return others.join(', ') || c.name
}

const COMPANY_CHAT_PHOTOS: Record<string, StockName> = {
  'c-announce': 'villa-finished',
  'c-procurement': 'store-cement',
  'c-leadership': 'engineer',
  'c-dpr': 'aerial-site',
  'c-safety': 'scaffold',
  'c-treasor-structure': 'rebar-slab',
  'c-treasor-mep': 'bare-room',
  'c-site-a': 'concrete-pour',
  'c-pm-qc': 'rebar-slab',
  'c-pm-store': 'store-cement',
}

function GroupPhoto({ conversation, size = 42 }: { conversation: Conversation; size?: number }) {
  const subject = COMPANY_CHAT_PHOTOS[conversation.id]
  const src = subject ? stock(subject) : conversation.projectId ? projectImage(conversation.projectId) : stock('engineer')
  return <img src={src} alt="" loading="lazy" className="shrink-0 rounded-[11px] object-cover" style={{ width: size, height: size, objectPosition: !subject && conversation.projectId ? projectImagePosition(conversation.projectId) : '50% 50%' }} />
}

/** Deterministic per-person name colour inside group bubbles, WhatsApp-style. Same hues as avatars. */
const NAME_TONES = ['text-(--av-0-fg)', 'text-(--av-1-fg)', 'text-(--av-2-fg)', 'text-(--av-3-fg)', 'text-(--av-4-fg)', 'text-(--av-5-fg)']
function nameTone(name = '?') {
  const hash = name.split('').reduce((a, c) => a + c.charCodeAt(0), 0)
  return NAME_TONES[hash % NAME_TONES.length]
}

export function ChatPage() {
  const { conversationId } = useParams()
  const scope = useScope()
  const active = scope.conversations.find((c) => c.id === conversationId)

  return (
    <div className={cn('flex min-h-0 md:h-[calc(100dvh-57px)]', conversationId && 'h-[100dvh] md:h-[calc(100dvh-57px)]')}>
      <div className={cn('w-full shrink-0 flex-col border-r border-line md:flex md:w-[320px] lg:w-[340px]', conversationId ? 'hidden' : 'flex')}>
        <ConversationList scope={scope} activeId={conversationId} />
      </div>
      {conversationId ? (
        active ? (
          <Thread key={active.id} convo={active} scope={scope} />
        ) : (
          <div className="min-w-0 flex-1">
            <Empty className="pt-24" text="You cannot open this chat." action={<Link to="/chat"><Button>Back to chats</Button></Link>} />
          </div>
        )
      ) : (
        <div className="hidden min-w-0 flex-1 bg-canvas md:block">
          <Empty className="pt-32" illustration={<img src={scope.selection === 'all' ? stock('engineer') : projectImage(scope.selection)} alt="" className="h-24 w-36 rounded-[14px] object-cover" />} text="Pick a chat to see messages." />
        </div>
      )}
    </div>
  )
}

/* ── Conversation list ────────────────────────────────────────────── */

function ConversationList({ scope, activeId }: { scope: Scope; activeId?: string }) {
  const { conversations, messages, user, db, selection } = scope
  const [q, setQ] = useState('')
  const [creating, setCreating] = useState(false)
  const [filter, setFilter] = useState<'all' | 'unread' | 'groups'>('all')
  const term = q.trim().toLowerCase()

  const filtered = useMemo(() => conversations.filter((c) => selection === 'all' || !c.projectId || c.projectId === selection), [conversations, selection])
  const activity = useMemo(() => {
    const byConversation = new Map<ID, { last?: Message; unread: number }>()
    for (const m of messages) {
      const item = byConversation.get(m.conversationId) ?? { unread: 0 }
      if (!item.last || Date.parse(m.at) > Date.parse(item.last.at)) item.last = m
      if (!m.readBy.includes(user.id)) item.unread++
      byConversation.set(m.conversationId, item)
    }
    return byConversation
  }, [messages, user.id])

  const hits = useMemo(() => {
    if (!term) return []
    const ids = new Set(filtered.map((c) => c.id))
    return messages.filter((m) => ids.has(m.conversationId) && !m.system && `${m.body} ${db.users.find((u) => u.id === m.senderId)?.name ?? ''}`.toLowerCase().includes(term)).sort((a, b) => Date.parse(b.at) - Date.parse(a.at)).slice(0, 20)
  }, [term, messages, filtered, db.users])

  // WhatsApp ordering: most recent conversation first, one flat list
  const rows = useMemo(() => filtered
    .map((c) => ({ c, l: activity.get(c.id)?.last, count: activity.get(c.id)?.unread ?? 0 }))
    .sort((a, b) => (b.l ? Date.parse(b.l.at) : 0) - (a.l ? Date.parse(a.l.at) : 0)), [filtered, activity])
  const chatMatches = term ? rows.filter(({ c }) => `${title(c, user.id, db.users)} ${c.topic ?? ''} ${db.projects.find((p) => p.id === c.projectId)?.name ?? ''}`.toLowerCase().includes(term)) : []
  const shownRows = rows.filter(({ c, count }) => filter === 'all' || filter === 'unread' && count > 0 || filter === 'groups' && c.kind !== 'dm')
  const unreadChats = rows.filter(({ count }) => count > 0).length

  return (
    <>
      <div className="shrink-0 border-b border-line bg-canvas px-4 pb-3 pt-5 md:bg-surface md:pt-5">
        <div className="mb-3 flex items-center justify-between">
          <h1 className="text-title font-semibold">Chats</h1>
          <IconButton label="New chat" onClick={() => setCreating(true)} className="!size-10 text-tint hover:bg-tint-soft">
            <SquarePen size={19} strokeWidth={1.8} />
          </IconButton>
        </div>
        <div className="relative">
          <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-3" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search chats and messages"
            aria-label="Search chats and messages"
            className="h-10 w-full rounded-control bg-surface pl-10 pr-10 text-body shadow-[inset_0_0_0_1px_var(--color-line-strong)] outline-none transition-shadow placeholder:text-ink-3 focus:shadow-[inset_0_0_0_1px_var(--color-tint),0_0_0_0.2rem_var(--color-tint-soft)] md:bg-canvas"
          />
          {q && <button type="button" onClick={() => setQ('')} aria-label="Clear search" className="absolute right-0 top-0 flex size-10 items-center justify-center text-ink-2 hover:text-ink"><X size={16} /></button>}
        </div>
        {!term && <div className="no-scrollbar mt-3 flex gap-1.5 overflow-x-auto" role="group" aria-label="Filter chats">
          <Chip active={filter === 'all'} onClick={() => setFilter('all')}>All</Chip>
          <Chip active={filter === 'unread'} onClick={() => setFilter('unread')} count={unreadChats}>Unread</Chip>
          <Chip active={filter === 'groups'} onClick={() => setFilter('groups')}>Groups</Chip>
        </div>}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto bg-surface pb-3">
        {term ? (
          <>
            {chatMatches.length > 0 && <p className="px-4 pb-1 pt-4 text-meta font-semibold text-ink-2">Chats</p>}
            {chatMatches.map(({ c, l, count }) => <ConversationRow key={c.id} c={c} lastMessage={l} count={count} scope={scope} active={activeId === c.id} />)}
            {hits.length > 0 && <p className="px-4 pb-1 pt-4 text-meta font-semibold text-ink-2">Messages</p>}
            {chatMatches.length === 0 && hits.length === 0 && <p className="px-4 py-8 text-center text-label text-ink-2">No chats or messages match “{q}”.</p>}
            {hits.map((m) => {
              const c = conversations.find((x) => x.id === m.conversationId)!
              const sender = db.users.find((u) => u.id === m.senderId)
              return (
                <Link key={m.id} to={`/chat/${c.id}?msg=${m.id}`} className="flex min-h-16 items-start gap-3 border-b border-line px-4 py-3 hover:bg-hover">
                  {c.kind === 'dm' ? <Avatar user={db.users.find((u) => u.id === c.memberIds.find((id) => id !== user.id))} size={36} /> : <GroupPhoto conversation={c} size={36} />}
                  <span className="min-w-0 flex-1">
                    <span className="flex justify-between gap-2 text-meta">
                      <span className="truncate font-semibold text-ink">{title(c, user.id, db.users)}</span>
                      <span className="shrink-0 text-ink-3">{timeAgo(m.at)}</span>
                    </span>
                    <span className="mt-0.5 line-clamp-2 block text-label text-ink-2">{sender?.name}: {m.body}</span>
                  </span>
                </Link>
              )
            })}
          </>
        ) : shownRows.length === 0 ? (
          <Empty
            illustration={<img src={selection === 'all' ? stock('engineer') : projectImage(selection)} alt="" className="h-20 w-28 rounded-[12px] object-cover" />}
            text={filter === 'unread' ? 'You are all caught up.' : filter === 'groups' ? 'No groups here yet.' : selection === 'all' ? 'No chats yet.' : 'No chats for this project yet.'}
            action={filter === 'all' ? <Button size="sm" variant="primary" onClick={() => setCreating(true)}>Start a chat</Button> : <Button size="sm" onClick={() => setFilter('all')}>Show all chats</Button>}
          />
        ) : (
          shownRows.map(({ c, l, count }) => <ConversationRow key={c.id} c={c} lastMessage={l} count={count} scope={scope} active={activeId === c.id} />)
        )}
      </div>
      {creating && <NewConversation scope={scope} onClose={() => setCreating(false)} />}
    </>
  )
}

function ConversationRow({ c, lastMessage: l, count, scope, active }: { c: Conversation; lastMessage?: Message; count: number; scope: Scope; active: boolean }) {
  const { db, user } = scope
  const sender = db.users.find((u) => u.id === l?.senderId)
  const mine = sender?.id === user.id
  const readers = l ? l.readBy.filter((id) => id !== user.id).length : 0
  const photo = l?.attachments.some((a) => a.thumb)
  return (
    <Link to={`/chat/${c.id}`} aria-current={active ? 'page' : undefined} className={cn('flex min-h-[72px] items-center gap-3 border-b border-line px-4 py-2.5 transition-colors hover:bg-hover', active && 'bg-subtle')}>
      {c.kind === 'dm' ? <Avatar user={db.users.find((u) => u.id === c.memberIds.find((id) => id !== user.id))} size={48} /> : <GroupPhoto conversation={c} size={48} />}
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline justify-between gap-2">
          <span className={cn('truncate text-body leading-5', count ? 'font-semibold' : 'font-medium')}>{title(c, user.id, db.users)}</span>
          {l && <span className={cn('shrink-0 text-micro tnum', count ? 'font-semibold text-tint' : 'text-ink-3')}>{timeAgo(l.at)}</span>}
        </span>
        <span className="mt-1 flex items-center gap-1.5">
          {mine && l && (readers > 0 ? <CheckCheck size={15} className="shrink-0 text-tint" /> : <Check size={15} className="shrink-0 text-ink-3" />)}
          {photo && <Camera size={14} className="shrink-0 text-ink-2" />}
          <span className={cn('min-w-0 flex-1 truncate text-label', count ? 'font-medium text-ink' : 'text-ink-2')}>
            {l ? `${mine || c.kind === 'dm' ? '' : `${sender?.name.split(' ')[0]}: `}${photo ? 'Photo' : l.body}` : 'No messages yet'}
          </span>
          {count > 0 && <span className="min-w-[20px] shrink-0 rounded-full bg-tint px-1.5 text-center text-[11px] font-semibold leading-5 tnum text-on-tint">{count}</span>}
        </span>
      </span>
    </Link>
  )
}

/** WhatsApp order: pick the people first, then give the group its subject */
function NewConversation({ scope, onClose }: { scope: Scope; onClose: () => void }) {
  const { db, user, allowed, selection } = scope
  const createConversation = useOrbit((s) => s.createConversation)
  const nav = useNavigate()
  const [kind, setKind] = useState<'dm' | 'channel'>('dm')
  const [step, setStep] = useState<'people' | 'subject'>('people')
  const [name, setName] = useState('')
  const [projectId, setProjectId] = useState(selection !== 'all' ? selection : '')
  const [members, setMembers] = useState<ID[]>([])
  const [filter, setFilter] = useState('')
  const [error, setError] = useState('')

  const people = db.users.filter((u) => u.id !== user.id && u.projectIds.some((p) => user.projectIds.includes(p)) && (!projectId || u.projectIds.includes(projectId)))
  const shown = people.filter((u) => `${u.name} ${u.title}`.toLowerCase().includes(filter.toLowerCase()))
  const toggle = (id: ID) => {
    setError('')
    setMembers((m) => (kind === 'dm' ? (m.includes(id) ? [] : [id]) : m.includes(id) ? m.filter((x) => x !== id) : [...m, id]))
  }
  const project = allowed.projects.find((p) => p.id === projectId)
  const suggested = project ? `${project.shortName} Site Group` : 'Hallmark Coordination'

  const start = () => {
    if (!members.length) {
      setError(kind === 'dm' ? 'Pick a person.' : 'Add 1 person at least.')
      return
    }
    if (kind === 'dm') return finish()
    setStep('subject')
  }

  const finish = () => {
    const other = db.users.find((u) => u.id === members[0])
    const c = createConversation({
      kind,
      name: kind === 'dm' ? `${user.name} and ${other?.name}` : name.trim() || suggested,
      projectId: projectId || undefined,
      memberIds: members,
      topic: kind === 'channel' ? 'Made in Orbit' : undefined,
    })
    onClose()
    nav(`/chat/${c.id}`)
    toast(kind === 'dm' ? `Chat with ${other?.name}` : `${c.name} made`)
  }

  return (
    <Sheet
      title={step === 'people' ? (kind === 'dm' ? 'New chat' : 'New group') : 'Group name'}
      subtitle={step === 'people' ? (members.length ? `${members.length} selected` : undefined) : `${members.length} members`}
      onClose={onClose}
      footer={
        step === 'people' ? (
          <>
            <Button onClick={onClose}>Cancel</Button>
            <Button variant="primary" onClick={start}>{kind === 'dm' ? 'Start' : 'Next'}</Button>
          </>
        ) : (
          <>
            <Button onClick={() => setStep('people')}>Back</Button>
            <Button variant="primary" onClick={finish}>Create group</Button>
          </>
        )
      }
    >
      {step === 'people' ? (
        <div className="flex flex-col gap-4">
          <Segmented value={kind} onChange={(v) => { setKind(v); setMembers([]) }} options={[{ value: 'channel', label: 'Group' }, { value: 'dm', label: 'One person' }]} />
          {members.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {members.map((id) => {
                const u = db.users.find((x) => x.id === id)
                return (
                  <button key={id} onClick={() => toggle(id)} className="flex items-center gap-1.5 rounded-full bg-tint-soft py-1 pl-1 pr-2 text-meta font-semibold text-tint">
                    <Avatar user={u} size={22} /> {u?.name.split(' ')[0]} <X size={12} />
                  </button>
                )
              })}
            </div>
          )}
          <Input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Search people" aria-label="Search people" />
          <div className="max-h-64 overflow-y-auto rounded-control border border-line">
            {shown.map((u) => (
              <button key={u.id} type="button" aria-pressed={members.includes(u.id)} onClick={() => toggle(u.id)} className="flex w-full items-center gap-2.5 border-b border-line px-2.5 py-2 text-left last:border-b-0 hover:bg-subtle">
                <Avatar user={u} size={32} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-label font-semibold">{u.name}</span>
                  <span className="block truncate text-meta text-ink-2">{u.title}{u.unitsLabel ? ` · ${u.unitsLabel}` : ''}</span>
                </span>
                <span className={cn('flex size-[22px] items-center justify-center rounded-full border-2', members.includes(u.id) ? 'border-tint bg-tint text-on-tint' : 'border-line')}>
                  {members.includes(u.id) && <Check size={13} strokeWidth={3} />}
                </span>
              </button>
            ))}
          </div>
          {error && <p className="text-meta font-medium text-bad" role="alert">{error}</p>}
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <Field label="Group name" hint="Everyone will see this name.">
            {(id) => <Input id={id} autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder={suggested} />}
          </Field>
          <Field label="Project">
            {(id) => (
              <Select id={id} value={projectId} onChange={(e) => setProjectId(e.target.value)}>
                <option value="">No project</option>
                {allowed.projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </Select>
            )}
          </Field>
        </div>
      )}
    </Sheet>
  )
}

/* ── Thread ───────────────────────────────────────────────────────── */

function Thread({ convo, scope }: { convo: Conversation; scope: Scope }) {
  const { messages, user, db } = scope
  const markRead = useOrbit((s) => s.markConversationRead)
  const list = useMemo(() => messages.filter((m) => m.conversationId === convo.id).sort((a, b) => Date.parse(a.at) - Date.parse(b.at)), [messages, convo.id])
  const [replyTo, setReplyTo] = useState<Message | null>(null)
  const [params] = useSearchParams()
  const focus = params.get('msg')
  const scroller = useRef<HTMLDivElement>(null)
  const unread = list.filter((m) => !m.readBy.includes(user.id)).length

  // What was new when this thread was opened — the raw material for Catch up
  const [unreadAtOpen] = useState(() => list.filter((m) => !m.readBy.includes(user.id) && !m.system && m.senderId !== user.id))
  const [summary, setSummary] = useState(false)
  const [catchUpDismissed, setCatchUpDismissed] = useState(false)
  const [detailsOpen, setDetailsOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [threadQuery, setThreadQuery] = useState('')
  const [matchIndex, setMatchIndex] = useState(0)
  const searchMatches = useMemo(() => threadQuery.trim() ? list.filter((m) => m.body.toLowerCase().includes(threadQuery.trim().toLowerCase())) : [], [list, threadQuery])
  const selectedMatch = searchMatches[matchIndex]

  useEffect(() => {
    if (unread > 0) markRead(convo.id)
  }, [unread, convo.id, markRead])

  useEffect(() => {
    if (focus) document.getElementById(`msg-${focus}`)?.scrollIntoView({ block: 'center' })
    else if (scroller.current) scroller.current.scrollTop = scroller.current.scrollHeight
  }, [focus, list.length])

  useEffect(() => {
    if (searchOpen && selectedMatch) document.getElementById(`msg-${selectedMatch.id}`)?.scrollIntoView({ block: 'center', behavior: 'smooth' })
  }, [searchOpen, selectedMatch?.id])

  const project = db.projects.find((p) => p.id === convo.projectId)
  const dmOther = convo.kind === 'dm' ? db.users.find((u) => u.id === convo.memberIds.find((m) => m !== user.id)) : undefined

  return (
    <>
      <div className="relative flex min-w-0 flex-1 flex-col bg-canvas">
        <div className="flex items-center gap-1.5 border-b border-line bg-surface px-2 py-1.5 pt-[max(6px,env(safe-area-inset-top))] md:px-5 md:py-2">
          <Link to="/chat" aria-label="Back to chats" className="flex size-10 shrink-0 items-center justify-center rounded-control text-ink md:hidden">
            <ArrowLeft size={21} />
          </Link>
          <button type="button" onClick={() => setDetailsOpen(true)} aria-label={`Details for ${title(convo, user.id, db.users)}`} className="flex min-w-0 flex-1 items-center gap-2.5 rounded-control py-1 text-left hover:bg-hover">
            {dmOther ? <Avatar user={dmOther} size={38} /> : <GroupPhoto conversation={convo} size={38} />}
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[15px] font-semibold leading-5">{title(convo, user.id, db.users)}</span>
              <span className="block truncate text-meta text-ink-2">
                {convo.kind === 'dm' ? dmOther?.title : `${convo.memberIds.length} members`}
                {project ? ` · ${project.shortName}` : ''}
              </span>
            </span>
          </button>
          <IconButton label="Search in chat" onClick={() => setSearchOpen((v) => !v)} className="!size-10 shrink-0 text-ink-2 hover:text-ink"><Search size={18} /></IconButton>
          <button onClick={() => setSummary(true)} className="flex h-8 shrink-0 items-center gap-1.5 rounded-control px-2.5 text-label font-medium text-ink shadow-[0_0_0_1px_var(--color-line-strong)] hover:bg-hover max-md:h-10" aria-label="Show what is new">
            <OrbitMark size={15} />
            <span className="max-md:hidden">What's new</span>
          </button>
        </div>

        {searchOpen && <div className="flex items-center gap-2 border-b border-line bg-surface px-3 py-2 md:px-5">
          <Search size={16} className="shrink-0 text-ink-3" />
          <input autoFocus value={threadQuery} onChange={(e) => { setThreadQuery(e.target.value); setMatchIndex(0) }} placeholder="Search in this chat" aria-label="Search in this chat" className="h-9 min-w-0 flex-1 bg-transparent text-body outline-none placeholder:text-ink-3" />
          {threadQuery && <span className="shrink-0 text-meta text-ink-2 tnum">{searchMatches.length ? `${matchIndex + 1} of ${searchMatches.length}` : 'No results'}</span>}
          <IconButton label="Previous match" disabled={!searchMatches.length} onClick={() => setMatchIndex((i) => (i - 1 + searchMatches.length) % searchMatches.length)} className="!size-8"><ChevronUp size={17} /></IconButton>
          <IconButton label="Next match" disabled={!searchMatches.length} onClick={() => setMatchIndex((i) => (i + 1) % searchMatches.length)} className="!size-8"><ChevronDown size={17} /></IconButton>
          <IconButton label="Close chat search" onClick={() => { setSearchOpen(false); setThreadQuery('') }} className="!size-8"><X size={17} /></IconButton>
        </div>}

        {unreadAtOpen.length >= 3 && !catchUpDismissed && (
          <div className="pointer-events-none absolute inset-x-0 top-[60px] z-10 flex justify-center pt-2">
            <button
              onClick={() => setSummary(true)}
              className="pointer-events-auto flex animate-pop items-center gap-2 rounded-full bg-raised py-1.5 pl-2.5 pr-3.5 text-label font-medium text-ink shadow-float transition-all active:scale-95"
            >
              <OrbitMark size={15} /> Orbit can catch you up · {unreadAtOpen.length} new
            </button>
          </div>
        )}

        <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto px-3 py-3 md:px-6">
          {list.length === 0 && <Empty text="No messages yet. Say hello." illustration={dmOther ? <Avatar user={dmOther} size={72} /> : <GroupPhoto conversation={convo} size={72} />} />}
          {list.map((m, i) => {
            const prev = list[i - 1]
            const next = list[i + 1]
            const newDay = !prev || toISTDate(prev.at) !== toISTDate(m.at)
            const firstOfGroup = newDay || !prev || prev.senderId !== m.senderId || !!prev.system || !!m.system
            const lastOfGroup = !next || next.senderId !== m.senderId || !!next.system || toISTDate(next.at) !== toISTDate(m.at)
            return (
              <div key={m.id}>
                {newDay && (
                  <div className="my-3 flex justify-center">
                    <span className="rounded-full bg-canvas px-3 py-0.5 text-micro font-medium text-ink-3 shadow-[0_0_0_1px_var(--color-line)]">{chatDay(m.at)}</span>
                  </div>
                )}
                {unreadAtOpen[0]?.id === m.id && <div className="my-3 flex items-center gap-3 text-meta font-semibold text-tint"><span className="h-px flex-1 bg-tint-line" />Unread messages<span className="h-px flex-1 bg-tint-line" /></div>}
                <Bubble message={m} convo={convo} all={list} scope={scope} firstOfGroup={firstOfGroup} lastOfGroup={lastOfGroup} highlighted={focus === m.id || selectedMatch?.id === m.id} onReply={() => setReplyTo(m)} />
              </div>
            )
          })}
        </div>

        <Composer convo={convo} scope={scope} replyTo={replyTo} onClearReply={() => setReplyTo(null)} />
      </div>
      {detailsOpen && <ChatDetails convo={convo} scope={scope} list={list} onClose={() => setDetailsOpen(false)} />}
      {summary && (
        <ChatSummary
          convo={convo}
          scope={scope}
          list={list}
          unreadAtOpen={unreadAtOpen}
          onClose={() => {
            setSummary(false)
            setCatchUpDismissed(true)
          }}
        />
      )}
    </>
  )
}

/* ── Catch up: a local digest of what you missed ──────────────────── */

function ChatSummary({ convo, scope, list, unreadAtOpen, onClose }: { convo: Conversation; scope: Scope; list: Message[]; unreadAtOpen: Message[]; onClose: () => void }) {
  const { db, user, allowed } = scope
  const { open } = useRecord()
  const dayAgo = Date.now() - 24 * 3600_000
  const source = unreadAtOpen.length > 0 ? unreadAtOpen : list.filter((m) => !m.system && m.senderId !== user.id && Date.parse(m.at) >= dayAgo)
  const sinceLabel = unreadAtOpen.length > 0 ? 'since you last opened this chat' : 'in the last day'

  const bySender = new Map<ID, Message[]>()
  source.forEach((m) => bySender.set(m.senderId, [...(bySender.get(m.senderId) ?? []), m]))
  const senders = [...bySender.entries()].sort((a, b) => b[1].length - a[1].length).slice(0, 6)
  const mentionsMe = source.filter((m) => m.mentions.includes(user.id))
  const photos = source.reduce((s, m) => s + m.attachments.filter((a) => a.thumb).length, 0)
  const records = source
    .flatMap((m) => m.links)
    .filter((l, i, arr) => arr.findIndex((x) => x.kind === l.kind && x.id === l.id) === i)
    .map((l) => ({ l, s: summarise(allowed, db, l) }))
    .filter((x) => x.s)
    .slice(0, 6)

  const gist = (msgs: Message[]) => {
    const best = [...msgs].sort((a, b) => b.body.length - a.body.length)[0]
    const text = best.body.replace(/\s+/g, ' ').trim()
    return text.length > 110 ? `${text.slice(0, 107).trim()}…` : text
  }

  return (
    <Sheet title="What's new" subtitle={`${source.length} ${source.length === 1 ? 'message' : 'messages'} ${sinceLabel}`} onClose={onClose} footer={<Button variant="primary" onClick={onClose}>Done</Button>}>
      {source.length === 0 ? (
        <Empty text="Nothing new." className="py-8" />
      ) : (
        <div className="flex flex-col gap-4">
          <OrbitByline note="Made on this phone from the messages" />
          {mentionsMe.length > 0 && (
            <div className="rounded-control bg-accent-soft p-3">
              <p className="text-meta font-semibold text-accent">Someone named you</p>
              {mentionsMe.map((m) => (
                <p key={m.id} className="mt-1 text-label text-ink">
                  <span className={cn('font-semibold', nameTone(db.users.find((u) => u.id === m.senderId)?.name))}>{db.users.find((u) => u.id === m.senderId)?.name.split(' ')[0]}:</span>{' '}
                  {m.body}
                </p>
              ))}
            </div>
          )}
          <div className="flex flex-col gap-2.5">
            {senders.map(([id, msgs]) => {
              const sender = db.users.find((u) => u.id === id)
              return (
                <div key={id} className="flex items-start gap-2.5">
                  <Avatar user={sender} size={28} />
                  <p className="min-w-0 flex-1 text-label leading-5">
                    <span className={cn('font-semibold', nameTone(sender?.name))}>{sender?.name.split(' ')[0]}</span>
                    {msgs.length > 1 && <span className="text-ink-3"> · {msgs.length} messages</span>}
                    <span className="block text-ink-2">{gist(msgs)}</span>
                  </p>
                </div>
              )
            })}
          </div>
          {photos > 0 && <p className="text-meta font-medium text-ink-2">{photos} {photos === 1 ? 'photo was' : 'photos were'} sent.</p>}
          {records.length > 0 && (
            <div>
              <p className="mb-1.5 text-meta font-semibold text-ink-2">Linked items</p>
              <div className="flex flex-wrap gap-1.5">
                {records.map(({ l, s }) => (
                  <button
                    key={`${l.kind}-${l.id}`}
                    onClick={() => {
                      onClose()
                      open(l)
                    }}
                    className="rounded-full bg-tint-soft px-2.5 py-1 text-meta font-semibold text-tint"
                  >
                    {s!.code === 'Package' || s!.code === 'Doc' ? s!.title : s!.code}
                  </button>
                ))}
              </div>
            </div>
          )}
          <p className="text-micro text-ink-3">Made from the messages in {convo.kind === 'dm' ? 'this chat' : title(convo, user.id, db.users)}. This is a sample. No AI is connected.</p>
        </div>
      )}
    </Sheet>
  )
}

function renderBody(body: string, users: User[]) {
  const names = users.map((u) => `@${u.name}`).sort((a, b) => b.length - a.length)
  if (!body.includes('@')) return body
  const re = new RegExp(`(${names.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`, 'g')
  return body.split(re).map((part, i) => (names.includes(part) ? <span key={i} className="font-semibold text-tint">{part}</span> : part))
}

/* ── Message bubble ───────────────────────────────────────────────── */

function Bubble({
  message: m, convo, all, scope, firstOfGroup, lastOfGroup, highlighted, onReply,
}: {
  message: Message
  convo: Conversation
  all: Message[]
  scope: Scope
  firstOfGroup: boolean
  lastOfGroup: boolean
  highlighted: boolean
  onReply: () => void
}) {
  const { db, user, allowed } = scope
  const { open } = useRecord()
  const [sheet, setSheet] = useState(false)
  const [workMenu, setWorkMenu] = useState(false)
  const [linkPicker, setLinkPicker] = useState(false)
  const send = useOrbit((s) => s.sendMessage)
  const press = useRef<ReturnType<typeof setTimeout>>(undefined)
  const sender = db.users.find((u) => u.id === m.senderId)
  const parent = m.replyToId ? all.find((x) => x.id === m.replyToId) : undefined
  const parentSender = db.users.find((u) => u.id === parent?.senderId)
  const inMembers = db.users.filter((u) => convo.memberIds.includes(u.id))
  const mine = m.senderId === user.id

  if (m.system) {
    return (
      <div id={`msg-${m.id}`} className="my-2 flex justify-center px-4">
        <span className="max-w-[90%] rounded-full bg-surface/80 px-3 py-1 text-center text-micro font-medium text-ink-2 shadow-card backdrop-blur">
          <span className="font-semibold text-ink">{sender?.name}</span> {m.body}
          {m.links.map((l) => (
            <button key={l.id} onClick={() => open(l)} className="ml-1 font-semibold text-tint">Open</button>
          ))}
        </span>
      </div>
    )
  }

  const canCreateWork = can(user, 'task.create') || can(user, 'issue.create') || can(user, 'mr.create') || can(user, 'rfi.create')
  const readers = m.readBy.filter((id) => id !== user.id).length
  const photos = m.attachments.filter((a) => a.thumb)
  const files = m.attachments.filter((a) => !a.thumb)

  const startPress = (e: ReactPointerEvent) => {
    if (e.pointerType !== 'touch') return
    press.current = setTimeout(() => setSheet(true), 420)
  }
  const cancelPress = () => clearTimeout(press.current)

  return (
    <div id={`msg-${m.id}`} className={cn('group flex', mine ? 'justify-end' : 'justify-start', firstOfGroup ? 'mt-2' : 'mt-[3px]')}>
      {/* Desktop affordance: chevron appears on hover */}
      {mine && (
        <button
          aria-label="Message actions"
          onClick={() => setSheet(true)}
          className="mr-1 hidden self-center rounded-full p-1.5 text-ink-3 opacity-0 transition-opacity hover:bg-surface hover:text-ink group-hover:opacity-100 md:block"
        >
          <ChevronDown size={15} />
        </button>
      )}
      <div
        onPointerDown={startPress}
        onPointerUp={cancelPress}
        onPointerMove={cancelPress}
        onPointerCancel={cancelPress}
        onContextMenu={(e) => {
          e.preventDefault()
          setSheet(true)
        }}
        onClick={(e) => {
          if (!window.getSelection()?.toString() && !(e.target as HTMLElement).closest('button, a')) setSheet(true)
        }}
        className={cn(
          'relative max-w-[76%] rounded-[11px] px-2.5 py-1.5 md:max-w-[65%]',
          mine ? 'bg-bubble-out' : 'bg-bubble-in shadow-[0_0_0_1px_var(--color-line)]',
          lastOfGroup && (mine ? 'rounded-br-[4px]' : 'rounded-bl-[4px]'),
          highlighted && 'ring-2 ring-tint',
        )}
      >
        {!mine && firstOfGroup && convo.kind !== 'dm' && (
          <p className={cn('pt-0.5 text-meta font-semibold', nameTone(sender?.name))}>{sender?.name}</p>
        )}
        {parent && (
          <a href={`#msg-${parent.id}`} className="mt-1 block overflow-hidden rounded-[8px] border-l-[3px] border-tint bg-ink/[0.045] px-2 py-1">
            <span className={cn('block truncate text-meta font-semibold', nameTone(parentSender?.name))}>{parentSender?.id === user.id ? 'You' : parentSender?.name}</span>
            <span className="block truncate text-meta text-ink-2">{parent.body}</span>
          </a>
        )}
        {photos.length > 0 && (
          <div className={cn('mt-1 grid gap-1', photos.length === 1 ? 'grid-cols-1' : 'grid-cols-2')}>
            {photos.map((a) => (
              <img key={a.id} src={a.thumb} alt={a.name} className="max-h-56 w-full rounded-[10px] object-cover" />
            ))}
          </div>
        )}
        {m.body && (m.body !== 'Shared a file' || !m.attachments.length) && (
          <p className="whitespace-pre-wrap break-words pt-0.5 text-body">{renderBody(m.body, inMembers)}</p>
        )}
        {files.length > 0 && (
          <div className="mt-1.5 flex flex-col gap-1.5">
            {files.map((a) => (
              <button
                key={a.id}
                onClick={(e) => {
                  e.stopPropagation()
                  if (a.docId && allowed.documents.some((d) => d.id === a.docId)) open({ kind: 'document', id: a.docId })
                  else {
                    downloadText(`${a.name}.txt`, `${a.name}\nSample file from Orbit chat.`)
                    toast('File saved')
                  }
                }}
                className="flex max-w-full items-center gap-2 rounded-[10px] bg-ink/[0.045] px-2.5 py-2 text-left text-meta hover:bg-ink/[0.08]"
              >
                <span className="flex size-8 shrink-0 items-center justify-center rounded-[8px] bg-surface text-ink-2 shadow-[0_0_0_1px_var(--color-line)]"><FileText size={14} /></span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{a.name}</span>
                  <span className="text-ink-3">{fileSize(a.size)}</span>
                </span>
              </button>
            ))}
          </div>
        )}
        {m.links.length > 0 && (
          <div className="mt-1.5 flex flex-wrap gap-1.5 pb-0.5">
            {m.links.map((l) => {
              const s = summarise(allowed, db, l)
              if (!s) return null
              return (
                <button
                  key={`${l.kind}-${l.id}`}
                  onClick={(e) => {
                    e.stopPropagation()
                    open(l)
                  }}
                  className="block w-full max-w-full rounded-control bg-tint-soft px-2.5 py-2 text-left hover:bg-tint-soft/70"
                >
                  <span className="block truncate text-micro font-semibold text-tint">{s.kindLabel} · {s.code === 'Package' || s.code === 'Doc' ? s.kindLabel : s.code}</span>
                  <span className="block truncate text-label font-medium text-ink">{s.title}</span>
                </button>
              )
            })}
          </div>
        )}
        {/* time + ticks, WhatsApp corner */}
        <span className="float-right ml-2 mt-1 flex translate-y-[2px] items-center gap-1 pb-0.5">
          <span className="text-[10px] leading-3 tnum text-ink-3">{chatTime(m.at)}</span>
          {mine && (readers > 0 ? <CheckCheck size={14} className="text-tint" /> : <Check size={14} className="text-ink-3" />)}
        </span>
      </div>
      {!mine && (
        <button
          aria-label="Message actions"
          onClick={() => setSheet(true)}
          className="ml-1 hidden self-center rounded-full p-1.5 text-ink-3 opacity-0 transition-opacity hover:bg-surface hover:text-ink group-hover:opacity-100 md:block"
        >
          <ChevronDown size={15} />
        </button>
      )}
      {sheet && (
        <ActionSheet
          title={`${sender?.id === user.id ? 'You' : sender?.name} · ${chatTime(m.at)}`}
          onClose={() => setSheet(false)}
          actions={[
            { label: 'Reply', onClick: onReply },
            { label: 'Link existing work', icon: <Link2 size={17} />, onClick: () => setLinkPicker(true) },
            ...(canCreateWork ? [{ label: 'Create work from this message', icon: <ListChecks size={17} />, onClick: () => setWorkMenu(true) }] : []),
          ]}
        />
      )}
      {workMenu && <ChatWorkMenu convo={convo} scope={scope} sourceMessage={m} onClose={() => setWorkMenu(false)} onLinkExisting={() => { setWorkMenu(false); setLinkPicker(true) }} />}
      {linkPicker && <LinkedWorkPicker convo={convo} scope={scope} onClose={() => setLinkPicker(false)} onPick={(ref) => {
        send({ conversationId: convo.id, body: 'Shared work', replyToId: m.id, links: [ref] })
        setLinkPicker(false)
      }} />}
    </div>
  )
}

type ChatWorkKind = 'task' | 'issue' | 'material_request' | 'rfi'

function ChatWorkMenu({ convo, scope, sourceMessage, onClose, onLinkExisting }: { convo: Conversation; scope: Scope; sourceMessage?: Message; onClose: () => void; onLinkExisting: () => void }) {
  const { allowed, user } = scope
  const [projectId, setProjectId] = useState(convo.projectId ?? (allowed.projects.length === 1 ? allowed.projects[0].id : ''))
  const siteStore = user.role === 'site_engineer' && scope.db.boq.some((item) => item.projectId === projectId)
  const allActions: { kind: ChatWorkKind; title: string; detail: string; icon: typeof ListChecks }[] = [
    { kind: 'task', title: 'Give a task', detail: 'Assign an owner and a due date', icon: ListChecks },
    { kind: 'issue', title: 'Report a problem', detail: 'Record what needs fixing', icon: ShieldAlert },
    { kind: 'material_request', title: siteStore ? 'Ask site store' : 'Request material', detail: siteStore ? 'Choose material, quantity, and need date' : 'Quantity, need date, and approval', icon: Package },
    { kind: 'rfi', title: 'Ask a design question', detail: 'Send a question for an answer', icon: FileQuestion },
  ]
  const actions = allActions.filter(({ kind }) => can(user, kind === 'task' ? 'task.create' : kind === 'issue' ? 'issue.create' : kind === 'rfi' ? 'rfi.create' : 'mr.create'))

  const create = (kind: ChatWorkKind) => {
    if (!projectId) return
    const text = sourceMessage?.body === 'Shared a file' || sourceMessage?.body === 'Shared work' ? '' : sourceMessage?.body ?? ''
    const source = { conversationId: convo.id, ...(sourceMessage ? { messageId: sourceMessage.id } : {}) }
    const base = { projectId, source }
    const prefill = kind === 'task' ? { ...base, title: text, related: sourceMessage?.links ?? [], suggestedPeople: sourceMessage ? [sourceMessage.senderId, ...convo.memberIds] : convo.memberIds }
      : kind === 'issue' ? { ...base, title: text }
      : kind === 'rfi' ? { ...base, subject: text }
      : { ...base, reason: text, ...(/\bsand\b/i.test(text) ? { material: 'Sand' } : /\bcement\b/i.test(text) ? { material: 'Cement' } : /\bsteel\b|\brebar\b/i.test(text) ? { material: 'Steel' } : {}) }
    if (kind === 'material_request' && siteStore) {
      const item = scope.db.boq.find((b) => b.projectId === projectId && text.toLowerCase().includes(b.name.toLowerCase()))
      onClose()
      openStoreForm({ kind: 'request', projectId, itemId: item?.id, note: text, source })
      return
    }
    onClose()
    openForm({ kind, prefill })
  }

  return <Sheet title={sourceMessage ? 'Create from message' : 'Work in this chat'} subtitle={sourceMessage ? 'The message will be linked to the new record.' : actions.length ? 'Create trackable work or share an existing record.' : 'Share an existing record with this chat.'} onClose={onClose}>
    <div className="space-y-1">
      <button type="button" onClick={onLinkExisting} className="flex min-h-14 w-full items-center gap-3 rounded-control px-2 text-left hover:bg-hover focus-visible:outline-2 focus-visible:outline-tint">
        <Link2 size={19} className="shrink-0 text-tint" />
        <span className="min-w-0"><span className="block text-label font-semibold">Link existing work</span><span className="block text-meta text-ink-2">Add a task, request, or other record</span></span>
      </button>
      {actions.length > 0 && <div className="border-t border-line pt-3">
        {!convo.projectId && allowed.projects.length > 1 && <Field label="Project for new work" hint="Choose a project before creating work.">
          {(id) => <Select id={id} value={projectId} onChange={(e) => setProjectId(e.target.value)}><option value="">Choose a project</option>{allowed.projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select>}
        </Field>}
        <p className="px-2 pb-1 pt-3 text-meta font-semibold text-ink-2">Create new</p>
        {actions.map(({ kind, title, detail, icon: Icon }) => <button key={kind} type="button" disabled={!projectId} onClick={() => create(kind)} className="flex min-h-14 w-full items-center gap-3 rounded-control px-2 text-left hover:bg-hover focus-visible:outline-2 focus-visible:outline-tint disabled:cursor-not-allowed disabled:opacity-45">
          <Icon size={19} className="shrink-0 text-ink-2" />
          <span className="min-w-0"><span className="block text-label font-semibold">{title}</span><span className="block text-meta text-ink-2">{detail}</span></span>
        </button>)}
      </div>}
      {!sourceMessage && actions.length > 0 && <p className="px-2 pt-2 text-meta text-ink-2">To start with a message, tap it and choose “Create work.”</p>}
    </div>
  </Sheet>
}

interface LinkableWork { ref: RecordRef; summary: RecordSummary; at: string }

function LinkedWorkPicker({ convo, scope, onClose, onPick }: { convo: Conversation; scope: Scope; onClose: () => void; onPick: (ref: RecordRef) => void }) {
  const { allowed, db } = scope
  const [query, setQuery] = useState('')
  const work = useMemo(() => {
    const entries: { ref: RecordRef; at: string }[] = [
      ...allowed.tasks.map((r) => ({ ref: { kind: 'task' as const, id: r.id }, at: r.createdAt })),
      ...allowed.issues.map((r) => ({ ref: { kind: 'issue' as const, id: r.id }, at: r.createdAt })),
      ...allowed.rfis.map((r) => ({ ref: { kind: 'rfi' as const, id: r.id }, at: r.createdAt })),
      ...allowed.materialRequests.map((r) => ({ ref: { kind: 'material_request' as const, id: r.id }, at: r.createdAt })),
      ...allowed.purchaseOrders.map((r) => ({ ref: { kind: 'purchase_order' as const, id: r.id }, at: r.createdAt })),
      ...allowed.deliveries.map((r) => ({ ref: { kind: 'delivery' as const, id: r.id }, at: r.loggedAt ?? '' })),
      ...allowed.approvals.map((r) => ({ ref: { kind: 'approval' as const, id: r.id }, at: r.createdAt })),
      ...allowed.inspections.map((r) => ({ ref: { kind: 'inspection' as const, id: r.id }, at: r.decidedAt ?? r.requestedAt })),
      ...allowed.storeRequests.map((r) => ({ ref: { kind: 'store_request' as const, id: r.id }, at: r.requestedAt })),
      ...allowed.workPackages.map((r) => ({ ref: { kind: 'work_package' as const, id: r.id }, at: '' })),
    ]
    return entries.flatMap(({ ref, at }): LinkableWork[] => {
      const summary = summarise(allowed, db, ref)
      return summary && (!convo.projectId || summary.projectId === convo.projectId) ? [{ ref, summary, at }] : []
    }).sort((a, b) => b.at.localeCompare(a.at))
  }, [allowed, db, convo.projectId])
  const term = query.trim().toLowerCase()
  const matches = work.filter(({ summary }) => `${summary.kindLabel} ${summary.code} ${summary.title} ${db.projects.find((p) => p.id === summary.projectId)?.name ?? ''}`.toLowerCase().includes(term))
  const shown = matches.slice(0, term ? 30 : 8)

  return <Sheet title="Link work" subtitle="Choose a record to share in this conversation." onClose={onClose}>
    <div className="relative mb-3">
      <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-3" />
      <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search name or code" aria-label="Search work" className="pl-9" />
    </div>
    {shown.length > 0 ? <div className="divide-y divide-line">
      {shown.map(({ ref, summary }) => <button key={`${ref.kind}-${ref.id}`} type="button" onClick={() => onPick(ref)} className="block min-h-14 w-full px-1 py-2.5 text-left hover:bg-hover focus-visible:outline-2 focus-visible:outline-tint">
        <span className="flex items-baseline justify-between gap-2 text-meta"><span className="font-semibold text-tint">{summary.kindLabel} · {summary.code}</span>{!convo.projectId && <span className="shrink-0 text-ink-3">{db.projects.find((p) => p.id === summary.projectId)?.shortName}</span>}</span>
        <span className="mt-0.5 block truncate text-label text-ink">{summary.title}</span>
      </button>)}
    </div> : <p className="py-8 text-center text-label text-ink-2">{term ? 'No matching work. Try a name or code.' : 'No work is available to link in this chat.'}</p>}
  </Sheet>
}

/* ── Composer ─────────────────────────────────────────────────────── */

function Composer({ convo, scope, replyTo, onClearReply }: { convo: Conversation; scope: Scope; replyTo: Message | null; onClearReply: () => void }) {
  const { db } = scope
  const canCreateWork = can(scope.user, 'task.create') || can(scope.user, 'issue.create') || can(scope.user, 'mr.create') || can(scope.user, 'rfi.create')
  const send = useOrbit((s) => s.sendMessage)
  const [body, setBody] = useState('')
  const [attachments, setAttachments] = useState<Attachment[]>([])
  const [links, setLinks] = useState<RecordRef[]>([])
  const [attach, setAttach] = useState(false)
  const [workMenu, setWorkMenu] = useState(false)
  const [linkPicker, setLinkPicker] = useState(false)
  const [mention, setMention] = useState<string | null>(null)
  const area = useRef<HTMLTextAreaElement>(null)
  const file = useRef<HTMLInputElement>(null)
  const photo = useRef<HTMLInputElement>(null)
  const members = db.users.filter((u) => convo.memberIds.includes(u.id) && u.id !== scope.user.id)
  const matches = mention !== null ? members.filter((u) => u.name.toLowerCase().includes(mention.toLowerCase())).slice(0, 6) : []
  const replySender = db.users.find((u) => u.id === replyTo?.senderId)

  useEffect(() => {
    if (replyTo) area.current?.focus()
  }, [replyTo])

  const onChange = (value: string) => {
    setBody(value)
    const caret = area.current?.selectionStart ?? value.length
    const m = value.slice(0, caret).match(/(?:^|\s)@([\w ]{0,24})$/)
    setMention(m ? m[1] : null)
  }

  const insertMention = (u: User) => {
    const caret = area.current?.selectionStart ?? body.length
    const before = body.slice(0, caret).replace(/@[\w ]*$/, `@${u.name} `)
    setBody(before + body.slice(caret))
    setMention(null)
    area.current?.focus()
  }

  const submit = () => {
    if (!body.trim() && !attachments.length && !links.length) return
    send({ conversationId: convo.id, body: body.trim() || (links.length ? 'Shared work' : 'Shared a file'), replyToId: replyTo?.id, attachments, links })
    setBody('')
    setAttachments([])
    setLinks([])
    setMention(null)
    onClearReply()
    if (area.current) area.current.style.height = 'auto'
  }

  const onKeyDown = (e: ReactKeyboardEvent<HTMLTextAreaElement>) => {
    if (matches.length && (e.key === 'Enter' || e.key === 'Tab')) {
      e.preventDefault()
      insertMention(matches[0])
      return
    }
    if (e.key === 'Escape') setMention(null)
    if (e.key === 'Enter' && !e.shiftKey && !window.matchMedia('(pointer: coarse)').matches) {
      e.preventDefault()
      submit()
    }
  }

  const addPhotos = async (files: File[]) => {
    const withThumbs = await Promise.all(
      files.slice(0, 6).map(async (f, i) => ({ id: `att-${Date.now()}-${i}`, name: f.name, size: f.size, thumb: await makeThumb(f) })),
    )
    setAttachments((x) => [...x, ...withThumbs])
  }

  return (
    <div className="relative border-t border-line bg-subtle/50 px-2.5 py-2 pb-[max(10px,env(safe-area-inset-bottom))] md:px-4">
      {matches.length > 0 && (
        <div className="absolute inset-x-3 bottom-full mb-1 overflow-hidden rounded-menu bg-surface shadow-float md:inset-x-5" role="listbox" aria-label="Name a person">
          {matches.map((u) => (
            <button key={u.id} role="option" aria-selected="false" type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => insertMention(u)} className="flex w-full items-center gap-2.5 px-3 py-2 text-left hover:bg-subtle">
              <Avatar user={u} size={24} />
              <span className="text-label font-semibold">{u.name}</span>
              <span className="truncate text-meta text-ink-2">{u.title}</span>
            </button>
          ))}
        </div>
      )}
      {replyTo && (
        <div className="mb-1.5 flex items-center gap-2 rounded-[12px] border-l-[3px] border-tint bg-surface px-2.5 py-1.5 text-meta shadow-card">
          <span className="min-w-0 flex-1 truncate text-ink-2">
            Replying to <span className={cn('font-semibold', nameTone(replySender?.name))}>{replySender?.name}</span>: {replyTo.body}
          </span>
          <button aria-label="Cancel reply" onClick={onClearReply} className="text-ink-3 hover:text-ink"><X size={14} /></button>
        </div>
      )}
      {attachments.length > 0 && (
        <div className="mb-1.5 flex flex-wrap gap-1.5">
          {attachments.map((a) =>
            a.thumb ? (
              <span key={a.id} className="relative">
                <img src={a.thumb} alt={a.name} className="size-14 rounded-[10px] border border-line object-cover" />
                <button aria-label={`Remove ${a.name}`} onClick={() => setAttachments((x) => x.filter((y) => y.id !== a.id))} className="absolute -right-1.5 -top-1.5 flex size-5 items-center justify-center rounded-full bg-inverse text-on-inverse"><X size={11} /></button>
              </span>
            ) : (
              <span key={a.id} className="flex max-w-full items-center gap-1.5 rounded-full bg-surface px-2.5 py-1 text-meta shadow-card">
                <span className="truncate font-medium">{a.name}</span>
                <button aria-label={`Remove ${a.name}`} onClick={() => setAttachments((x) => x.filter((y) => y.id !== a.id))} className="text-ink-3 hover:text-ink"><X size={12} /></button>
              </span>
            ),
          )}
        </div>
      )}
      {links.length > 0 && <div className="mb-1.5 flex flex-wrap gap-1.5">
        {links.map((ref) => {
          const summary = summarise(scope.allowed, db, ref)
          if (!summary) return null
          return <span key={`${ref.kind}-${ref.id}`} className="inline-flex max-w-full items-center gap-2 rounded-control bg-tint-soft px-2.5 py-1.5 text-meta text-tint">
            <span className="min-w-0 truncate font-semibold">{summary.kindLabel} · {summary.code}</span>
            <button type="button" aria-label={`Remove ${summary.kindLabel} ${summary.code}`} onClick={() => setLinks((x) => x.filter((item) => item.kind !== ref.kind || item.id !== ref.id))} className="shrink-0 hover:text-ink"><X size={13} /></button>
          </span>
        })}
      </div>}
      <div className="flex items-end gap-1.5">
        <input
          ref={file}
          type="file"
          multiple
          hidden
          onChange={(e) => {
            const files = Array.from(e.target.files ?? [])
            setAttachments((x) => [...x, ...files.map((f, i) => ({ id: `att-${Date.now()}-${i}`, name: f.name, size: f.size }))])
            e.target.value = ''
          }}
        />
        <input
          ref={photo}
          type="file"
          accept="image/*"
          multiple
          hidden
          onChange={(e) => {
            void addPhotos(Array.from(e.target.files ?? []))
            e.target.value = ''
          }}
        />
        <div className="flex min-w-0 flex-1 items-end rounded-[14px] bg-surface p-1 shadow-[0_0_0_1px_var(--color-line-strong)] transition-shadow focus-within:shadow-[0_0_0_1px_var(--color-tint),0_0_0_4px_var(--color-tint-soft)]">
          <IconButton label="Add" onClick={() => setAttach(true)} className="shrink-0 !size-9 max-md:!size-9 text-ink-2">
            <Plus size={20} />
          </IconButton>
          <textarea
            ref={area}
            rows={1}
            value={body}
            onChange={(e) => {
              onChange(e.target.value)
              e.target.style.height = 'auto'
              e.target.style.height = `${Math.min(e.target.scrollHeight, 120)}px`
            }}
            onKeyDown={onKeyDown}
            placeholder={convo.kind === 'dm' ? 'Message' : 'Message · @ to mention'}
            aria-label="Message"
            className="max-h-[120px] min-h-9 min-w-0 flex-1 resize-none bg-transparent py-[7px] pl-3 text-body outline-none placeholder:text-ink-3 focus:outline-none"
          />
        </div>
        <button type="button" onClick={() => canCreateWork ? setWorkMenu(true) : setLinkPicker(true)} className="flex h-11 shrink-0 items-center gap-1 rounded-control bg-surface px-2.5 text-label font-semibold text-tint shadow-[inset_0_0_0_1px_var(--color-line-strong)] hover:bg-tint-soft focus-visible:outline-2 focus-visible:outline-tint" aria-label={canCreateWork ? 'Work in this chat' : 'Link work to this chat'}>
          {canCreateWork ? <ListChecks size={17} /> : <Link2 size={17} />}<span className="max-[360px]:hidden">{canCreateWork ? 'Work' : 'Link'}</span>
        </button>
        {attach && (
          <ActionSheet
            title="Attach to message"
            onClose={() => setAttach(false)}
            actions={[
              {
                label: 'Photos',
                icon: <ImagePlus size={17} />,
                onClick: async () => {
                  if (isNativePlatform()) {
                    const p = await pickNativePhoto('photos')
                    if (p) setAttachments((x) => [...x, { id: p.id, name: p.name, size: p.size, thumb: p.thumb }])
                    return
                  }
                  photo.current?.click()
                },
              },
              { label: 'Document', icon: <FileText size={17} />, onClick: () => file.current?.click() },
            ]}
          />
        )}
        {body.trim() || attachments.length || links.length ? (
          <button onClick={submit} aria-label="Send message" className="flex size-11 shrink-0 items-center justify-center rounded-[12px] bg-tint text-on-tint transition-all hover:bg-tint-press active:scale-95">
            <Send size={18} className="-ml-0.5 mt-0.5" />
          </button>
        ) : (
          <IconButton
            label="Send photo"
            onClick={async () => {
              if (isNativePlatform()) {
                const p = await pickNativePhoto('prompt')
                if (p) setAttachments((x) => [...x, { id: p.id, name: p.name, size: p.size, thumb: p.thumb }])
                return
              }
              photo.current?.click()
            }}
            className="!size-11 shrink-0 bg-surface text-ink-2 shadow-[inset_0_0_0_1px_var(--color-line-strong)] hover:text-ink"
          >
            <Camera size={19} />
          </IconButton>
        )}
      </div>
      {workMenu && <ChatWorkMenu convo={convo} scope={scope} onClose={() => setWorkMenu(false)} onLinkExisting={() => { setWorkMenu(false); setLinkPicker(true) }} />}
      {linkPicker && <LinkedWorkPicker convo={convo} scope={scope} onClose={() => setLinkPicker(false)} onPick={(ref) => {
        setLinks((current) => current.some((item) => item.kind === ref.kind && item.id === ref.id) ? current : [...current, ref])
        setLinkPicker(false)
        area.current?.focus()
      }} />}
    </div>
  )
}

/* ── Chat details ──────────────────────────────────────────────────── */

function ChatDetails({ convo, scope, list, onClose }: { convo: Conversation; scope: Scope; list: Message[]; onClose: () => void }) {
  const { db, allowed, user } = scope
  const { open } = useRecord()
  const project = allowed.projects.find((p) => p.id === convo.projectId)
  const dmOther = convo.kind === 'dm' ? db.users.find((u) => u.id === convo.memberIds.find((id) => id !== user.id)) : undefined
  const linked = useMemo(() => {
    const seen = new Set<string>()
    return list
      .flatMap((m) => m.links)
      .reverse()
      .filter((l) => {
        const k = `${l.kind}:${l.id}`
        if (seen.has(k)) return false
        seen.add(k)
        return !!summarise(allowed, db, l)
      })
      .slice(0, 8)
  }, [list, allowed, db])
  const members = db.users.filter((u) => convo.memberIds.includes(u.id))
  const photos = list.flatMap((m) => m.attachments.filter((a) => a.thumb).map((a) => ({ attachment: a, messageId: m.id }))).reverse().slice(0, 9)

  return (
    <Drawer onClose={onClose} label="Chat details">
      <div className="flex shrink-0 items-center justify-between border-b border-line px-4 py-3">
        <h2 className="text-[16px] font-semibold">Chat details</h2>
        <IconButton label="Close details" onClick={onClose}><X size={19} /></IconButton>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto pb-8">
        <div className="flex flex-col items-center border-b border-line px-5 py-6 text-center">
          {dmOther ? <Avatar user={dmOther} size={72} /> : <GroupPhoto conversation={convo} size={72} />}
          <h3 className="mt-3 max-w-full break-words text-title font-semibold">{title(convo, user.id, db.users)}</h3>
          <p className="mt-1 text-label text-ink-2">{convo.kind === 'dm' ? dmOther?.title : `${members.length} members`}</p>
          {convo.topic && <p className="mt-3 max-w-sm text-label text-ink-2">{convo.topic}</p>}
        </div>

        {project && <div className="border-b border-line px-5 py-4">
          <h4 className="mb-3 text-meta font-semibold text-ink-2">Project</h4>
          <Link to={`/projects/${project.id}`} onClick={onClose} className="flex items-center gap-3 rounded-control py-1 hover:bg-hover">
            <img src={projectImage(project.id)} alt="" className="size-11 shrink-0 rounded-[11px] object-cover" style={{ objectPosition: projectImagePosition(project.id) }} />
            <span className="min-w-0 flex-1"><span className="block truncate text-label font-semibold">{project.name}</span><span className="block truncate text-meta text-ink-2">{project.stage}</span></span>
            <ChevronDown size={16} className="-rotate-90 text-ink-3" />
          </Link>
        </div>}

        {photos.length > 0 && <div className="border-b border-line px-5 py-4">
          <h4 className="mb-3 text-meta font-semibold text-ink-2">Photos · {photos.length}</h4>
          <div className="grid grid-cols-3 gap-1.5">
            {photos.map(({ attachment, messageId }) => <Link key={attachment.id} to={`/chat/${convo.id}?msg=${messageId}`} onClick={onClose} aria-label={`Show ${attachment.name} in chat`}><img src={attachment.thumb} alt="" className="aspect-square w-full rounded-[8px] object-cover" /></Link>)}
          </div>
        </div>}

        {linked.length > 0 && <div className="border-b border-line px-5 py-4">
          <h4 className="mb-2 text-meta font-semibold text-ink-2">Linked work</h4>
          {linked.map((l) => {
            const s = summarise(allowed, db, l)!
            return <button key={`${l.kind}-${l.id}`} onClick={() => { onClose(); open(l) }} className="block w-full rounded-control px-2 py-2 text-left hover:bg-hover">
              <span className="block truncate text-meta font-semibold text-tint">{s.code === 'Package' || s.code === 'Doc' ? s.kindLabel : s.code}</span>
              <span className="block truncate text-label text-ink">{s.title}</span>
            </button>
          })}
        </div>}

        <div className="px-5 py-4">
          <h4 className="mb-2 text-meta font-semibold text-ink-2">{convo.kind === 'dm' ? 'People' : `Members · ${members.length}`}</h4>
          {members.map((u) => <div key={u.id} className="flex min-h-14 items-center gap-3 border-b border-line py-2 last:border-b-0">
            <Avatar user={u} size={38} />
            <span className="min-w-0 flex-1"><span className="block truncate text-label font-medium">{u.id === user.id ? 'You' : u.name}</span><span className="block truncate text-meta text-ink-2">{db.orgs.find((o) => o.id === u.orgId)?.name ?? u.title}</span></span>
          </div>)}
        </div>
      </div>
    </Drawer>
  )
}
