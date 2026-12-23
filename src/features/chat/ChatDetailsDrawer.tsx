import { FileText, Link2, MessageSquare, Users } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { Button } from '@/components/ui/controls'
import { Avatar, Panel, Status } from '@/components/ui/display'
import { Drawer } from '@/components/ui/overlays'
import { useRecord } from '@/components/records/useRecord'
import { useOrbit } from '@/store/useOrbitStore'
import { summarise } from '@/utils/records'
import { fileSize } from '@/utils/format'
import type { Scope } from '@/utils/scope'
import type { Conversation, Message, RecordRef } from '@/types'
import { conversationTitle, syncCreateConversation } from './chatHelpers'

export function ChatDetailsDrawer({
  convo,
  messages,
  scope,
  onClose,
}: {
  convo: Conversation
  messages: Message[]
  scope: Scope
  onClose: () => void
}) {
  const { db, user, allowed } = scope
  const { open } = useRecord()
  const createConversation = useOrbit((s) => s.createConversation)
  const nav = useNavigate()

  const members = convo.memberIds
    .map((id) => db.users.find((u) => u.id === id))
    .filter((u): u is NonNullable<typeof u> => Boolean(u))

  const project = convo.projectId ? db.projects.find((p) => p.id === convo.projectId) : undefined

  const attachments = messages.flatMap((m) => m.attachments)
  const uniqueLinks: RecordRef[] = []
  const seen = new Set<string>()
  for (const m of messages) {
    for (const ref of m.links) {
      const k = `${ref.kind}:${ref.id}`
      if (!seen.has(k)) {
        seen.add(k)
        uniqueLinks.push(ref)
      }
    }
  }

  function startDm(targetId: string, targetName: string) {
    const dmName = `${user.name} & ${targetName}`
    const created = createConversation({ kind: 'dm', name: dmName, projectId: convo.projectId, memberIds: [targetId] })
    syncCreateConversation({ kind: 'dm', name: dmName, projectId: convo.projectId, memberIds: [targetId] })
    onClose()
    nav(`/chat/${created.id}`)
  }

  return (
    <Drawer label={conversationTitle(convo, user.id, db.users)} onClose={onClose}>
      <div className="space-y-5 p-4 sm:p-5">
        <h2 className="text-section font-semibold text-ink">{conversationTitle(convo, user.id, db.users)}</h2>
        {(convo.topic || project) && (
          <div className="rounded-panel bg-canvas p-3.5 text-label">
            {project && (
              <p className="mb-1 text-micro font-semibold uppercase tracking-wide text-tint">
                Project · {project.name}
              </p>
            )}
            <p className="text-ink-2">{convo.topic || 'Direct site coordination conversation.'}</p>
          </div>
        )}

        <div>
          <h3 className="mb-2 flex items-center gap-1.5 text-label font-semibold text-ink">
            <Users size={15} className="text-ink-2" /> Members ({members.length})
          </h3>
          <Panel className="divide-y divide-line">
            {members.map((m) => (
              <div key={m.id} className="flex items-center gap-2.5 px-3 py-2.5">
                <Avatar user={m} size={32} />
                <div className="min-w-0 flex-1">
                  <p className="text-label font-medium leading-tight text-ink">{m.name}</p>
                  <p className="text-meta leading-tight text-ink-2">{m.title}</p>
                </div>
                {m.id !== user.id && (
                  <Button
                    size="sm"
                    icon={<MessageSquare size={13} />}
                    onClick={() => startDm(m.id, m.name)}
                  >
                    DM
                  </Button>
                )}
              </div>
            ))}
          </Panel>
        </div>

        {uniqueLinks.length > 0 && (
          <div>
            <h3 className="mb-2 flex items-center gap-1.5 text-label font-semibold text-ink">
              <Link2 size={15} className="text-ink-2" /> Linked records ({uniqueLinks.length})
            </h3>
            <Panel className="divide-y divide-line">
              {uniqueLinks.map((ref) => {
                const s = summarise(allowed, db, ref)
                if (!s) return null
                return (
                  <button
                    key={`${ref.kind}:${ref.id}`}
                    type="button"
                    onClick={() => {
                      onClose()
                      open(ref)
                    }}
                    className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left hover:bg-hover"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="line-clamp-1 text-label font-medium text-ink">{s.title}</p>
                      <p className="font-code text-micro text-ink-3">{s.code}</p>
                    </div>
                    <Status tone="neutral">{ref.kind.replace('_', ' ')}</Status>
                  </button>
                )
              })}
            </Panel>
          </div>
        )}

        <div>
          <h3 className="mb-2 flex items-center gap-1.5 text-label font-semibold text-ink">
            <FileText size={15} className="text-ink-2" /> Shared files & media ({attachments.length})
          </h3>
          {attachments.length === 0 ? (
            <p className="text-meta text-ink-3">No files or photos shared in this conversation yet.</p>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              {attachments.map((att) => (
                <div key={att.id} className="overflow-hidden rounded-control border border-line bg-surface p-2">
                  {att.thumb ? (
                    <img src={att.thumb} alt={att.name} className="mb-1.5 h-24 w-full rounded-[6px] object-cover" />
                  ) : (
                    <div className="mb-1.5 flex h-16 items-center justify-center rounded-[6px] bg-subtle text-ink-2">
                      <FileText size={20} />
                    </div>
                  )}
                  <p className="truncate text-micro font-medium text-ink">{att.name}</p>
                  <p className="font-code text-[10px] text-ink-3">{fileSize(att.size)}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </Drawer>
  )
}
