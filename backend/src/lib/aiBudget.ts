import type { AuthUser, WorkerEnv } from '../types'
import { sha256Hex } from './crypto'

const USD_TO_INR = 86.0 // Conservative buffer so ₹850 cap safely stays under ₹900

const MODEL_PRICING_PER_1M: Record<string, { inputUsd: number; outputUsd: number; cachedInputUsd: number }> = {
  'gemini-3.1-flash-lite': { inputUsd: 0.1, outputUsd: 0.4, cachedInputUsd: 0.01 },
  'gemini-3.5-flash-lite': { inputUsd: 0.15, outputUsd: 0.6, cachedInputUsd: 0.015 },
  'gemini-2.5-flash-lite': { inputUsd: 0.1, outputUsd: 0.4, cachedInputUsd: 0.01 },
  'gemini-2.5-flash': { inputUsd: 0.3, outputUsd: 2.5, cachedInputUsd: 0.03 },
  'gemini-3-flash-preview': { inputUsd: 0.35, outputUsd: 2.5, cachedInputUsd: 0.035 },
  'gemini-3.8-flash': { inputUsd: 0.35, outputUsd: 2.5, cachedInputUsd: 0.035 },
  'gemini-helium': { inputUsd: 0.5, outputUsd: 3.0, cachedInputUsd: 0.05 },
  'gemini-4-hydrogen': { inputUsd: 1.5, outputUsd: 7.5, cachedInputUsd: 0.075 },
}

export function estimateCost(
  model: string,
  inputTokens: number,
  outputTokens: number,
  cachedTokens = 0,
): { costUsd: number; costInr: number } {
  const pricing = MODEL_PRICING_PER_1M[model] || MODEL_PRICING_PER_1M['gemini-3.1-flash-lite']
  const uncachedIn = Math.max(0, inputTokens - cachedTokens)
  const costUsd =
    (uncachedIn * pricing.inputUsd +
      cachedTokens * pricing.cachedInputUsd +
      outputTokens * pricing.outputUsd) /
    1_000_000
  return {
    costUsd: Number(costUsd.toFixed(6)),
    costInr: Number((costUsd * USD_TO_INR).toFixed(5)),
  }
}

export interface BudgetCheckResult {
  allowed: boolean
  code?: 'AI_DISABLED' | 'RATE_LIMITED' | 'USER_DAILY_LIMIT' | 'ORG_BUDGET_REACHED' | 'GLOBAL_BUDGET_REACHED'
  message?: string
  dailyLimit: number
  usedToday: number
  remainingToday: number
  monthSpendInr: number
  companyBudgetInr: number
  globalSpendInr: number
  globalCapInr: number
}

