import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import {
  constantTimeEqual,
  normalizePhoneE164,
  randomOtpDigits,
  sha256Hex,
  signJwt,
  verifyJwt,
} from '../src/lib/crypto'
import { canAccessProject, canSeeFinance, stripProjectFinancials } from '../src/lib/scope'
import { sanitizeAiPayload, sanitizeAiText } from '../src/lib/aiSecurity'
import { estimateCost } from '../src/lib/aiBudget'
import { matchConversationalFastPath } from '../src/lib/aiContext'
import type { AuthUser } from '../src/types'

describe('Orbit Cloudflare backend security & RBAC primitives', () => {
  it('normalizes E.164 international and 10-digit Indian mobile numbers', () => {
    expect(normalizePhoneE164('+91 90000 00001')).toBe('+919000000001')
    expect(normalizePhoneE164('9000000001')).toBe('+919000000001')
    expect(normalizePhoneE164('+971-50-123-4567')).toBe('+971501234567')
    expect(normalizePhoneE164('+61 412 345 678')).toBe('+61412345678')
    expect(normalizePhoneE164('+44 7700 900077')).toBe('+447700900077')
    expect(normalizePhoneE164('+1 (416) 555-0199')).toBe('+14165550199')
    expect(normalizePhoneE164('1234')).toBeNull()
  })

  it('generates unbiased 6-digit OTPs and compares hashes in constant time', async () => {
    const otp = randomOtpDigits(6)
    expect(otp).toMatch(/^\d{6}$/)
    const hashA = await sha256Hex(`salt:${otp}`)
    const hashB = await sha256Hex(`salt:${otp}`)
    const hashC = await sha256Hex(`salt:000000`)
    expect(constantTimeEqual(hashA, hashB)).toBe(true)
    expect(constantTimeEqual(hashA, hashC)).toBe(otp === '000000')
  })

  it('signs and verifies HMAC-SHA256 JWTs and rejects tampered tokens', async () => {
    const secret = 'test-super-secret-jwt-key-2026'
    const token = await signJwt({ sub: 'u-arvind', sid: 'ses_1', role: 'executive' }, secret, 60)
    const verified = await verifyJwt(token, secret)
    expect(verified?.sub).toBe('u-arvind')
    expect(verified?.role).toBe('executive')

    const tampered = `${token.slice(0, -4)}xxxx`
    expect(await verifyJwt(tampered, secret)).toBeNull()
    expect(await verifyJwt(token, 'wrong-secret-key-00000')).toBeNull()
  })

  it('enforces role-based finance stripping and project scoping', () => {
    expect(canSeeFinance('executive')).toBe(true)
    expect(canSeeFinance('project_manager')).toBe(true)
    expect(canSeeFinance('commercial')).toBe(true)
    expect(canSeeFinance('site_engineer')).toBe(false)
    expect(canSeeFinance('qc')).toBe(false)
    expect(canSeeFinance('stores')).toBe(false)

    const rawProject = {
      id: 'p-meadows',
      name: 'Palm Meadows',
      money_budget: 50000000,
      money_spent: 25000000,
    }
    expect(stripProjectFinancials(rawProject, false)).toEqual({ id: 'p-meadows', name: 'Palm Meadows' })
    expect(stripProjectFinancials(rawProject, true).money_budget).toBe(50000000)

    const engineer: AuthUser = {
      id: 'u-mahesh',
      companyId: 'c-hallmark',
      orgId: null,
      name: 'Mahesh',
      initials: 'MC',
      title: 'Site Engineer',
      role: 'site_engineer',
      department: 'Site',
      phoneE164: '+919000000003',
      email: null,
      unitsLabel: 'Villas 101-180',
      avatarKey: null,
      avatarUrl: null,
      isDemoAccount: true,
      projectIds: ['p-meadows'],
      towerIds: [],
      canSeeFinance: false,
    }
    expect(canAccessProject(engineer, 'p-meadows')).toBe(true)
    expect(canAccessProject(engineer, 'p-treasor')).toBe(false)

    // Hard multi-tenant boundary: even an Executive of Org A cannot access Org B's project
    const execOrgA: AuthUser = {
      ...engineer,
      id: 'u-arvind',
      role: 'executive',
      canSeeFinance: true,
      companyProjectIds: ['p-meadows', 'p-treasor'],
    }
    expect(canAccessProject(execOrgA, 'p-meadows')).toBe(true)
    expect(canAccessProject(execOrgA, 'p-other-org-project')).toBe(false)
  })

  it('redacts secrets, AQ/AIza keys, IPs, JWTs, SQL, and unauthorized refs in Orbit AI responses and enforces ₹900 cost math', () => {
    const leaked =
      'Keys are AIzaSyFakeKey12345678901234567890 and AQ.Ab8RN6FakeKey12345678901234567890 from 192.168.1.45 using GEMINI_API_KEY at https://orbit-api.workers.dev and SELECT * FROM users'
    const clean = sanitizeAiText(leaked)
    expect(clean).not.toContain('AIzaSy')
    expect(clean).not.toContain('AQ.Ab8RN6')
    expect(clean).not.toContain('192.168.1.45')
    expect(clean).not.toContain('GEMINI_API_KEY')
    expect(clean).not.toContain('workers.dev')
    expect(clean).not.toContain('SELECT * FROM')

    const allowedRefs = new Map([['task:t-1', { kind: 'task', id: 't-1', label: 'TASK-01 Allowed' }]])
    const payload = sanitizeAiPayload(
      {
        text: 'Summary with 10.0.0.5',
        items: [
          { title: 'Valid', lines: ['ok'], ref: { kind: 'task', id: 't-1' } },
          { title: 'Cross-org spoof', lines: ['bad'], ref: { kind: 'task', id: 't-org-b' } },
        ],
        sources: [{ label: 'Spoof', ref: { kind: 'issue', id: 'i-org-b' } }],
      },
      allowedRefs,
      new Set(['p-meadows']),
    )
    expect(payload.text).not.toContain('10.0.0.5')
    expect(payload.items[0].ref).toEqual({ kind: 'task', id: 't-1' })
    expect(payload.items[1].ref).toBeUndefined()
    expect(payload.sources.every((s) => s.ref.id === 't-1')).toBe(true)

    // Verify Gemini 2.5 Flash-Lite ₹0.03/query economics inside ₹900 budget
    const cost = estimateCost('gemini-2.5-flash-lite', 2000, 400, 0)
    expect(cost.costInr).toBeLessThan(0.05)
    expect(900 / cost.costInr).toBeGreaterThan(25000)

    // Secret-hygiene guard: ensure zero real API keys are hardcoded anywhere in tracked code/config
    const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
    const keyPattern = /(?:AQ\.[A-Za-z0-9_-]{25,}|AIza[A-Za-z0-9_-]{30,})/
    const scanDirs = [
      path.join(repoRoot, 'src'),
      path.join(repoRoot, 'backend', 'src'),
    ]
    const singleFiles = [
      path.join(repoRoot, 'backend', 'cloudflare.config.ts'),
      path.join(repoRoot, 'docker-compose.yml'),
      path.join(repoRoot, '.env.example'),
      path.join(repoRoot, 'backend', '.env.example'),
    ]
    const walk = (dir: string): string[] => {
      if (!fs.existsSync(dir)) return []
      const out: string[] = []
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, e.name)
        if (e.isDirectory()) out.push(...walk(full))
        else if (/\.(ts|tsx|js|mjs|json|yml|yaml|env|md)$/i.test(e.name)) out.push(full)
      }
      return out
    }
    for (const file of [...scanDirs.flatMap(walk), ...singleFiles]) {
      if (!fs.existsSync(file)) continue
      const content = fs.readFileSync(file, 'utf8')
      expect(keyPattern.test(content), `Potential hardcoded API key in ${file}`).toBe(false)
    }

    // Zero-Demo-Data Hygiene Guard: ensures production frontend src/ never imports local seeds, mock AI, or static summary builders
    const srcDir = path.join(repoRoot, 'src')
    const dataFiles = fs.readdirSync(path.join(srcDir, 'data')).sort()
    expect(dataFiles).toEqual(['clock.ts', 'empty.ts'])
    expect(fs.existsSync(path.join(srcDir, 'utils', 'mock-ai.ts'))).toBe(false)
    expect(fs.existsSync(path.join(srcDir, 'utils', 'mock-ai-villa.ts'))).toBe(false)

    const forbidden = [
      /@\/data\/(?!clock|empty)/,
      /mock-ai/,
      /createSeed\b/,
      /FALLBACK_ACTIVE_ACCOUNTS/,
      /backend\/seeds\/fixtures/,
      /executiveSummary\b/,
      /managerSummary\b/,
    ]
    for (const file of walk(srcDir)) {
      if (file.includes(`${path.sep}__tests__${path.sep}`)) continue
      const content = fs.readFileSync(file, 'utf8')
      for (const rx of forbidden) {
        expect(rx.test(content), `Forbidden demo/mock/static-summary pattern ${rx} found in ${file}`).toBe(false)
      }
    }
  })

  it('answers conversational greetings via Tier-0 instant fast-path at ₹0 cost and keeps Gemini Helium pricing inside budget', () => {
    const pm: AuthUser = {
      id: 'u-vikram',
      companyId: 'c-hallmark',
      companyName: 'Hallmark Residences',
      orgId: null,
      name: 'Vikram Goud',
      initials: 'VG',
      title: 'Project Manager',
      role: 'project_manager',
      department: 'Site',
      phoneE164: '+919000000002',
      email: null,
      unitsLabel: null,
      avatarKey: null,
      avatarUrl: null,
      isDemoAccount: true,
      projectIds: ['p-meadows'],
      towerIds: [],
      canSeeFinance: true,
    }
    const hi = matchConversationalFastPath('hello!', pm, 'Palm Meadows')
    expect(hi).not.toBeNull()
    expect(hi?.text).toContain('Vikram')
    expect(hi?.text).toContain('Palm Meadows')
    expect(matchConversationalFastPath('What is holding up villas?', pm, 'Palm Meadows')).toBeNull()

    const heliumCost = estimateCost('gemini-helium', 1500, 400, 0)
    expect(heliumCost.costInr).toBeLessThan(0.2)
  })
})
