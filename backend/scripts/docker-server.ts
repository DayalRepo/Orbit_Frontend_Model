import fs from 'node:fs'
import http from 'node:http'
import net from 'node:net'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { fileURLToPath } from 'node:url'
import worker from '../src/index'
import type { WorkerEnv } from '../src/types'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const backendRoot = path.resolve(__dirname, '..')
const stateDir = path.join(backendRoot, '.cloudflare', 'state')
const r2Dir = path.join(stateDir, 'r2')
const kvFile = path.join(stateDir, 'kv.json')
const publicAssetsDir = fs.existsSync('/public-assets')
  ? '/public-assets'
  : path.resolve(backendRoot, '..', 'public')

function findLocalD1Sqlite(dir: string): string | null {
  if (!fs.existsSync(dir)) return null
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      const found = findLocalD1Sqlite(full)
      if (found) return found
    } else if (entry.name.endsWith('.sqlite') && full.includes('D1DatabaseObject')) {
      const probe = new DatabaseSync(full)
      try {
        const ok = probe
          .prepare(`SELECT name FROM sqlite_master WHERE type='table' AND name='companies'`)
          .get()
        if (ok) return full
      } finally {
        probe.close()
      }
    }
  }
  return null
}

function createSqliteD1(sqlite: DatabaseSync): D1Database {
  const makeStmt = (sql: string, bound: unknown[] = []): D1PreparedStatement => {
    const stmt: Partial<D1PreparedStatement> = {
      bind: (...values: unknown[]) => makeStmt(sql, values),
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
    prepare: (sql: string) => makeStmt(sql),
    batch: async <T = unknown>(stmts: D1PreparedStatement[]) => {
      const out: D1Result<T>[] = []
      sqlite.exec('BEGIN IMMEDIATE')
      try {
        for (const s of stmts) out.push((await s.run()) as unknown as D1Result<T>)
        sqlite.exec('COMMIT')
        return out
      } catch (err) {
        sqlite.exec('ROLLBACK')
        throw err
      }
    },
    exec: async (sql: string) => {
      sqlite.exec(sql)
      return { count: 1, duration: 1 } as D1ExecResult
    },
  } as unknown as D1Database
}

function guessMime(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase()
  if (ext === '.jpg' || ext === '.jpeg') return 'image/jpeg'
  if (ext === '.png') return 'image/png'
  if (ext === '.webp') return 'image/webp'
  if (ext === '.mp4') return 'video/mp4'
  if (ext === '.webm') return 'video/webm'
  if (ext === '.pdf') return 'application/pdf'
  return 'application/octet-stream'
}

function seedPublicAssetsToR2(): number {
  const folders = ['brand', 'icons', 'people', 'project-photos', 'stock']
  let count = 0
  for (const folder of folders) {
    const srcDir = path.join(publicAssetsDir, folder)
    if (!fs.existsSync(srcDir)) continue
    for (const file of fs.readdirSync(srcDir)) {
      if (file.endsWith('.md')) continue
      const srcPath = path.join(srcDir, file)
      if (!fs.statSync(srcPath).isFile()) continue
      const destPath = path.join(r2Dir, 'public', folder, file)
      if (!fs.existsSync(destPath)) {
        fs.mkdirSync(path.dirname(destPath), { recursive: true })
        fs.copyFileSync(srcPath, destPath)
      }
      count++
    }
  }
  return count
}

function createDiskR2(baseDir: string): R2Bucket {
  fs.mkdirSync(baseDir, { recursive: true })
  const resolveKey = (key: string) => {
    const clean = key.replace(/^\/+/, '').replace(/\.\./g, '')
    return path.join(baseDir, clean)
  }

  return {
    list: async () => ({ objects: [], truncated: false, delimitedPrefixes: [] }),
    put: async (
      key: string,
      value: ReadableStream | ArrayBuffer | Uint8Array | string,
      opts?: { httpMetadata?: { contentType?: string } },
    ) => {
      const target = resolveKey(key)
      fs.mkdirSync(path.dirname(target), { recursive: true })
      let bytes: Uint8Array
      if (typeof value === 'string') bytes = new TextEncoder().encode(value)
      else if (value instanceof Uint8Array) bytes = value
      else if (value instanceof ArrayBuffer) bytes = new Uint8Array(value)
      else {
        const reader = value.getReader()
        const chunks: Uint8Array[] = []
        while (true) {
          const { done, value: chunk } = await reader.read()
          if (done) break
          chunks.push(chunk)
        }
        const total = chunks.reduce((s, c) => s + c.length, 0)
        bytes = new Uint8Array(total)
        let off = 0
        for (const c of chunks) {
          bytes.set(c, off)
          off += c.length
        }
      }
      fs.writeFileSync(target, bytes)
      if (opts?.httpMetadata?.contentType) {
        fs.writeFileSync(`${target}.meta.json`, JSON.stringify({ contentType: opts.httpMetadata.contentType }))
      }
      return null
    },
    get: async (key: string, opts?: { range?: Headers }) => {
      const target = resolveKey(key)
      if (!fs.existsSync(target) || !fs.statSync(target).isFile()) return null
      const full = new Uint8Array(fs.readFileSync(target))
      let contentType = guessMime(target)
      if (fs.existsSync(`${target}.meta.json`)) {
        try {
          const meta = JSON.parse(fs.readFileSync(`${target}.meta.json`, 'utf8')) as { contentType?: string }
          if (meta.contentType) contentType = meta.contentType
        } catch {
          /* ignore */
        }
      }
      let slice = full
      let rangeObj: { offset: number; length: number } | undefined
      const rangeHeader = opts?.range instanceof Headers ? opts.range.get('Range') : null
      if (rangeHeader) {
        const m = /^bytes=(\d+)-(\d*)$/.exec(rangeHeader)
        if (m) {
          const start = Number(m[1])
          const end = m[2] ? Math.min(Number(m[2]), full.length - 1) : full.length - 1
          slice = full.subarray(start, end + 1)
          rangeObj = { offset: start, length: slice.length }
        }
      }
      return {
        body: new Blob([slice]).stream(),
        size: full.length,
        httpEtag: `"${full.length}"`,
        range: rangeObj,
        writeHttpMetadata: (h: Headers) => h.set('Content-Type', contentType),
      }
    },
    delete: async (keys: string | string[]) => {
      const list = Array.isArray(keys) ? keys : [keys]
      for (const k of list) {
        const target = resolveKey(k)
        if (fs.existsSync(target)) fs.unlinkSync(target)
        if (fs.existsSync(`${target}.meta.json`)) fs.unlinkSync(`${target}.meta.json`)
      }
    },
  } as unknown as R2Bucket
}

// Lightweight zero-dependency Redis RESP TCP client for Docker Redis container
function redisCommand(host: string, port: number, args: string[]): Promise<string | null> {
  return new Promise((resolve, reject) => {
    const socket = net.createConnection({ host, port })
    socket.setTimeout(3000)
    const encoded =
      `*${args.length}\r\n` +
      args.map((a) => `$${Buffer.byteLength(a, 'utf8')}\r\n${a}\r\n`).join('')
    let buf = Buffer.alloc(0)

    const finish = (val: string | null) => {
      socket.destroy()
      resolve(val)
    }

    socket.on('connect', () => {
      socket.write(encoded)
    })
    socket.on('data', (chunk) => {
      buf = Buffer.concat([buf, chunk])
      const str = buf.toString('utf8')
      if (str.startsWith('+') && str.includes('\r\n')) {
        finish(str.slice(1, str.indexOf('\r\n')))
      } else if (str.startsWith(':') && str.includes('\r\n')) {
        finish(str.slice(1, str.indexOf('\r\n')))
      } else if (str.startsWith('$-1\r\n')) {
        finish(null)
      } else if (str.startsWith('$')) {
        const headerEnd = str.indexOf('\r\n')
        if (headerEnd !== -1) {
          const len = Number(str.slice(1, headerEnd))
          const needed = headerEnd + 2 + len + 2
          if (buf.length >= needed) {
            finish(buf.subarray(headerEnd + 2, headerEnd + 2 + len).toString('utf8'))
          }
        }
      } else if (str.startsWith('-') && str.includes('\r\n')) {
        socket.destroy()
        reject(new Error(str.slice(1, str.indexOf('\r\n'))))
      }
    })
    socket.on('timeout', () => {
      socket.destroy()
      reject(new Error('Redis timeout'))
    })
    socket.on('error', (err) => {
      socket.destroy()
      reject(err)
    })
  })
}

function createDiskKV(filePath: string): KVNamespace {
  const store = new Map<string, { value: string; exp?: number }>()
  if (fs.existsSync(filePath)) {
    try {
      const saved = JSON.parse(fs.readFileSync(filePath, 'utf8')) as Record<string, { value: string; exp?: number }>
      for (const [k, v] of Object.entries(saved)) store.set(k, v)
    } catch {
      /* ignore */
    }
  }
  const flush = () => {
    fs.mkdirSync(path.dirname(filePath), { recursive: true })
    fs.writeFileSync(filePath, JSON.stringify(Object.fromEntries(store)))
  }
  return {
    get: async (key: string) => {
      const entry = store.get(key)
      if (!entry) return null
      if (entry.exp && Date.now() > entry.exp) {
        store.delete(key)
        return null
      }
      return entry.value
    },
    put: async (key: string, value: string, opts?: { expirationTtl?: number }) => {
      store.set(key, {
        value,
        exp: opts?.expirationTtl ? Date.now() + opts.expirationTtl * 1000 : undefined,
      })
      flush()
    },
    delete: async (key: string) => {
      store.delete(key)
      flush()
    },
  } as unknown as KVNamespace
}

function createRedisBackedKV(redisUrl: string, fallbackFile: string): KVNamespace {
  const fallback = createDiskKV(fallbackFile)
  let host = 'orbit-redis'
  let port = 6379
  try {
    const parsed = new URL(redisUrl)
    host = parsed.hostname || 'orbit-redis'
    port = Number(parsed.port || 6379)
  } catch {
    /* keep defaults */
  }

  return {
    get: async (key: string) => {
      try {
        return await redisCommand(host, port, ['GET', `orbit:${key}`])
      } catch {
        return fallback.get(key)
      }
    },
    put: async (key: string, value: string, opts?: { expirationTtl?: number }) => {
      try {
        if (opts?.expirationTtl) {
          await redisCommand(host, port, ['SET', `orbit:${key}`, value, 'EX', String(Math.max(1, Math.round(opts.expirationTtl)))])
        } else {
          await redisCommand(host, port, ['SET', `orbit:${key}`, value])
        }
      } catch {
        await fallback.put(key, value, opts)
      }
    },
    delete: async (key: string) => {
      try {
        await redisCommand(host, port, ['DEL', `orbit:${key}`])
      } catch {
        await fallback.delete(key)
      }
    },
  } as unknown as KVNamespace
}

const sqlitePath = findLocalD1Sqlite(stateDir)
if (!sqlitePath) {
  throw new Error('D1 SQLite database not found. Migrations must run before starting docker-server.')
}

const sqlite = new DatabaseSync(sqlitePath)
sqlite.exec('PRAGMA foreign_keys = ON;')
const mediaCount = seedPublicAssetsToR2()

const kv = process.env.REDIS_URL
  ? createRedisBackedKV(process.env.REDIS_URL, kvFile)
  : createDiskKV(kvFile)

const env: WorkerEnv = {
  DB: createSqliteD1(sqlite),
  MEDIA: createDiskR2(r2Dir),
  KV: kv,
  APP_ENV: process.env.APP_ENV || 'docker',
  ALLOW_DEMO_OTP: process.env.ALLOW_DEMO_OTP || 'true',
  DEMO_OTP_CODE: process.env.DEMO_OTP_CODE || '123456',
  JWT_SECRET: process.env.JWT_SECRET || 'orbit-docker-local-test-secret-key-2026',
  SMS_PROVIDER: (process.env.SMS_PROVIDER as WorkerEnv['SMS_PROVIDER']) || 'demo',
  ALLOWED_ORIGINS: process.env.ALLOWED_ORIGINS || '',
  REDIS_URL: process.env.REDIS_URL,
  STORAGE_BACKEND: process.env.STORAGE_BACKEND || 'docker-r2-volume',
}

const port = Number(process.env.PORT || 8787)
const host = process.env.HOST || '0.0.0.0'

const server = http.createServer(async (req, res) => {
  try {
    const url = `http://${req.headers.host || '127.0.0.1'}${req.url || '/'}`
    const headers = new Headers()
    for (const [k, v] of Object.entries(req.headers)) {
      if (Array.isArray(v)) {
        for (const item of v) headers.append(k, item)
      } else if (v !== undefined) {
        headers.set(k, v)
      }
    }

    const method = req.method || 'GET'
    const hasBody = method !== 'GET' && method !== 'HEAD'
    let body: Uint8Array | undefined
    if (hasBody) {
      const chunks: Buffer[] = []
      for await (const chunk of req) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk))
      }
      body = new Uint8Array(Buffer.concat(chunks))
    }

    const webReq = new Request(url, { method, headers, body })
    const webRes = await worker.fetch(webReq, env, {
      waitUntil: () => {},
      passThroughOnException: () => {},
    } as unknown as ExecutionContext)

    res.statusCode = webRes.status
    webRes.headers.forEach((value, key) => {
      res.setHeader(key, value)
    })

    if (webRes.body) {
      const reader = webRes.body.getReader()
      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        res.write(Buffer.from(value))
      }
    }
    res.end()
  } catch (err) {
    res.statusCode = 500
    res.setHeader('Content-Type', 'application/json')
    res.end(JSON.stringify({ error: err instanceof Error ? err.message : 'Server error' }))
  }
})

server.listen(port, host, () => {
  console.log(
    JSON.stringify({
      event: 'orbit_docker_api_ready',
      url: `http://${host}:${port}`,
      sqlite: path.basename(sqlitePath),
      redis: process.env.REDIS_URL || 'disk-kv',
      r2PublicMedia: mediaCount,
    }),
  )
})
