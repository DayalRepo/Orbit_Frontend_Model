import { Fragment, useEffect, useState } from 'react'
import { ChevronDown, RefreshCw, Sparkles, WifiOff } from 'lucide-react'
import { Link } from 'react-router-dom'
import { AskInline, OrbitByline, OrbitMark } from '@/components/ui/orbit'
import { apiRequest } from '@/services/apiClient'
import { env } from '@/services/env'
import { useOrbit } from '@/store/useOrbitStore'
import { useScope } from '@/utils/scope'
import { cn, fmtTime } from '@/utils/format'

type Tone = 'tint' | 'alert' | 'quiet'

interface SummaryTrigger {
  text: string
  tone?: Tone
  to?: string
}

type SummaryPiece = string | SummaryTrigger
type SummarySentence = SummaryPiece[]

interface RemoteDailySummary {
  role: string
  mode: 'home' | 'project'
  projectId: string | null
  scopeLabel: string
  generatedAt: string
  sentences: SummarySentence[]
  cached?: boolean
}

interface RemoteAiBrief {
  brief: string
  model: string
  scopeLabel: string
  generatedAt: string
  cached?: boolean
}

const summaryMemoryCache = new Map<string, RemoteDailySummary>()
const briefMemoryCache = new Map<string, RemoteAiBrief>()

const weekday = () =>
  new Intl.DateTimeFormat('en-IN', {
    weekday: 'long',
    day: 'numeric',
    month: 'short',
    timeZone: 'Asia/Kolkata',
  }).format(new Date())

function TriggerWord({ trigger }: { trigger: SummaryTrigger }) {
  const { text, tone = 'tint', to } = trigger
  const style = cn(
    'whitespace-nowrap font-medium underline decoration-[1.5px] underline-offset-[4px] transition-colors active:opacity-70',
    tone === 'tint' && 'text-tint decoration-tint/30 hover:decoration-tint',
    tone === 'alert' && 'text-accent decoration-accent/30 hover:decoration-accent',
    tone === 'quiet' && 'text-ink decoration-line-strong hover:decoration-ink',
  )
  if (to) {
    return (
      <Link to={to} className={style}>
        {text}
      </Link>
    )
  }
  return <span className={style}>{text}</span>
}

function renderSentence(sentence: SummarySentence) {
  return sentence.map((piece, j) =>
    typeof piece === 'string' ? <Fragment key={j}>{piece}</Fragment> : <TriggerWord key={j} trigger={piece} />,
  )
}

/**
 * 100% Cloudflare backend-driven Orbit Summary across all 7 active site roles & Project Overview.
 * Reads live RBAC-scoped operational briefings from GET /v1/summary/daily (KV-cached, <40ms, ₹0)
 * with an optional 1-tap Gemini AI brief via POST /v1/summary/ai-brief (medium thinking effort).
 */
