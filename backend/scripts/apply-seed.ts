import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { DatabaseSync } from 'node:sqlite'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const backendRoot = path.resolve(__dirname, '..')
const seedFile = path.join(backendRoot, 'seeds', '001_seed_data.sql')
const dbId = process.env.D1_DATABASE_ID || '11111111-1111-4111-8111-111111111111'
const isRemote = process.argv.includes('--remote')
const isForce = process.argv.includes('--force')

if (!fs.existsSync(seedFile)) {
  throw new Error(`Seed file not found: ${seedFile}. Run "npm run seed:generate" first.`)
}

const rawSql = fs.readFileSync(seedFile, 'utf8')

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
        const hasCompanies = probe
          .prepare(`SELECT name FROM sqlite_master WHERE type='table' AND name='companies'`)
          .get()
        if (hasCompanies) return full
      } finally {
        probe.close()
      }
    }
  }
  return null
}

if (!isRemote) {
  const stateDir = path.join(backendRoot, '.cloudflare', 'state')
  const sqliteFile = findLocalD1Sqlite(stateDir)
  if (!sqliteFile) {
    throw new Error('Local D1 SQLite file not found. Run "cf d1 migrations apply <id> --local --dir ./migrations" first.')
  }
  const db = new DatabaseSync(sqliteFile)
  try {
    const existing = db.prepare(`SELECT COUNT(*) AS cnt FROM companies`).get() as { cnt: number } | undefined
    if (existing && existing.cnt > 0 && !isForce) {
      console.log(`Local D1 SQLite (${path.basename(sqliteFile)}) already seeded — skipping (pass --force to re-seed).`)
      process.exit(0)
    }
    db.exec(rawSql)
    console.log(`Seeded local D1 SQLite (${path.basename(sqliteFile)}) successfully.`)
  } finally {
    db.close()
  }
} else {
  const statements = rawSql
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !l.startsWith('--') && !l.startsWith('PRAGMA '))
  const cfEntry = path.join(backendRoot, 'node_modules', 'cf', 'bin', 'cf')
  const BATCH_SIZE = 35
  let applied = 0
  for (let i = 0; i < statements.length; i += BATCH_SIZE) {
    const chunk = statements.slice(i, i + BATCH_SIZE).join('\n')
    execFileSync(process.execPath, [cfEntry, 'd1', 'raw', dbId, '--sql', chunk], {
      cwd: backendRoot,
      stdio: ['ignore', 'ignore', 'pipe'],
    })
    applied += Math.min(BATCH_SIZE, statements.length - i)
  }
  console.log(`Applied ${applied} seed SQL statements to remote D1 (${dbId})`)
}
