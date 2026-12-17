import { AlertTriangle, AtSign, Bell, CheckSquare, FileText, HelpCircle, MessageCircle, Package, Truck, X } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { Button, IconButton } from '@/components/ui/controls'
import { Empty } from '@/components/ui/display'
import { Drawer } from '@/components/ui/overlays'
import { useRecord } from '@/components/records/useRecord'
import { useOrbit } from '@/store/useOrbitStore'
import { useUI } from '@/store/ui'
import { cn, timeAgo } from '@/utils/format'
import { useScope } from '@/utils/scope'
import type { NotificationKind, OrbitNotification } from '@/types'

const ICON: Record<NotificationKind, typeof Bell> = {
  approval: CheckSquare,
  assignment: CheckSquare,
  comment: MessageCircle,
  delivery: Truck,
  escalation: AlertTriangle,
  rfi: HelpCircle,
  dpr: FileText,
  mention: AtSign,
  material: Package,
}

export function NotificationsPanel() {
  const open = useUI((s) => s.notificationsOpen)
  const setOpen = useUI((s) => s.setNotificationsOpen)
  if (!open) return null
  return <Panel onClose={() => setOpen(false)} />
}

function Panel({ onClose }: { onClose: () => void }) {
  const { notifications, db } = useScope()
  const markRead = useOrbit((s) => s.markNotificationRead)
  const markAll = useOrbit((s) => s.markAllNotificationsRead)
  const setProject = useOrbit((s) => s.setProject)
  const { open: openRecord } = useRecord()
  const nav = useNavigate()
  const sorted = [...notifications].sort((a, b) => b.at.localeCompare(a.at))
  const unread = sorted.filter((n) => !n.read).length

  const go = (n: OrbitNotification) => {
    markRead(n.id)
    onClose()
    if (n.conversationId) {
      nav(`/chat/${n.conversationId}`)
    } else if (n.ref) {
      openRecord(n.ref)
    } else if (n.projectId) {
      setProject(n.projectId)
      nav(`/projects/${n.projectId}`)
    }
  }

  return (
    <Drawer label="What's new" onClose={onClose}>
      <div className="flex items-center gap-2 border-b border-line px-5 py-3 pt-[max(12px,env(safe-area-inset-top))]">
        <h2 className="flex-1 text-[15px] font-semibold">What's new</h2>
        {unread > 0 && (
          <Button variant="ghost" size="sm" onClick={markAll}>
            Mark all as read
          </Button>
        )}
        <IconButton label="Close" onClick={onClose} className="-mr-2">
          <X size={18} />
        </IconButton>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        {sorted.length === 0 && <Empty text="Nothing new." />}
        {sorted.map((n) => {
          const Icon = ICON[n.kind]
          const project = db.projects.find((p) => p.id === n.projectId)
          const urgent = !n.read && (n.kind === 'escalation' || n.kind === 'delivery')
          return (
            <button key={n.id} onClick={() => go(n)} className="flex w-full items-start gap-3 border-b border-line px-5 py-3 text-left hover:bg-hover">
              <Icon size={16} strokeWidth={1.75} className={cn('mt-0.5 shrink-0', urgent ? 'text-accent' : n.read ? 'text-ink-3' : 'text-ink')} />
              <span className="min-w-0 flex-1">
                <span className={cn('block text-label', n.read ? 'text-ink-2' : 'font-medium text-ink')}>{n.title}</span>
                <span className="block truncate text-meta text-ink-2">{n.body}</span>
                <span className="mt-0.5 block text-meta text-ink-3">
                  {timeAgo(n.at)}
                  {project ? ` · ${project.shortName}` : ''}
                </span>
              </span>
              {!n.read && <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-tint" aria-label="Not read" />}
            </button>
          )
        })}
      </div>
    </Drawer>
  )
}
