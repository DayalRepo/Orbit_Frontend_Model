import { beforeEach, describe, expect, it } from 'vitest'
import { applyPlatformClasses, getPlatform } from '@/platform/runtime'
import { getPlatformIconSpec } from '@/components/ui/Icon'
import { AVATAR_PX } from '@/components/ui/display'
import { handleHardwareBack, registerBackHandler } from '@/platform/backButton'
import { createSeed } from '@/data/seed'
import { buildScope } from '@/utils/scope'
import { enqueueMutation, flushMutations, getPendingMutations } from '@/services/syncQueue'
import { useOrbit } from '@/store/useOrbitStore'
import { normalizePhoneE164, SEED_DEMO_OTP, useAuth } from '@/store/auth'

describe('Orbit platform, auth, workflows & production readiness', () => {
  beforeEach(() => {
    window.localStorage.clear()
    document.documentElement.className = ''
    useOrbit.getState().resetStore()
    useAuth.setState({ isAuthenticated: false, userId: null, phoneE164: null, pendingChallenge: null })
  })

  it('applies platform classes and distinct iOS vs Android icon & avatar specs', () => {
    window.localStorage.setItem('orbit-platform-preview', 'ios')
    expect(getPlatform()).toBe('ios')
    applyPlatformClasses()
    expect(document.documentElement.classList.contains('platform-ios')).toBe(true)
    expect(getPlatformIconSpec().navStroke).toBe(1.65)
    expect(getPlatformIconSpec().headerSize).toBe(20)

    window.localStorage.setItem('orbit-platform-preview', 'android')
    expect(getPlatform()).toBe('android')
    applyPlatformClasses()
    expect(document.documentElement.classList.contains('platform-android')).toBe(true)
    expect(getPlatformIconSpec().navStroke).toBe(1.85)
    expect(getPlatformIconSpec().headerSize).toBe(21)

    expect(AVATAR_PX.xs).toBe(20)
    expect(AVATAR_PX.md).toBe(28)
    expect(AVATAR_PX.xl).toBe(44)
    expect(AVATAR_PX.hero).toBe(72)
  })

  it('handles hardware back button handlers in LIFO order', () => {
    const order: string[] = []
    const offA = registerBackHandler(() => order.push('first'))
    const offB = registerBackHandler(() => order.push('second'))

    handleHardwareBack(true)
    expect(order).toEqual(['second'])

    offB()
    handleHardwareBack(true)
    expect(order).toEqual(['second', 'first'])
    offA()
  })

  it('enforces role-based financial data stripping before render', () => {
    const db = createSeed()
    const execUser = db.users.find((u) => u.id === 'u-arvind')!
    const execScope = buildScope(db, execUser, 'all')
    expect(execScope.canSeeFinance).toBe(true)
    expect(execScope.allowed.projects[0]?.money?.budget).toBeGreaterThan(0)

    const engineerUser = db.users.find((u) => u.id === 'u-mahesh')!
    const engineerScope = buildScope(db, engineerUser, 'p-meadows')
    expect(engineerScope.canSeeFinance).toBe(false)
    expect(engineerScope.allowed.projects[0]?.money).toBeUndefined()
    expect(engineerScope.allowed.purchaseOrders.every((p) => p.total === undefined)).toBe(true)

    const qcUser = db.users.find((u) => u.id === 'u-anitha')!
    const qcScope = buildScope(db, qcUser, 'p-meadows')
    expect(qcScope.canSeeFinance).toBe(false)
    expect(qcScope.allowed.projects[0]?.money).toBeUndefined()
  })

  it('authenticates seeded demo mobile numbers with seed OTP and supports direct admin onboarding', async () => {
    expect(normalizePhoneE164('9000000001')).toBe('+919000000001')
    expect(normalizePhoneE164('+971 50 123 4567')).toBe('+971501234567')

    const denied = await useAuth.getState().requestOtp('+919999999999')
    expect(denied.ok).toBe(false)

    const req = await useAuth.getState().requestOtp('+919000000001')
    expect(req.ok).toBe(true)

    const badOtp = await useAuth.getState().verifyOtp('000000')
    expect(badOtp.ok).toBe(false)

    const verified = await useAuth.getState().verifyOtp(SEED_DEMO_OTP)
    expect(verified.ok).toBe(true)
    expect(useAuth.getState().isAuthenticated).toBe(true)

    // Admin directly onboards a new mobile number -> immediately eligible for OTP login
    useOrbit.getState().createUser({
      name: 'Neha Rao',
      phoneE164: '+919848077777',
      title: 'Site Engineer',
      role: 'site_engineer',
      department: 'Site Operations',
      projectIds: ['p-meadows'],
      isDemoAccount: true,
    })

    const reqNew = await useAuth.getState().requestOtp('+919848077777')
    expect(reqNew.ok).toBe(true)
    const verNew = await useAuth.getState().verifyOtp(SEED_DEMO_OTP)
    expect(verNew.ok).toBe(true)
  })

  it('supports Material/Need Pass edit/issue/delete auto-resolving Delay Issues, NCR rework, Invoices & Attachments', () => {
    const store = useOrbit.getState()

    // Delay Issue + Linked Need Pass
    const delayIssue = store.createIssue({
      title: 'Villa 122 halted for cement bags',
      category: 'Delay',
      description: 'Plastering crew waiting for 50 bags OPC 53.',
      projectId: 'p-meadows',
      unitId: 'un-122',
      location: 'Road 7, Villa 122',
      priority: 'critical',
      ownerId: 'u-naresh',
      due: '2026-12-26',
      isDelayIssue: true,
      delayCause: 'Material',
      delayDays: 2,
    })

    const pass = store.createMaterialPass({
      projectId: 'p-meadows',
      unitId: 'un-122',
      passType: 'need_pass',
      title: 'Urgent Cement Need Pass — Villa 122',
      description: 'Clears delay on plastering.',
      urgency: 'critical',
      linkedDelayIssueId: delayIssue.id,
      items: [{ name: 'OPC 53 Cement', qty: 50, unit: 'bags' }],
      neededBy: '2026-12-25',
      takenByName: 'Raju',
      vehicleNumber: 'TS-07-AA-4400',
    })

    // Edit & Issue pass -> linked delay issue auto-resolves
    store.updateMaterialPass(pass.id, {
      status: 'issued',
      items: [{ name: 'OPC 53 Cement', qty: 60, unit: 'bags', issuedQty: 60 }],
    })
    const refreshedDelay = useOrbit.getState().db.issues.find((i) => i.id === delayIssue.id)
    expect(refreshedDelay?.status).toBe('resolved')

    // Delete pass
    store.deleteMaterialPass(pass.id, 'Cleanup')
    expect(useOrbit.getState().db.materialPasses?.some((p) => p.id === pass.id)).toBe(false)

    // First-class NCR rework loop + delete
    const ncr = store.createNCR({
      projectId: 'p-meadows',
      unitId: 'un-120',
      title: 'Column verticality tolerance exceeded',
      description: 'Plumb deviation 14mm on Grid A3.',
      severity: 'major',
      location: 'Villa 120',
      rootCause: 'Shutter prop slip',
      capaAction: 'Re-align formwork and recast',
      assignedToId: 'u-mahesh',
      fixBy: '2026-12-28',
    })
    store.updateNCR(ncr.id, { status: 'awaiting_qc', reworkNote: 'Fixed' })
    store.updateNCR(ncr.id, { status: 'in_rework', verificationNote: 'Needs second pass' })
    expect(useOrbit.getState().db.ncrs?.find((n) => n.id === ncr.id)?.reworkRound).toBe(2)
    store.deleteNCR(ncr.id)
    expect(useOrbit.getState().db.ncrs?.some((n) => n.id === ncr.id)).toBe(false)

    // Invoice math + delete
    const inv = store.createInvoice({
      projectId: 'p-meadows',
      orgId: 'o-balaji',
      invoiceType: 'ra_bill',
      invoiceNumber: 'SBS/RA-99',
      title: 'RA Bill 99',
      description: 'Test bill',
      invoiceDate: '2026-12-23',
      dueDate: '2027-01-05',
      lineItems: [{ description: 'Slab RCC', qty: 10, unit: 'cum', rateInr: 7000, amountInr: 70000 }],
      gstInr: 12600,
      retentionInr: 3500,
      recoveryDeductionInr: 1100,
      status: 'submitted',
    })
    expect(inv.netPayableInr).toBe(78000)
    store.deleteInvoice(inv.id)
    expect(useOrbit.getState().db.invoices?.some((x) => x.id === inv.id)).toBe(false)

    // Unified attachment create, edit, delete
    const att = store.addMediaAttachment({
      projectId: 'p-meadows',
      entityKind: 'task',
      entityId: 't-1',
      mediaType: 'video',
      category: 'Site video',
      title: 'Pour walkthrough',
      description: 'Slab vibration verification clip',
      fileName: 'pour.mp4',
      url: 'blob:test',
      mimeType: 'video/mp4',
      sizeBytes: 2048000,
    })
    store.updateMediaAttachment(att.id, { title: 'Updated walkthrough' })
    expect(useOrbit.getState().db.mediaAttachments?.find((a) => a.id === att.id)?.title).toBe('Updated walkthrough')
    store.deleteMediaAttachment(att.id)
    expect(useOrbit.getState().db.mediaAttachments?.some((a) => a.id === att.id)).toBe(false)
  })

  it('queues offline mutations safely in local mode', async () => {
    const m = await enqueueMutation('task.complete', { id: 't-1' })
    expect(m.action).toBe('task.complete')
    const pending = await getPendingMutations()
    expect(pending.length).toBeGreaterThanOrEqual(1)
    const result = await flushMutations()
    expect(result.flushed).toBe(0)
  })
})
