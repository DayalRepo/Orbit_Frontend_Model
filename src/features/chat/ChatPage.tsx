import { Link, useParams } from 'react-router-dom'
import { Button } from '@/components/ui/controls'
import { Empty } from '@/components/ui/display'
import { projectImage, stockAsset } from '@/utils/siteHelpers'
import { cn } from '@/utils/format'
import { useScope } from '@/utils/scope'
import { ChatList } from './ChatList'
import { ChatThread } from './ChatThread'

export function ChatPage() {
  const { conversationId } = useParams()
  const scope = useScope()
  const active = scope.conversations.find((c) => c.id === conversationId)

  return (
    <div
      className={cn(
        'flex min-h-0 w-full overflow-hidden md:h-[calc(100dvh-57px)]',
        conversationId ? 'h-full flex-1' : 'min-h-[calc(var(--vv-height,100dvh)-var(--mobile-header-h)-var(--mobile-nav-h))]',
      )}
    >
      <div
        className={cn(
          'w-full shrink-0 flex-col border-r border-line md:flex md:w-[320px] lg:w-[350px]',
          conversationId ? 'hidden' : 'flex',
        )}
      >
        <ChatList scope={scope} activeId={conversationId} />
      </div>

      {conversationId ? (
        active ? (
          <ChatThread key={active.id} convo={active} scope={scope} />
        ) : (
          <div className="min-w-0 flex-1 bg-canvas">
            <Empty
              className="pt-24"
              text="You do not have access to this conversation."
              action={
                <Link to="/chat">
                  <Button>Back to messages</Button>
                </Link>
              }
            />
          </div>
        )
      ) : (
        <div className="hidden min-w-0 flex-1 bg-canvas md:flex md:items-center md:justify-center">
          <Empty
            illustration={
              <img
                src={scope.selected ? projectImage(scope.selected) : stockAsset('engineer')}
                alt=""
                className="h-24 w-36 rounded-[14px] object-cover"
              />
            }
            text="Select a conversation to view messages, linked NCRs, and site files."
          />
        </div>
      )}
    </div>
  )
}
