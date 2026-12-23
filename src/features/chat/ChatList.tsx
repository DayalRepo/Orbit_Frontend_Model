import { useMemo, useState } from 'react'
import { Check, Hash, MessageSquarePlus, Search, Users, X } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { Button, Field, IconButton, Input, Segmented, Select } from '@/components/ui/controls'
import { Avatar, Chip, Empty } from '@/components/ui/display'
import { Sheet } from '@/components/ui/overlays'
import { useOrbit } from '@/store/useOrbitStore'
import { toast } from '@/store/ui'
import { cn, timeAgo } from '@/utils/format'
import type { Scope } from '@/utils/scope'
import type { Conversation, ID, Message } from '@/types'
import { conversationTitle, groupPhotoSrc, syncCreateConversation } from './chatHelpers'

function GroupThumb({ conversation, size = 42 }: { conversation: Conversation; size?: number }) {
  const { src, pos } = groupPhotoSrc(conversation)
  return (
    <img
      src={src}
      alt=""
      loading="lazy"
      className="shrink-0 rounded-[11px] object-cover ring-1 ring-inset ring-black/5"
      style={{ width: size, height: size, objectPosition: pos }}
    />
  )
}

function ConversationRow({
  c,
  lastMessage,
  count,
  scope,
  active,
}: {
  c: Conversation
  lastMessage?: Message
  count: number
  scope: Scope
  active: boolean
}) {
  const { user, db } = scope
  const label = conversationTitle(c, user.id, db.users)
  const dmOther = c.kind === 'dm' ? db.users.find((u) => u.id === c.memberIds.find((id) => id !== user.id)) : undefined
  const sender = lastMessage ? db.users.find((u) => u.id === lastMessage.senderId) : undefined
  const project = c.projectId ? db.projects.find((p) => p.id === c.projectId) : undefined

  const preview = lastMessage
    ? lastMessage.body || (lastMessage.attachments.length ? `📎 ${lastMessage.attachments[0].name}` : 'Shared an update')
    : c.topic || 'No messages yet'

  return (
    <Link
      to={`/chat/${c.id}`}
      className={cn(
        'flex items-center gap-3 border-b border-line px-3.5 py-3 transition-colors last:border-b-0 sm:px-4',
        active ? 'bg-tint-soft/60' : 'hover:bg-hover',
      )}
    >
      {c.kind === 'dm' ? <Avatar user={dmOther} size={42} /> : <GroupThumb conversation={c} size={42} />}
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-2">
          <p className={cn('truncate text-body leading-snug', count > 0 ? 'font-semibold text-ink' : 'font-medium text-ink')}>
            {label}
          </p>
          {lastMessage && (
            <span className={cn('shrink-0 text-micro tnum', count > 0 ? 'font-semibold text-tint' : 'text-ink-3')}>
              {timeAgo(lastMessage.at)}
            </span>
          )}
        </div>
        <div className="mt-0.5 flex items-center justify-between gap-2">
          <p className={cn('min-w-0 flex-1 truncate text-meta leading-snug', count > 0 ? 'font-medium text-ink-2' : 'text-ink-3')}>
            {c.kind !== 'dm' && sender && !lastMessage?.system ? (
              <span className="font-medium text-ink-2">{sender.id === user.id ? 'You' : sender.name.split(' ')[0]}: </span>
            ) : null}
            {preview}
          </p>
          <div className="flex shrink-0 items-center gap-1.5">
            {project && c.kind !== 'dm' && (
              <span className="hidden rounded-[5px] bg-subtle px-1.5 py-0.5 text-[10px] font-medium text-ink-2 sm:inline">
                {project.shortName}
              </span>
            )}
            {count > 0 && (
              <span className="min-w-[20px] rounded-full bg-tint px-1.5 text-center text-[11px] font-semibold leading-5 text-on-tint tnum">
                {count > 99 ? '99+' : count}
              </span>
            )}
          </div>
        </div>
      </div>
    </Link>
  )
}

