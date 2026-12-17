import { beforeEach, describe, expect, it, vi } from 'vitest'
import { applyPlatformClasses, getPlatform } from '@/platform/runtime'
import { getPlatformIconSpec } from '@/components/ui/Icon'
import { handleHardwareBack, registerBackHandler } from '@/platform/backButton'
import { createSeed } from '@/data/seed'
import { PERSONA_USER, users } from '@/data/users'
import { buildScope } from '@/utils/scope'
import { enqueueMutation, flushMutations, getPendingMutations } from '@/services/syncQueue'

describe('Orbit platform & production readiness', () => {
  beforeEach(() => {
    localStorage.clear()
    document.documentElement.className = ''
    delete document.documentElement.dataset.platform
  })

  it('applies iOS and Android platform classes and calibrated icon specs', () => {
    applyPlatformClasses('ios')
    expect(document.documentElement.classList.contains('platform-ios')).toBe(true)
    expect(document.documentElement.dataset.platform).toBe('ios')

    applyPlatformClasses('android')
    expect(document.documentElement.classList.contains('platform-android')).toBe(true)
    expect(document.documentElement.classList.contains('platform-ios')).toBe(false)

    localStorage.setItem('orbit-platform-preview', 'ios')
    expect(getPlatform()).toBe('ios')
    expect(getPlatformIconSpec().navStroke).toBe(1.65)

    localStorage.setItem('orbit-platform-preview', 'android')
    expect(getPlatform()).toBe('android')
    expect(getPlatformIconSpec().navStroke).toBe(1.85)
  })

  it('closes overlays in LIFO order on Android hardware back button', () => {
    const order: string[] = []
    const unregFirst = registerBackHandler(() => order.push('drawer'))
    const unregSecond = registerBackHandler(() => order.push('sheet'))

    handleHardwareBack(true)
    expect(order).toEqual(['sheet'])

    unregSecond()
    handleHardwareBack(true)
    expect(order).toEqual(['sheet', 'drawer'])

    unregFirst()
  })

  it('enforces role-based financial data stripping before render', () => {
    const db = createSeed()
    const exec = users.find((u) => u.id === PERSONA_USER.executive)!
    const eng = users.find((u) => u.id === PERSONA_USER.site_engineer)!
    const qc = users.find((u) => u.id === PERSONA_USER.qc)!

    const execScope = buildScope(db, exec, 'all')
    expect(execScope.canSeeFinance).toBe(true)
    expect(execScope.allowed.projects.some((p) => p.money !== undefined)).toBe(true)

    const engScope = buildScope(db, eng, eng.projectIds[0])
    expect(engScope.canSeeFinance).toBe(false)
    expect(engScope.allowed.projects.every((p) => p.money === undefined)).toBe(true)
    expect(engScope.allowed.purchaseOrders.every((po) => po.total === undefined)).toBe(true)

    const qcScope = buildScope(db, qc, qc.projectIds[0])
    expect(qcScope.canSeeFinance).toBe(false)
    expect(qcScope.allowed.projects.every((p) => p.money === undefined)).toBe(true)
  })

  it('queues offline mutations safely in local mode without throwing', async () => {
    const spy = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const item = await enqueueMutation('task.create', { title: 'Check rebar' })
    expect(item.action).toBe('task.create')

    const pending = await getPendingMutations()
    expect(pending.length).toBeGreaterThanOrEqual(1)

    const result = await flushMutations()
    expect(result.flushed).toBe(0)
    expect(result.remaining).toBeGreaterThanOrEqual(1)
    spy.mockRestore()
  })
})
