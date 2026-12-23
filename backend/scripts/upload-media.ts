import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const repoRoot = path.resolve(__dirname, '../..')
const bucket = process.env.R2_BUCKET || 'orbit-prod-media'
const mode = process.argv.includes('--remote') ? '--remote' : '--local'

const folders = ['brand', 'icons', 'people', 'project-photos', 'stock']
const cfBin = process.platform === 'win32' ? 'npx.cmd' : 'npx'

let uploaded = 0
for (const folder of folders) {
  const dir = path.join(repoRoot, 'public', folder)
  if (!fs.existsSync(dir)) continue
  for (const file of fs.readdirSync(dir)) {
    if (file.endsWith('.md')) continue
    const fullPath = path.join(dir, file)
    if (!fs.statSync(fullPath).isFile()) continue
    const key = `public/${folder}/${file}`
    execFileSync(cfBin, ['cf', 'r2', 'object', 'put', `${bucket}/${key}`, '--file', fullPath, mode], {
      cwd: path.resolve(__dirname, '..'),
      stdio: 'inherit',
    })
    uploaded++
  }
}

console.log(`Uploaded ${uploaded} media objects to R2 bucket "${bucket}" (${mode})`)