export function ChatList({ scope, activeId }: { scope: Scope; activeId?: string }) {
  const { conversations, messages, user, db, selection } = scope
  const [q, setQ] = useState('')
  const [creating, setCreating] = useState(false)
  const [filter, setFilter] = useState<'all' | 'unread' | 'groups' | 'dm'>('all')
  const term = q.trim().toLowerCase()

  const scopedConvs = useMemo(
    () => conversations.filter((c) => selection === 'all' || !c.projectId || c.projectId === selection),
    [conversations, selection],
  )

  const activity = useMemo(() => {
    const map = new Map<ID, { last?: Message; unread: number }>()
    for (const m of messages) {
      const entry = map.get(m.conversationId) ?? { unread: 0 }
      if (!entry.last || Date.parse(m.at) > Date.parse(entry.last.at)) entry.last = m
      if (!m.readBy.includes(user.id)) entry.unread++
      map.set(m.conversationId, entry)
    }
    return map
  }, [messages, user.id])

  const rows = useMemo(
    () =>
      scopedConvs
        .map((c) => ({ c, last: activity.get(c.id)?.last, count: activity.get(c.id)?.unread ?? 0 }))
        .sort((a, b) => (b.last ? Date.parse(b.last.at) : 0) - (a.last ? Date.parse(a.last.at) : 0)),
    [scopedConvs, activity],
  )

  const unreadChats = rows.filter((r) => r.count > 0).length
  const shownRows = rows.filter(({ c, count }) => {
    if (filter === 'unread') return count > 0
    if (filter === 'groups') return c.kind !== 'dm'
    if (filter === 'dm') return c.kind === 'dm'
    return true
  })

  const chatMatches = term
    ? rows.filter(({ c }) =>
        `${conversationTitle(c, user.id, db.users)} ${c.topic ?? ''} ${db.projects.find((p) => p.id === c.projectId)?.name ?? ''}`
          .toLowerCase()
          .includes(term),
      )
    : []

  const messageHits = useMemo(() => {
    if (!term) return []
    const ids = new Set(scopedConvs.map((c) => c.id))
    return messages
      .filter(
        (m) =>
          ids.has(m.conversationId) &&
          !m.system &&
          `${m.body} ${db.users.find((u) => u.id === m.senderId)?.name ?? ''}`.toLowerCase().includes(term),
      )
      .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
      .slice(0, 20)
  }, [term, messages, scopedConvs, db.users])

  return (
    <div className="flex h-full min-h-0 flex-col bg-surface">
      <div className="shrink-0 border-b border-line bg-canvas px-4 pb-3 pt-4 md:bg-surface">
        <div className="mb-2.5 flex items-center justify-between gap-2">
          <div>
            <h1 className="text-title font-semibold leading-tight text-ink">Messages</h1>
            <p className="text-meta text-ink-2">
              {scopedConvs.length} {scopedConvs.length === 1 ? 'conversation' : 'conversations'}
              {unreadChats > 0 ? ` · ${unreadChats} unread` : ''}
            </p>
          </div>
          <Button
            size="sm"
            variant="primary"
            icon={<MessageSquarePlus size={15} />}
            onClick={() => setCreating(true)}
          >
            New
          </Button>
        </div>

        <div className="relative">
          <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-3" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search people, groups, or messages…"
            aria-label="Search chats and messages"
            className="h-10 w-full rounded-control border border-line-strong bg-surface pl-9 pr-9 text-label text-ink placeholder:text-ink-3 focus:border-tint focus:outline-none md:bg-canvas"
          />
          {q && (
            <button
              type="button"
              onClick={() => setQ('')}
              aria-label="Clear search"
              className="absolute right-0 top-0 flex size-10 items-center justify-center text-ink-2 hover:text-ink"
            >
              <X size={15} />
            </button>
          )}
        </div>

        {!term && (
          <div className="no-scrollbar mt-2.5 flex gap-1.5 overflow-x-auto" role="group" aria-label="Filter chats">
            <Chip active={filter === 'all'} onClick={() => setFilter('all')}>All</Chip>
            <Chip active={filter === 'unread'} onClick={() => setFilter('unread')} count={unreadChats}>Unread</Chip>
            <Chip active={filter === 'groups'} onClick={() => setFilter('groups')}>Channels</Chip>
            <Chip active={filter === 'dm'} onClick={() => setFilter('dm')}>Direct</Chip>
          </div>
        )}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto">
        {term ? (
          <>
            {chatMatches.length > 0 && <p className="bg-canvas px-4 py-1.5 text-micro font-semibold uppercase tracking-wide text-ink-3">Conversations</p>}
            {chatMatches.map(({ c, last, count }) => (
              <ConversationRow key={c.id} c={c} lastMessage={last} count={count} scope={scope} active={activeId === c.id} />
            ))}
            {messageHits.length > 0 && <p className="bg-canvas px-4 py-1.5 text-micro font-semibold uppercase tracking-wide text-ink-3">Messages</p>}
            {messageHits.map((m) => {
              const c = conversations.find((x) => x.id === m.conversationId)
              if (!c) return null
              const sender = db.users.find((u) => u.id === m.senderId)
              return (
                <Link
                  key={m.id}
                  to={`/chat/${c.id}?msg=${m.id}`}
                  className="flex items-start gap-3 border-b border-line px-4 py-3 hover:bg-hover"
                >
                  <Avatar user={sender} size={34} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2 text-meta">
                      <span className="truncate font-semibold text-ink">{conversationTitle(c, user.id, db.users)}</span>
                      <span className="shrink-0 text-micro text-ink-3">{timeAgo(m.at)}</span>
                    </div>
                    <p className="mt-0.5 line-clamp-2 text-label text-ink-2">
                      <span className="font-medium text-ink">{sender?.name}: </span>
                      {m.body}
                    </p>
                  </div>
                </Link>
              )
            })}
            {chatMatches.length === 0 && messageHits.length === 0 && (
              <Empty text={`No conversations or messages match “${q}”.`} />
            )}
          </>
        ) : shownRows.length === 0 ? (
          <Empty
            text={filter === 'unread' ? 'All caught up — no unread messages.' : 'No conversations yet.'}
            action={<Button onClick={() => setCreating(true)}>Start a conversation</Button>}
          />
        ) : (
          shownRows.map(({ c, last, count }) => (
            <ConversationRow key={c.id} c={c} lastMessage={last} count={count} scope={scope} active={activeId === c.id} />
          ))
        )}
      </div>

      {creating && <NewChatSheet scope={scope} onClose={() => setCreating(false)} />}
    </div>
  )
}