export function OrbitSummary({
  projectId = 'all',
  mode = 'home',
  compact = false,
  className,
}: {
  projectId?: string
  mode?: 'home' | 'project'
  compact?: boolean
  className?: string
}) {
  const { user } = useScope()
  const activityVersion = useOrbit((s) => `${s.db.activity[0]?.id ?? '0'}:${s.db.tasks.length}:${s.db.issues.length}:${s.db.ncrs?.length ?? 0}`)
  const cacheKey = `${user.id}:${user.role}:${mode}:${projectId}`

  const [data, setData] = useState<RemoteDailySummary | null>(() => summaryMemoryCache.get(cacheKey) ?? null)
  const [loading, setLoading] = useState<boolean>(() => !summaryMemoryCache.has(cacheKey))
  const [offline, setOffline] = useState(false)
  const [expanded, setExpanded] = useState(false)

  const [aiBrief, setAiBrief] = useState<RemoteAiBrief | null>(() => briefMemoryCache.get(cacheKey) ?? null)
  const [briefLoading, setBriefLoading] = useState(false)
  const [briefError, setBriefError] = useState<string | null>(null)

  const useLiveApi = env.dataMode === 'api' && Boolean(env.apiBaseUrl) && import.meta.env.MODE !== 'test'

  useEffect(() => {
    setData(summaryMemoryCache.get(cacheKey) ?? null)
    setAiBrief(briefMemoryCache.get(cacheKey) ?? null)
    setBriefError(null)
    if (!useLiveApi) {
      setLoading(false)
      return
    }
    let alive = true
    if (!summaryMemoryCache.has(cacheKey)) setLoading(true)
    setOffline(false)

    const qs = new URLSearchParams({ projectId, mode }).toString()
    void apiRequest<RemoteDailySummary>(`/v1/summary/daily?${qs}`)
      .then((res) => {
        if (!alive) return
        summaryMemoryCache.set(cacheKey, res)
        setData(res)
        setOffline(false)
      })
      .catch(() => {
        if (!alive) return
        if (!summaryMemoryCache.has(cacheKey)) setOffline(true)
      })
      .finally(() => {
        if (alive) setLoading(false)
      })

    return () => {
      alive = false
    }
  }, [cacheKey, projectId, mode, activityVersion, useLiveApi])

  const loadAiBrief = async () => {
    if (!useLiveApi || briefLoading) return
    setBriefLoading(true)
    setBriefError(null)
    try {
      const res = await apiRequest<RemoteAiBrief>('/v1/summary/ai-brief', {
        method: 'POST',
        timeoutMs: 60_000,
        body: JSON.stringify({ projectId, mode }),
      })
      briefMemoryCache.set(cacheKey, res)
      setAiBrief(res)
    } catch (err) {
      setBriefError(err instanceof Error ? err.message : 'Unable to generate AI brief right now.')
    } finally {
      setBriefLoading(false)
    }
  }

  const sentences = data?.sentences ?? []

  return (
    <section
      aria-label={mode === 'project' ? 'Project Orbit summary' : 'Orbit daily summary'}
      className={cn('animate-fade overflow-hidden rounded-panel bg-surface shadow-card', className)}
    >
      <div className={cn(compact ? 'px-4 py-3.5 md:px-5' : 'px-4 py-4 md:px-6 md:py-5')}>
        <div className="mb-2 flex items-center justify-between gap-2">
          <OrbitByline
            note={
              data?.generatedAt
                ? `${mode === 'project' ? 'Live project summary' : weekday()} · ${fmtTime(data.generatedAt)}`
                : weekday()
            }
          />
          {useLiveApi && (
            <button
              type="button"
              disabled={briefLoading}
              onClick={() => void loadAiBrief()}
              className={cn(
                'inline-flex h-7 shrink-0 items-center gap-1 rounded-full border px-2.5 text-micro font-medium transition-colors active:scale-95',
                aiBrief
                  ? 'border-ai-line bg-ai-soft text-ai'
                  : 'border-line bg-canvas text-ink-2 hover:bg-hover hover:text-ink',
              )}
            >
              {briefLoading ? (
                <RefreshCw size={11} className="animate-spin" />
              ) : (
                <Sparkles size={11} className="text-ai" />
              )}
              <span>{briefLoading ? 'Drafting…' : aiBrief ? 'Refresh AI brief' : 'AI brief'}</span>
            </button>
          )}
        </div>

        {loading && !data ? (
          <div className="space-y-2 py-1" aria-busy="true">
            <div className="h-4 w-11/12 animate-pulse rounded bg-subtle" />
            <div className="h-4 w-3/4 animate-pulse rounded bg-subtle" />
          </div>
        ) : offline && !data ? (
          <p className="flex items-center gap-2 text-label text-ink-2">
            <WifiOff size={14} className="shrink-0 text-warn" />
            <span>Reconnect to Orbit Cloud to refresh your live summary.</span>
          </p>
        ) : sentences.length > 0 ? (
          <p
            className={cn(
              'max-w-[660px] text-pretty text-ink-2',
              compact ? 'text-[14.5px] leading-[22px]' : 'text-[15.5px] leading-[24px] md:text-lead',
            )}
          >
            {renderSentence(sentences[0])}
          </p>
        ) : (
          <p className="text-label text-ink-2">Syncing your live site summary from Orbit Cloud…</p>
        )}

        {aiBrief && (
          <div className="mt-3 flex items-start gap-2 rounded-[10px] bg-ai-soft/75 px-3 py-2.5 shadow-[inset_0_0_0_1px_var(--color-ai-line)]">
            <OrbitMark size={15} className="mt-0.5 shrink-0 text-ai" />
            <p className="min-w-0 flex-1 text-label leading-relaxed text-ink">{aiBrief.brief}</p>
          </div>
        )}

        {briefError && <p className="mt-2 text-meta text-accent">{briefError}</p>}

        {sentences.length > 1 && (
          <button
            type="button"
            onClick={() => setExpanded(!expanded)}
            aria-expanded={expanded}
            className="mt-2.5 inline-flex min-h-8 items-center gap-1.5 text-label font-medium text-tint hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tint"
          >
            {expanded ? 'Hide briefing' : 'Full briefing'}
            <ChevronDown size={15} className={cn('transition-transform', expanded && 'rotate-180')} />
          </button>
        )}
      </div>

      {expanded && sentences.length > 1 && (
        <div className={cn('border-t border-line', compact ? 'px-4 py-3.5 md:px-5' : 'px-4 py-4 md:px-6')}>
          <div className="max-w-[660px] space-y-2 text-body leading-6 text-ink-2">
            {sentences.slice(1).map((sentence, i) => (
              <p key={i}>{renderSentence(sentence)}</p>
            ))}
          </div>
          <AskInline placeholder="Ask Orbit a follow-up" className="mt-3.5" />
        </div>
      )}
    </section>
  )
}
