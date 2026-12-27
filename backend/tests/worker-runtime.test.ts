import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { DatabaseSync } from 'node:sqlite'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import worker from '../src/index'
import type { WorkerEnv } from '../src/types'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const backendRoot = path.resolve(__dirname, '..')

/** Lightweight D1 adapter backed by real Node 24 SQLite (node:sqlite) for fast full-SQL Worker tests */
function createSqliteD1(sqlite: DatabaseSync): D1Database {
  const makeStatement = (sql: string, bound: unknown[] = []): D1PreparedStatement => {
    const stmt: Partial<D1PreparedStatement> = {
      bind: (...values: unknown[]) => makeStatement(sql, values),
      first: async <T = unknown>(colName?: string): Promise<T | null> => {
        const row = sqlite.prepare(sql).get(...(bound as never[])) as Record<string, unknown> | undefined
        if (!row) return null
        return (colName ? row[colName] : row) as T
      },
      all: async <T = Record<string, unknown>>() => {
        const results = sqlite.prepare(sql).all(...(bound as never[])) as T[]
        return { results, success: true, meta: {} } as unknown as D1Result<T>
      },
      run: async <T = Record<string, unknown>>() => {
        const res = sqlite.prepare(sql).run(...(bound as never[]))
        return { results: [] as T[], success: true, meta: { changes: Number(res.changes) } } as unknown as D1Result<T>
      },
    }
    return stmt as D1PreparedStatement
  }

  return {
    prepare: (sql: string) => makeStatement(sql),
    batch: async <T = unknown>(stmts: D1PreparedStatement[]) => {
      const results: D1Result<T>[] = []
      for (const s of stmts) {
        results.push((await s.run()) as unknown as D1Result<T>)
      }
      return results
    },
    exec: async (sql: string) => {
      sqlite.exec(sql)
      return { count: 1, duration: 1 } as D1ExecResult
    },
  } as unknown as D1Database
}

function createMemoryR2(): R2Bucket {
  const store = new Map<string, { bytes: Uint8Array; contentType: string; etag: string }>()
  return {
    list: async () => ({ objects: [], truncated: false, delimitedPrefixes: [] }),
    put: async (key: string, value: ReadableStream | ArrayBuffer | Uint8Array | string, opts?: { httpMetadata?: { contentType?: string } }) => {
      let bytes: Uint8Array
      if (typeof value === 'string') {
        bytes = new TextEncoder().encode(value)
      } else if (value instanceof Uint8Array) {
        bytes = value
      } else if (value instanceof ArrayBuffer) {
        bytes = new Uint8Array(value)
      } else {
        const reader = value.getReader()
        const chunks: Uint8Array[] = []
        while (true) {
          const { done, value: chunk } = await reader.read()
          if (done) break
          chunks.push(chunk)
        }
        const total = chunks.reduce((s, c) => s + c.length, 0)
        bytes = new Uint8Array(total)
        let offset = 0
        for (const c of chunks) {
          bytes.set(c, offset)
          offset += c.length
        }
      }
      store.set(key, {
        bytes,
        contentType: opts?.httpMetadata?.contentType || 'application/octet-stream',
        etag: `"${key.length}-${bytes.length}"`,
      })
      return null
    },
    get: async (key: string, opts?: { range?: Headers }) => {
      const entry = store.get(key)
      if (!entry) return null
      let slice = entry.bytes
      let rangeObj: { offset: number; length: number } | undefined
      const rangeHeader = opts?.range instanceof Headers ? opts.range.get('Range') : null
      if (rangeHeader) {
        const m = /^bytes=(\d+)-(\d*)$/.exec(rangeHeader)
        if (m) {
          const start = Number(m[1])
          const end = m[2] ? Math.min(Number(m[2]), entry.bytes.length - 1) : entry.bytes.length - 1
          slice = entry.bytes.subarray(start, end + 1)
          rangeObj = { offset: start, length: slice.length }
        }
      }
      return {
        body: new Blob([slice]).stream(),
        size: entry.bytes.length,
        httpEtag: entry.etag,
        range: rangeObj,
        writeHttpMetadata: (h: Headers) => h.set('Content-Type', entry.contentType),
      }
    },
    delete: async (keys: string | string[]) => {
      const list = Array.isArray(keys) ? keys : [keys]
      for (const k of list) store.delete(k)
    },
  } as unknown as R2Bucket
}

