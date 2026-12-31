#!/usr/bin/env node
/**
 * One-command Cloudflare R2 activation & media sync helper for Orbit.
 * Run AFTER clicking "Enable R2" once in Cloudflare Dashboard:
 *   cd backend && npm run r2:activate
 */
import { execSync } from 'node:child_process'

const BUCKET = process.env.R2_BUCKET_NAME || 'orbit-prod-media'

function run(cmd, extraEnv = {}) {
  console.log(`\n> ${cmd}`)
  execSync(cmd, {
    stdio: 'inherit',
    env: { ...process.env, ...extraEnv },
  })
}

try {
  console.log(`1/3 Checking / creating Cloudflare R2 bucket "${BUCKET}"...`)
  try {
    run(`npx wrangler r2 bucket create ${BUCKET}`)
  } catch {
    console.log(`Bucket "${BUCKET}" may already exist (or R2 needs to be enabled in Cloudflare Dashboard). Continuing check...`)
    run(`npx wrangler r2 bucket list`)
  }

  console.log('2/3 Uploading public media catalog into R2...')
  run('npm run media:upload:remote')

  console.log('3/3 Deploying orbit-api Worker with ENABLE_R2=true...')
  run('npx cf deploy --force', { ENABLE_R2: 'true' })

  console.log('\n✅ Cloudflare R2 is active and orbit-api is now streaming media directly from R2!')
} catch (err) {
  console.error('\n❌ R2 activation incomplete. Ensure R2 is enabled once in Cloudflare Dashboard -> R2 Object Storage, then re-run `npm run r2:activate`.')
  process.exit(1)
}
