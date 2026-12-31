import { useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react'
import {
  ArrowLeft,
  Camera,
  Check,
  CheckCheck,
  FileText,
  Info,
  Link2,
  ListChecks,
  Paperclip,
  Pencil,
  Reply,
  Search,
  Send,
  ShieldAlert,
  Trash2,
  X,
} from 'lucide-react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Button, IconButton } from '@/components/ui/controls'
import { Avatar, Empty } from '@/components/ui/display'
import { ActionSheet, Sheet } from '@/components/ui/overlays'
import { useRecord } from '@/components/records/useRecord'
import { useOrbit } from '@/store/useOrbitStore'
import { openForm, toast } from '@/store/ui'
import { apiUploadMedia } from '@/services/apiClient'
import { env } from '@/services/env'
import { makeThumb } from '@/features/forms/fields'
import { isNativePlatform } from '@/platform/runtime'
import { pickNativePhoto } from '@/platform/media'
import { summarise } from '@/utils/records'
import { chatDay, chatTime, cn, fileSize, toISTDate } from '@/utils/format'
import type { Scope } from '@/utils/scope'
import type { Attachment, Conversation, ID, Message, RecordRef } from '@/types'
import {
  conversationTitle,
  groupPhotoSrc,
  senderNameTone,
  syncDeleteMessage,
  syncEditMessage,
  syncMarkRead,
  syncSendMessage,
} from './chatHelpers'
import { ChatDetailsDrawer } from './ChatDetailsDrawer'

export function ChatThread({ convo, scope }: { convo: Conversation; scope: Scope }) {
  const { db, user, allowed } = scope
  const nav = useNavigate()
  const [params] = useSearchParams()
  const highlightMsgId = params.get('msg')
  const { open } = useRecord()

  const sendMessage = useOrbit((s) => s.sendMessage)
  const editMessage = useOrbit((s) => s.editMessage)
  const deleteMessage = useOrbit((s) => s.deleteMessage)
  const reconcileMessageId = useOrbit((s) => s.reconcileMessageId)
  const markRead = useOrbit((s) => s.markConversationRead)

  const [draft, setDraft] = useState('')
  const [replyTo, setReplyTo] = useState<Message | null>(null)
  const [editingMsg, setEditingMsg] = useState<Message | null>(null)
  const [pendingAtts, setPendingAtts] = useState<Attachment[]>([])
  const [pendingLinks, setPendingLinks] = useState<RecordRef[]>([])
  const [searchOpen, setSearchOpen] = useState(false)
  const [searchTerm, setSearchTerm] = useState('')
  const [detailsOpen, setDetailsOpen] = useState(false)
  const [linkPickerOpen, setLinkPickerOpen] = useState(false)
  const [selectedMsg, setSelectedMsg] = useState<Message | null>(null)
  const [uploading, setUploading] = useState(false)

  const endRef = useRef<HTMLDivElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)

  const messages = useMemo(
    () =>
      scope.messages
        .filter((m) => m.conversationId === convo.id)
        .sort((a, b) => Date.parse(a.at) - Date.parse(b.at)),
    [scope.messages, convo.id],
  )

  const visibleMessages = useMemo(() => {
    const q = searchTerm.trim().toLowerCase()
    if (!q) return messages
    return messages.filter((m) => m.body.toLowerCase().includes(q))
  }, [messages, searchTerm])

  useEffect(() => {
    markRead(convo.id)
    syncMarkRead(convo.id)
  }, [convo.id, messages.length, markRead])

  useEffect(() => {
    if (!highlightMsgId) {
      endRef.current?.scrollIntoView({ behavior: 'auto' })
    }
  }, [convo.id, messages.length, highlightMsgId])

  const dmOther =
    convo.kind === 'dm'
      ? db.users.find((u) => u.id === convo.memberIds.find((id) => id !== user.id))
      : undefined
  const headerTitle = conversationTitle(convo, user.id, db.users)
  const headerPhoto = groupPhotoSrc(convo)

  async function handleFilePicked(files: FileList | null) {
    if (!files?.length) return
    setUploading(true)
    const next: Attachment[] = []
    for (const file of Array.from(files)) {
      const thumb = file.type.startsWith('image/') ? await makeThumb(file).catch(() => undefined) : undefined
      let uploadedId = `att-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
      if (env.dataMode === 'api' && env.apiBaseUrl) {
        try {
          const fd = new FormData()
          fd.append('file', file)
          fd.append('entityKind', 'message')
          fd.append('entityId', convo.id)
          if (convo.projectId) fd.append('projectId', convo.projectId)
          fd.append('title', file.name)
          const res = await apiUploadMedia(fd)
          uploadedId = res.id
        } catch {
          /* keep local attachment fallback if offline */
        }
      }
      next.push({ id: uploadedId, name: file.name, size: file.size, thumb })
    }
    setPendingAtts((prev) => [...prev, ...next])
    setUploading(false)
    if (fileRef.current) fileRef.current.value = ''
  }

  const mentionMatch = draft.match(/(?:^|\s)@([^\s@]{0,24})$/)
  const mentionSuggestions = useMemo(() => {
    if (!mentionMatch) return []
    const q = mentionMatch[1].toLowerCase()
    return db.users
      .filter((u) => convo.memberIds.includes(u.id) && u.id !== user.id && u.name.toLowerCase().includes(q))
      .slice(0, 5)
  }, [mentionMatch, db.users, convo.memberIds, user.id])

  async function handleCamera() {
    if (!isNativePlatform()) {
      fileRef.current?.click()
      return
    }
    const picked = await pickNativePhoto('camera')
    if (!picked) return
    let uploadedId = `cam-${Date.now()}`
    let thumbUrl = picked.thumb
    if (env.dataMode === 'api' && env.apiBaseUrl && picked.thumb?.startsWith('data:')) {
      try {
        setUploading(true)
        const blob = await fetch(picked.thumb).then((r) => r.blob())
        const fd = new FormData()
        fd.append('file', blob, picked.name || 'Site photo.jpg')
        fd.append('entityKind', 'message')
        fd.append('entityId', convo.id)
        if (convo.projectId) fd.append('projectId', convo.projectId)
        fd.append('title', picked.name || 'Site photo.jpg')
        const res = await apiUploadMedia(fd)
        uploadedId = res.id
        thumbUrl = res.url.startsWith('http') ? res.url : `${env.apiBaseUrl}${res.url}`
      } catch {
        /* keep local data URL offline */
      } finally {
        setUploading(false)
      }
    }
    setPendingAtts((prev) => [
      ...prev,
      { id: uploadedId, name: picked.name || 'Site photo.jpg', size: picked.size || 240_000, thumb: thumbUrl },
    ])
  }

  function handleSubmit() {
    const clean = draft.trim()
    if (!clean && !pendingAtts.length && !pendingLinks.length) return

    if (editingMsg) {
      if (!clean) return
      editMessage(editingMsg.id, clean)
      syncEditMessage(editingMsg.id, clean)
      setEditingMsg(null)
      setDraft('')
      toast('Message updated')
      return
    }

    const localMsg = sendMessage({
      conversationId: convo.id,
      body: clean,
      replyToId: replyTo?.id,
      attachments: pendingAtts,
      links: pendingLinks,
    })
    void syncSendMessage({
      conversationId: convo.id,
      body: clean || 'Shared attachment',
      replyToId: replyTo?.id,
      attachments: pendingAtts,
      links: pendingLinks,
    }).then((serverId) => {
      if (serverId) reconcileMessageId(localMsg.id, serverId)
    })
    setDraft('')
    setReplyTo(null)
    setPendingAtts([])
    setPendingLinks([])
  }

  function onKeyDown(e: ReactKeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSubmit()
    }
  }

  // Group messages by IST day for clean date dividers
  let lastDay = ''

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col bg-canvas">
      {/* Sticky conversation header */}
      <header className="pt-safe flex shrink-0 items-center gap-2 border-b border-line bg-surface px-2.5 py-2 sm:px-4">
        <IconButton label="Back to chats" onClick={() => nav('/chat')} className="shrink-0 md:hidden">
          <ArrowLeft size={19} />
        </IconButton>

        <button
          type="button"
          onClick={() => setDetailsOpen(true)}
          className="flex min-w-0 flex-1 items-center gap-2.5 rounded-control py-0.5 text-left hover:bg-hover"
        >
          {convo.kind === 'dm' ? (
            <Avatar user={dmOther} size={36} />
          ) : (
            <img
              src={headerPhoto.src}
              alt=""
              className="size-9 shrink-0 rounded-[10px] object-cover"
              style={{ objectPosition: headerPhoto.pos }}
            />
          )}
          <div className="min-w-0 flex-1">
            <p className="truncate text-body font-semibold leading-tight text-ink">{headerTitle}</p>
            <p className="truncate text-meta leading-tight text-ink-2">
              {convo.kind === 'dm'
                ? dmOther?.title || 'Direct message'
                : `${convo.memberIds.length} members${convo.topic ? ` · ${convo.topic}` : ''}`}
            </p>
          </div>
        </button>

        <div className="flex shrink-0 items-center gap-0.5">
          <IconButton label="Search in chat" onClick={() => setSearchOpen((v) => !v)}>
            <Search size={18} />
          </IconButton>
          <IconButton label="Conversation details" onClick={() => setDetailsOpen(true)}>
            <Info size={18} />
          </IconButton>
        </div>
      </header>

      {searchOpen && (
        <div className="flex shrink-0 items-center gap-2 border-b border-line bg-surface px-3.5 py-2">
          <Search size={14} className="shrink-0 text-ink-3" />
          <input
            autoFocus
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search inside this conversation…"
            className="min-w-0 flex-1 bg-transparent text-label text-ink outline-none placeholder:text-ink-3"
          />
          <button
            type="button"
            onClick={() => {
              setSearchTerm('')
              setSearchOpen(false)
            }}
            className="text-ink-2 hover:text-ink"
          >
            <X size={16} />
          </button>
        </div>
      )}

      {/* Scrollable message list */}
      <div className="min-h-0 flex-1 overflow-y-auto px-3 py-4 sm:px-5">
        {visibleMessages.length === 0 ? (
          <Empty
            text={searchTerm ? `No messages matching “${searchTerm}”.` : 'No messages yet. Say hello or link a site record below.'}
          />
        ) : (
          <div className="mx-auto flex max-w-[780px] flex-col gap-2">
            {visibleMessages.map((m) => {
              const day = toISTDate(m.at)
              const showDay = day !== lastDay
              lastDay = day
              const sender = db.users.find((u) => u.id === m.senderId)
              const mine = m.senderId === user.id
              const replied = m.replyToId ? messages.find((x) => x.id === m.replyToId) : undefined
              const repliedSender = replied ? db.users.find((u) => u.id === replied.senderId) : undefined

              if (m.system) {
                return (
                  <div key={m.id}>
                    {showDay && <DayPill date={m.at} />}
                    <div className="my-1 text-center">
                      <span className="inline-block rounded-full bg-subtle px-3 py-1 text-micro text-ink-2">
                        {sender?.name} {m.body}
                      </span>
                    </div>
                  </div>
                )
              }

              return (
                <div key={m.id}>
                  {showDay && <DayPill date={m.at} />}
                  <div className={cn('flex items-end gap-2', mine ? 'justify-end' : 'justify-start')}>
                    {!mine && convo.kind !== 'dm' && <Avatar user={sender} size={26} />}
                    <div
                      onClick={() => setSelectedMsg(m)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') setSelectedMsg(m)
                      }}
                      className={cn(
                        'max-w-[85%] cursor-pointer rounded-[14px] px-3.5 py-2.5 text-left shadow-card transition-colors sm:max-w-[72%]',
                        mine ? 'rounded-br-[4px] bg-[var(--color-bubble-out)] text-ink' : 'rounded-bl-[4px] bg-surface text-ink',
                        highlightMsgId === m.id && 'ring-2 ring-warn',
                      )}
                    >
                      {!mine && convo.kind !== 'dm' && (
                        <p className={cn('mb-0.5 text-micro font-semibold', senderNameTone(sender?.name))}>
                          {sender?.name ?? 'Teammate'}
                        </p>
                      )}

                      {replied && (
                        <div
                          className={cn(
                            'mb-2 rounded-[8px] border-l-2 px-2.5 py-1.5 text-micro',
                            mine ? 'border-tint bg-surface/65 text-ink-2' : 'border-tint bg-canvas text-ink-2',
                          )}
                        >
                          <p className="font-semibold text-ink">{repliedSender?.name ?? 'Message'}</p>
                          <p className="line-clamp-2">{replied.body}</p>
                        </div>
                      )}

                      {m.attachments.length > 0 && (
                        <div className="mb-2 space-y-1.5">
                          {m.attachments.map((att) =>
                            att.thumb ? (
                              <img
                                key={att.id}
                                src={att.thumb}
                                alt={att.name}
                                className="max-h-52 w-full rounded-[8px] object-cover"
                              />
                            ) : (
                              <div
                                key={att.id}
                                className={cn(
                                  'flex items-center gap-2 rounded-[8px] px-2.5 py-2 text-meta',
                                  mine ? 'bg-surface/75 text-ink' : 'bg-canvas text-ink',
                                )}
                              >
                                <FileText size={15} className="shrink-0" />
                                <span className="min-w-0 flex-1 truncate font-medium">{att.name}</span>
                                <span className="shrink-0 font-code text-micro opacity-75">{fileSize(att.size)}</span>
                              </div>
                            ),
                          )}
                        </div>
                      )}

                      {m.body && (
                        <p className="whitespace-pre-wrap break-words text-body leading-relaxed">{m.body}</p>
                      )}

                      {m.links.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {m.links.map((ref) => {
                            const s = summarise(allowed, db, ref)
                            if (!s) return null
                            return (
                              <button
                                key={`${ref.kind}:${ref.id}`}
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation()
                                  open(ref)
                                }}
                                className="inline-flex max-w-full items-center gap-1.5 rounded-[8px] bg-tint-soft px-2.5 py-1 text-micro font-medium text-tint hover:bg-tint-soft/80"
                              >
                                <Link2 size={12} className="shrink-0" />
                                <span className="truncate">{s.code} · {s.title}</span>
                              </button>
                            )
                          })}
                        </div>
                      )}

                      <div className="mt-1 flex items-center justify-end gap-1 text-[10px] tnum text-ink-2">
                        {m.editedAt && <span>edited</span>}
                        <span>{chatTime(m.at)}</span>
                        {mine &&
                          (m.readBy.length > 1 ? <CheckCheck size={12} className="text-tint" /> : <Check size={12} />)}
                      </div>
                    </div>
                  </div>
                </div>
              )
            })}
            <div ref={endRef} />
          </div>
        )}
      </div>

      {/* Composer */}
      <div className="shrink-0 border-t border-line bg-surface px-3 py-2.5 pb-[max(10px,var(--safe-bottom-active))] sm:px-4">
        <div className="mx-auto max-w-[780px] space-y-2">
          {(replyTo || editingMsg) && (
            <div className="flex items-center justify-between gap-2 rounded-control border-l-2 border-tint bg-canvas px-3 py-1.5 text-meta">
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-tint">
                  {editingMsg ? 'Editing message' : `Replying to ${db.users.find((u) => u.id === replyTo?.senderId)?.name ?? ''}`}
                </p>
                <p className="truncate text-ink-2">{editingMsg ? editingMsg.body : replyTo?.body}</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setReplyTo(null)
                  setEditingMsg(null)
                  if (editingMsg) setDraft('')
                }}
                className="text-ink-3 hover:text-ink"
              >
                <X size={15} />
              </button>
            </div>
          )}

          {(pendingAtts.length > 0 || pendingLinks.length > 0) && (
            <div className="flex flex-wrap gap-1.5">
              {pendingAtts.map((a) => (
                <span key={a.id} className="inline-flex items-center gap-1.5 rounded-full bg-subtle px-2.5 py-1 text-micro font-medium text-ink">
                  <Paperclip size={11} />
                  <span className="max-w-[140px] truncate">{a.name}</span>
                  <button type="button" onClick={() => setPendingAtts((p) => p.filter((x) => x.id !== a.id))}>
                    <X size={12} />
                  </button>
                </span>
              ))}
              {pendingLinks.map((ref) => {
                const s = summarise(allowed, db, ref)
                return (
                  <span key={`${ref.kind}:${ref.id}`} className="inline-flex items-center gap-1.5 rounded-full bg-tint-soft px-2.5 py-1 text-micro font-medium text-tint">
                    <Link2 size={11} />
                    <span className="max-w-[140px] truncate">{s?.code ?? ref.id}</span>
                    <button
                      type="button"
                      onClick={() => setPendingLinks((p) => p.filter((x) => !(x.kind === ref.kind && x.id === ref.id)))}
                    >
                      <X size={12} />
                    </button>
                  </span>
                )
              })}
            </div>
          )}

          {mentionSuggestions.length > 0 && (
            <div className="flex flex-wrap gap-1.5 rounded-control border border-line bg-canvas p-1.5">
              {mentionSuggestions.map((member) => (
                <button
                  key={member.id}
                  type="button"
                  onClick={() => {
                    setDraft((prev) => prev.replace(/@([^\s@]{0,24})$/, `@${member.name} `))
                    inputRef.current?.focus()
                  }}
                  className="inline-flex items-center gap-1.5 rounded-full bg-surface px-2.5 py-1 text-meta font-medium text-ink shadow-card hover:bg-hover"
                >
                  <Avatar user={member} size={18} />
                  <span>{member.name}</span>
                </button>
              ))}
            </div>
          )}

          <div className="flex items-end gap-1.5">
            <input
              ref={fileRef}
              type="file"
              multiple
              accept="image/*,video/*,.pdf,.doc,.docx,.xlsx,.csv"
              className="hidden"
              onChange={(e) => void handleFilePicked(e.target.files)}
            />
            <IconButton label="Attach file" onClick={() => fileRef.current?.click()} disabled={uploading}>
              <Paperclip size={18} />
            </IconButton>
            <IconButton label="Take photo" onClick={() => void handleCamera()} disabled={uploading}>
              <Camera size={18} />
            </IconButton>
            <IconButton label="Link site record" onClick={() => setLinkPickerOpen(true)}>
              <Link2 size={18} />
            </IconButton>

            <textarea
              ref={inputRef}
              rows={1}
              data-composer-input="true"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={onKeyDown}
              placeholder={uploading ? 'Uploading attachment…' : 'Write a message…'}
              className="max-h-32 min-h-[42px] min-w-0 flex-1 resize-none rounded-control border border-line-strong bg-canvas px-3 py-2.5 text-[16px] leading-snug text-ink placeholder:text-ink-3 focus:border-tint focus:outline-none sm:text-body"
            />

            <button
              type="button"
              onClick={handleSubmit}
              disabled={uploading || (!draft.trim() && !pendingAtts.length && !pendingLinks.length)}
              aria-label="Send message"
              className="flex size-10 shrink-0 items-center justify-center rounded-control bg-tint text-on-tint transition-colors hover:bg-tint-press disabled:opacity-40"
            >
              <Send size={17} />
            </button>
          </div>
        </div>
      </div>

      {/* Message action sheet (Reply / Edit / Delete / Convert to Task or Issue) */}
      {selectedMsg && (
        <ActionSheet
          title="Message options"
          onClose={() => setSelectedMsg(null)}
          actions={[
            {
              label: 'Reply',
              icon: <Reply size={16} />,
              onClick: () => {
                setEditingMsg(null)
                setReplyTo(selectedMsg)
                inputRef.current?.focus()
              },
            },
            ...(selectedMsg.senderId === user.id
              ? [
                  {
                    label: 'Edit message',
                    icon: <Pencil size={16} />,
                    onClick: () => {
                      setReplyTo(null)
                      setEditingMsg(selectedMsg)
                      setDraft(selectedMsg.body)
                      inputRef.current?.focus()
                    },
                  },
                ]
              : []),
            {
              label: 'Create task from message',
              icon: <ListChecks size={16} />,
              onClick: () =>
                openForm({
                  kind: 'task',
                  prefill: {
                    projectId: convo.projectId,
                    title: selectedMsg.body.slice(0, 80),
                    description: selectedMsg.body,
                  },
                }),
            },
            {
              label: 'Report issue from message',
              icon: <ShieldAlert size={16} />,
              onClick: () =>
                openForm({
                  kind: 'issue',
                  prefill: {
                    projectId: convo.projectId,
                    title: selectedMsg.body.slice(0, 80),
                    description: selectedMsg.body,
                  },
                }),
            },
            ...(selectedMsg.senderId === user.id || user.role === 'executive' || user.role === 'project_manager'
              ? [
                  {
                    label: 'Delete message',
                    icon: <Trash2 size={16} className="text-bad" />,
                    onClick: () => {
                      deleteMessage(selectedMsg.id)
                      syncDeleteMessage(selectedMsg.id)
                      toast('Message deleted')
                    },
                  },
                ]
              : []),
          ]}
        />
      )}

      {/* Link Work / NCR / Pass / Invoice picker */}
      {linkPickerOpen && (
        <RecordLinkSheet
          scope={scope}
          projectId={convo.projectId}
          onClose={() => setLinkPickerOpen(false)}
          onPick={(ref) => {
            setPendingLinks((prev) =>
              prev.some((x) => x.kind === ref.kind && x.id === ref.id) ? prev : [...prev, ref],
            )
            setLinkPickerOpen(false)
          }}
        />
      )}

      {detailsOpen && (
        <ChatDetailsDrawer
          convo={convo}
          messages={messages}
          scope={scope}
          onClose={() => setDetailsOpen(false)}
        />
      )}
    </div>
  )
}

function DayPill({ date }: { date: string }) {
  return (
    <div className="my-2 flex justify-center">
      <span className="rounded-full bg-subtle px-3 py-0.5 text-micro font-medium text-ink-2">
        {chatDay(date)}
      </span>
    </div>
  )
}

function RecordLinkSheet({
  scope,
  projectId,
  onClose,
  onPick,
}: {
  scope: Scope
  projectId?: ID
  onClose: () => void
  onPick: (ref: RecordRef) => void
}) {
  const { allowed, db } = scope
  const [q, setQ] = useState('')
  const items = useMemo(() => {
    const out: { ref: RecordRef; code: string; title: string; kindLabel: string }[] = []
    for (const t of allowed.tasks) {
      if (!projectId || t.projectId === projectId) out.push({ ref: { kind: 'task', id: t.id }, code: t.code, title: t.title, kindLabel: 'Task' })
    }
    for (const i of allowed.issues) {
      if (!projectId || i.projectId === projectId) out.push({ ref: { kind: 'issue', id: i.id }, code: i.code, title: i.title, kindLabel: 'Issue' })
    }
    for (const n of db.ncrs ?? []) {
      if (!projectId || n.projectId === projectId) out.push({ ref: { kind: 'ncr', id: n.id }, code: n.ncrCode, title: n.title, kindLabel: 'NCR' })
    }
    for (const p of db.materialPasses ?? []) {
      if (!projectId || p.projectId === projectId) out.push({ ref: { kind: 'material_pass', id: p.id }, code: p.passCode, title: p.title, kindLabel: 'Pass' })
    }
    const term = q.trim().toLowerCase()
    return out
      .filter((x) => !term || x.code.toLowerCase().includes(term) || x.title.toLowerCase().includes(term))
      .slice(0, 30)
  }, [allowed, db, projectId, q])

  return (
    <Sheet title="Link a site record" onClose={onClose} footer={<Button onClick={onClose}>Close</Button>}>
      <div className="space-y-3">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search tasks, issues, NCRs, or material passes…"
          className="h-10 w-full rounded-control border border-line-strong bg-surface px-3 text-body"
        />
        <div className="max-h-[300px] divide-y divide-line overflow-y-auto rounded-panel border border-line bg-surface">
          {items.map((item) => (
            <button
              key={`${item.ref.kind}:${item.ref.id}`}
              type="button"
              onClick={() => onPick(item.ref)}
              className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left hover:bg-hover"
            >
              <div className="min-w-0 flex-1">
                <p className="line-clamp-1 text-label font-medium text-ink">{item.title}</p>
                <p className="font-code text-micro text-ink-3">
                  {item.kindLabel} · {item.code}
                </p>
              </div>
              <Link2 size={14} className="shrink-0 text-tint" />
            </button>
          ))}
          {items.length === 0 && <p className="p-6 text-center text-label text-ink-2">No matching records found.</p>}
        </div>
      </div>
    </Sheet>
  )
}
