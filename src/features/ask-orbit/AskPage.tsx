import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowUp,
  Check,
  ChevronRight,
  History,
  Lock,
  MessageSquare,
  Sparkles,
  Square,
  SquarePen,
  Trash2,
  Zap,
} from 'lucide-react'
import { useSearchParams } from 'react-router-dom'
import { OrbitByline, OrbitMark } from '@/components/ui/orbit'
import { Button, IconButton } from '@/components/ui/controls'
import { Sheet } from '@/components/ui/overlays'
import { useRecord } from '@/components/records/useRecord'
import { AI_PROMPT_SUGGESTIONS } from '@/config/aiPrompts'
import { useOrbit } from '@/store/useOrbitStore'
import { openForm, toast } from '@/store/ui'
import { nowISO, todayIST } from '@/data/clock'
import { chatTime, cn } from '@/utils/format'
import { downloadText, reportBody } from '@/utils/download'
import { useScope } from '@/utils/scope'
import { ApiError, apiRequest, apiStreamSse } from '@/services/apiClient'
import { env } from '@/services/env'
import { hapticLight, hapticSelection } from '@/platform/haptics'
import type { AskAction, AskTurn, RecordRef } from '@/types'

let turnSeq = 0
const nextTurnId = () => `turn-${Date.now()}-${++turnSeq}`

type ThinkingEffort = 'medium' | 'low'

interface AiSessionSummary {
  id: string
  projectId: string | null
  title: string
  effort: ThinkingEffort
  turnCount: number
  lastMessageAt: string
  createdAt: string
}

interface RemoteAiUsage {
  aiConfigured: boolean
  model: string
  defaultEffort?: ThinkingEffort
  companyName: string
  role: string
  allowedProjectCount: number
  dailyLimit: number
  usedToday: number
  remainingToday: number
}

interface RemoteSessionTurns {
  session: AiSessionSummary
  turns: Array<{
    id: string
    prompt: string
    response: {
      text: string
      items?: AskTurn['items']
      sources?: AskTurn['sources']
      actions?: AskTurn['actions']
    }
    model?: string
    effort?: ThinkingEffort
    cached?: boolean
    at: string
  }>
}

function sessionGroupLabel(iso: string): 'Today' | 'Yesterday' | 'Earlier' {
  const today = todayIST()
  const day = iso.slice(0, 10)
  if (day === today) return 'Today'
  const y = new Date(`${today}T00:00:00Z`)
  y.setUTCDate(y.getUTCDate() - 1)
  if (day === y.toISOString().slice(0, 10)) return 'Yesterday'
  return 'Earlier'
}

