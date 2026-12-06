// First-run setup for new contributors: checks Node, installs dependencies and copies
// .env.example to .env.local. Usage: pnpm bootstrap (macOS, Linux and Windows).
import { execSync } from 'node:child_process'
import { copyFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const MIN_NODE = 22
const root = fileURLToPath(new URL('..', import.meta.url))

console.log('\nLendLoop — first-run setup\n')

const nodeMajor = Number(process.versions.node.split('.')[0])
if (nodeMajor < MIN_NODE) {
  console.error(`✗ node v${process.versions.node} found; need ${MIN_NODE} or later. Install from https://nodejs.org/`)
  process.exit(1)
}
console.log(`✓ node v${process.versions.node} (≥ ${MIN_NODE})`)

console.log('\nInstalling dependencies (pnpm install)...')
execSync('pnpm install', { cwd: root, stdio: 'inherit' })
console.log('✓ dependencies installed')

const envLocal = join(root, '.env.local')
if (existsSync(envLocal)) {
  console.log('→ .env.local already exists; left as is')
} else {
  copyFileSync(join(root, '.env.example'), envLocal)
  console.log('✓ .env.example → .env.local')
}

console.log(`
You're all set. Next:

  Clerk keys → .env.local:
    pnpm dlx clerk@latest link && pnpm dlx clerk@latest env pull

  Start Convex and Next.js in one terminal:
    pnpm dev:all

  Or each on its own:
    pnpm dev:convex     # Convex (first run asks you to log in or pick a project)
    pnpm dev            # Next.js → http://localhost:3000
`)
