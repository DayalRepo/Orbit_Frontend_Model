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
  })
})