function createMemoryKV(): KVNamespace {
  const map = new Map<string, string>()
  return {
    get: async (k: string) => map.get(k) ?? null,
    put: async (k: string, v: string) => {
      map.set(k, v)
    },
    delete: async (k: string) => {
      map.delete(k)
    },
  } as unknown as KVNamespace
}

describe('Orbit Cloudflare Worker full SQLite + R2 + KV integration', () => {
  let sqlite: DatabaseSync
  let env: WorkerEnv
  let execToken = ''
  let engineerToken = ''
  let execRefresh = ''

  async function req(urlPath: string, init?: RequestInit): Promise<Response> {
    const request = new Request(`https://orbit-api.local${urlPath}`, init)
    return worker.fetch(request, env, {
      waitUntil: () => {},
      passThroughOnException: () => {},
    } as unknown as ExecutionContext)
  }

  beforeAll(() => {
    sqlite = new DatabaseSync(':memory:')
    const migDir = path.join(backendRoot, 'migrations')
    const migFiles = fs.readdirSync(migDir).filter((f) => f.endsWith('.sql')).sort()
    for (const file of migFiles) {
      sqlite.exec(fs.readFileSync(path.join(migDir, file), 'utf8'))
    }
    const seedSql = fs.readFileSync(path.join(backendRoot, 'seeds', '001_seed_data.sql'), 'utf8')
    sqlite.exec(seedSql)

    env = {
      DB: createSqliteD1(sqlite),
      MEDIA: createMemoryR2(),
      KV: createMemoryKV(),
      APP_ENV: 'test',
      ALLOW_DEMO_OTP: 'true',
      DEMO_OTP_CODE: '123456',
      JWT_SECRET: 'test-runtime-jwt-secret-key-2026',
      SMS_PROVIDER: 'demo',
    }
  })

  afterAll(() => {
    sqlite?.close()
  })

  it('GET /v1/health confirms D1, R2, and KV are operational', async () => {
    const res = await req('/v1/health')
    expect(res.status).toBe(200)
    const body = (await res.json()) as { status: string; checks: Record<string, string> }
    expect(body.status).toBe('ok')
    expect(body.checks).toMatchObject({ d1: 'ok', r2: 'ok', kv: 'ok' })
  })

  it('rejects unregistered mobile numbers and authenticates seeded roles with OTP 123456', async () => {
    const bad = await req('/v1/auth/request-otp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: '+919999999999' }),
    })
    expect(bad.status).toBe(403)

    const otpReq = await req('/v1/auth/request-otp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: '+919000000001' }),
    })
    expect(otpReq.status).toBe(200)
    const { challengeId } = (await otpReq.json()) as { challengeId: string }

    const verify = await req('/v1/auth/verify-otp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: '+919000000001', otp: '123456', challengeId, devicePlatform: 'android' }),
    })
    expect(verify.status).toBe(200)
    const execAuth = (await verify.json()) as {
      accessToken: string
      refreshToken: string
      user: { role: string; canSeeFinance: boolean }
    }
    expect(execAuth.user.role).toBe('executive')
    expect(execAuth.user.canSeeFinance).toBe(true)
    execToken = execAuth.accessToken
    execRefresh = execAuth.refreshToken

    const engVerify = await req('/v1/auth/verify-otp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: '+919000000003', otp: '123456', devicePlatform: 'ios' }),
    })
    expect(engVerify.status).toBe(200)
    const engAuth = (await engVerify.json()) as {
      accessToken: string
      user: { role: string; canSeeFinance: boolean }
    }
    expect(engAuth.user.role).toBe('site_engineer')
    expect(engAuth.user.canSeeFinance).toBe(false)
    engineerToken = engAuth.accessToken
  })

  it('enforces server-side finance stripping and project scoping on bootstrap & invoices', async () => {
    const blocked = await req('/v1/invoices', {
      headers: { Authorization: `Bearer ${engineerToken}` },
    })
    expect(blocked.status).toBe(403)

    const engBoot = await req('/v1/bootstrap', {
      headers: { Authorization: `Bearer ${engineerToken}` },
    })
    expect(engBoot.status).toBe(200)
    const data = (await engBoot.json()) as {
      projects: Array<Record<string, unknown>>
      invoices: unknown[]
      materialPasses: unknown[]
      ncrs: unknown[]
      attachments: unknown[]
    }
    expect(data.projects.length).toBe(1)
    expect(data.projects[0]?.money_budget).toBeUndefined()
    expect(data.invoices.length).toBe(0)
    expect(data.materialPasses.length).toBeGreaterThan(0)
    expect(data.ncrs.length).toBeGreaterThan(0)
    expect(data.attachments.length).toBeGreaterThan(40)
  })

  it('supports direct DB onboarding via Admin API, rejecting static seed OTP for non-demo users', async () => {
    const createRes = await req('/v1/admin/users', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${execToken}` },
      body: JSON.stringify({
        name: 'Rohan Deshmukh',
        phone: '+919848055443',
        title: 'Site Engineer',
        role: 'site_engineer',
        department: 'Site Operations',
        projectIds: ['p-meadows'],
      }),
    })
    expect(createRes.status).toBe(201)
    const { id } = (await createRes.json()) as { id: string }

    const otpReq = await req('/v1/auth/request-otp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: '+919848055443' }),
    })
    expect(otpReq.status).toBe(200)

    const badStatic = await req('/v1/auth/verify-otp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: '+919848055443', otp: '123456' }),
    })
    expect(badStatic.status).toBe(401)

    const del = await req(`/v1/admin/users/${id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${execToken}` },
    })
    expect(del.status).toBe(200)
  })

  it('supports Delay Issue + Material Need Pass create, edit, issue (auto-resolving delay), and delete', async () => {
    const issueRes = await req('/v1/issues', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${engineerToken}` },
      body: JSON.stringify({
        title: 'Villa 121 slab halted for 16mm steel',
        category: 'Delay',
        description: 'Need immediate steel release to resume slab tying.',
        projectId: 'p-meadows',
        unitId: 'un-121',
        location: 'Road 7, Villa 121',
        priority: 'critical',
        ownerId: 'u-naresh',
        dueDate: '2026-12-26',
        isDelayIssue: true,
        delayCause: 'Material',
        delayDays: 2,
      }),
    })
    expect(issueRes.status).toBe(201)
    const { id: delayId } = (await issueRes.json()) as { id: string }

    const passRes = await req('/v1/passes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${engineerToken}` },
      body: JSON.stringify({
        projectId: 'p-meadows',
        unitId: 'un-121',
        passType: 'need_pass',
        title: 'Urgent 16mm Steel Need Pass — Villa 121',
        description: 'Linked to Delay Issue for Road 7 slab.',
        urgency: 'critical',
        linkedDelayIssueId: delayId,
        items: [{ name: 'TMT Steel 16mm', qty: 2, unit: 'MT' }],
        neededBy: '2026-12-25',
        takenByName: 'Suresh',
        vehicleNumber: 'TS-07-XY-9900',
      }),
    })
    expect(passRes.status).toBe(201)
    const { id: passId } = (await passRes.json()) as { id: string }

    const issuePass = await req(`/v1/passes/${passId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${execToken}` },
      body: JSON.stringify({
        status: 'issued',
        items: [{ name: 'TMT Steel 16mm', qty: 2.5, unit: 'MT', issuedQty: 2.5 }],
      }),
    })
    expect(issuePass.status).toBe(200)

    const issuesAfter = await req('/v1/issues?projectId=p-meadows&delayOnly=true', {
      headers: { Authorization: `Bearer ${engineerToken}` },
    })
    const { issues } = (await issuesAfter.json()) as { issues: Array<{ id: string; status: string }> }
    expect(issues.find((i) => i.id === delayId)?.status).toBe('resolved')

    const delPass = await req(`/v1/passes/${passId}`, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${execToken}` },
      body: JSON.stringify({ voidReason: 'Completed test' }),
    })
    expect(delPass.status).toBe(200)
  })

  it('supports NCR rework lifecycle, Invoices, R2 media upload/Range stream, and token refresh/logout', async () => {
    const ncrRes = await req('/v1/ncrs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${execToken}` },
      body: JSON.stringify({
        projectId: 'p-meadows',
        unitId: 'un-120',
        title: 'Beam honeycombing at Grid B2',
        description: 'Observed on stripping shuttering.',
        severity: 'major',
        location: 'Villa 120',
        rootCause: 'Poor vibration',
        capaAction: 'Non-shrink grout repair',
        assignedToId: 'u-mahesh',
        fixBy: '2026-12-28',
      }),
    })
    expect(ncrRes.status).toBe(201)
    const { id: ncrId } = (await ncrRes.json()) as { id: string }
    expect(
      (
        await req(`/v1/ncrs/${ncrId}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${execToken}` },
          body: JSON.stringify({ status: 'closed', verificationNote: 'Verified fixed' }),
        })
      ).status,
    ).toBe(200)
    expect(
      (await req(`/v1/ncrs/${ncrId}`, { method: 'DELETE', headers: { Authorization: `Bearer ${execToken}` } }))
        .status,
    ).toBe(200)

    const invRes = await req('/v1/invoices', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${execToken}` },
      body: JSON.stringify({
        projectId: 'p-meadows',
        orgId: 'o-balaji',
        invoiceType: 'ra_bill',
        invoiceNumber: 'SBS/RA-99',
        title: 'RA Bill 99',
        description: 'Test contractor bill',
        invoiceDate: '2026-12-23',
        dueDate: '2027-01-05',
        lineItems: [{ description: 'Concrete', qty: 10, unit: 'cum', rateInr: 6800, amountInr: 68000 }],
        gstInr: 12240,
        retentionInr: 3400,
        recoveryDeductionInr: 500,
      }),
    })
    expect(invRes.status).toBe(201)
    const invBody = (await invRes.json()) as { id: string; netPayableInr: number }
    expect(invBody.netPayableInr).toBe(68000 + 12240 - 3400 - 500)
    expect(
      (await req(`/v1/invoices/${invBody.id}`, { method: 'DELETE', headers: { Authorization: `Bearer ${execToken}` } }))
        .status,
    ).toBe(200)

    const form = new FormData()
    form.append('file', new Blob(['orbit-video-payload-bytes-0123456789'], { type: 'video/mp4' }), 'site-clip.mp4')
    form.append('projectId', 'p-meadows')
    form.append('entityKind', 'ncr')
    form.append('entityId', ncrId)
    form.append('title', 'Villa 120 Rework Video')
    form.append('description', 'Walkthrough after non-shrink grout curing.')

    const up = await req('/v1/media/upload', {
      method: 'POST',
      headers: { Authorization: `Bearer ${execToken}` },
      body: form,
    })
    expect(up.status).toBe(201)
    const { id: attId, url } = (await up.json()) as { id: string; url: string }

    const ranged = await req(url, {
      headers: { Authorization: `Bearer ${execToken}`, Range: 'bytes=0-11' },
    })
    expect(ranged.status).toBe(206)
    expect(await ranged.text()).toBe('orbit-video-')

    expect(
      (
        await req(`/v1/media/${attId}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${execToken}` },
          body: JSON.stringify({ title: 'Updated Rework Video' }),
        })
      ).status,
    ).toBe(200)

    expect(
      (await req(`/v1/media/${attId}`, { method: 'DELETE', headers: { Authorization: `Bearer ${execToken}` } }))
        .status,
    ).toBe(200)

    const ref = await req('/v1/auth/refresh', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken: execRefresh }),
    })
    expect(ref.status).toBe(200)
    const { accessToken: nextAccess, refreshToken: nextRefresh } = (await ref.json()) as {
      accessToken: string
      refreshToken: string
    }

    const logout = await req('/v1/auth/logout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${nextAccess}` },
      body: JSON.stringify({ refreshToken: nextRefresh }),
    })
    expect(logout.status).toBe(200)

    // Verify revoked JWT is immediately rejected
    const afterLogout = await req('/v1/auth/me', {
      headers: { Authorization: `Bearer ${nextAccess}` },
    })
    expect(afterLogout.status).toBe(401)
  })

  it('enforces RBAC security boundaries: SVG XSS block, non-QC NCR close block, PII redaction, real sync mutations & build/stores CRUD', async () => {
    // Re-login as executive for admin checks
    const reAuth = await req('/v1/auth/verify-otp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: '+919000000001', otp: '123456' }),
    })
    const { accessToken: freshExec } = (await reAuth.json()) as { accessToken: string }

    // 1. Non-admin GET /v1/admin/users strips other users' phone_e164 & email
    const engUsersRes = await req('/v1/admin/users', {
      headers: { Authorization: `Bearer ${engineerToken}` },
    })
    expect(engUsersRes.status).toBe(200)
    const { users: engUsers } = (await engUsersRes.json()) as {
      users: Array<{ id: string; phone_e164?: string }>
    }
    expect(engUsers.find((u) => u.id === 'u-arvind')?.phone_e164).toBeUndefined()

    // 2. Site engineer cannot close an NCR (requires QC/PM/Executive)
    const ncrCreate = await req('/v1/ncrs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${engineerToken}` },
      body: JSON.stringify({
        projectId: 'p-meadows',
        title: 'Plaster undulation check',
        severity: 'major',
        assignedToId: 'u-mahesh',
        fixBy: '2026-12-30',
      }),
    })
    expect(ncrCreate.status).toBe(201)
    const { id: ncrId } = (await ncrCreate.json()) as { id: string }

    const forbiddenClose = await req(`/v1/ncrs/${ncrId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${engineerToken}` },
      body: JSON.stringify({ status: 'closed' }),
    })
    expect(forbiddenClose.status).toBe(403)

    // 3. SVG upload is rejected to prevent stored inline XSS
    const svgForm = new FormData()
    svgForm.append('file', new Blob(['<svg onload="alert(1)"></svg>'], { type: 'image/svg+xml' }), 'xss.svg')
    svgForm.append('projectId', 'p-meadows')
    svgForm.append('entityKind', 'task')
    svgForm.append('entityId', 't-1')
    const svgRes = await req('/v1/media/upload', {
      method: 'POST',
      headers: { Authorization: `Bearer ${freshExec}` },
      body: svgForm,
    })
    expect(svgRes.status).toBe(415)

    // 4. Real POST /v1/sync/mutations persists offline task creation idempotently
    const mutId = 'mut-offline-task-001'
    const syncRes = await req('/v1/sync/mutations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${engineerToken}` },
      body: JSON.stringify({
        mutations: [
          {
            id: mutId,
            kind: 'task.create',
            payload: {
              id: 't-offline-001',
              projectId: 'p-meadows',
              title: 'Offline-queued rebar tie check',
              assigneeId: 'u-mahesh',
              dueDate: '2026-12-30',
            },
          },
        ],
      }),
    })
    expect(syncRes.status).toBe(200)
    const syncBody = (await syncRes.json()) as { results: Array<{ status: string }> }
    expect(syncBody.results[0]?.status).toBe('applied')

    const tasksList = await req('/v1/tasks?projectId=p-meadows', {
      headers: { Authorization: `Bearer ${engineerToken}` },
    })
    const { tasks } = (await tasksList.json()) as { tasks: Array<{ id: string }> }
    expect(tasks.some((t) => t.id === 't-offline-001')).toBe(true)

    // 5. Build (RFI) & Stores (Store Request) CRUD endpoints work end-to-end
    const rfiRes = await req('/v1/build/rfis', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${engineerToken}` },
      body: JSON.stringify({
        projectId: 'p-meadows',
        subject: 'Villa 120 balcony beam reinforcement clarity',
        question: 'Confirm stirrup spacing near cantilever support.',
        drawingRef: 'STR-V4-104',
        sentToId: 'u-shalini',
        responseBy: '2026-12-30',
      }),
    })
    expect(rfiRes.status).toBe(201)

    const srRes = await req('/v1/stores/requests', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${engineerToken}` },
      body: JSON.stringify({
        projectId: 'p-meadows',
        itemId: 'boq-01-stl-12',
        qty: 5,
        neededBy: '2026-12-29',
        note: 'Slab tying Road 7',
      }),
    })
    expect(srRes.status).toBe(201)
    const { id: srId } = (await srRes.json()) as { id: string }

    // 6. Deferred role (procurement) is paused from Phase 1 login & hidden from demo-accounts
    const deferredOtp = await req('/v1/auth/request-otp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: '+919000000006' }),
    })
    expect(deferredOtp.status).toBe(403)
    const demoRes = await req('/v1/auth/demo-accounts')
    const demoJson = (await demoRes.json()) as { accounts: Array<{ role: string }> }
    expect(demoJson.accounts.some((a) => a.role === 'project_lead')).toBe(true)
    expect(demoJson.accounts.some((a) => a.role === 'procurement')).toBe(false)

    // 7. Project Lead sees ALL 7 projects & finance, but cannot onboard users (Admin restricted to Exec/PM)
    const plAuth = await req('/v1/auth/verify-otp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: '+919000000050', otp: '123456', devicePlatform: 'android' }),
    })
    expect(plAuth.status).toBe(200)
    const { accessToken: plToken, user: plUser } = (await plAuth.json()) as {
      accessToken: string
      user: { role: string; canSeeFinance: boolean }
    }
    expect(plUser.role).toBe('project_lead')
    expect(plUser.canSeeFinance).toBe(true)

    const plBoot = await req('/v1/bootstrap', {
      headers: { Authorization: `Bearer ${plToken}` },
    })
    expect(plBoot.status).toBe(200)
    const plData = (await plBoot.json()) as { projects: unknown[]; company: { slug: string } }
    expect(plData.projects.length).toBe(7)
    expect(plData.company.slug).toBe('hallmark-residences')

    const plAdminForbidden = await req('/v1/admin/users', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${plToken}` },
      body: JSON.stringify({
        name: 'Blocked User',
        phone: '+919888811111',
        title: 'Site Engineer',
        role: 'site_engineer',
        projectIds: ['p-meadows'],
      }),
    })
    expect(plAdminForbidden.status).toBe(403)

    // 8. Store In-charge dashboard, issue note, extra material return from task, and warehouse check-in
    const storeAuth = await req('/v1/auth/verify-otp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: '+919000000005', otp: '123456', devicePlatform: 'ios' }),
    })
    expect(storeAuth.status).toBe(200)
    const { accessToken: storeToken } = (await storeAuth.json()) as { accessToken: string }

    const dashRes = await req('/v1/stores/dashboard/p-meadows', {
      headers: { Authorization: `Bearer ${storeToken}` },
    })
    expect(dashRes.status).toBe(200)
    const dashBody = (await dashRes.json()) as { kpis: { toIssue: number; pendingReturns: number } }
    expect(dashBody.kpis.toIssue).toBeGreaterThan(0)

    const issueRes = await req('/v1/stores/issue-notes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${storeToken}` },
      body: JSON.stringify({
        projectId: 'p-meadows',
        requestId: srId,
        itemId: 'boq-01-stl-12',
        qty: 5,
        takenBy: 'Raju (Bar Bender)',
      }),
    })
    expect(issueRes.status).toBe(201)
    const issueBody = (await issueRes.json()) as { requestStatus: string }
    expect(issueBody.requestStatus).toBe('issued')

    const retCreate = await req('/v1/stores/returns', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${engineerToken}` },
      body: JSON.stringify({
        projectId: 'p-meadows',
        itemId: 'boq-01-stl-12',
        unitId: 'un-120',
        linkedTaskId: 't-offline-001',
        qty: 1.5,
        reason: 'Surplus bars remaining after Villa 120 slab pour',
      }),
    })
    expect(retCreate.status).toBe(201)
    const { id: retId } = (await retCreate.json()) as { id: string }

    const retReceive = await req(`/v1/stores/returns/${retId}/receive`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${storeToken}` },
      body: JSON.stringify({ receivedQty: 1.5, conditionNote: 'Good straight lengths, stacked in Rack B' }),
    })
    expect(retReceive.status).toBe(200)
  })
})
