import { useEffect, useRef, useState } from 'react'
import { ArrowUp, Check, ChevronRight, RotateCcw } from 'lucide-react'
import { OrbitByline, OrbitMark } from '@/components/ui/orbit'
import { useSearchParams } from 'react-router-dom'
import { Button } from '@/components/ui/controls'
import { useRecord } from '@/components/records/useRecord'
import { useOrbit } from '@/store/useOrbitStore'
import { openForm, toast } from '@/store/ui'
import { todayIST, nowISO } from '@/data/clock'
import { chatTime, cn } from '@/utils/format'
import { downloadText, reportBody } from '@/utils/download'
import { answer, SUGGESTIONS } from '@/utils/mock-ai'
import { useScope } from '@/utils/scope'
import type { AskAction, AskTurn, RecordRef } from '@/types'

let turnSeq = 0
const turnId = () => `turn-${Date.now()}-${++turnSeq}`

export function AskPage() {
  const scope = useScope()
  const persona = useOrbit((s) => s.persona)
  const turns = useOrbit((s) => s.db.ask[s.persona])
  const addTurn = useOrbit((s) => s.addAskTurn)
  const clear = useOrbit((s) => s.clearAsk)
  const [input, setInput] = useState('')
  const [thinking, setThinking] = useState(false)
  const [params, setParams] = useSearchParams()
  const end = useRef<HTMLDivElement>(null)
  const scopeRef = useRef(scope)
  scopeRef.current = scope

  const ask = (text: string) => {
    const q = text.trim()
    if (!q || thinking) return
    setInput('')
    addTurn({ id: turnId(), role: 'user', text: q, at: nowISO() })
    setThinking(true)
    // A short pause: long enough to read as work, short enough not to get in the way
    setTimeout(() => {
      const res = answer(q, scopeRef.current)
      addTurn({ id: turnId(), role: 'orbit', at: nowISO(), ...res })
      setThinking(false)
    }, 520)
  }

  const pending = params.get('q')
  const handled = useRef<string | null>(null)
  useEffect(() => {
    // Effects can fire twice for one navigation; a question should only be asked once
    if (!pending || handled.current === pending) return
    handled.current = pending
    setParams(
      (p) => {
        const n = new URLSearchParams(p)
        n.delete('q')
        return n
      },
      { replace: true },
    )
    ask(pending)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pending])

  useEffect(() => {
    end.current?.scrollIntoView({ block: 'end' })
  }, [turns.length, thinking])

  const suggestions = SUGGESTIONS[persona]

  return (
    <div className="mx-auto flex min-h-[calc(100dvh-210px)] w-full max-w-[760px] flex-col px-4 md:min-h-[calc(100dvh-57px)] md:px-8">
      <div className="flex-1 py-4 md:py-6">
        {turns.length === 0 && !thinking && (
          <div className="pt-2 md:pt-12">
            <span className="mb-4 flex size-10 items-center justify-center rounded-[11px] bg-ai-soft shadow-[inset_0_0_0_1px_var(--color-ai-line)]">
              <OrbitMark size={22} className="text-ink" />
            </span>
            <h1 className="text-hero font-semibold">Ask Orbit</h1>
            <p className="mt-1 max-w-[520px] text-body text-ink-2">Ask about stopped work, approvals, materials and site work. Every answer shows the items it came from.</p>
            <p className="mb-1.5 mt-7 text-micro font-medium text-ink-3">Try asking</p>
            <div className="flex flex-col overflow-hidden rounded-panel bg-surface shadow-card">
              {suggestions.map((s) => (
                <button key={s} onClick={() => ask(s)} className="flex items-center gap-3 border-b border-line px-4 py-2.5 text-left text-body last:border-b-0 hover:bg-hover max-md:py-3.5">
                  <span className="min-w-0 flex-1">{s}</span>
                  <ChevronRight size={15} className="shrink-0 text-ink-3" />
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="flex flex-col gap-7">
          {turns.map((t) => (t.role === 'user' ? <UserTurn key={t.id} turn={t} /> : <OrbitTurn key={t.id} turn={t} />))}
          {thinking && (
            <div className="flex items-center gap-2 text-label" role="status">
              <OrbitMark size={16} live className="text-ink" />
              <span className="ai-shimmer font-medium">Reading your project items</span>
            </div>
          )}
        </div>
        {turns.length > 0 && !thinking && (
          <div className="mt-6 flex flex-wrap gap-1.5">
            {suggestions.filter((s) => !turns.some((t) => t.text === s)).slice(0, 3).map((s) => (
              <button key={s} onClick={() => ask(s)} className="rounded-full px-3 py-1.5 text-left text-meta text-ink-2 shadow-[inset_0_0_0_1px_var(--color-line-strong)] hover:bg-hover hover:text-ink max-md:py-2">
                {s}
              </button>
            ))}
          </div>
        )}
        <div ref={end} className="scroll-mb-32 md:scroll-mb-28" />
      </div>

      <div className="ask-composer sticky bottom-[calc(58px+var(--safe-bottom))] -mx-4 border-t border-line bg-canvas/90 px-4 py-3 backdrop-blur-xl md:bottom-0 md:mx-0 md:border-t-0 md:bg-gradient-to-t md:from-canvas md:from-70% md:to-transparent md:px-0 md:pb-5 md:pt-6 md:backdrop-blur-none">
        <form
          onSubmit={(e) => {
            e.preventDefault()
            ask(input)
          }}
          className="flex items-center gap-2 rounded-[12px] bg-surface py-1.5 pl-3.5 pr-1.5 shadow-[0_0_0_1px_var(--color-line-strong),0_4px_16px_-6px_rgb(0_0_0/0.08)] transition-shadow focus-within:shadow-[0_0_0_1px_var(--color-tint),0_0_0_4px_var(--color-tint-soft)]"
        >
          <OrbitMark size={16} className="text-ink-2" />
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask about your projects"
            aria-label="Type your question"
            className="h-9 min-w-0 flex-1 bg-transparent text-body outline-none placeholder:text-ink-3 focus:outline-none"
          />
          <button type="submit" disabled={!input.trim() || thinking} aria-label="Send question" className="flex size-9 shrink-0 items-center justify-center rounded-[9px] bg-tint text-on-tint transition-all active:scale-95 disabled:bg-subtle disabled:text-ink-3">
            <ArrowUp size={16} />
          </button>
        </form>
        <div className="mt-1.5 flex items-center justify-between gap-3">
          <p className="text-micro text-ink-3">These answers are a sample. No AI is connected.</p>
          {turns.length > 0 && (
            <button onClick={clear} className="flex shrink-0 items-center gap-1 text-micro font-medium text-ink-3 hover:text-ink">
              <RotateCcw size={11} /> Clear
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

function UserTurn({ turn }: { turn: AskTurn }) {
  return (
    <div className="flex justify-end">
      <p className="max-w-[85%] rounded-[14px] rounded-br-[4px] bg-subtle px-3.5 py-2 text-body shadow-[inset_0_0_0_1px_var(--color-line)]">{turn.text}</p>
    </div>
  )
}

function OrbitTurn({ turn }: { turn: AskTurn }) {
  const { open } = useRecord()
  return (
    <div className="min-w-0 animate-fade">
      <OrbitByline note={chatTime(turn.at)} className="mb-2" />
      <p className="text-[15px] leading-[23px]">{turn.text}</p>
      {turn.items && turn.items.length > 0 && (
        <ol className="mt-3 overflow-hidden rounded-panel bg-surface shadow-card">
          {turn.items.map((it, i) => {
            const body = (
              <>
                <span className="w-5 shrink-0 pt-px text-meta font-medium tnum text-ink-3">{String(i + 1).padStart(2, '0')}</span>
                <span className="min-w-0 flex-1">
                  <span className="block text-body font-medium">{it.title}</span>
                  {it.lines.map((l, n) => l && <span key={n} className="mt-0.5 block text-label text-ink-2">{l}</span>)}
                </span>
                {it.ref && <ChevronRight size={15} className="mt-0.5 shrink-0 text-ink-3" />}
              </>
            )
            return (
              <li key={i} className="border-b border-line last:border-b-0">
                {it.ref ? (
                  <button onClick={() => open(it.ref!)} className="flex w-full gap-2 px-3.5 py-3 text-left hover:bg-hover">{body}</button>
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
          {turn.actions.map((a, i) => <ActionButton key={a.id} action={a} turnId={turn.id} primary={i === 0} />)}
        </div>
      )}
      {turn.sources && turn.sources.length > 0 && (
        <p className="mt-3 text-meta text-ink-3">
          Orbit read:{' '}
          {turn.sources.map((s, i) => (
            <span key={`${s.ref.kind}-${s.ref.id}`}>
              {i > 0 && ', '}
              <button onClick={() => open(s.ref)} className="text-ink-2 underline decoration-line-strong underline-offset-2 hover:text-ink hover:decoration-ink">{s.label}</button>
            </span>
          ))}
        </p>
      )}
    </div>
  )
}

function ActionButton({ action, turnId, primary }: { action: AskAction; turnId: string; primary: boolean }) {
  const { open } = useRecord()
  const { user, db, selection } = useScope()
  const createTask = useOrbit((s) => s.createTask)
  const escalateIssue = useOrbit((s) => s.escalateIssue)
  const escalateRFI = useOrbit((s) => s.escalateRFI)
  const addDocument = useOrbit((s) => s.addDocument)
  const markDone = useOrbit((s) => s.markAskActionDone)
  const [busy, setBusy] = useState(false)
  const done = !!action.doneLabel

  const run = () => {
    switch (action.type) {
      case 'create_followup': {
        const projectId = action.projectId ?? (selection !== 'all' ? selection : user.projectIds[0])
        const assigneeId = action.assigneeId ?? user.id
        const t = createTask({
          title: action.title ?? 'Follow up', description: 'Made from Ask Orbit.', projectId, assigneeId, due: todayIST(), priority: 'high',
          related: action.ref ? [action.ref] : [],
        })
        const ref: RecordRef = { kind: 'task', id: t.id }
        markDone(turnId, action.id, `${t.code} made`, ref)
        toast(`Follow-up given to ${assigneeId === user.id ? 'you' : db.users.find((u) => u.id === assigneeId)?.name}`, { ref })
        break
      }
      case 'escalate': {
        if (!action.ref) break
        if (action.ref.kind === 'rfi') escalateRFI(action.ref.id, 'Sent to senior from Ask Orbit. Answer is late.')
        else escalateIssue(action.ref.id, 'Sent to senior from Ask Orbit. Needs a decision.')
        markDone(turnId, action.id, 'Sent to senior', action.ref)
        toast('Sent to senior', { ref: action.ref })
        break
      }
      case 'generate_report': {
        setBusy(true)
        setTimeout(() => {
          const title = action.reportTitle ?? 'Orbit report'
          const body = reportBody(title, action.reportBody ?? '')
          const projectId = action.projectId ?? user.projectIds[0]
          const doc = addDocument({ name: `${title}.txt`, size: body.length, category: 'Site report', projectId, summary: 'Made from Ask Orbit.' })
          downloadText(`${title.replace(/[^\w\- ]+/g, '')}.txt`, body)
          markDone(turnId, action.id, 'Report saved', { kind: 'document', id: doc.id })
          toast('Report saved in project documents', { ref: { kind: 'document', id: doc.id } })
          setBusy(false)
        }, 400)
        break
      }
      case 'open_form':
      case 'assign_task': {
        const { completesTaskId, ...prefill } = (action.prefill ?? {}) as Record<string, unknown> & { completesTaskId?: string }
        openForm({ kind: action.form ?? 'task', prefill, completesTaskId })
        break
      }
    }
  }

  if (done) {
    return (
      <button onClick={() => action.doneRef && open(action.doneRef)} className={cn('inline-flex h-8 items-center gap-1.5 rounded-control px-2 text-meta font-medium text-ok max-md:h-9', action.doneRef && 'hover:bg-subtle')}>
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