function NewChatSheet({ scope, onClose }: { scope: Scope; onClose: () => void }) {
  const { db, user, allowed } = scope
  const createConversation = useOrbit((s) => s.createConversation)
  const nav = useNavigate()

  const [kind, setKind] = useState<'dm' | 'channel'>('dm')
  const [name, setName] = useState('')
  const [topic, setTopic] = useState('')
  const [projectId, setProjectId] = useState(allowed.projects[0]?.id ?? '')
  const [picked, setPicked] = useState<ID[]>([])
  const [search, setSearch] = useState('')

  const colleagues = useMemo(() => {
    const q = search.trim().toLowerCase()
    return db.users.filter(
      (u) =>
        u.id !== user.id &&
        u.isActive !== false &&
        (!q || u.name.toLowerCase().includes(q) || u.title.toLowerCase().includes(q)),
    )
  }, [db.users, user.id, search])

  function toggleMember(id: ID) {
    if (kind === 'dm') {
      setPicked([id])
      return
    }
    setPicked((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))
  }

  function submit() {
    if (!picked.length) return
    const targetName =
      kind === 'dm'
        ? `${user.name} & ${db.users.find((u) => u.id === picked[0])?.name ?? 'Teammate'}`
        : name.trim() || 'Site Channel'

    const convo = createConversation({
      kind,
      name: targetName,
      topic: kind === 'channel' ? topic.trim() || undefined : undefined,
      projectId: projectId || undefined,
      memberIds: picked,
    })
    syncCreateConversation({
      kind,
      name: targetName,
      topic: kind === 'channel' ? topic.trim() || undefined : undefined,
      projectId: projectId || undefined,
      memberIds: picked,
    })
    toast(kind === 'dm' ? 'Direct chat ready' : `Created channel ${targetName}`)
    onClose()
    nav(`/chat/${convo.id}`)
  }

  return (
    <Sheet
      title="New conversation"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            variant="primary"
            disabled={!picked.length || (kind === 'channel' && name.trim().length < 2)}
            onClick={submit}
          >
            {kind === 'dm' ? 'Start chat' : 'Create channel'}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Segmented
          value={kind}
          onChange={(v) => {
            setKind(v)
            setPicked([])
          }}
          options={[
            { value: 'dm', label: 'Direct message' },
            { value: 'channel', label: 'Project channel' },
          ]}
        />

        {kind === 'channel' && (
          <>
            <Field label="Channel name" required>
              {(id) => (
                <Input
                  id={id}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Road 7 Slab & QC Coordination"
                />
              )}
            </Field>
            <Field label="Purpose / topic">
              {(id) => (
                <Input
                  id={id}
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  placeholder="Optional description of what goes in this group"
                />
              )}
            </Field>
            <Field label="Linked project">
              {(id) => (
                <Select id={id} value={projectId} onChange={(e) => setProjectId(e.target.value)}>
                  <option value="">Company-wide</option>
                  {allowed.projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
          </>
        )}

        <div className="space-y-2">
          <div className="flex items-center justify-between text-label font-medium text-ink">
            <span className="inline-flex items-center gap-1.5">
              {kind === 'dm' ? <Users size={14} /> : <Hash size={14} />}
              {kind === 'dm' ? 'Pick person' : `Select members (${picked.length})`}
            </span>
          </div>
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter teammates by name or role…"
            className="h-9 w-full rounded-control border border-line-strong bg-surface px-3 text-label"
          />
          <div className="max-h-[240px] divide-y divide-line overflow-y-auto rounded-panel border border-line bg-surface">
            {colleagues.map((u) => {
              const selected = picked.includes(u.id)
              return (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => toggleMember(u.id)}
                  className={cn(
                    'flex w-full items-center gap-2.5 px-3 py-2 text-left transition-colors',
                    selected ? 'bg-tint-soft/60' : 'hover:bg-hover',
                  )}
                >
                  <Avatar user={u} size={30} />
                  <div className="min-w-0 flex-1">
                    <p className="text-label font-medium leading-tight text-ink">{u.name}</p>
                    <p className="text-meta leading-tight text-ink-2">{u.title}</p>
                  </div>
                  {selected && <Check size={16} className="shrink-0 text-tint" />}
                </button>
              )
            })}
          </div>
        </div>
      </div>
    </Sheet>
  )
}

export { IconButton }