export async function checkAiBudgetAndRateLimit(
  env: WorkerEnv,
  user: AuthUser,
  options?: { readOnly?: boolean },
): Promise<BudgetCheckResult> {
  const dailyLimit = Math.max(5, Number(env.AI_USER_DAILY_LIMIT || '40'))
  const globalCapInr = Math.max(10, Number(env.AI_GLOBAL_BUDGET_INR || '850'))

  const minuteBucket = Math.floor(Date.now() / 60_000)
  const rlKey = `ai:rl:${user.id}:${minuteBucket}`
  const curMinCount = options?.readOnly ? 0 : Number((await env.KV.get(rlKey)) || '0')
  if (!options?.readOnly && curMinCount >= 12) {
    return {
      allowed: false,
      code: 'RATE_LIMITED',
      message: 'You are asking too quickly. Please wait a minute before sending another AI question.',
      dailyLimit,
      usedToday: 0,
      remainingToday: 0,
      monthSpendInr: 0,
      companyBudgetInr: 0,
      globalSpendInr: 0,
      globalCapInr,
    }
  }

  const todayStart = `${new Date().toISOString().slice(0, 10)}T00:00:00.000Z`
  const monthStart = `${new Date().toISOString().slice(0, 7)}-01T00:00:00.000Z`

  const [companyRow, userTodayRow, orgMonthRow, globalRow] = await Promise.all([
    env.DB.prepare(`SELECT ai_enabled, ai_monthly_budget_inr FROM companies WHERE id = ? LIMIT 1`)
      .bind(user.companyId)
      .first<{ ai_enabled: number | null; ai_monthly_budget_inr: number | null }>(),
    env.DB.prepare(
      `SELECT COUNT(*) AS cnt FROM ai_usage_logs
       WHERE user_id = ? AND created_at >= ? AND cached = 0 AND blocked_reason IS NULL`,
    )
      .bind(user.id, todayStart)
      .first<{ cnt: number }>(),
    env.DB.prepare(
      `SELECT COALESCE(SUM(cost_inr), 0) AS spend FROM ai_usage_logs
       WHERE company_id = ? AND created_at >= ?`,
    )
      .bind(user.companyId, monthStart)
      .first<{ spend: number }>(),
    env.DB.prepare(`SELECT COALESCE(SUM(cost_inr), 0) AS spend FROM ai_usage_logs`).first<{ spend: number }>(),
  ])

  const aiEnabled = companyRow?.ai_enabled !== 0
  const companyBudgetInr = Number(companyRow?.ai_monthly_budget_inr ?? 250)
  const usedToday = userTodayRow?.cnt ?? 0
  const remainingToday = Math.max(0, dailyLimit - usedToday)
  const monthSpendInr = Number((orgMonthRow?.spend ?? 0).toFixed(4))
  const globalSpendInr = Number((globalRow?.spend ?? 0).toFixed(4))

  if (!aiEnabled) {
    return {
      allowed: false,
      code: 'AI_DISABLED',
      message: 'Orbit AI is currently disabled for your organization. Contact your Orbit administrator.',
      dailyLimit,
      usedToday,
      remainingToday,
      monthSpendInr,
      companyBudgetInr,
      globalSpendInr,
      globalCapInr,
    }
  }

  if (usedToday >= dailyLimit && user.role !== 'super_admin') {
    return {
      allowed: false,
      code: 'USER_DAILY_LIMIT',
      message: `You have reached your daily limit of ${dailyLimit} AI queries. Your quota resets at midnight UTC.`,
      dailyLimit,
      usedToday,
      remainingToday: 0,
      monthSpendInr,
      companyBudgetInr,
      globalSpendInr,
      globalCapInr,
    }
  }

  if (monthSpendInr >= companyBudgetInr && user.role !== 'super_admin') {
    return {
      allowed: false,
      code: 'ORG_BUDGET_REACHED',
      message: 'Your organization has reached its monthly AI usage allowance. Contact your Orbit Super-Admin to extend it.',
      dailyLimit,
      usedToday,
      remainingToday,
      monthSpendInr,
      companyBudgetInr,
      globalSpendInr,
      globalCapInr,
    }
  }

  if (globalSpendInr >= globalCapInr) {
    return {
      allowed: false,
      code: 'GLOBAL_BUDGET_REACHED',
      message: 'Orbit AI has paused to protect the configured API budget limit. Please contact the platform administrator.',
      dailyLimit,
      usedToday,
      remainingToday,
      monthSpendInr,
      companyBudgetInr,
      globalSpendInr,
      globalCapInr,
    }
  }

  if (!options?.readOnly) {
    await env.KV.put(rlKey, String(curMinCount + 1), { expirationTtl: 90 })
  }

  return {
    allowed: true,
    dailyLimit,
    usedToday,
    remainingToday,
    monthSpendInr,
    companyBudgetInr,
    globalSpendInr,
    globalCapInr,
  }
}

export async function buildAiCacheKey(
  user: AuthUser,
  projectScope: string,
  syncVersion: string,
  prompt: string,
  effort: 'low' | 'medium' = 'medium',
): Promise<string> {
  const normalized = prompt.trim().toLowerCase().replace(/\s+/g, ' ')
  const digest = await sha256Hex(
    `v2|${user.companyId}|${user.id}|${user.role}|${projectScope}|${syncVersion}|${effort}|${normalized}`,
  )
  return `ai:cache:${user.companyId}:${digest.slice(0, 32)}`
}