export function AskPage() {
  const scope = useScope()
  const persona = useOrbit((s) => s.persona)
  const createTask = useOrbit((s) => s.createTask)
  const escalateIssue = useOrbit((s) => s.escalateIssue)
  const escalateRFI = useOrbit((s) => s.escalateRFI)
  const addDocument = useOrbit((s) => s.addDocument)

  const [turns, setTurns] = useState<AskTurn[]>([])
  const [sessions, setSessions] = useState<AiSessionSummary[]>([])
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null)
  const [activeTitle, setActiveTitle] = useState<string>('Orbit AI')
  const [effort, setEffort] = useState<ThinkingEffort>('medium')
  const [historyOpen, setHistoryOpen] = useState(false)
  const [loadingSession, setLoadingSession] = useState(false)

  const [input, setInput] = useState('')
  const [streaming, setStreaming] = useState(false)
  const [streamStatus, setStreamStatus] = useState<string>('Thinking through records…')
  const [streamingText, setStreamingText] = useState<string>('')
  const [usage, setUsage] = useState<RemoteAiUsage | null>(null)
  const [params, setParams] = useSearchParams()

  const endRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const abortRef = useRef<AbortController | null>(null)
  const scopeRef = useRef(scope)
  scopeRef.current = scope
  const activeSessionRef = useRef(activeSessionId)
  activeSessionRef.current = activeSessionId
  const effortRef = useRef(effort)
  effortRef.current = effort

  const useLiveApi = env.dataMode === 'api' && Boolean(env.apiBaseUrl) && import.meta.env.MODE !== 'test'

  const refreshSessions = useCallback(async () => {
    if (!useLiveApi) return
    try {
      const res = await apiRequest<{ sessions: AiSessionSummary[] }>('/v1/ai/sessions')
      if (Array.isArray(res.sessions)) setSessions(res.sessions)
    } catch {
      /* ignore */
    }
  }, [useLiveApi])

  const openSession = useCallback(
    async (sessionId: string) => {
      if (!useLiveApi) return
      abortRef.current?.abort()
      setLoadingSession(true)
      setHistoryOpen(false)
      try {
        const res = await apiRequest<RemoteSessionTurns>(`/v1/ai/sessions/${encodeURIComponent(sessionId)}/turns`)
        setActiveSessionId(res.session.id)
        setActiveTitle(res.session.title || 'Orbit AI')
        if (res.session.effort === 'low' || res.session.effort === 'medium') {
          setEffort(res.session.effort)
        }
        const loaded: AskTurn[] = []
        for (const t of res.turns) {
          loaded.push({ id: `${t.id}-u`, role: 'user', text: t.prompt, at: t.at })
          loaded.push({
            id: t.id,
            role: 'orbit',
            at: t.at,
            text: t.response.text,
            items: t.response.items,
            sources: t.response.sources,
            actions: t.response.actions,
          })
        }
        setTurns(loaded)
      } catch {
        toast('Could not load chat history', { tone: 'error' })
      } finally {
        setLoadingSession(false)
      }
    },
    [useLiveApi],
  )

  const startNewChat = useCallback(() => {
    hapticSelection()
    abortRef.current?.abort()
    setStreaming(false)
    setStreamingText('')
    setActiveSessionId(null)
    setActiveTitle('New chat')
    setTurns([])
    setHistoryOpen(false)
    window.setTimeout(() => inputRef.current?.focus(), 60)
  }, [])

  const deleteSession = useCallback(
    async (sessionId: string) => {
      if (!useLiveApi) return
      try {
        await apiRequest(`/v1/ai/sessions/${encodeURIComponent(sessionId)}`, { method: 'DELETE' })
        setSessions((prev) => prev.filter((s) => s.id !== sessionId))
        if (activeSessionRef.current === sessionId) {
          setActiveSessionId(null)
          setActiveTitle('Orbit AI')
          setTurns([])
        }
        toast('Chat deleted')
      } catch {
        toast('Could not delete chat', { tone: 'error' })
      }
    },
    [useLiveApi],
  )

  // Load AI usage quota and saved chat threads from Cloudflare D1
  useEffect(() => {
    if (!useLiveApi) return
    let alive = true
    void apiRequest<RemoteAiUsage>('/v1/ai/usage')
      .then((u) => {
        if (alive) setUsage(u)
      })
      .catch(() => {})

    void apiRequest<{ sessions: AiSessionSummary[] }>('/v1/ai/sessions')
      .then((res) => {
        if (!alive || !Array.isArray(res.sessions)) return
        setSessions(res.sessions)
        // Auto-open the most recent active thread ONLY if no ?q= prompt is queued
        if (!params.get('q') && res.sessions.length > 0 && res.sessions[0].turnCount > 0) {
          void openSession(res.sessions[0].id)
        }
      })
      .catch(() => {})

    return () => {
      alive = false
      abortRef.current?.abort()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [useLiveApi, scope.user.id])

  const markActionDone = useCallback((tid: string, actionId: string, doneLabel: string, doneRef?: RecordRef) => {
    setTurns((prev) =>
      prev.map((t) =>
        t.id === tid && t.actions
          ? { ...t, actions: t.actions.map((a) => (a.id === actionId ? { ...a, doneLabel, doneRef } : a)) }
          : t,
      ),
    )
  }, [])

  const stopStreaming = useCallback(() => {
    hapticLight()
    abortRef.current?.abort()
  }, [])

  const ask = useCallback(
    async (text: string) => {
      const q = text.trim()
      if (!q || streaming) return
      setInput('')
      const userTurn: AskTurn = { id: nextTurnId(), role: 'user', text: q, at: nowISO() }
      setTurns((prev) => [...prev, userTurn])
      setStreaming(true)
      setStreamingText('')
      setStreamStatus(effortRef.current === 'medium' ? 'Thinking through records…' : 'Checking records…')

      const isOnline = typeof navigator === 'undefined' ? true : navigator.onLine
      if (!useLiveApi || !isOnline) {
        setTurns((prev) => [
          ...prev,
          {
            id: nextTurnId(),
            role: 'orbit',
            at: nowISO(),
            text: 'Orbit AI needs an internet connection to read live project data from Orbit Cloud. Reconnect and try again.',
          },
        ])
        setStreaming(false)
        return
      }

      const controller = new AbortController()
      abortRef.current = controller
      let accumulated = ''
      let receivedDone = false

      try {
        await apiStreamSse(
          '/v1/ai/ask/stream',
          {
            prompt: q,
            projectId: scopeRef.current.selection || 'all',
            sessionId: activeSessionRef.current || undefined,
            effort: effortRef.current,
          },
          {
            signal: controller.signal,
            timeoutMs: 90_000,
            onEvent: (event, data) => {
              if (event === 'session') {
                if (typeof data.sessionId === 'string') setActiveSessionId(data.sessionId)
                if (typeof data.sessionTitle === 'string') setActiveTitle(data.sessionTitle)
              } else if (event === 'status') {
                if (typeof data.label === 'string') setStreamStatus(data.label)
              } else if (event === 'delta') {
                if (typeof data.text === 'string' && data.text) {
                  accumulated += data.text
                  setStreamingText(accumulated)
                }
              } else if (event === 'error') {
                receivedDone = true
                const msg = typeof data.error === 'string' ? data.error : 'Unable to reach Orbit AI right now.'
                setTurns((prev) => [...prev, { id: nextTurnId(), role: 'orbit', at: nowISO(), text: msg }])
              } else if (event === 'done') {
                receivedDone = true
                if (typeof data.sessionId === 'string') setActiveSessionId(data.sessionId)
                if (typeof data.sessionTitle === 'string') setActiveTitle(data.sessionTitle)
                if (typeof data.remainingToday === 'number') {
                  setUsage((prev) => (prev ? { ...prev, remainingToday: data.remainingToday as number } : prev))
                }
                const finalText = typeof data.text === 'string' && data.text ? data.text : accumulated || 'Done.'
                setTurns((prev) => [
                  ...prev,
                  {
                    id: typeof data.id === 'string' ? data.id : nextTurnId(),
                    role: 'orbit',
                    at: nowISO(),
                    text: finalText,
                    items: Array.isArray(data.items) ? (data.items as AskTurn['items']) : undefined,
                    sources: Array.isArray(data.sources) ? (data.sources as AskTurn['sources']) : undefined,
                    actions: Array.isArray(data.actions) ? (data.actions as AskTurn['actions']) : undefined,
                  },
                ])
              }
            },
          },
        )

        if (!receivedDone && accumulated.trim()) {
          setTurns((prev) => [...prev, { id: nextTurnId(), role: 'orbit', at: nowISO(), text: accumulated.trim() }])
        }
        void refreshSessions()
      } catch (err) {
        if (!receivedDone) {
          if (err instanceof ApiError && err.code === 'ABORTED') {
            if (accumulated.trim()) {
              setTurns((prev) => [
                ...prev,
                { id: nextTurnId(), role: 'orbit', at: nowISO(), text: `${accumulated.trim()} (stopped)` },
              ])
            }
          } else {
            const friendly =
              err instanceof ApiError && err.message
                ? err.message
                : 'Could not reach Orbit AI right now. Please try again.'
            setTurns((prev) => [...prev, { id: nextTurnId(), role: 'orbit', at: nowISO(), text: friendly }])
          }
        }
      } finally {
        abortRef.current = null
        setStreaming(false)
        setStreamingText('')
      }
    },
    [streaming, useLiveApi, refreshSessions],
  )

  // Handle deep-linked ?q=... prompts (from SearchPalette or OrbitSummary follow-up)
  const pendingQuery = params.get('q')
  const handledQuery = useRef<string | null>(null)
  useEffect(() => {
    if (!pendingQuery || handledQuery.current === pendingQuery) return
    handledQuery.current = pendingQuery
    setParams(
      (p) => {
        const next = new URLSearchParams(p)
        next.delete('q')
        return next
      },
      { replace: true },
    )
    setActiveSessionId(null)
    setActiveTitle('New chat')
    setTurns([])
    void ask(pendingQuery)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingQuery])

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end', behavior: streamingText ? 'auto' : 'smooth' })
  }, [turns.length, streaming, streamingText])

  const suggestions = AI_PROMPT_SUGGESTIONS[persona] ?? AI_PROMPT_SUGGESTIONS.executive

  const groupedSessions = useMemo(() => {
    const groups: Record<'Today' | 'Yesterday' | 'Earlier', AiSessionSummary[]> = {
      Today: [],
      Yesterday: [],
      Earlier: [],
    }
    for (const s of sessions) {
      groups[sessionGroupLabel(s.lastMessageAt || s.createdAt)].push(s)
    }
    return groups
  }, [sessions])

  return (
    <div className="mx-auto flex h-full min-h-0 w-full max-w-[780px] flex-col bg-canvas">
      {/* Compact AI toolbar: History · Active thread · Effort pill · New chat */}
      <div className="flex shrink-0 items-center gap-2 border-b border-line bg-canvas px-3 py-2 md:px-8">
        <button
          type="button"
          onClick={() => {
            hapticLight()
            void refreshSessions()
            setHistoryOpen(true)
          }}
          aria-label="Chat history"
          className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-control border border-line bg-surface px-2.5 text-meta font-medium text-ink transition-colors hover:bg-hover active:scale-95"
        >
          <History size={15} className="text-ink-2" />
          <span>History</span>
          {sessions.length > 0 && (
            <span className="rounded-full bg-subtle px-1.5 text-[10px] font-semibold tnum text-ink-2">
              {sessions.length}
            </span>
          )}
        </button>

        <p className="min-w-0 flex-1 truncate text-center text-label font-semibold text-ink">
          {turns.length > 0 ? activeTitle : 'Orbit AI'}
        </p>

        <button
          type="button"
          onClick={() => {
            hapticSelection()
            setEffort((e) => (e === 'medium' ? 'low' : 'medium'))
          }}
          title={effort === 'medium' ? 'Medium thinking effort (balanced depth)' : 'Fast mode (lowest latency)'}
          aria-label={`Thinking effort: ${effort === 'medium' ? 'Medium' : 'Fast'}`}
          className={cn(
            'inline-flex h-9 shrink-0 items-center gap-1 rounded-control border px-2.5 text-meta font-medium transition-colors active:scale-95',
            effort === 'medium'
              ? 'border-ai-line bg-ai-soft text-ai'
              : 'border-line bg-surface text-ink-2 hover:bg-hover',
          )}
        >
          {effort === 'medium' ? <Sparkles size={13} /> : <Zap size={13} />}
          <span>{effort === 'medium' ? 'Medium' : 'Fast'}</span>
        </button>

        <IconButton
          label="New chat"
          onClick={startNewChat}
          className="shrink-0 rounded-control border border-line bg-surface hover:bg-hover"
        >
          <SquarePen size={16} />
        </IconButton>
      </div>

      {/* Scrollable conversation thread */}
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 md:px-8 md:py-5">
        {loadingSession ? (
          <div className="flex items-center gap-2 py-8 text-label text-ink-2">
            <OrbitMark size={16} live className="text-ink" />
            <span>Loading conversation…</span>
          </div>
        ) : turns.length === 0 && !streaming ? (
          <div className="pt-2 md:pt-8">
            <span className="mb-3.5 flex size-10 items-center justify-center rounded-[11px] bg-ai-soft shadow-[inset_0_0_0_1px_var(--color-ai-line)]">
              <OrbitMark size={22} className="text-ink" />
            </span>
            <h1 className="text-title font-semibold text-ink">Ask Orbit AI</h1>
            <p className="mt-1 max-w-[520px] text-body text-ink-2">
              Ask about tasks, issues, NCRs, safety permits, materials, or approvals across your assigned projects.
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-surface px-2.5 py-1 text-micro font-medium text-ink-2 shadow-[inset_0_0_0_1px_var(--color-line-strong)]">
                <Lock size={11} className="text-ok" />
                {usage
                  ? `${usage.companyName} · ${usage.allowedProjectCount} ${usage.allowedProjectCount === 1 ? 'project' : 'projects'}`
                  : `${scope.db.company.name} · ${scope.allowed.projects.length} projects`}
              </span>
              {usage && (
                <span className="inline-flex items-center gap-1 rounded-full bg-tint-soft px-2.5 py-1 text-micro font-medium tnum text-tint">
                  <Sparkles size={11} /> {usage.remainingToday}/{usage.dailyLimit} left today
                </span>
              )}
            </div>
            <p className="mb-1.5 mt-5 text-micro font-medium text-ink-3">Try asking</p>
            <div className="flex flex-col overflow-hidden rounded-panel bg-surface shadow-card">
              {suggestions.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => void ask(s)}
                  className="flex items-center gap-3 border-b border-line px-4 py-3 text-left text-body last:border-b-0 hover:bg-hover active:bg-subtle"
                >
                  <span className="min-w-0 flex-1">{s}</span>
                  <ChevronRight size={15} className="shrink-0 text-ink-3" />
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-6">
            {turns.map((t) =>
              t.role === 'user' ? (
                <UserTurn key={t.id} turn={t} />
              ) : (
                <OrbitTurn
                  key={t.id}
                  turn={t}
                  onActionDone={markActionDone}
                  createTask={createTask}
                  escalateIssue={escalateIssue}
                  escalateRFI={escalateRFI}
                  addDocument={addDocument}
                />
              ),
            )}

            {streaming && (
              <div className="min-w-0 animate-fade" role="status">
                <OrbitByline
                  note={effort === 'medium' ? 'Medium thinking' : 'Fast'}
                  className="mb-2"
                />
                {streamingText ? (
                  <p className="whitespace-pre-wrap text-[15px] leading-[23px] text-ink">
                    {streamingText}
                    <span className="ml-1 inline-block size-2 animate-pulse rounded-full bg-ai align-middle" />
                  </p>
                ) : (
                  <div className="flex items-center gap-2 text-label">
                    <OrbitMark size={16} live className="text-ink" />
                    <span className="ai-shimmer font-medium">{streamStatus}</span>
                  </div>
                )}
              </div>
            )}

            {turns.length > 0 && !streaming && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {suggestions
                  .filter((s) => !turns.some((t) => t.text === s))
                  .slice(0, 2)
                  .map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => void ask(s)}
                      className="rounded-full bg-surface px-3 py-1.5 text-left text-meta text-ink-2 shadow-[inset_0_0_0_1px_var(--color-line-strong)] hover:bg-hover hover:text-ink"
                    >
                      {s}
                    </button>
                  ))}
              </div>
            )}
          </div>
        )}
        <div ref={endRef} className="h-2" />
      </div>

      {/* Flush docked composer: sits cleanly above BottomNav when keyboard is closed, 0px above keyboard when open */}
      <div className="shrink-0 border-t border-line bg-canvas px-3 pb-[calc(var(--mobile-nav-h)+10px)] pt-2.5 md:border-t-0 md:px-8 md:pb-5">
        <form
          onSubmit={(e) => {
            e.preventDefault()
            if (streaming) stopStreaming()
            else void ask(input)
          }}
          className="flex items-center gap-2 rounded-[14px] bg-surface py-1.5 pl-3.5 pr-1.5 shadow-[0_0_0_1px_var(--color-line-strong),0_2px_10px_-4px_rgb(0_0_0/0.07)] transition-shadow focus-within:shadow-[0_0_0_1px_var(--color-tint),0_0_0_3px_var(--color-tint-soft)]"
        >
          <OrbitMark size={16} live={streaming} className="shrink-0 text-ink-2" />
          <input
            ref={inputRef}
            data-composer-input="true"
            value={input}
            maxLength={600}
            enterKeyHint="send"
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask about your assigned projects"
            aria-label="Ask Orbit AI"
            className="h-9 min-w-0 flex-1 bg-transparent text-[16px] text-ink outline-none placeholder:text-ink-3 focus:outline-none md:text-body"
          />
          {streaming ? (
            <button
              type="button"
              onClick={stopStreaming}
              aria-label="Stop generating"
              className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-ink text-surface transition-all active:scale-95"
            >
              <Square size={13} fill="currentColor" />
            </button>
          ) : (
            <button
              type="submit"
              disabled={!input.trim()}
              aria-label="Send question"
              className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-tint text-on-tint transition-all active:scale-95 disabled:bg-subtle disabled:text-ink-3"
            >
              <ArrowUp size={17} strokeWidth={2.2} />
            </button>
          )}
        </form>
      </div>

      {/* Chat History Sheet */}
      {historyOpen && (
        <Sheet
          title="AI chat history"
          subtitle="Saved securely to your organization account"
          onClose={() => setHistoryOpen(false)}
          footer={
            <Button variant="primary" icon={<SquarePen size={14} />} onClick={startNewChat}>
              New chat
            </Button>
          }
        >
          {sessions.length === 0 ? (
            <div className="py-10 text-center">
              <MessageSquare size={26} className="mx-auto text-ink-3" />
              <p className="mt-2 text-body font-medium text-ink">No saved chats yet</p>
              <p className="mt-0.5 text-meta text-ink-2">Your conversations with Orbit AI appear here.</p>
            </div>
          ) : (
            <div className="space-y-4">
              {(['Today', 'Yesterday', 'Earlier'] as const).map((group) => {
                const list = groupedSessions[group]
                if (!list.length) return null
                return (
                  <div key={group}>
                    <p className="mb-1.5 text-micro font-semibold uppercase tracking-wide text-ink-3">{group}</p>
                    <div className="overflow-hidden rounded-panel border border-line bg-surface">
                      {list.map((s) => {
                        const isCurrent = s.id === activeSessionId
                        return (
                          <div
                            key={s.id}
                            className={cn(
                              'flex items-center gap-2 border-b border-line px-3 py-2.5 last:border-b-0',
                              isCurrent && 'bg-tint-soft/50',
                            )}
                          >
                            <button
                              type="button"
                              onClick={() => void openSession(s.id)}
                              className="min-w-0 flex-1 text-left"
                            >
                              <p className="truncate text-label font-semibold text-ink">{s.title}</p>
                              <p className="mt-0.5 text-micro text-ink-3 tnum">
                                {s.turnCount} {s.turnCount === 1 ? 'message' : 'messages'} · {s.effort === 'medium' ? 'Medium' : 'Fast'} · {chatTime(s.lastMessageAt)}
                              </p>
                            </button>
                            <button
                              type="button"
                              aria-label={`Delete ${s.title}`}
                              onClick={() => void deleteSession(s.id)}
                              className="flex size-8 shrink-0 items-center justify-center rounded-control text-ink-3 hover:bg-bad-soft hover:text-bad"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        )
                      })}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </Sheet>
      )}
    </div>
  )
}

function UserTurn({ turn }: { turn: AskTurn }) {
  return (
    <div className="flex justify-end">
      <p className="max-w-[85%] rounded-[14px] rounded-br-[4px] bg-subtle px-3.5 py-2 text-body text-ink shadow-[inset_0_0_0_1px_var(--color-line)]">
        {turn.text}
      </p>
    </div>
  )
}

function OrbitTurn({
  turn,
  onActionDone,
  createTask,
  escalateIssue,
  escalateRFI,
  addDocument,
}: {
  turn: AskTurn
  onActionDone: (tid: string, actionId: string, doneLabel: string, doneRef?: RecordRef) => void
  createTask: ReturnType<typeof useOrbit.getState>['createTask']
  escalateIssue: ReturnType<typeof useOrbit.getState>['escalateIssue']
  escalateRFI: ReturnType<typeof useOrbit.getState>['escalateRFI']
  addDocument: ReturnType<typeof useOrbit.getState>['addDocument']
}) {
  const { open } = useRecord()
  return (
    <div className="min-w-0 animate-fade">
      <OrbitByline note={chatTime(turn.at)} className="mb-2" />
      <p className="whitespace-pre-wrap text-[15px] leading-[23px] text-ink">{turn.text}</p>
      {turn.items && turn.items.length > 0 && (
        <ol className="mt-3 overflow-hidden rounded-panel bg-surface shadow-card">
          {turn.items.map((it, i) => {
            const body = (
              <>
                <span className="w-5 shrink-0 pt-px text-meta font-medium tnum text-ink-3">
                  {String(i + 1).padStart(2, '0')}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-body font-medium text-ink">{it.title}</span>
                  {it.lines.map(
                    (l, n) =>
                      l && (
                        <span key={n} className="mt-0.5 block text-label text-ink-2">
                          {l}
                        </span>
                      ),
                  )}
                </span>
                {it.ref && <ChevronRight size={15} className="mt-0.5 shrink-0 text-ink-3" />}
              </>
            )
            return (
              <li key={i} className="border-b border-line last:border-b-0">
                {it.ref ? (
                  <button
                    type="button"
                    onClick={() => open(it.ref!)}
                    className="flex w-full gap-2 px-3.5 py-3 text-left hover:bg-hover active:bg-subtle"
                  >
                    {body}
                  </button>
                ) : (
                  <div className="flex gap-2 px-3.5 py-3">{body}</div>
                )}
              </li>
            )
          })}
        </ol>
      )}
      {turn.actions && turn.actions.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-2">
          {turn.actions.map((a, i) => (
            <ActionButton
              key={a.id}
              action={a}
              turnId={turn.id}
              primary={i === 0}
              onDone={onActionDone}
              createTask={createTask}
              escalateIssue={escalateIssue}
              escalateRFI={escalateRFI}
              addDocument={addDocument}
            />
          ))}
        </div>
      )}
      {turn.sources && turn.sources.length > 0 && (
        <div className="mt-3">
          <p className="mb-1.5 text-micro font-medium text-ink-3">Orbit read</p>
          <div className="flex flex-wrap gap-1.5">
            {turn.sources.map((s) => (
              <button
                key={`${s.ref.kind}-${s.ref.id}`}
                type="button"
                onClick={() => open(s.ref)}
                className="max-w-full truncate rounded-full bg-surface px-2.5 py-1 text-micro font-medium text-ink-2 shadow-[inset_0_0_0_1px_var(--color-line-strong)] transition-colors hover:bg-hover hover:text-ink"
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

function ActionButton({
  action,
  turnId,
  primary,
  onDone,
  createTask,
  escalateIssue,
  escalateRFI,
  addDocument,
}: {
  action: AskAction
  turnId: string
  primary: boolean
  onDone: (tid: string, actionId: string, doneLabel: string, doneRef?: RecordRef) => void
  createTask: ReturnType<typeof useOrbit.getState>['createTask']
  escalateIssue: ReturnType<typeof useOrbit.getState>['escalateIssue']
  escalateRFI: ReturnType<typeof useOrbit.getState>['escalateRFI']
  addDocument: ReturnType<typeof useOrbit.getState>['addDocument']
}) {
  const { open } = useRecord()
  const { user, db, selection } = useScope()
  const [busy, setBusy] = useState(false)
  const done = !!action.doneLabel

  const run = () => {
    switch (action.type) {
      case 'create_followup': {
        const projectId = action.projectId ?? (selection !== 'all' ? selection : user.projectIds[0])
        const assigneeId = action.assigneeId ?? user.id
        const t = createTask({
          title: action.title ?? 'Follow up',
          description: 'Made from Ask Orbit AI.',
          projectId,
          assigneeId,
          due: todayIST(),
          priority: 'high',
          related: action.ref ? [action.ref] : [],
        })
        const ref: RecordRef = { kind: 'task', id: t.id }
        onDone(turnId, action.id, `${t.code} made`, ref)
        toast(
          `Follow-up given to ${assigneeId === user.id ? 'you' : db.users.find((u) => u.id === assigneeId)?.name}`,
          { ref },
        )
        break
      }
      case 'escalate': {
        if (!action.ref) break
        if (action.ref.kind === 'rfi') escalateRFI(action.ref.id, 'Sent to senior from Ask Orbit AI. Answer is late.')
        else escalateIssue(action.ref.id, 'Sent to senior from Ask Orbit AI. Needs a decision.')
        onDone(turnId, action.id, 'Sent to senior', action.ref)
        toast('Sent to senior', { ref: action.ref })
        break
      }
      case 'generate_report': {
        setBusy(true)
        setTimeout(() => {
          const title = action.reportTitle ?? 'Orbit report'
          const body = reportBody(title, action.reportBody ?? '')
          const projectId = action.projectId ?? user.projectIds[0]
          const doc = addDocument({
            name: `${title}.txt`,
            size: body.length,
            category: 'Site report',
            projectId,
            summary: 'Made from Ask Orbit AI.',
          })
          downloadText(`${title.replace(/[^\w\- ]+/g, '')}.txt`, body)
          onDone(turnId, action.id, 'Report saved', { kind: 'document', id: doc.id })
          toast('Report saved in project documents', { ref: { kind: 'document', id: doc.id } })
          setBusy(false)
        }, 350)
        break
      }
      case 'open_form':
      case 'assign_task': {
        const { completesTaskId, ...prefill } = (action.prefill ?? {}) as Record<string, unknown> & {
          completesTaskId?: string
        }
        openForm({ kind: action.form ?? 'task', prefill, completesTaskId })
        break
      }
    }
  }

  if (done) {
    return (
      <button
        type="button"
        onClick={() => action.doneRef && open(action.doneRef)}
        className={cn(
          'inline-flex h-8 items-center gap-1.5 rounded-control px-2 text-meta font-medium text-ok max-md:h-9',
          action.doneRef && 'hover:bg-subtle',
        )}
      >
        <Check size={13} /> {action.doneLabel}
      </button>
    )
  }
  return (
    <Button size="sm" variant={primary ? 'primary' : 'secondary'} loading={busy} onClick={run}>
      {action.label}
    </Button>
  )
}
